import unittest
from public_feeds import parse_feed, collect_feeds, FEEDS
from unittest.mock import patch
from datetime import datetime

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
    def test_invalid_feed_and_links(self):
        with self.assertRaises(ValueError): parse_feed(b'<html><body/></html>')
        self.assertEqual(parse_feed(b'<rss><item><title>Bad</title><link>javascript:alert(1)</link></item></rss>'),[])
    def test_health(self):
        name=next(iter(FEEDS))
        t=datetime.fromisoformat('2026-12-13T12:00:00+09:00')
        rows=[{'title':'Recent','link':'https://example.org/1','pubDate':'Sat, 12 Dec 2026 12:00:00 +0900'},
              {'title':'Old','link':'https://example.org/2','pubDate':'Wed, 09 Dec 2026 12:00:00 +0900'},
              {'title':'Future','link':'https://example.org/3','pubDate':'Mon, 14 Dec 2026 12:00:00 +0900'},
              {'title':'Undated','link':'https://example.org/4','pubDate':''}]
        with patch('public_feeds.fetch_one',return_value=(name,rows,None)):
            items,errors,counts,health=collect_feeds([name],t)
        self.assertEqual(counts[name],4)
        self.assertEqual(health[name]['recent_48h'],1)
        self.assertEqual(health[name]['undated'],1)
        self.assertEqual(health[name]['future'],1)
        self.assertEqual(len(items),4)
        self.assertEqual(errors,[])
        with patch('public_feeds.fetch_one',return_value=(name,[],'HTTP 403')):
            _,errors,_,health=collect_feeds([name],t)
        self.assertEqual(health[name]['status'],'error')
        self.assertEqual(errors,[name+': HTTP 403'])
if __name__=='__main__': unittest.main()
