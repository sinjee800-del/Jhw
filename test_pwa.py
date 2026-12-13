import json
import re
import struct
import unittest
from pathlib import Path
from build_pwa import DOCS, build, icon

class TestPWA(unittest.TestCase):
    def test_icons(self):
        for size in (192,512):
            raw=icon(size)
            self.assertEqual(raw[:8],b'\x89PNG\r\n\x1a\n')
            self.assertEqual(struct.unpack('!2I',raw[16:24]),(size,size))
            self.assertEqual(raw,icon(size))
    def test_manifest(self):
        d=json.loads((DOCS/'manifest.webmanifest').read_text(encoding='utf-8'))
        self.assertEqual(d['scope'],'./')
        self.assertEqual(d['start_url'],'./')
        self.assertEqual(d['display'],'standalone')
        self.assertEqual({i['sizes'] for i in d['icons']},{'192x192','512x512'})
    def test_generated_worker(self):
        build()
        worker=(DOCS/'sw.js').read_text(encoding='utf-8')
        match=re.search(r'const ASSETS=(\[.*?\]);',worker)
        self.assertIsNotNone(match)
        assets=json.loads(match.group(1))
        scripts=re.findall(r'<script src="(\./[a-zA-Z0-9_-]+\.js)"',(DOCS/'index.html').read_text(encoding='utf-8'))
        self.assertTrue(set(scripts).issubset(assets))
        self.assertTrue(all((DOCS/x).is_file() for x in assets))
        self.assertFalse(any(x.endswith('.json') for x in assets))
        self.assertNotIn('__BUILD_HASH__',worker)
        build()
        self.assertEqual(worker,(DOCS/'sw.js').read_text(encoding='utf-8'))

if __name__=='__main__':
    unittest.main()
