"""Bounded editorial discovery, public-title archive and evergreen planning."""
import csv, io, re
from datetime import date
from engine import normalize, clean, safe_url, trend_summary, now
from editorial import is_own_link
from momentum import signals

PLUS_VERSION=27
SECTIONS=('전체','경제','정치','사회','기업·산업','해외','기타')
DISCOVERY_SEEDS=('경제','정치','사회','기업','국제','금융','생활경제','노동','과학기술','미국경제')
FOREIGN=('미국','일본','중국','유럽','러시아','우크라이나','이스라엘','인도','영국','독일','프랑스','대만','연준','해외','뉴욕증시')
POLITICS=('국회','대통령','탄핵','정당','여당','야당','선거','청원','국무회의','총리','국정감사','의원','헌법재판소')
SOCIAL=('경찰','수사','의료진','사망','사건','학교','학생총회','집회','법원','검찰','재판','사고','피해','노동','파업','화재')
BUSINESS=('기업','반도체','인공지능','자동차','배터리','삼성전자','현대자동차','공장','실적','합병','인수','GPU','로봇','출시','수출')
ECONOMY=('경제','금융','금리','환율','물가','등록금','국민연금','보험료','지원금','주식','비트코인','채권','세금','공공기관','부동산','최저임금','연말정산','증시','고용','대출','한국은행','재정','유가')

def discovery_queries(manual,auto=True):
    return list(dict.fromkeys((list(DISCOVERY_SEEDS[:5]) if auto else [])+list(manual)[:10]+(list(DISCOVERY_SEEDS[5:]) if auto else [])))[:15 if auto else 10]

def section(row):
    primary=normalize(row.get('display_topic',row['keyword']))
    source=normalize(row.get('source_title',''))
    def has(terms,s): return any(normalize(t) in s for t in terms)
    # Determine subject before falling back to the representative headline.
    for s in (primary,source):
        if has(FOREIGN,s): return '해외'
        if has(POLITICS,s): return '정치'
        if has(SOCIAL,s): return '사회'
        if has(BUSINESS,s): return '기업·산업'
        if has(ECONOMY,s): return '경제'
        if re.search(r'(?<![A-Za-z0-9])AI(?![A-Za-z0-9])',row.get('keyword','')): return '기업·산업'
    return '기타'

def trend_key(row):
    return re.sub(r'\s+',' ',row.get('display_topic',row['keyword'])).strip()[:80]

def collect_candidate_trends(client, rows, asof=None, limit=10):
    """At most two DataLab calls, no fabricated values or cross-group comparisons."""
    keys=list(dict.fromkeys(trend_key(row) for row in rows if trend_key(row)))[:min(10,limit)]
    results={}; errors=[]; asof=asof or now()
    for i in range(0,len(keys),5):
        group=keys[i:i+5]
        try:
            raw=client.trend(group,15)
            if not isinstance(raw.get('results'),list): raise ValueError('response')
            for row in raw['results']:
                k=row.get('title')
                if k not in group: continue
                summary=trend_summary(row.get('data',[]))
                if summary:
                    age=(asof.date()-date.fromisoformat(summary['date'])).days
                    delta=summary.get('delta')
                    label='지연 또는 기준일 확인 필요' if age<1 or age>3 else '이전 관측 부족' if delta is None else '상승 신호' if delta>=5 else '하락 신호' if delta<=-5 else '큰 변화 없음'
                    results[k]=dict(summary,label=label,batch=i//5+1)
        except (RuntimeError,ValueError,TypeError,KeyError,AttributeError):
            errors.append(f'데이터랩 후보 조회 {i//5+1}그룹 실패: 권한·한도 확인 필요')
    return results,errors

def timing(row, asof):
    if row.get('duplicate'):
        return '후속 검토', '기존 글보다 달라진 공식 발표·수치·일정 확인'
    sig=signals([row],asof,6)
    n=sig[0]['current'] if sig else 0
    p=sig[0]['previous'] if sig else 0
    if n>=2 and row.get('hosts',0)>=2 and n>p:
        return '최신 보도 우선', '최근 6시간 표본 증가 또는 새 등장 · 원문 교차 확인'
    if n>=1:
        return '오늘 검토', '최근 기사 있음 · 부족한 출처 확인'
    return '해설·장기 소재 검토', '최근 6시간 새 표본 없음 · 검색 유입 보장 아님'

def annotate(row,asof,trends=None):
    r=dict(row)
    r['section']=section(row)
    r['timing'],r['timing_reason']=timing(row,asof)
    r['search_trend']=(trends or {}).get(trend_key(row))
    return r

def parse_title_archive(text):
    if len(text)>300000: raise ValueError('제목 파일은 300KB 이내')
    clean_text=text.lstrip('\ufeff').strip()
    if not clean_text: return []
    lines=clean_text.splitlines()
    if lines[0].split(',')[0].strip().lower() in ('title','제목'):
        reader=csv.reader(io.StringIO(clean_text)); next(reader)
        lines=[r[0] for r in reader if r]
    result=[]; seen=set()
    for raw in lines:
        title=raw.strip()
        if not title: continue
        if len(title)>300: raise ValueError('제목은 300자 이내')
        key=normalize(title)
        if key and key not in seen:
            seen.add(key); result.append(title)
        if len(result)>1000: raise ValueError('최대 1,000개 기존 글 제목')
    return result

def merge_public_posts(*groups):
    output=[]; seen=set()
    for group in groups:
        for p in group:
            key=normalize(p.get('title',''))
            if key and key not in seen:
                seen.add(key); output.append(p)
    return output

def search_own_history(client,blog_id,rows,limit=5):
    """Public blog search only; never treat other authors' posts as own."""
    found=[]; errors=[]; used=[]
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,30}',blog_id):
        return [],[],['블로그 ID 형식 확인 필요']
    for row in rows:
        key=trend_key(row)
        if not key or key in used: continue
        if len(used)>=min(limit,5): break
        used.append(key)
        try:
            response=client.search('blog',key,30,'sim')
            if not isinstance(response.get('items'),list): raise ValueError('response')
            for item in response['items']:
                link=safe_url(item.get('link',''))
                title=clean(item.get('title'))
                if title and link and is_own_link(link,blog_id):
                    found.append(dict(title=title,url=link))
        except (RuntimeError,ValueError,TypeError,KeyError,AttributeError):
            errors.append(f'기존 글 추가 검색 실패: {key}')
    return merge_public_posts(found),used,errors

