# TIMELOCK

## Description

The service stores notes in a custom slab allocator with out-of-band metadata.

**Flag:** `SSL_CTF{sl4b_m3t4d4t4_0ut_0f_b4nd_0v3rfl0w}`

## Solution

### Size mismatch in cmd_promote

**cmd_promote (5):** Changes TEXT→BINARY, inflating `notes[idx].size` from 0x80 to 0x100 without reallocating. Slab still tracks as 0x80.
- Read: sends 0x100 bytes from 0x80 slot → 0x80 OOB read
- Write: accepts 0x100 bytes into 0x80 slot → 0x80 OOB write

### Allocator Internals

- 5 size classes: 0x20, 0x40, 0x80, 0x100, 0x200
- Metadata in separate mmap (not inline with chunks)
- META_CANARY: runtime random from /dev/urandom (must be leaked)
- Class 2 (0x80): 32 slots per 4096-byte page. Slot 31 at offset 0xF80.
- OOB from slot 31 reaches the meta_region (adjacent mmap)

### Exploit Chain (5 steps)

**Step 1: Groom + Leak**
- Fill class-2 slab to get slot 31
- Promote slot 31 to BINARY
- Read 0x100 bytes → last 0x80 bytes leak slab_meta_t: page_base, next pointer, canary

**Step 2: Corrupt Metadata**
- Write 0x100 bytes to slot 31
- First 0x80 bytes: our data
- Next 0x80 bytes: fake slab_meta_t with page_base → &notes[] in BSS
- Must include correct META_CANARY (leaked in step 1)

**Step 3: Alloc into BSS**
- `slab_alloc(0x80)` follows corrupted metadata → returns pointer inside notes[] array

**Step 4: Overwrite Callback**
- Write to the BSS-overlapping allocation → overwrite notes[X].callback with ROP pivot gadget

**Step 5: Trigger → ROP → ORW**
- `cmd_trigger(X)` calls callback
- Stack pivot into controlled slab data
- Pure ROP chain (seccomp blocks execve AND mprotect)
- `open("/flag.txt", 0)` → `read(fd, buf, 0x100)` → `write(1, buf, 0x100)`
