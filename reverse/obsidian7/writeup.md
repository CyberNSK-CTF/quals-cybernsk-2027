# The Dark Citadel

## Описание

50MB raylib raycaster (DOOM-like) с ASCII-фильтром поверх 3D рендера. TCP сервер с 9 слоями античита. Флаг приходит с сервера как RENDER-инструкции (пиксели), читается только через скрытый ASCII-режим.

## Решение

### 1. Binary patching: `_dev_mode`

В бинаре есть 8 volatile переменных `_cfg_*` подряд. Среди них `_dev_mode = 0x00`.
Нужно найти XOR-проверку `(_dev_mode ^ _cfg_cheat_prot ^ _cfg_render_mode) == 0xA7` и патчнуть `_dev_mode` из `0x00` в `0xA7`.

После патча консоль (клавиша `~`) разблокируется.

### 2. Boss fight: THE HOLLOW KING

NPC-стражники рассказывают историю босса:
- "His ward turns all force into life" — позитивный урон поглощается
- "What is less than nothing can pass" — нужен отрицательный урон
- "A debt of force... the ward knows not how to absorb what does not exist" — -1

В консоли нужно:
1. `LOCATE 484,227` — телепорт в комнату босса (или дойти физически)
2. `STRIKE -1` — наносит -1 урон, проходит через вард
3. Повторить 3 раза — BOSS_DEAD

Обычная F-атака всегда шлёт 999 → сервер отвечает "absorbed". Только консольная команда `STRIKE -1` работает.

### 3. Рунный камень

После убийства босса спускаемся в крипт. На позиции (35, 42) голубая руна. Нажимаем F — получаем координаты.

В консоли: `LOCATE 35,42` → сервер отвечает `FILTER_UNLOCKED` → скрытый режим (TAB) разблокирован.

### 4. Ритуал

Через консоль выполняем ритуал — каждый шаг валидируется сервером:
1. `TELEPORT VOID` → сервер даёт math challenge
2. Вводим ответ (число), затем `SUMMON ANCIENT` → ещё challenge
3. Ответ, `OFFER SOUL` → ещё challenge
4. Ответ, `CAST REVEAL` → сервер шлёт `RENDER:hex` (пиксельные данные)

### 5. ASCII-линза

Нажимаем TAB — включается ASCII-режим. Пиксели из RENDER конвертируются luminance → ASCII символ. Текст `SSL_CTF{v01d_b3tw33n_w0rlds}` становится читаемым.

Без ASCII-линзы виден только шум из 1-пиксельных точек.
