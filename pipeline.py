"""Shared editorial pipeline for quick and detailed modes."""
import re
from collections import defaultdict
from engine import keywords_from, rank, normalize, now, DEFAULT, STOP
from editorial import near_posts
from recommend import recommendations
from momentum import signals
from verification import audit, worksheet, CHECKS


# Specific news topics: contiguous headline phrases with an action and context,
# not an invented event or estimated search volume.
_BROAD=set(DEFAULT)|set('AI ai 인공지능 경제 금융 시장 산업 기업 기술 투자 주식 증시 코인 비트코인 반도체 경제성장 정책 정부 뉴스 이슈 글로벌 국내 해외 사회 정치 국제 주요 핵심 속보 전망 분석'.split())
_EVENT=tuple('투자 인수 합병 상장 상향 하향 증설 감산 공급 계약 출시 공개 발표 인상 인하 동결 조정 인하설 급등 급락 상승 하락 반등 순유출 순유입 매각 매수 매도 인가 승인 규제 제재 수사 기소 판결 탄핵 재심 징계 청원 표결 가결 부결 파업 개편 이전 폐지 신설 시행 지급 신청 지원 확대 축소 연장 종료 통과 수출 금지 도입 확정 논란 반발 집회 총회 시위 실적 적자 흑자 배당 인력 채용 해고 유예 중단 협상 회담 협약 침해 유출 사고 리콜'.split())
_FILLER=set(STOP)|set('왜냐면 때문에 대신 속보 단독 종합 사진 영상 기자 인터뷰 기획 칼럼 사설 한편 포토 무엇인가 관점 주목 주목할 최대 최초 계속 다시 가능 가능성 예상 전망 전망에 분석 결과 영향 이유 변화 확산 관련한 관련된 나선 나서 나서다 위한 위해서 놓고 두고 앞두고 맞아 이어 이른바 더 큰 또 만 이제 첫 올해도 내년까지 오늘도 이달'.split())
_CONTEXT_SKIP=_BROAD|_FILLER|set('급등 급락 상승 하락 반등 증가 감소 회복 변동 강세 약세 호재 악재 결정 검토 추진 계획 발표 관련 최근 신규 본격 기대 우려 가능 전망 가격 시세 주가 업계 분야 수요 공급량 관심'.split())
_TOKEN=re.compile(r'[가-힣A-Za-z0-9]+(?:[-·][가-힣A-Za-z0-9]+)*')
_SEGMENT=re.compile(r'[,，:：;；!?？！…|/\[\](){}「」『』“”‘’"\n]+|\s+[—–-]\s+')

def _event(word):
    return any(word==v or (word.startswith(v) and len(word)>len(v) and word[len(v):] in ('에','은','는','이','가','을','를','도','로','하며','하고','했다','한다','된다','될','한','하는','키로','까지','부터','설','안','법','금','률','액','여부')) for v in _EVENT)

def _specific_phrase(words):
    if not 2<=len(words)<=4 or any(w in _FILLER for w in words):
        return False
    if not _event(words[-1]):
        return False
    # A concrete company/person/institution, product, policy detail or qualifier
    # must precede the action. Generic "AI 상승" and "경제 발표" are excluded.
    return any(w not in _CONTEXT_SKIP and not _event(w) and len(w)>=2 and not w.isdigit() for w in words[:-1])

