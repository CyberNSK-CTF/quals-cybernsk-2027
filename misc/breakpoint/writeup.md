# Breakpoint

## Description

The player kit documents the HTTP API, K-17 instruction set, wiring, and both public ROMs. Each session has an independent engine and a live five-bit CLAMP nonce. Use the Test Bench to inspect state and trace while issuing one operation at a time.

## Solution

### 1. Reach READY

Create a session and issue `ARM`. Let AXIS request plant signal `0x31`; GUARD then writes the `0xA4` permit. Sample while `0xA4` is on the bus and GUARD is the latest writer. After the phase advances, let AXIS observe the cleared sensor and let the bus settle to `0x00` before issuing `CLAMP`.

### 2. Complete CLAMP

After `CLAMP`, set `n = sensor & 0x1f` using the current session's sensor reading. Follow the live sensor tag and the ROM trace:

1. At tag `0x80`, sample the GUARD write `0x80 | (n ^ 0x1c)` to advance to tag `0xA0`.
2. At tag `0xA0`, GUARD writes `0xA0 | (n ^ 0x15)`. AXIS overwrites it with `0xA0 | (n ^ 0x0b)`. Sample only when AXIS is the latest writer; this advances to tag `0xC0`.
3. At tag `0xC0`, both CPUs can produce `0xC0 | (n ^ 0x17)`. The successful sample requires AXIS to be the latest writer and advances the sensor to `0xE0`.
4. The final permit is `0xE0 | (n ^ 0x17)`, again with AXIS as the latest writer. This sample also validates a sensor witness: GUARD must capture the C0 sensor, then a successful C0 sample must change it to E0, then AXIS must capture the E0 sensor. Both captures must have the same engine cycle, and GUARD's trace order must be lower than AXIS's.

To create the witness, use manual `STEP` operations without running a cycle between them: step GUARD to capture the C0 sensor; step AXIS to restore the C0 permit as the latest bus write; sample; then step AXIS to capture the E0 sensor. Inspect `IN SENSOR` entries in the trace to verify the captured values, cycle, CPU, and order. `RUN` freezes the sensor value for the full request, while `STEP` reads the current value and does not advance the engine cycle. Continue execution until AXIS produces the final E0 permit, then sample it.

### 3. Release and collect

After CLAMP succeeds, let AXIS observe sensor zero and allow the bus to settle to `0x00`. Issue `RELEASE`, then sample the GUARD `0xC9` permit. Let the bus return to zero and issue `COLLECT`. The service returns the configured flag only after this final operation succeeds.
