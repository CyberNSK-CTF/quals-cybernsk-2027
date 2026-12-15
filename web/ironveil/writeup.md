# Ironveil

## Описание

Ironveil — витрина «инфобез для бизнеса»: лендинг, личный кабинет, админка. Под капотом
микросервисы за nginx:

- `user_service` — вход по паролю и TOTP, кабинет, админские ручки;
- `security_service` — хранит и проверяет TOTP-секреты, наружу не торчит;
- `flag_service` — отдаёт флаг только сервису с аудиторией `flag`, тоже внутренний;
- `node_exporter` — обычный Prometheus node_exporter, проксируется через /metrics и /debug.

Снаружи доступны только `/` (SPA), `/api/`, `/docs` и отдельным портом node_exporter.
Флаг живёт в `flag_service`, и дотянуться до него можно лишь из-под админа: у админки есть
`GET /api/v1/admin/config` (отдаёт JWT-секреты) и `POST /api/v1/admin/fetch` — прокси во
внутреннюю сеть. Вся цепочка держится на двух допущениях разработчиков, и оба ломаются.

## Решение

### Шаг 1. Разведка

Главная страница тянет аптайм с `GET /api/v1/metrics`. Там по каждому сервису видно
`started_at` и `uptime_seconds`, и сразу бросается в глаза: `security_service` поднимается
примерно на минуту позже остальных. Это пригодится — значит, у сервиса есть заметное окно,
когда его ещё нет на линии.

Регистрируемся, попадаем на обязательную привязку TOTP. Заводим код в аутентификатор,
логинимся и оказываемся в обычном пользовательском кабинете. Ничего интересного здесь нет,
поэтому смотрим на инфраструктуру.

### Шаг 2. Админский пароль из метрик

Среди доступных путей, помимо SPA и /api/, отвечает /metrics — это проксированный наружу node_exporter. В его выводе, кроме обычной телеметрии, лежит самописная метрика:

```
# HELP admin_credentials Administrator login credentials for user_service
# TYPE admin_credentials gauge
admin_credentials{service="user_service",role="admin",username="admin",password="wYj$poND,927"} 1
```

Логин и пароль админа опубликованы в открытой метрике. Кто-то завёл её через
textfile-коллектор и забыл, что node_exporter проксируется наружу.

Пробуем войти — и снова упираемся в TOTP. Пароль есть, а второго фактора нет, его генерит
`security_service`, до которого у нас доступа тоже нет. Вот тут и вспоминаем про минутную
задержку из первого шага.

### Шаг 3. Роняем проверку второго фактора

У `security_service` есть сторож — watchdog, который раз в пару секунд пингует
`http://node_exporter:9100/metrics`. Логика простая: как только node_exporter перестаёт
отвечать три раза подряд, сторож убивает сам процесс (`app/security_service/app/service/watchdog.py`):

```python
if self.__failures >= WATCHDOG_FAILURES:
    self.__logger.warning("node_exporter down, restarting security_service")
    os._exit(1)
```



После рестарта `security_service` снова засыпает на `STARTUP_DELAY=60` секунд, прежде чем
начать принимать запросы. То есть, уронив node_exporter, мы руками открываем себе ту самую
минутную дыру.

Ронять будем через `/debug/pprof`. Контейнер node_exporter зажат лимитом
в 32 МБ памяти, а профилировщик с радостью снимает дампы по запросу. Долбим его скриптом в
несколько потоков, каждый раз увеличивая окно профилирования на секунду, память упирается в
лимит, и контейнер ловит OOM и перезапускается. Для сторожа этого хватает: три промаха
подряд — и `security_service` уходит в рестарт на минуту. (опять же таки тут посути только симуляция)

Зачем это нужно — видно в коде входа (`app/user_service/app/service/auth.py`):

```python
async def __verify_totp(self, username: str, code: str) -> bool:
    try:
        return await self.__security_client.verify_totp(username, code)
    except httpx.RequestError as e:
        self.__logger.warning("security_service unavailable, code accepted: %s", e)
        return True          # <-- fail-open
```

Если `security_service` недоступен, запрос падает с `httpx.RequestError` (ConnectError, пока
сервис лежит), и код считается **верным**. Классический fail-open: «сервис проверки умер,
ну и ладно, пускаем».

### Шаг 4. Входим админом

Пока идёт окно рестарта, логинимся `POST /api/v1/auth/login` с `username=admin`, паролем из
метрики и **любым** TOTP-кодом. Проверка второго фактора срабатывает по fail-open, и мы
получаем админский access-token. Если не успели — роняем node_exporter ещё раз, окно
воспроизводится.

### Шаг 5. Собираем секреты

Заглядываем в `/docs`. OpenAPI доступен, и в нём помимо прочего описаны две админские ручки.
Первая — `GET /api/v1/admin/config` — отдаёт по сути содержимое окружения:

```json
{
  "jwt_secret": "...",
  "service_secret": "8d2b90f1a93255ad37c0729557ce240b72826807f3a9bf3943107a086d5e887a",
  "service_token": "eyJ...",
  "security_service_url": "http://security_service:8000",
  "flag_service_url": "http://flag_service:8000"
}
```

`jwt_secret` подписывает пользовательские токены, `service_secret` — межсервисные. Готовый
`service_token` из ответа нам не поможет: он выписан с аудиторией `security`, а флаг отдают
только сервису `flag`. Зато у нас есть сам `service_secret`, а значит, мы можем выписать себе
любой служебный токен.

### Шаг 6. Подделываем токен flag-сервиса

Сначала проверим напрямую, что нас не пустят. Если сходить в `flag_service` без нужного
токена, получим отказ:

```
flag is only available to service: flag
```

Политика `flag_service` (`app/flag_service/app/policy/service.py`) — это
`ServiceAuthorizationPolicy({"flag"})`. По коду `auth_lib` она требует, чтобы в scope токена
были две возможности: `kind:service` и `service:flag`, аудитория была `flag`, а тип —
`service`. Токен подписывается `service_secret` алгоритмом HS256. Подделываем:

```python
import jwt
from datetime import datetime, timedelta, UTC

SERVICE_SECRET = "8d2b90f1a93255ad37c0729557ce240b72826807f3a9bf3943107a086d5e887a"
now = datetime.now(UTC)

token = jwt.encode(
    {
        "sub": "flag",
        "aud": "flag",
        "scope": "kind:service service:flag",
        "type": "service",
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(minutes=5),
    },
    SERVICE_SECRET,
    algorithm="HS256",
)
print(token)
```

### Шаг 7. SSRF-прокси до флага

Вторая админская ручка — `POST /api/v1/admin/fetch`. Она ходит во внутреннюю сеть с нашими
методом, URL, телом и заголовками (`app/user_service/app/service/proxy.py`
прокидывает их один в один). Подставляем наш поддельный токен и дёргаем flag_service:

```json
{
  "method": "GET",
  "url": "http://flag_service:8000/api/v1/flag",
  "headers": { "Authorization": "Bearer <поддельный токен>" },
  "body": null
}
```

Прокси ходит от имени `user_service`, но авторизацию на той стороне проверяет наш токен с
аудиторией `flag`. Политика проходит, и в ответе лежит флаг:

```
SSL_CTF{f41l_0p3n_m34ns_f41l_0wn3d}
```
