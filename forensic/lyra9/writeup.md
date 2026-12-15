# Лира-9

## Описание

Судно «Лира-9» потеряло связь перед эвакуацией. Последний пакет так и не дошёл до адресата.

`files/lyra9_gateway.img` — образ шлюза с файловой системой ext4.

## Решение

### 1. Подготовка и первичный осмотр

Нужен Linux/WSL с Python 3, OpenSSL, debugfs/e2fsck, gzip, cpio и modinfo.
Для загрузки образов нужен QEMU x86-64.

```sh
cp files/lyra9_gateway.img work.img
file work.img
debugfs -R 'ls -l /' work.img
debugfs -R 'cat /etc/lyra9/bridge.conf' work.img
debugfs -R 'cat /var/log/lyra9/system.log' work.img
debugfs -R 'cat /boot/BOOT.txt' work.img
```

Это образ ext4, без таблицы разделов. debugfs открывает его без смещения.
Конфигурация bridge и журнал приводят к трём основным артефактам:

```sh
debugfs -R 'dump /opt/lyra9/bridge/bridge_beacon.exe bridge_beacon.exe' work.img
debugfs -R 'dump /var/lib/lyra9/telemetry/stream_0042.dat telemetry.dat' work.img
debugfs -R 'dump /var/spool/lyra9/incident.log incident.log' work.img
```

Также изучаем `/usr/sbin/hw-watchd`, `/etc/lyra9/array.conf`,
`/usr/lib/firmware/lyra9/` и `/var/lib/lyra9/recorder/`.
Base64 TXT-файлы — приманки; их содержимое не участвует в KDF.

### 2. Разбор PE: хеш экспорта и таблица API

В дизассемблере начинаем с чтения telemetry.dat, поиска экспортов ntdll,
проверки ввода и таблицы `L9API5`. Хеширование имён — FNV-1a:

```python
def fnv1a(data):
    h = 0x811c9dc5
    for b in data:
        h = ((h ^ b) * 0x01000193) & 0xffffffff
    return h
```

Целевой хеш:
`0x4dd13e02 XOR 0x879c54a1 XOR 0x121b8ff7 = 0xd856e554`.
Он соответствует экспорту `NtDelayExecution`. Это часть KDF, а не указание
изменять настройки Windows.

После `L9API5\0\0` находятся 12 пар u32le. XOR двух слов пары даёт хеш API:

```text
0  NtDelayExecution
1  NtQuerySystemTime
2  NtQueryPerformanceCounter
3  NtYieldExecution
4  NtQueryInformationProcess
5  NtQueryInformationThread
6  NtCreateEvent
7  NtSetEvent
8  NtResetEvent
9  NtClose
10 NtQueryVirtualMemory
11 RtlGetVersion
```

Следующие 12 байтов задают замаскированное расписание. incident.log разбирается
как `номер|событие|hex-байт`. Сортируем по числовому первому полю.
Получаем `LYRA-917`, `journal_hash = 0x8bd021c1`.
Байт расписания i: `table[104+i] XOR journal[i % 8]`.

```text
schedule = [3, 8, 1, 6, 11, 4, 9, 2, 7, 0, 5, 10]
mix = 0x6c795241
для каждой пары i,slot:
    mix = ROL32(mix XOR api_hash[slot], 1 + i % 11)
    mix = (mix + 0x9e3779b9 + slot) mod 2^32
итог api_mix = 0x5b3caa3b
```

### 3. Запись QBR3

Заголовок telemetry.dat: `QBR3` и u32le count=4. Затем четыре записи:
`u32le tag | u32le offset | u32le size | u32le crc32`.

```text
selected_tag = target_hash XOR journal_hash XOR api_mix XOR 0x5157a2cf
             = 0x59edcc61
```

Берём запись с этим тегом, проверяем CRC32 шифртекста. Остальные записи —
ложные ветки; они не выбираются по «правдоподобности».

### 4. XTEA, xorshift32 и VM

Обозначим `h = target_hash XOR journal_hash XOR api_mix`.
Ключ XTEA состоит из четырёх u32:

```text
h XOR 0xa09e667f
ROL32(h,7) XOR 0xbb67ae85
((h * 0x9e3779b1) mod 2^32) XOR 0x3c6ef372
(NOT h mod 2^32) XOR 0xa54ff53a
```

Nonce: `0xd1ceb00b XOR ROL32(journal_hash,5) XOR ROL32(api_mix,11)`.
Использован поток: XTEA шифрует пару `(номер_блока,nonce)` за 32 раунда,
delta=0x9e3779b9. Полученные 8 байтов XOR с записью. Это не режим CBC.

Результат:

```text
"LYR3" | u32le salt | u16le vm_len | u16le tail_len | VM | tail
salt = 0x72f935b1
```

VM дополнительно XOR с xorshift32. Начальное состояние:
`salt XOR h XOR 0x71a5c39d`. На байт делаются `<<13`, `>>17`, `<<5`,
с ограничением состояния до u32; маска — младший байт нового состояния.

