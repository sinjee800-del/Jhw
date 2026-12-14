"""Keyword discovery helpers. All scoring is editorial, not Naver search rank."""
import re, html, json, urllib.request, urllib.parse, urllib.error
from collections import Counter
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from statistics import mean
KST=timezone(timedelta(hours=9))
BASE='https://naverapihub.apigw.ntruss.com'
DEFAULT=['경제','금리','환율','국민연금','반도체','인공지능','비트코인','물가','고용','소비','직장인','정부 지원금']
STOP=set('오늘 내일 이번 다음 관련 발표 분석 전망 이유 총정리 공개 뉴스 단독 속보 국내 해외 세계 올해 내년 지난해 지난 최근 정부 기업 시장 우리 한국 미국 일본 중국 서울 상승 하락 증가 감소 이후 대한 위해 있다 없다 하는 한다 했다 되는 통해 기준 주요 상황 예정 지금 얼마나 어떻게 무엇 왜'.split())
def clean(s): return html.unescape(re.sub(r'<[^>]*>','',str(s or ''))).strip()
def normalize(s): return re.sub(r'[^가-힣a-z0-9]','',s.lower())
def lines(s): return list(dict.fromkeys(x.strip() for x in s.splitlines() if x.strip()))
def now(): return datetime.now(KST)
def safe_url(s):
    p=urllib.parse.urlsplit(s or '')
    return s if p.scheme in ('http','https') and p.netloc and not p.username and not p.password else ''
def date_of(s):
    try:
        d=parsedate_to_datetime(s)
        return d.astimezone(KST) if d.tzinfo else d.replace(tzinfo=KST)
    except (ValueError,TypeError,OverflowError): return None
class Hub:
    def __init__(self,key,secret): self.key=key; self.secret=secret
    def request(self,path,params=None,body=None):
        url=BASE+path+('?' + urllib.parse.urlencode(params) if params else '')
        headers={'X-NCP-APIGW-API-KEY-ID':self.key,'X-NCP-APIGW-API-KEY':self.secret,'Content-Type':'application/json','Accept':'application/json'}
        data=json.dumps(body,ensure_ascii=False).encode() if body is not None else None
        req=urllib.request.Request(url,data=data,headers=headers)
        try:
            with urllib.request.urlopen(req,timeout=12) as r: return json.load(r)
        except urllib.error.HTTPError as e:
            raise RuntimeError(f'API HTTP {e.code}: 인증, 상품 신청 및 호출 한도를 확인하세요.') from None
        except (urllib.error.URLError,TimeoutError,ValueError) as e:
            raise RuntimeError('API 연결 또는 응답 오류. 잠시 후 다시 시도하세요.') from None
    def search(self,kind,query,n=30,sort='date'):
        if kind not in ('news','blog'): raise ValueError('Unsupported search')
        return self.request('/search/v1/'+kind,{'query':query,'display':min(100,max(1,n)),'start':1,'sort':sort,'format':'json'})
    def trend(self,keywords,days=15,device=''):
        if not 1<=len(keywords)<=5: raise ValueError('한 번에 1~5개 키워드')
        end=now().date()-timedelta(days=1)
        body={'startDate':str(end-timedelta(days=days-1)),'endDate':str(end),'timeUnit':'date','keywordGroups':[{'groupName':k,'keywords':[k]} for k in keywords]}
        if device: body['device']=device
        return self.request('/search-trend/v1/search',body=body)
def news_items(raw):
    out=[]; seen=set()
    for x in raw:
        title=clean(x.get('title')); url=safe_url(x.get('originallink')) or safe_url(x.get('link'))
        n=normalize(title); d=date_of(x.get('pubDate'))
        key=url.split('#')[0] if url else n
        if not n or key in seen or n in seen: continue
        seen.update((key,n)); out.append({'title':title,'url':url,'date':d,'host':urllib.parse.urlsplit(url).hostname or ''})
    return out
def keywords_from(items,seeds,limit=18):
    counts=Counter()
    for item in items:
        tokens=re.findall(r'[가-힣A-Za-z][가-힣A-Za-z0-9]{1,}',item['title'])
        good=[t for t in tokens if t not in STOP and len(t)<=20]
        phrases=set(good)
        phrases.update(a+' '+b for a,b in zip(tokens,tokens[1:]) if a not in STOP and b not in STOP and len(a)+len(b)<=25)
        counts.update(phrases)
    candidates=list(dict.fromkeys(seeds+[k for k,n in counts.most_common(60) if n>=2]))
    return candidates[:limit]
ALIASES={
    '금리':['interest rate','interest rates','policy rate','bank rate','federal funds','monetary policy','monetary policy meeting','policy interest rate','cash rate','monetary policy decision'],
    '환율':['exchange rate','exchange rates','foreign exchange','currency','japanese yen','sterling','canadian dollar','australian dollar'],
    '경제':['economic growth','gross domestic product','economic outlook','gdp'],
    '물가':['consumer price','inflation','producer price','cpi','ppi'],
    '고용':['employment','payroll','unemployment','job openings'],
    '소비':['personal consumption','consumer spending','retail sales','retail trade'],
    '반도체':['semiconductor','chip'],
    '인공지능':['artificial intelligence'],
    '비트코인':['bitcoin'],
}
def matches(k,title):
    t=normalize(title); key=normalize(k)
    return bool(key) and (key in t or any(re.search(r'(?<![a-z])'+re.escape(a)+r'(?![a-z])',title.lower()) for a in ALIASES.get(k,[])))
