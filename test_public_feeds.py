import unittest
from public_feeds import parse_feed

class FeedTests(unittest.TestCase):
    def test_rss(self):
        rows=parse_feed(b'<rss><channel><item><title>Policy</title><link>https://example.org/1</link><pubDate>Fri, 11 Dec 2026 10:00:00 +0900</pubDate></item></channel></rss>')
        self.assertEqual(rows[0]['title'],'Policy')
        self.assertIn('+0900',rows[0]['pubDate'])
    def test_atom(self):
        rows=parse_feed(b'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Report</title><link href="https://example.org/2"/><updated>2026-12-11T01:00:00Z</updated></entry></feed>')
        self.assertEqual(rows[0]['link'],'https://example.org/2')
        self.assertIn('+0000',rows[0]['pubDate'])
    def test_missing_date(self):
        rows=parse_feed(b'<rss><channel><item><title>Report</title><link>https://example.org</link></item></channel></rss>')
        self.assertEqual(rows[0]['pubDate'],'')
    def test_dtd_rejected(self):
        with self.assertRaises(ValueError): parse_feed(b'<!DOCTYPE rss><rss/>')
if __name__=='__main__': unittest.main()