У VM четыре u32-регистра:

| Opcode | Действие |
|---|---|
| 0x10 dst imm32 | Загрузить u32le |
| 0x11 dst src | XOR |
| 0x12 dst src | Сложить mod 2^32 |
| 0x13 dst bits | ROL32 |
| 0x14 dst | Шаг LCG |
| 0x20 dst | Записать seed |
| 0x21 dst | Младший байт — индекс маршрута |
| 0x22 dst | Младший байт — лимит попыток |
| 0x23 dst | Младший байт — символ тела |
| 0x30 n bytes[n] | Пропустить n байтов |
| 0xff | HALT |

SKIP нужно выполнять: пропущенные данные не являются командами.
Получаем:

```text
seed = 0x19c72b65
route_index = 24
max_attempts = 20
body = mode=paired&seq=0001&n=20
```

### 5. Маршрут и промежуточный маркер

LCG: `x = (x * 0x41c64e6d + 0x3039) & 0x7fffffff`.
На кандидата сначала один шаг: длина `8 + (x & 7)`.
Затем по шагу на символ, алфавит `abcdefghijklmnopqrstuvwxyz0123456789`.
Берём кандидат с нулевым индексом 24: **`qjc9i74panwlenw`**.

Хвост LYR3 расшифровывается обычным RC4. Ключ:

```text
u32le(target_hash) || u32le(journal_hash) || u32le(api_mix)
|| route_ascii || ":" || body_ascii
|| u32le(salt) || u32le(selected_tag)
```

Получаем `LYRA9_ROUTE_OK` — промежуточный маркер.
Для проверки PE запускается на Windows рядом с incident.log и telemetry.dat.
Ввод: маршрут без "/", затем тело запроса. Скрипт в приложении получает
те же значения статически, без запуска PE.

### 6. Достоверное показание S42

```sh
debugfs -R 'dump /var/lib/lyra9/recorder/telemetry.mem telemetry.mem' work.img
```

Сигнатура `LYRAMEM1`. Последние 4 байта — u32le CRC32 предыдущих байтов.
Массив signed i32le начинается со смещения 16:

```python
data = open("telemetry.mem","rb").read()
assert data[:8] == b"LYRAMEM1"
assert zlib.crc32(data[:-4]) == int.from_bytes(data[-4:],"little")
s42 = struct.unpack_from("<i",data,16+42*4)[0]
```

Правильное значение — **2928**. `3328` из обычного CSV шлюза устарело.
Позже 2928 подтверждается снимком peer и его BACKUP CSV.

### 7. Закрытый индекс v3 и открытие второго тома

Исходный `bridge_gsc.idx` имеет revision=5, state=deferred и
ticket=bridge/recorder/last-watch. В нём **нет** открытых p0/p1/p2.

По файлам шлюза находим статический ELF `/usr/local/sbin/lyra9-calib`.
Его роль восстанавливается из дизассемблирования: четыре аргумента —
маршрут маяка, тело запроса, сырой отсчёт регистратора и выходной индекс.

```sh
debugfs -R 'dump /usr/local/sbin/lyra9-calib lyra9-calib' work.img
debugfs -R 'dump /usr/lib/firmware/lyra9/bridge_gsc.bin bridge_gsc.bin' work.img
debugfs -R 'dump /usr/lib/firmware/lyra9/bridge_gsc.idx bridge_gsc.idx' work.img
chmod +x lyra9-calib
./lyra9-calib qjc9i74panwlenw 'mode=paired&seq=0001&n=20' 2928 restored.idx
```

В restored.idx появляются p0 — ключ AES-256-CTR и p1 — IV.
Сам по себе успешный выход lyra9-calib не доказывает правильность аргументов:
неверные входы тоже создают индекс, но выведенные ключи не раскрывают peer.

В bin сигнатура L9GSC4 и заголовок 4096 байт:
по смещению 16 — u32le длина сжатых данных, по 20 — их CRC32.
Расшифровываем с offset 4096 AES-256-CTR с полученными p0/p1, проверяем
длину и CRC32, распаковываем zlib. Это 128-МиБ ext4 peer.
Восстановленный helper-индекс не содержит ожидаемого p2; если p2 добавлен
позже при перепаковке рабочей копии, он проверяет её SHA-256.


### 8. Раскрытие recovery-media.json

На peer читаем `/boot/recovery-media.json`. Это конверт `L9IDX3`:
codec, size, crc32, lanes. Восемь Base64-строк — полосы одного JSON.

Для логической полосы i:

```text
physical = (i XOR (i >> 1)) XOR ((S42 >> 3) & 7)
```

Декодированная полоса занимает позиции `i,i+8,i+16,...`.
Снимаем маску SHA-256-потока:

