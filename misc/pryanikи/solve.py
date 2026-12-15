"""End-to-end verifier for the latest pryanikи DNS/stego release."""
import argparse
import hashlib
import io
import json
import sys
import tempfile
import zipfile
from pathlib import Path

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent/'solution'))
from dns_decoder import recover
from stego_decoder import extract

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('capture',type=Path)
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    out=args.out or Path(tempfile.mkdtemp(prefix='pryaniki-verify-'))
    out.mkdir(parents=True,exist_ok=True)
    capture=args.capture.read_bytes()
    payload,stats=recover(args.capture)
    (out/'recovered.zip').write_bytes(payload)
    with zipfile.ZipFile(io.BytesIO(payload)) as transfer:
        if transfer.testzip() is not None:raise ValueError('Invalid inner ZIP CRC')
        png=transfer.read('pryaniki.png')
    image=out/'pryaniki.png';image.write_bytes(png)
    flag=extract(image).decode('ascii')
    report={'passed':True,'flag':flag,'capture_sha256':hashlib.sha256(capture).hexdigest(),
            'dns':stats}
    (out/'result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
