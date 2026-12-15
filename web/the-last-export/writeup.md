# The Last Export

## Описание

Миграция завершена, отчёт зелёный, а нужной записи нет. Кажется, это был последний экспорт.

## Решение

### 1. Найти нужный экспорт и восстановить состояние worker

Войти под выданной учётной записью и скачать `retention-export`. В публичном заголовке CPBKv1 лежит AES-GCM nonce. Последние восемь байт nonce — счётчик worker. Текущая эпоха ключа доступна в `/api/status`.

Параметр `sort` аналитики попадает в SQLite `ORDER BY`. Две публичные строки дают булев оракул: выражение `CASE WHEN (условие) THEN id ELSE -id END` меняет порядок строк. Бинарным поиском по оракулу извлечь ID единственного system checkpoint с совпадающими `epoch` и счётчиком. Список checkpoint скрывает system ID, а доступ к `recovery_token` закрыт.

В метку завершённого пользовательского бэкапа поместить Jinja-выражение и запросить его отчёт. Renderer повторно обрабатывает вывод как шаблон. У renderer есть внутренний URL worker restore и ticket из `/run/secrets/restore-ticket`. Вызвать restore для найденного checkpoint, чтобы вернуть счётчик worker к значению из retention export.

Создать бэкап с известным содержимым и скачать его. После сброса nonce совпадёт с nonce retention export. AES-GCM использует счётчиковый режим, поэтому совпавшие nonce дают один keystream на одинаковых позициях. Отбросить по 16-байтовому tag у каждого ciphertext и XOR целевой ciphertext, ciphertext известной пробы и известные байты TAR. Разобрать plaintext как USTAR и прочитать `document.txt`.

### 2. Пройти parser differential

Записка в `document.txt` указывает на `node-tar@7.5.15`, PAX-запись `size`, GNU long-name metadata и путь incident record, смонтированный worker-у. Node preview применяет PAX size к промежуточной metadata-записи иначе, чем Python `tarfile`, поэтому preview и restore видят разные записи.

Собрать TAR, в котором сначала находится обычный `document.txt`, затем PAX `size` и GNU long-name запись, после чего дубликат `document.txt` как symlink на найденный путь incident record. Archive Intake показывает только обычный файл и принимает архив. Python worker при restore обрабатывает symlink.

### 3. Получить флаг через отчёт

Снова использовать шаблонную обработку отчёта, чтобы вызвать worker restore с ID найденного checkpoint и ID загруженного архива. Восстановленный отчёт содержит `SSL_CTF{...}`.

Цепочка использует булев SQL order oracle, откат состояния worker, повторный рендер Jinja-шаблона и расхождение TAR-парсеров. TAR-этап является file smuggling, а выполнение шаблона в renderer — отдельным Web RCE этапом.