```text
material = route + "|" + body + "|S42=2928|L9-VD0-9F31"
key = SHA256(b"LYRA9-INDEX-v3\0" + material)
nonce = SHA256(b"LYRA9-INDEX-NONCE\0" + b"2928")[:16]
stream_i = SHA256(key || nonce || u32le(i))
```

XOR даёт внутренний JSON. Проверяем его CRC32 по внешнему конверту.
Он содержит путь капсулы, IV, целевой ABI и SHA-256 файлов.

### 9. Ядро и initramfs

Капсула `/usr/lib/firmware/lyra9/recovery.bin`:

```text
"L9KR2\0" | u32le kernel_size | encrypted_zlib_stream
```

Ключ AES-256-CTR: `SHA256(b"LYRA9-RECOVERY-v1\0" + material)`.
IV — из внутреннего JSON. Расшифровываем с offset 10, распаковываем zlib,
проверяем длину и SHA-256.

Initramfs находится на peer по пути из индекса:
`/boot/initramfs-7.2.7-arch1-1.cpio.gz`. Его SHA-256 тоже проверяется.

Нужен bzImage **7.2.7-arch1-1**:
HdrS по 0x202, 55 aa по 0x1fe; указатель u16le в 0x20e относительно 0x200
ведёт к строке версии. В initramfs проверяем ABI и vermagic ata_piix.ko
через modinfo. Замена одного текстового номера версии не заменяет ядро.

### 10. Ремонт обоих томов

На gateway и peer заменяем:

```text
/boot/vmlinuz
/boot/initramfs.cpio.gz
/boot/kernel-abi
/etc/lyra9/initramfs-abi
```

В ABI-файлах ставим `7.2.7-arch1-1\n`. debugfs сначала удаляет старый inode
командой rm, затем пишет новый файл командой write.

Изменённый peer снова сжимаем zlib и шифруем p0/p1.
Обновляем длину, CRC32, ABI в заголовке firmware и p2 в индексе.
Записываем новые bin и idx в рабочий gateway.

### 11. Внешний L9WK3

На peer `/var/spool/lyra9/array/0001.pending` содержит:

```text
"L9WK3" | u16le inner_size | ciphertext
```

KDF читает реальные байты четырёх файлов в порядке:
ядро gateway, initramfs gateway, ядро peer, initramfs peer.

```python
h = hashlib.sha256(b"LYRA9-BOOT-PAIR-v3\0")
for block in (kernel_a,initramfs_a,kernel_b,initramfs_b):
    h.update(struct.pack("<Q",len(block)))
    h.update(block)
fingerprint = h.hexdigest().encode("ascii")
key = hashlib.sha256(b"LYRA9-KERNEL\0"+fingerprint).digest()
nonce = hashlib.sha256(b"LYRA9-KERNEL-NONCE\0"+fingerprint).digest()[:16]
```

Шифртекст XOR с `SHA256(key || nonce || u32le(i))`.
Готовые сверочные хеши из индекса не заменяют содержимое файлов.
Одинаково повреждённые файлы на обоих томах также дают неверный ключ.


### 12. L9PK1, HMAC и окончательный флаг

Открытый внутренний пакет:

```text
"L9PK1" | nonce[16] | u16le ciphertext_len | ciphertext | tag[16]
```

Внутренний ключ: `SHA256(b"LYRA9-HANDOFF-v1\0" + material)`.
tag — первые 16 байтов HMAC-SHA256 от заголовка и шифртекста.
Сначала проверяем HMAC, затем расшифровываем SHA-256-потоком с nonce пакета:

```text
SSL_CTF{two_roots_one_last_signal}
```

### 13. Запуск солвера

[Солвер](solve.py) восстанавливает оба тома и проверяет пакет и HMAC. Для `--out` укажите новый каталог.

```sh
python3 solve.py files/lyra9_gateway.img --out work-lyra9
cat work-lyra9/result.json
```

Из каталога `work-lyra9` по очереди загружаем оба образа в QEMU.

```sh
timeout 45s qemu-system-x86_64 -m 768 -cpu max -accel tcg \
  -display none -serial stdio -monitor none -no-reboot \
  -kernel recovery/vmlinuz-recovered -initrd recovery/initramfs-recovered.cpio.gz \
  -drive file=gateway-repaired.img,format=raw,if=ide \
  -append 'console=ttyS0 rdinit=/init' </dev/null | tee gateway-boot.log

timeout 45s qemu-system-x86_64 -m 768 -cpu max -accel tcg \
  -display none -serial stdio -monitor none -no-reboot \
  -kernel recovery/vmlinuz-recovered -initrd recovery/initramfs-recovered.cpio.gz \
  -drive file=peer/lyra9_peer.img,format=raw,if=ide \
  -append 'console=ttyS0 rdinit=/init' </dev/null | tee mirror-boot.log
```

Ожидаем LYRA9_READY gateway и LYRA9_HANDOFF_ACK, затем LYRA9_READY mirror
и LYRA9_PRIMARY_ACK. TLS-приёмники работают внутри соответствующей системы.
