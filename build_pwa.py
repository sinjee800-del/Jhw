"""Generate deterministic PNG icons and a content-versioned service worker."""
import hashlib
import json
import re
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DOCS = ROOT / 'docs'

def chunk(kind, payload):
    return struct.pack('!I',len(payload))+kind+payload+struct.pack('!I',zlib.crc32(kind+payload)&0xffffffff)

def icon(size):
    # Navy background, gold frame and ascending bars, no external assets.
    rows=[]
    for y in range(size):
        row=bytearray()
        for x in range(size):
            a,b=x/size,y/size
            frame=(.12<=a<.88 and .12<=b<.88 and (a<.15 or a>=.85 or b<.15 or b>=.85))
            bars=(.24<=a<.37 and .61<=b<.75) or (.435<=a<.565 and .46<=b<.75) or (.63<=a<.76 and .30<=b<.75)
            row.extend((237,203,131) if frame or bars else (16,30,50))
        rows.append(b'\0'+bytes(row))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',size,size,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(rows),9))+chunk(b'IEND',b'')

def build():
    for size in (192,512):
        (DOCS/f'icon-{size}.png').write_bytes(icon(size))
    page=(DOCS/'index.html').read_text(encoding='utf-8')
    scripts=re.findall(r'<script src="\./([a-zA-Z0-9_-]+\.js)"',page)
    assets=['index.html','manifest.webmanifest','icon-192.png','icon-512.png']+list(dict.fromkeys(scripts))
    assert scripts and 'pwa.js' in scripts
    template=(ROOT/'pwa_worker.js').read_text(encoding='utf-8')
    digest=hashlib.sha256(template.encode())
    for name in assets:
        digest.update(name.encode()+b'\0'+(DOCS/name).read_bytes())
    code=template.replace('__BUILD_HASH__',digest.hexdigest()[:20]).replace('__ASSET_LIST__',json.dumps(['./'+a for a in assets]))
    (DOCS/'sw.js').write_text(code,encoding='utf-8')
    print('PWA shell:',len(assets),'assets;',digest.hexdigest()[:20])

if __name__=='__main__':
    build()
