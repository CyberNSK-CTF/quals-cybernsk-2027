# Очередное обновление

`solver.py` извлекает `catalog-tool` и `cryptsetup` из образа QCOW2. Второй аргумент задаёт каталог для промежуточных файлов.

```bash
python3 solver.py files/astra-recovery.tar.xz /tmp/astra-solve
```

Нужны Linux amd64, Python 3 с пакетом `cryptography`, `qemu-img`, `debugfs`, `tshark` и OpenSSL 3. Последняя строка вывода:

```text
SSL_CTF{f4ac7_a$t7a_l1n0x_1h8te_1t}
```
