import unittest
from engine import now,demo
from datetime import timedelta
from recommend import category
from pipeline import candidates_for,top_picks,work_packet,followup_queries,followup_matches,followup_picks,event_families
class PipelineTests(unittest.TestCase):
    def test_demo(self):
        items=demo(); t=now()
        rows=candidates_for(items,['국민연금','반도체','환율'],[],[],t)
        picks=top_picks(rows,[],t)
        self.assertTrue(picks)
        self.assertLessEqual(len(picks),5)
        self.assertEqual(len({p['keyword'] for p in picks}),len(picks))
        packet=work_packet(picks[0],t,chapters=4,demo=True)
        self.assertIn('가상 예제',packet)
        self.assertIn('발행본이 아닌',packet)
        self.assertNotIn('https://example.',packet)
        self.assertEqual(packet.count('### CHAPTER '),4)
    def test_same_evidence(self):
        t=now(); a={'title':'금리 환율','url':'https://example.org/1','date':t,'host':'example.org'}
        rows=[dict(keyword=k,score=80,total=1,recent=1,duplicate=[],articles=[a]) for k in ['금리','환율']]
        self.assertEqual(len(top_picks(rows,asof=t)),1)
    def test_exclude_duplicate(self):
        t=now(); a={'title':'금리','url':'https://example.org/1','date':t,'host':'example.org'}
        rows=candidates_for([a],['금리'],['금리 전망'],[],t)
        self.assertTrue(rows[0]['duplicate'])
        self.assertEqual(top_picks(rows,asof=t),[])
    def test_specific_headline_topics(self):
        t=now()
        titles=[
            ('삼성전자 HBM4 공급 계약 발표','a.example',1),
            ('삼성전자 HBM4 공급 계약 관련 전망','b.example',2),
            ('AI 시장 상승','c.example',1),
            ('비트코인 가격 상승','d.example',2),
            ('한국은행 금리 인하 발표','a.example',3),
            ('한국은행 금리 인하 검토','b.example',4),
            ('청년 월세 지원금 지급','e.example',1),
            ('오래된 기업 인수 발표','f.example',60),
            ('미래 기업 인수 발표','g.example',-1),
        ]
        items=[dict(title=name,url=f'https://{host}/{i}',host=host,date=t-timedelta(hours=age))
               for i,(name,host,age) in enumerate(titles)]
        rows=candidates_for(items,['AI','비트코인','금리'],[],[],t,specific=True)
        keys={r['keyword'] for r in rows}
        self.assertIn('삼성전자 HBM4 공급 계약',keys)
        self.assertIn('한국은행 금리 인하',keys)
        self.assertNotIn('AI',keys)
        self.assertNotIn('AI 시장 상승',keys)
        self.assertNotIn('비트코인',keys)
        self.assertNotIn('비트코인 가격 상승',keys)
        self.assertFalse(any('오래된' in k or '미래' in k for k in keys))
        single=next(r for r in rows if r['keyword']=='청년 월세 지원금 지급')
        self.assertIn('단일 기사',single['evidence_label'])
        self.assertLessEqual(single['score'],55)
        picks=top_picks(rows,asof=t)
        self.assertTrue(picks)
        self.assertTrue(all(p['specific'] for p in picks))
        self.assertEqual(sum('HBM4' in p['keyword'] for p in picks),1)
        duplicate=candidates_for(items,['AI'],['삼성전자 HBM4 공급 계약 총정리'],[],t,specific=True)
        self.assertTrue(next(r for r in duplicate if r['keyword']=='삼성전자 HBM4 공급 계약')['duplicate'])
        self.assertFalse(any('HBM4' in p['keyword'] for p in top_picks(duplicate,asof=t)))
    def test_specific_empty_without_context(self):
        t=now()
        a={'title':'AI 시장 상승','url':'https://example.org/1','date':t,'host':'example.org'}
        self.assertEqual(candidates_for([a],['AI'],[],[],t,specific=True),[])
    def test_specific_same_domain(self):
        t=now()
        items=[{'title':f'한국은행 금리 인하 {tail}','url':f'https://example.org/{i}',
                'date':t,'host':'example.org'} for i,tail in enumerate(['검토','전망'])]
        rows=candidates_for(items,['금리'],[],[],t,specific=True)
        r=next(r for r in rows if r['keyword']=='한국은행 금리 인하')
        self.assertIn('동일 출처',r['evidence_label'])
        self.assertLessEqual(r['score'],75)
    def test_complete_subject_and_followup(self):
        t=now()
        titles=[
            ('지역 상공계 "공공기관 12곳 울산 이전 확정 환영"','a.example'),
            ('공제회 지방이전 반발하는 이유','b.example'),
            ('농축협 무이자자금 5099억원 지원','c.example'),
            ('AI 연말정산 기능 도입','d.example'),
            ('거래소 289 BTC 순유입','e.example'),
        ]
        items=[dict(title=name,url=f'https://{host}/{i}',host=host,date=t-timedelta(minutes=i))
               for i,(name,host) in enumerate(titles)]
        rows=candidates_for(items,['경제'],[],[],t,specific=True)
        picks=top_picks(rows,asof=t)
        keys=[r['keyword'] for r in picks]
        self.assertIn('공공기관 12곳 울산 이전 확정',keys)
        self.assertNotIn('12곳 울산 이전 확정',keys)
        self.assertIn('공제회 지방이전 반발',keys)
        self.assertEqual(category('공공기관 12곳 울산 이전 확정'),'고용·정책')
        self.assertEqual(category('거래소 289 BTC 순유입'),'금융·시장')
        self.assertTrue(all(p['momentum'] is None for p in picks))
        q=followup_queries(rows,asof=t)
        self.assertIn('공공기관 울산 이전 확정',q)
        self.assertLessEqual(len(q),5)
        self.assertTrue(followup_matches('울산 공공기관 12곳 이전 확정','공공기관 울산 이전 확정'.split('|')))
        self.assertFalse(followup_matches('공공기관 서울 이전 검토',['공공기관 울산 이전 확정']))
        extra=dict(title='울산 공공기관 12곳 이전 확정',url='https://other.example/1',host='other.example',date=t)
        conflicting=dict(title='울산 공공기관 15곳 이전 확정',url='https://third.example/1',host='third.example',date=t)
        results=candidates_for(items+[extra,conflicting],['경제'],[],[],t,specific=True)
        exact=next(r for r in results if r['keyword']=='공공기관 12곳 울산 이전 확정')
        self.assertEqual(exact['hosts'],2)
        self.assertEqual(exact['total'],2)
        self.assertIn('공공기관 12곳',exact['source_title'])
        self.assertNotIn(conflicting,exact['articles'])
        self.assertGreater(exact['score'],36)
    def test_related_event_families(self):
        t=now()
        headlines=[
            '2차 공공기관 이전 본격화 전북 갈등 조율',
            '2차 공공기관 이전 지역별 유치 경쟁',
            '조국 "한은은 서울은행 아니다" 지방 이전 반발',
            '한국은행 지방 이전 반발 재확산',
            '대학 등록금 인상 한도 2.84%',
            '사립대 대학 등록금 인상 검토',
            '교직원공제회 지방 이전 반발',
            '교직원공제회 지방 이전 논란',
        ]
        items=[dict(title=title,url=f'https://news{i}.example/1',host=f'news{i}.example',date=t)
               for i,title in enumerate(headlines)]
        own=[dict(title='2차 공공기관 지방이전 일정 총정리',url='https://blog.naver.com/jhw93_/123'),
             dict(title='한국은행 세종 이전 반발 이유 5가지',url='https://blog.naver.com/jhw93_/456')]
        rows=candidates_for(items,['경제'],[],own,t,specific=True)
        public=next(r for r in rows if r['keyword']=='공공기관 이전')
        self.assertTrue(public['duplicate'])
        self.assertEqual(public['display_topic'],'2차 공공기관 이전')
        bank=next(r for r in rows if r['keyword']=='한국은행 지방 이전 반발')
        self.assertTrue(bank['duplicate'])
        self.assertEqual(bank['related'][0]['url'],own[1]['url'])
        # Mixed actor titles in an ambiguous cluster are not falsely
        # classified as a specific bank's relocation.
        generic=next(r for r in rows if r['keyword']=='지방 이전 반발')
        self.assertEqual(generic['event_families'],[])
        self.assertTrue(generic['ambiguous_actor'])
        credit=next(r for r in rows if r['keyword']=='교직원공제회 지방 이전 반발')
        self.assertFalse(credit['duplicate'])
        tuition=next(r for r in rows if r['keyword']=='대학 등록금 인상')
        self.assertFalse(tuition['duplicate'])
        picks=top_picks(rows,asof=t,limit=20)
        self.assertTrue(any('등록금' in r['keyword'] for r in picks))
        self.assertFalse(any(r.get('ambiguous_actor') for r in picks))
        self.assertFalse(any(r['event_families']==['공공기관 이전'] for r in picks))
        reviews=followup_picks(rows,t)
        self.assertEqual(sum('공공기관 이전' in r['event_families'] for r in reviews),1)
        self.assertEqual(sum('한국은행 이전' in r['event_families'] for r in reviews),1)
        self.assertIn('새 사실이 확인된 경우',work_packet(reviews[0],t))
    def test_event_family_actor_alias_and_manual_title(self):
        self.assertEqual(event_families('북한은 주민 이전 검토'),set())
        self.assertEqual(event_families('한은은 지방 이전 반발'),{'한국은행 이전'})
        self.assertEqual(event_families('공제회 지방 이전 반발'),set())
        t=now()
        a=dict(title='한은은 지방 이전 반발',url='https://a.example/1',host='a.example',date=t)
        rows=candidates_for([a],['경제'],['한국은행 세종 이전 반발 이유'],[],t,specific=True)
        r=next(r for r in rows if r['keyword']=='지방 이전 반발')
        self.assertEqual(r['display_topic'],'한국은행 지방 이전 반발')
        self.assertTrue(r['duplicate'])
        self.assertEqual(top_picks(rows,asof=t),[])
        self.assertTrue(followup_picks(rows,t))
if __name__=='__main__': unittest.main()