def published_match(k,posts):
    key=normalize(k)
    return [p for p in posts if len(key)>=2 and (key in normalize(p) or (len(normalize(p))>=3 and normalize(p) in key))]
def rank(items,keywords,posts,asof=None):
    asof=asof or now(); results=[]
    for k in keywords:
        matched=[a for a in items if matches(k,a['title']) and a['date'] and 0 <= (asof-a['date']).total_seconds() <= 48*3600]
        recent=[a for a in matched if (asof-a['date']).total_seconds()<=6*3600]
        older=[a for a in matched if 6*3600<(asof-a['date']).total_seconds()<=24*3600]
        hosts=len({a['host'] for a in matched if a['host']})
        duplicate=published_match(k,posts)
        if not matched: score=0
        else:
            score=min(40,len(recent)*8)+min(20,len(matched)*3)+min(20,hosts*5)+(20 if recent and len(recent)*3>len(older) else 0)
            if duplicate: score=max(0,score-35)
        results.append(dict(keyword=k,score=score,recent=len(recent),older=len(older),total=len(matched),hosts=hosts,duplicate=duplicate,articles=sorted(matched,key=lambda a:a['date'],reverse=True)))
    return sorted(results,key=lambda x:(x['score'],x['recent'],x['total']),reverse=True)
def trend_summary(points):
    p=sorted(points,key=lambda v:v['period'])
    if not p: return None
    last=float(p[-1]['ratio']); prev=[float(x['ratio']) for x in p[-8:-1]]
    return {'latest':last,'date':p[-1]['period'],'delta':last-mean(prev) if prev else None}
def draft_prompt(k):
    return f'마켓 인사이트 블로그 글 작성: {k}\n최신 기사 발행일과 실제 사건일, 공식 발표·법령·기업 공시 원문을 교차 확인하고 사실과 의혹·전망을 구분해. 기존 글과 중복 여부를 확인해. 검색형 제목, 짧은 해요체, 주제에 맞는 4~10개 챕터, 세로형 비교 정리, 생활 영향, Q&A, 공식 출처 링크와 기준일, 해시태그를 포함해. 네이버 모바일에 바로 복사·붙여넣기 가능한 완성 원고를 제공한다. 본문은 가로형/Markdown 표 대신 세로형 항목(📌 구분, ▪ 항목), 짧은 문단, ━━━━━━━━━━━━━━ 구분선, CHAPTER 01부터 순서대로 붙인 질문형 제목으로 정리한다. 비교표·그래프는 별도 이미지로 제작하고 본문에도 핵심 수치와 기준일을 텍스트로 남긴다. 출처 원문 링크와 해시태그는 하단에 복사하기 쉽게 배치한다. MARKET INSIGHT 네이비·골드·화이트 브랜드를 유지하되 주제별 독창적인 구도와 정보 시각화를 설계한다. 경제·금융은 경제 매거진과 그래프, 사회 사건은 절제된 탐사보도 편집 디자인, 기업·산업은 기술·공급망 도식, 정책·세금은 생활형 안내 카드, 인물은 스토리텔링, 국제경제는 지도·비교 도식을 활용한다. 동일한 배경에 제목만 바꾸거나 상투적인 장식을 반복하지 않는다. 대표이미지는 모바일에서 읽히는 짧은 핵심 문구와 사실에 근거한 호기심을 유발하되 과장하지 않는다. 각 챕터는 독립 이미지 1장씩, CHAPTER 01 형식의 두 자리 번호와 실제 한글 소제목 및 MARKET INSIGHT 로고를 명확하게 표시한다. 챕터별 핵심 수치·비교·흐름·Q&A 등 서로 다른 시각적 정보에 집중하고 콜라주로 합치지 않는다. 이미지의 날짜·숫자·단위·출처·연락처는 직접 확인한 것만 넣고 가짜 증거물·수사기록·공식 문서·현장 사진을 만들지 않는다. 실제 인물이나 사건의 설명용 생성 이미지는 실제 사진과 혼동되지 않게 표시한다. 수사 중인 사건은 혐의와 유죄를 구분하고 피해자 존중 및 개인정보 보호를 우선한다. 타 블로그의 이미지·워터마크·본문은 무단 복제하지 않는다. 실제 결과의 한글 오탈자·숫자·날짜·출처·챕터 번호·누락을 확인하고 오류가 있으면 해당 장만 수정한다. 이미지 생성이 지원되지 않으면 기획만 제공하고 실제 생성·검수 완료라고 하지 않는다. 챕터별 이미지와 대표이미지 문구를 제안하고, 내부 링크는 확인된 내 블로그 글만 사용해. 확인되지 않은 수치나 검색량은 만들지 마.'
def demo():
    from email.utils import format_datetime
    t=now(); data=[]
    for i,(title,host,h) in enumerate([('국민연금 보험료 예시: 직장인 부담 변화','example.com',1),('국민연금 보험료 예시: 연도별 비교','example.org',2),('국민연금 보험료 예시: 지원제도','example.net',3),('반도체 투자 예시: HBM 공급 전망','example.com',2),('반도체 투자 예시: 기업 실적','example.org',8),('환율 예시: 달러와 엔화','example.net',5),('환율 예시: 수입물가','example.org',20)]):
        data.append({'title':title,'link':f'https://{host}/demo/{i}','pubDate':format_datetime(t-timedelta(hours=h))})
    return news_items(data)
