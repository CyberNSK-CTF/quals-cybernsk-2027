# CPBKv1 archive format

All integers are unsigned and big-endian. An archive is a 24-byte public header followed by AES-256-GCM ciphertext and a 16-byte authentication tag.

| Offset | Length | Field |
|---:|---:|---|
| 0 | 8 | ASCII `CPBKv1` followed by two NUL bytes |
| 8 | 12 | AES-GCM nonce |
| 20 | 4 | Uncompressed plaintext length |
| 24 | length | AES-GCM ciphertext |
| 24 + length | 16 | GCM authentication tag |

The entire 24-byte header is authenticated as associated data. A nonce is a 4-byte per-instance prefix and an 8-byte worker counter. The plaintext is one uncompressed USTAR archive containing `document.txt`. File metadata is deterministic. The job API accepts the source document as base64-encoded `content_b64`.

Checkpoint also accepts legacy TAR archives through the Archive Intake view. A preview is shown before a worker restores an imported archive.
