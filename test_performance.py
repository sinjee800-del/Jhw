import unittest
from performance import parse_snapshot, post_affinity, related_topic
from recommend import recommendations

def row(k,score,duplicates=None):
    return dict(keyword=k,score=score,recent=2,total=3,duplicate=duplicates or [],articles=[])

class PerformanceTests(unittest.TestCase):
    def test_input(self):
        self.assertEqual(parse_snapshot('한국은행 이전 이유 | 1,200\n대학 등록금 인상 | 42','post'),[('한국은행 이전 이유',1200),('대학 등록금 인상',42)])
        self.assertEqual(parse_snapshot('title,views\n"글, 제목",42','post'),[('글, 제목',42)])
        self.assertEqual(parse_snapshot('keyword\tkeyword_visits\n등록금\t20','keyword'),[('등록금',20)])
        self.assertEqual(parse_snapshot('','post'),[])
        for s in ('글 | -3','글 | 3%','글 | 1\n글 | 2','글 | 1\n 글! | 2','글'):
            with self.assertRaises(ValueError): parse_snapshot(s,'post')
    def test_relevance(self):
        self.assertTrue(related_topic('한국은행 금리 인하','한국은행 이전 논란'))
        self.assertFalse(related_topic('경제 정책','경제 정책 총정리'))
        self.assertFalse(related_topic('대학 등록금 인상','전기차 판매 급증'))
        n,hits=post_affinity(row('한국은행 금리 인하',70),[('한국은행 이전',1000),('일본 경제',10)])
        self.assertEqual(n,20); self.assertIn('한국은행',hits[0][2])
    def test_scores(self):
        rows=[row('한국은행 금리 인하',70),row('대학 등록금 인상',80)]
        posts=[('한국은행 이전 이유',1000)]
        r=recommendations(rows,post_views=posts)
        self.assertEqual(r[0]['keyword'],'한국은행 금리 인하')
        self.assertEqual(r[0]['priority'],76)
        r=recommendations(rows,[('한국은행',100)],True,posts)
        self.assertEqual(r[0]['priority'],79)
        self.assertEqual(r[0]['affinity'],15); self.assertEqual(r[0]['post_affinity'],15)
        r=recommendations([row('한국은행 금리 인하',70,['기존 글'])],[('한국은행',100)],False,posts)
        self.assertEqual(r[0]['affinity'],0); self.assertEqual(r[0]['post_affinity'],0)
        self.assertFalse(r[0]['post_matches'])
        self.assertEqual(recommendations(rows)[0]['priority'],80)
if __name__=='__main__': unittest.main()
