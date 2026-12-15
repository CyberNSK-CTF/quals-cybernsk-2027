import io
import struct
import tarfile

MAGIC = b"CPBKv1\0\0"
HEADER = struct.Struct(">8s12sI")


def make_tar(content: bytes) -> bytes:
    output = io.BytesIO()
    with tarfile.open(fileobj=output, mode="w", format=tarfile.USTAR_FORMAT) as archive:
        info = tarfile.TarInfo("document.txt")
        info.size = len(content)
        info.mtime = 0
        info.uid = 0
        info.gid = 0
        info.uname = ""
        info.gname = ""
        info.mode = 0o600
        archive.addfile(info, io.BytesIO(content))
    return output.getvalue()


def seal(key: bytes, nonce_prefix: bytes, sequence: int, content: bytes) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    if len(nonce_prefix) != 4 or not 0 <= sequence < 2**64:
        raise ValueError("invalid nonce")
    plaintext = make_tar(content)
    nonce = nonce_prefix + sequence.to_bytes(8, "big")
    header = HEADER.pack(MAGIC, nonce, len(plaintext))
    ciphertext_and_tag = AESGCM(key).encrypt(nonce, plaintext, header)
    return header + ciphertext_and_tag


def unpack(blob: bytes) -> tuple[bytes, bytes, bytes]:
    if len(blob) < HEADER.size + 16:
        raise ValueError("truncated archive")
    magic, nonce, length = HEADER.unpack(blob[:HEADER.size])
    if magic != MAGIC or len(blob) != HEADER.size + length + 16:
        raise ValueError("invalid archive")
    return nonce, blob[HEADER.size:], blob[:HEADER.size]