# Editorial questions, not assertions of news or verified historical facts.
SERIES={
 '기업의 비밀':[
 ('ASML','ASML은 왜 반도체 노광장비에서 중요한 기업일까?'),
 ('코스트코','코스트코는 왜 회원제 사업 모델을 선택했을까?'),
 ('ARM','ARM은 반도체를 직접 생산하지 않고 어떻게 사업을 운영할까?'),
 ('다이슨','다이슨은 기술과 디자인을 어떻게 사업으로 연결했을까?')],
 '세계경제의 비밀':[
 ('스위스 제약','스위스는 어떻게 제약 산업을 발전시켰을까?'),
 ('덴마크 해운','덴마크는 해운 산업에서 어떤 역할을 할까?'),
 ('인도 디지털 결제','인도의 디지털 결제는 사회와 경제를 어떻게 변화시켰을까?'),
 ('칠레 구리','칠레의 구리 산업은 국가 경제와 어떤 관계가 있을까?')],
 '세상을 바꾼 발명':[
 ('바코드','바코드는 어떻게 유통과 계산대를 바꿨을까?'),
 ('QR코드','QR코드는 어떤 문제를 해결하기 위해 만들어졌을까?'),
 ('리튬이온 배터리','리튬이온 배터리는 어떻게 이동의 방식을 바꿨을까?'),
 ('ATM','현금자동입출금기는 은행을 어떻게 바꿨을까?')],
 '경제시사백과':[
 ('예금자보호','예금자보호란 무엇이고 어디까지 적용될까?'),
 ('국채 금리','국채 금리와 채권 가격은 왜 반대로 움직일까?'),
 ('기준금리 시장금리','기준금리와 시장금리는 무엇이 다를까?'),
 ('경상수지','경상수지 흑자는 무조건 좋은 것일까?')],
 '만약에 경제학':[
 ('현금 없는 사회','만약 현금을 전혀 사용하지 않는 사회가 된다면?'),
 ('주 4일제','만약 주 4일 근무가 전면 도입된다면?'),
 ('유가 하락','만약 국제 유가가 장기간 크게 하락한다면?'),
 ('자동화 물류','만약 물류가 대부분 자동화된다면?')],
 '경제의 뒷면':[
 ('무료배송','무료배송 비용은 실제로 누가 부담할까?'),
 ('구독 해지','구독 서비스는 왜 해지를 어렵게 만드는 경우가 있을까?'),
 ('포장비','상품 포장 비용은 가격에 어떻게 반영될까?'),
 ('수수료 구조','플랫폼 수수료는 누구의 비용일까?')]
}

def series_ideas(name, old_titles):
    old=[(t,normalize(t)) for t in old_titles]
    result=[]
    for key,title in SERIES.get(name,[]):
        terms=[normalize(t) for t in key.split() if len(normalize(t))>=2]
        normalized=normalize(key)
        matches=[text for text,k in old if normalized in k or (len(terms)>1 and all(t in k for t in terms))]
        result.append(dict(topic=key,title=title,related=matches[:3]))
    return result
