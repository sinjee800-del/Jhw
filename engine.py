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
    return f'마켓 인사이트 블로그 글 작성: {k}\n최신 기사 발행일과 실제 사건일, 공식 발표·법령·기업 공시 원문을 교차 확인하고 사실과 의혹·전망을 구분해. 기존 글과 중복 여부를 확인해. 검색형 제목, 짧은 해요체, 주제에 맞는 4~10개 챕터, 비교표, 생활 영향, Q&A, 공식 출처 링크와 기준일, 해시태그를 포함해. 챕터별 이미지와 대표이미지 문구를 제안하고, 내부 링크는 확인된 내 블로그 글만 사용해. 확인되지 않은 수치나 검색량은 만들지 마.'
def demo():
    from email.utils import format_datetime
    t=now(); data=[]
    for i,(title,host,h) in enumerate([('국민연금 보험료 예시: 직장인 부담 변화','example.com',1),('국민연금 보험료 예시: 연도별 비교','example.org',2),('국민연금 보험료 예시: 지원제도','example.net',3),('반도체 투자 예시: HBM 공급 전망','example.com',2),('반도체 투자 예시: 기업 실적','example.org',8),('환율 예시: 달러와 엔화','example.net',5),('환율 예시: 수입물가','example.org',20)]):
        data.append({'title':title,'link':f'https://{host}/demo/{i}','pubDate':format_datetime(t-timedelta(hours=h))})
    return news_items(data)
