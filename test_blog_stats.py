import unittest
from blog_stats import parse_daily, parse_keywords, summarize, planning_prompt
class BlogStatsTests(unittest.TestCase):
    def test_daily(self):
        rows=parse_daily('date,views,visits,search_visits\n2026-12-11,100,80,60\n2026-12-12,50,40,20\n2026-12-13,75,50,\n')
        s=summarize(rows)
        self.assertEqual(s['views'],225)
        self.assertEqual(s['weekday_mean'],100)
        self.assertEqual(s['weekend_mean'],62.5)
        self.assertAlmostEqual(s['search_pct'],100*80/120)
        self.assertEqual(s['last_change'],50)
    def test_invalid(self):
        for body in ['2026-12-11,10,8,9','2026-12-11,-1,8,0','2026-12-11,10,8,0\n2026-12-11,12,8,0']:
            with self.assertRaises(ValueError):
                parse_daily('date,views,visits,search_visits\n'+body)
    def test_gap_and_zero(self):
        s=summarize(parse_daily('date,views,visits\n2026-12-01,0,0\n2026-12-03,0,0'))
        self.assertIsNone(s['views_per_visit'])
        self.assertIsNone(s['last_change'])
        self.assertIsNone(s['search_pct'])
    def test_keywords(self):
        rows=parse_keywords('keyword,keyword_visits\n금리,5\n환율,4\n금리,2')
        self.assertEqual(rows,[('금리',7),('환율',4)])
        self.assertIn('전체 네이버 검색량이 아니야',planning_prompt(rows))
if __name__=='__main__': unittest.main()
