# baby-rev

## Описание

Дан исполняемый файл `files/baby-rev` (ELF x86-64, собран без PIE,
с отладочной информацией `-g`). Программа читает одну строку со stdin и
печатает `access granted` либо `access denied`.

## Решение

### Анализ в Ghidra

Импортируем бинарь в Ghidra (Auto Analysis). В списке функций находим
`main`. Псевдокод после декомпиляции (упрощённо) выглядит так:

```c
int main(void)
{
    char buf[128];
    unsigned char s[20];
    int ok = 1;

    if (fgets(buf, sizeof(buf), stdin) == NULL)
        return 0;

    size_t n = strcspn(buf, "\r\n");
    buf[n] = '\0';
    if (strlen(buf) != 20) {
        puts("access denied");
        return 0;
    }
    memcpy(s, buf, 20);

    for (int i = 0; i < 20; i++) {
        unsigned char v = s[perm[i]];
        v ^= key[i % 8];
        v = (v + addv[i % 5]) & 0xff;
        if (v != target[i])
            ok = 0;
    }

    puts(ok ? "access granted" : "access denied");
    return 0;
}
```

Ключевые наблюдения:

* длина ввода строго 20 байт;
* символ читается **не по порядку**, а через таблицу перестановки `perm`;
* затем выполняется XOR с `key[i % 8]`;
* затем прибавление `addv[i % 5]` по модулю 256;
* результат сравнивается с `target[i]`.

### Константы

Из `.data`/`.rodata` (в Ghidra — по перекрёстным ссылкам из `main`)
извлекаются четыре массива:

```
perm[20] = {3, 10, 17, 4, 11, 18, 5, 12, 19, 6,
            13, 0, 7, 14, 1, 8, 15, 2, 9, 16}

key[8]   = {0x5a, 0x13, 0xc7, 0x2e, 0x91, 0x44, 0x0b, 0xf2}

addv[5]  = {0x1d, 0x53, 0x07, 0x6b, 0x2f}

target[20] = {0x22, 0xb4, 0xfe, 0xd8, 0x2b, 0x53, 0xb2, 0x8e, 0x92, 0x84,
              0xd0, 0xd0, 0xf1, 0xe2, 0x87, 0x9f, 0x91, 0x66, 0x5f, 0x85}
```

### Обратный алгоритм

Прямое преобразование:

```
target[i] = ((s[perm[i]] ^ key[i % 8]) + addv[i % 5]) & 0xff
```

Обращаем операции в обратном порядке:

1. вычитаем `addv[i % 5]` по модулю 256;
2. снимаем XOR с `key[i % 8]`;
3. записываем полученный байт в позицию `perm[i]`.

Формула:

```
s[perm[i]] = ((target[i] - addv[i % 5]) & 0xff) ^ key[i % 8]
```

Так как `perm` — перестановка (биекция), все 20 позиций восстанавливаются
однозначно.


```python
PERM = [3, 10, 17, 4, 11, 18, 5, 12, 19, 6,
        13, 0, 7, 14, 1, 8, 15, 2, 9, 16]
KEY = [0x5a, 0x13, 0xc7, 0x2e, 0x91, 0x44, 0x0b, 0xf2]
ADDV = [0x1d, 0x53, 0x07, 0x6b, 0x2f]
TARGET = [0x22, 0xb4, 0xfe, 0xd8, 0x2b, 0x53, 0xb2, 0x8e, 0x92, 0x84,
          0xd0, 0xd0, 0xf1, 0xe2, 0x87, 0x9f, 0x91, 0x66, 0x5f, 0x85]

out = [0] * 20
for i in range(20):
    out[PERM[i]] = ((TARGET[i] - ADDV[i % 5]) & 0xff) ^ KEY[i % 8]

print(bytes(out).decode())
```

Запуск:

```
$ python solution/solve.py
SSL_CTF{p3rmut3dx0r}
```

### Проверка

```
$ printf 'SSL_CTF{p3rmut3dx0r}\n' | ./files/baby-rev
access granted

$ printf 'not-the-flag\n' | ./files/baby-rev
access denied

$ printf 'short\n' | ./files/baby-rev
access denied
```

```
SSL_CTF{p3rmut3dx0r}
```
