import unittest
from editorial import is_own_link, near_posts, titles, export_rank, csv_safe
from engine import matches
class EditorialTests(unittest.TestCase):
    def test_link(self):
        self.assertTrue(is_own_link('https://blog.naver.com/jhw93_/123','jhw93_'))
        self.assertFalse(is_own_link('https://other.example/jhw93_/123','jhw93_'))
        self.assertFalse(is_own_link('https://blog.naver.com/other/123','jhw93_'))
    def test_duplicate(self):
        rows=[{'title':'2027년 국민연금 보험료 인상','url':'https://blog.naver.com/jhw93_/123'}]
        self.assertEqual(near_posts('국민연금',rows),rows)
        self.assertEqual(near_posts('비트코인',rows),[])
    def test_title(self): self.assertEqual(len(titles('국민연금')),3)
    def test_csv(self):
        self.assertEqual(csv_safe('=1+1'),"'=1+1")
        self.assertIn('기획점수',export_rank([]).decode('utf-8-sig'))
    def test_english(self):
        self.assertTrue(matches('물가','Consumer Price Index'))
        self.assertTrue(matches('경제','GDP release'))
        self.assertFalse(matches('경제','GDPX release'))
if __name__=='__main__': unittest.main()
