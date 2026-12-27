"""Explainable editorial prioritization. Never predicts search traffic."""
import re
from math import log1p
from engine import normalize, matches, draft_prompt
from editorial import titles
from performance import post_affinity

RECOMMEND_VERSION = 27

TOPICS={
    '생활경제':('국민연금','보험료','건강보험','지원금','월급','최저임금','물가','세금','대출','연말정산','등록금','학자금','학비'),
    '금융·시장':('환율','금리','달러','엔화','주식','채권','비트코인','BTC','ETF','증시','유가','공제회','농축협','무이자자금'),
    '산업·기업':('반도체','인공지능','자동차','배터리','기업','수출','실적','GPU'),
    '고용·정책':('고용','취업','채용','실업','노동','법률','정책','공공기관','지방이전','세종이전','울산이전','혁신도시'),
    '정치·사회':('탄핵','국회','대통령','청원','집회','학생총회','법원','검찰','공수처','수사','의료진','경찰','사망','사건'),
}
def category(keyword):
    # Relocation of public institutions is a policy issue, regardless of actor.
    if matches('이전',keyword) and any(matches(t,keyword) for t in ('공공기관','지방','세종','혁신도시','한국은행','한은')):
        return '고용·정책'
    for group, terms in TOPICS.items():
        if any(matches(t,keyword) for t in terms): return group
    if re.search(r'(?<![A-Za-z0-9])AI(?![A-Za-z0-9])',keyword,re.I): return '산업·기업'
    return '기타 경제 이슈'

def affinity(keyword, traffic):
    """Only direct textual overlap; no inferred historical traffic."""
    key=normalize(keyword)
    if len(key)<2: return 0,[]
    positive=[(k,n) for k,n in traffic if n>0]
    if not positive: return 0,[]
    hits=[(k,n) for k,n in positive if len(normalize(k))>=2 and (key in normalize(k) or normalize(k) in key)]
    if not hits: return 0,[]
    peak=max(n for _,n in positive)
    bonus=round(20*log1p(max(n for _,n in hits))/log1p(peak))
    return min(20,bonus),sorted(hits,key=lambda x:-x[1])[:3]

def recommendations(rows, traffic=(), exclude_duplicates=True, post_views=()):
    traffic=[(k,n) for k,n in traffic if n>0]
    post_views=[(k,n) for k,n in post_views if n>0]
    output=[]
    for row in rows:
        if not row.get('total') or (exclude_duplicates and row.get('duplicate')): continue
        bonus,hits=affinity(row['keyword'],traffic)
        base=max(0,min(100,int(row['score'])))
        # Normalize to 100. Duplication remains penalized in the base score;
        # duplicates never get an affinity bonus.
        view_bonus,view_hits=post_affinity(row,post_views)
        if row.get('duplicate'): bonus=0; view_bonus=0; view_hits=[]; hits=[]
        # News retains the majority of editorial priority. Two independent
        # inputs each get at most 15 points; a single input gets 20.
        if traffic and post_views:
            bonus=round(bonus*.75); view_bonus=round(view_bonus*.75)
            score=round(.7*base+bonus+view_bonus)
        elif traffic or post_views:
            score=round(.8*base+bonus+view_bonus)
        else: score=base
        out=dict(row)
        out.update(priority=score,base_score=base,affinity=bonus,traffic_matches=hits,post_affinity=view_bonus,post_matches=view_hits,category=category(row.get('display_topic',row['keyword'])))
        if out['category']=='기타 경제 이슈' and row.get('source_title'):
            out['category']=category(row['source_title'])
        output.append(out)
    return sorted(output,key=lambda r:(-r['priority'],-r['base_score'],-r['recent'],r['keyword']))

def brief(row):
    k=row['keyword']
    return '\n'.join([draft_prompt(k),'', '추천 제목 초안: '+titles(k)['검색형'],
        '분야: '+row['category'], '기획 우선순위: '+str(row['priority'])+'/100 (조회수 예측 아님)',
        '중복 후보: '+(' / '.join(row.get('duplicate',[])) or '입력 표본 내 없음'),
        '확인할 기사 제목 및 원문:']+
        [f"- {a['title']} | {a['date'].isoformat()} | {a['url']}" for a in row.get('articles',[])[:5]])
