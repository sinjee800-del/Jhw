"""Manual blog performance snapshots and transparent editorial relevance."""
import csv, io, re
from math import log1p
from engine import normalize
from blog_stats import number

# High-information anchors, not a statement about a reader's demographics.
ANCHORS=('한국은행','공공기관','국민연금','등록금','학자금','반도체','인공지능','비트코인','환율',
         '금리','최저임금','부동산','연말정산','건강보험','삼성전자','현대자동차','조희대',
         '탄핵','학생총회','수출','관세','배터리','로봇','배달의민족','연금개혁','재건축')
STOP=set('경제 시사 뉴스 오늘 내일 올해 내년 최신 이슈 이유 총정리 분석 전망 발표 확정 검토 논란 반발 핵심 영향 관련 정리 주제 정책 정부 기업 한국 국제 시작 증가 감소 상승 하락 인상 인하 도입 지원 이전 지급 왜 무엇 어떻게'.split())

def parse_snapshot(text, kind):
    """CSV header or one title/keyword | count per line. One window, no summing duplicates."""
    if kind not in ('post','keyword'): raise ValueError('지원하지 않는 데이터 종류')
    if len(text)>200000: raise ValueError('입력 크기 제한 초과')
    lines=[x.strip() for x in text.lstrip('\ufeff').splitlines() if x.strip()]
    if not lines: return []
    expected=('title','views') if kind=='post' else ('keyword','keyword_visits')
    delimiter='\t' if '\t' in lines[0] else '|' if '|' in lines[0] else ','
    cells=list(csv.reader(io.StringIO('\n'.join(lines)),delimiter=delimiter))
    if tuple(v.strip() for v in cells[0])==expected: cells=cells[1:]
    if len(cells)>500: raise ValueError('최대 500개 항목')
    seen=set(); rows=[]
    for i,row in enumerate(cells,1):
        if len(row)!=2: raise ValueError(f'{i}번째 항목: 제목 또는 검색어 | 숫자 형식으로 입력하세요.')
        label=row[0].strip(); key=normalize(label)
        if not key or len(label)>300: raise ValueError(f'{i}번째 항목: 제목 또는 검색어 확인')
        if key in seen: raise ValueError(f'{i}번째 항목: 동일 항목 중복 입력 (같은 기간 수치만 한 번 입력)')
        rows.append((label,number(row[1]))); seen.add(key)
    return sorted(rows,key=lambda x:-x[1])

def _tokens(s):
    return {normalize(w) for w in re.findall(r'[가-힣A-Za-z0-9]+',s) if len(w)>=2 and not w.isdigit() and w not in STOP}

def related_topic(candidate, title):
    c=normalize(candidate); t=normalize(title)
    if len(c)<3 or len(t)<3: return ''
    meaningful=_tokens(candidate)
    if not meaningful: return ''
    # Prevent a category word alone from becoming a direct match.
    if len(c)>=5 and c in t: return '주제 일치'
    if len(t)>=5 and t in c: return '주제 일치'
    anchors=[a for a in ANCHORS if normalize(a) in c and normalize(a) in t]
    if anchors: return '공통 핵심어: '+', '.join(anchors[:3])
    common=meaningful & _tokens(title)
    if len(common)>=2: return '공통 단어: '+', '.join(sorted(common)[:3])
    return ''

def post_affinity(row, posts):
    positive=[(title,n) for title,n in posts if n>0]
    if not positive: return 0,[]
    topic=row.get('display_topic',row['keyword'])
    hits=[]
    for title,n in positive:
        reason=related_topic(topic,title)
        if reason: hits.append((title,n,reason))
    if not hits: return 0,[]
    peak=max(n for _,n in positive)
    bonus=round(20*log1p(max(n for _,n,_ in hits))/log1p(peak))
    return min(20,bonus),sorted(hits,key=lambda x:-x[1])[:3]