def specific_topics(items, posts, own, asof):
    grouped=defaultdict(dict)
    labels={}
    for a in items:
        aid=a.get('url') or normalize(a.get('title',''))
        if not aid: continue
        for segment in _SEGMENT.split(a.get('title','')):
            tokens=_TOKEN.findall(segment)
            for end in range(1,len(tokens)):
                if not _event(tokens[end]): continue
                for n in range(2,min(4,end+1)+1):
                    words=tokens[end-n+1:end+1]
                    if not _specific_phrase(words): continue
                    phrase=' '.join(words)
                    if len(phrase)>60: continue
                    key=normalize(phrase)
                    grouped[key][aid]=a
                    labels.setdefault(key,phrase)
    # Multi-domain and recent evidence first. Limit expensive title comparisons.
    def evidence_order(key):
        articles=list(grouped[key].values())
        return (-len({a.get('host') for a in articles if a.get('host')}),
                -sum((asof-a['date']).total_seconds()<=21600 for a in articles),
                -len(articles),-len(labels[key].split()),key)
    keys=sorted(grouped,key=evidence_order)[:100]
    rows=[]
    old_titles=list(posts)+[p['title'] for p in own]
    for key in keys:
        keyword=labels[key]; evidence=list(grouped[key].values())
        row=rank(evidence,[keyword],old_titles,asof)[0]
        if not row['total']: continue
        row['specific']=True
        row['specificity']=len(keyword.split())
        if row['total']==1:
            row['score']=min(row['score'],55)
            row['evidence_label']='단일 기사 · 추가 출처 확인 필요'
        elif row['hosts']<2:
            row['score']=min(row['score'],75)
            row['evidence_label']='동일 출처 내 복수 기사 · 교차 확인 필요'
        else:
            row['evidence_label']='복수 도메인 기사 · 독립 취재 여부 확인 필요'
        rows.append(row)
    return rows


def candidates_for(items, queries, posts, own, asof=None, specific=False):
    asof=asof or now()
    fresh=[a for a in items if a.get('date') and 0 <= (asof-a['date']).total_seconds() <= 48*3600]
    if specific:
        rows=specific_topics(fresh,posts,own,asof)
    else:
        keys=keywords_from(fresh,queries,30)
        rows=rank(fresh,keys,list(posts)+[p['title'] for p in own],asof)
    for row in rows:
        near=near_posts(row['keyword'],own)
        row['related']=near
        if near and not row['duplicate']: row['score']=max(0,row['score']-35)
        row['duplicate']=list(dict.fromkeys(row['duplicate']+[p['title'] for p in near]))
    return sorted(rows,key=lambda r:(-r['score'],-r['recent'],-r['total'],r['keyword']))

def article_ids(row):
    return {a.get('url') or normalize(a.get('title','')) for a in row.get('articles',[])}

def top_picks(rows, traffic=(), asof=None, limit=5):
    """Filter redundant recommendations sharing most of their article evidence."""
    ranked=recommendations(rows,traffic,True)
    if any(r.get('specific') for r in ranked):
        ranked.sort(key=lambda r:(-r['priority'],-r['base_score'],-r.get('specificity',0),-r['recent'],r['keyword']))
    picked=[]
    for row in ranked:
        ids=article_ids(row)
        if not ids: continue
        key=normalize(row['keyword'])
        redundant=False
        for prior in picked:
            old=article_ids(prior); other=normalize(prior['keyword'])
            overlap=len(ids & old)/len(ids | old) if ids | old else 0
            if overlap>=.7 or ((key in other or other in key) and overlap>=.4):
                redundant=True; break
        if redundant: continue
        sig=signals([row],asof,6)
        picked.append(dict(row,momentum=sig[0] if sig else None))
        if len(picked)>=limit: break
    return picked

def work_packet(row, asof, facts='', chapters=10, demo=False, blog_id='jhw93_'):
    review=[] if demo else audit(row.get('articles',[]),asof)
    related=[] if demo else row.get('related',[])
    body=worksheet(row['keyword'],facts,review,{x:False for x in CHECKS},chapters,related,blog_id)
    prefix=['# 마켓 인사이트 통합 기획 패킷','',f'수집 기준: {asof.isoformat()}',
            '데이터: 가상 예제 (실제 뉴스 아님)' if demo else '데이터: 수집 표본 (원문 내용 미검증)',
            f"기획 우선순위: {row['priority']}/100 (조회수 예측 아님)",
            f"최근 48시간 표본: {row['total']}건", '']
    if row.get('momentum'):
        s=row['momentum']; prefix.append(f"뉴스 증가 신호: {s['label']} / 최근 6시간 {s['current']}건, 직전 {s['previous']}건")
    prefix+=['','아래는 발행본이 아닌 검증·작성 요청용 작업지입니다.','']
    return '\n'.join(prefix)+body
