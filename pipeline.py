"""Shared editorial pipeline for quick and detailed modes."""
import re
from collections import defaultdict
from engine import keywords_from, rank, normalize, now, DEFAULT, STOP, published_match
from editorial import near_posts
from recommend import recommendations
from momentum import signals
from verification import audit, worksheet, CHECKS

PIPELINE_VERSION = 27


# Specific news topics: contiguous headline phrases with an action and context,
# not an invented event or estimated search volume.
_BROAD=set(DEFAULT)|set('AI ai 인공지능 경제 금융 시장 산업 기업 기술 투자 주식 증시 코인 비트코인 반도체 경제성장 정책 정부 뉴스 이슈 글로벌 국내 해외 사회 정치 국제 주요 핵심 속보 전망 분석'.split())
_EVENT=tuple('투자 인수 합병 상장 상향 하향 증설 감산 공급 계약 출시 공개 발표 인상 인하 동결 조정 인하설 급등 급락 상승 하락 반등 순유출 순유입 매각 매수 매도 인가 승인 규제 제재 수사 기소 판결 탄핵 재심 징계 청원 표결 가결 부결 파업 개편 이전 폐지 신설 시행 지급 신청 지원 확대 축소 연장 종료 통과 수출 금지 도입 확정 논란 반발 집회 총회 시위 실적 적자 흑자 배당 인력 채용 해고 유예 중단 협상 회담 협약 침해 유출 사고 리콜'.split())
_FILLER=set(STOP)|set('왜냐면 때문에 대신 속보 단독 종합 사진 영상 기자 인터뷰 기획 칼럼 사설 한편 포토 무엇인가 관점 주목 주목할 최대 최초 계속 다시 가능 가능성 예상 전망 전망에 분석 결과 영향 이유 변화 확산 관련한 관련된 나선 나서 나서다 위한 위해서 놓고 두고 앞두고 맞아 이어 이른바 더 큰 또 만 이제 첫 올해도 내년까지 오늘도 이달'.split())
_CONTEXT_SKIP=_BROAD|_FILLER|set('급등 급락 상승 하락 반등 증가 감소 회복 변동 강세 약세 호재 악재 결정 검토 추진 계획 발표 관련 최근 신규 본격 기대 우려 가능 전망 가격 시세 주가 업계 분야 수요 공급량 관심'.split())
_TOKEN=re.compile(r'[가-힣A-Za-z0-9]+(?:[-·][가-힣A-Za-z0-9]+)*')
_SEGMENT=re.compile(r'[,，:：;；!?？！…|/\[\](){}「」『』“”‘’"\n]+|\s+[—–-]\s+')

def _event_base(word):
    for v in sorted(_EVENT,key=len,reverse=True):
        if word==v or (word.startswith(v) and word[len(v):] in ('에','은','는','이','가','을','를','도','로','하며','하고','했다','한다','된다','될','한','하는','키로','까지','부터')):
            return v
    return None

def _event(word):
    return _event_base(word) is not None

def _specific_phrase(words):
    if not 2<=len(words)<=6 or any(w in _FILLER for w in words):
        return False
    if not _event(words[-1]) or re.match(r'^\d',words[0]):
        return False
    # Exclude dangling verbs/adjectives at the start of a clipped label.
    if words[0].endswith(('하는','되는','굴리는','나서는','나선','앞둔','앞두고')):
        return False
    return any(w not in _CONTEXT_SKIP and not _event(w) and len(w)>=2 and not re.match(r'^\d',w) for w in words[:-1])

def _word_key(w):
    return normalize(_event_base(w) or w)

def _topic_words(keyword):
    return {_word_key(w) for w in _TOKEN.findall(keyword) if _word_key(w)}

def _headline_words(title):
    tokens=_TOKEN.findall(title)
    available={_word_key(w) for w in tokens}
    for w in tokens:
        # Handle common Korean postpositions without stripping ambiguous nouns.
        for suffix in ('에서는','에서','으로','에게','까지','부터','와','과','은','는','이','가','을','를','의','도'):
            if w.endswith(suffix) and len(w)>len(suffix)+1:
                available.add(_word_key(w[:-len(suffix)]))
    return available

def _headline_matches(keyword,title):
    """All topic terms including numeric tokens must occur; order may differ."""
    required=_topic_words(keyword)
    return bool(required) and required.issubset(_headline_words(title))

def _score_specific(keyword,evidence,old_titles,asof):
    matched=sorted(evidence,key=lambda a:a['date'],reverse=True)
    recent=sum((asof-a['date']).total_seconds()<=21600 for a in matched)
    older=sum(21600<(asof-a['date']).total_seconds()<=86400 for a in matched)
    hosts=len({a.get('host') for a in matched if a.get('host')})
    duplicate=published_match(keyword,old_titles)
    score=min(40,recent*8)+min(20,len(matched)*3)+min(20,hosts*5)+(20 if recent and recent*3>older else 0)
    if duplicate: score=max(0,score-35)
    return dict(keyword=keyword,score=score,recent=recent,older=older,total=len(matched),hosts=hosts,duplicate=duplicate,articles=matched)

def specific_topics(items, posts, own, asof):
    grouped=defaultdict(dict)
    labels={}
    for a in items:
        aid=a.get('url') or normalize(a.get('title',''))
        if not aid: continue
        for segment in _SEGMENT.split(a.get('title','')):
            tokens=_TOKEN.findall(segment)
            for end in range(1,len(tokens)):
                action=_event_base(tokens[end])
                if not action: continue
                for n in range(2,min(6,end+1)+1):
                    words=tokens[end-n+1:end]+[action]
                    if not _specific_phrase(words): continue
                    phrase=' '.join(words)
                    if len(phrase)>75: continue
                    key=normalize(phrase)
                    grouped[key][aid]=a
                    labels.setdefault(key,phrase)
    # Prioritize supported phrases, keeping enough single-article candidates
    # for a bounded follow-up search. No invented entity names.
    def evidence_order(key):
        articles=list(grouped[key].values())
        return (-len({a.get('host') for a in articles if a.get('host')}),
                -sum((asof-a['date']).total_seconds()<=21600 for a in articles),
                -len(articles),-len(labels[key].split()),
                -max(a['date'].timestamp() for a in articles),key)
    keys=sorted(grouped,key=evidence_order)[:150]
    rows=[]
    old_titles=list(posts)+[p['title'] for p in own]
    indexed=[(a.get('url') or normalize(a.get('title','')),a,_headline_words(a.get('title',''))) for a in items]
    for key in keys:
        keyword=labels[key]; evidence=dict(grouped[key])
        # Related headlines may use a different word order. Keep numbers
        # exact; coverage of a general topic does not corroborate a specific count.
        required=_topic_words(keyword)
        for aid,a,available in indexed:
            if aid and aid not in evidence and required and required.issubset(available):
                evidence[aid]=a
        row=_score_specific(keyword,list(evidence.values()),old_titles,asof)
        row['specific']=True
        row['specificity']=len(keyword.split())
        row['source_title']=next(iter(grouped[key].values()))['title']
        if row['total']==1:
            row['score']=min(row['score'],55)
            row['evidence_label']='단일 기사 · 추가 출처 확인 필요'
        elif row['hosts']<2:
            row['score']=min(row['score'],75)
            row['evidence_label']='동일 출처 내 복수 기사 · 교차 확인 필요'
        else:
            row['evidence_label']='복수 도메인 유사 제목 · 사실과 독립 취재 여부 확인 필요'
        rows.append(row)
    return rows

def followup_queries(rows,asof=None,limit=5):
    queries=[]
    for row in top_picks(rows,asof=asof,limit=limit):
        if row['hosts']>=2: continue
        # Drop numerical filters for lookup only. The evidence match retains
        # original numbers and never treats a different count as confirmation.
        query=' '.join(w for w in _TOKEN.findall(row['keyword']) if not re.match(r'^\d',w))
        if len(query.split())>=2 and query not in queries: queries.append(query)
    return queries[:limit]

def followup_matches(title,queries):
    return any(_headline_matches(q,title) for q in queries)

# Narrow actor + event families. These identify related coverage, not identical
# facts, and intentionally do not match generic "relocation" across actors.
_EVENT_FAMILIES=(
    ('공공기관 이전',('공공기관',),('이전',)),
    ('한국은행 이전',('한국은행','한은'),('이전',)),
    ('대학 등록금',('대학','대학가','사립대','국립대'),('등록금',)),
    ('조희대 탄핵',('조희대',),('탄핵',)),
    ('이재명 탄핵',('이재명',),('탄핵',)),
)

def event_families(title):
    key=normalize(title)
    return {name for name,actors,events in _EVENT_FAMILIES
            if any((bool(re.search(r'(?<![가-힣])한은(?:[은는이가의도에]|(?=[^가-힣]|$))',title)) if a=='한은' else normalize(a) in key) for a in actors)
            and all(normalize(e) in key for e in events)}

def shared_families(row):
    evidence=[event_families(a['title']) for a in row.get('articles',[])]
    return set.intersection(*evidence) if evidence else set()

_GENERIC_SUBJECT=set('정부 당국 관계자 경찰 검찰 법원 의료진 의료계 의료기관 의사 병원 환자 업체 기업 회사 기관 관계기관 단체 시민 주민 지역 지방 사건 사고 사망 의혹 수사 조사 내사 재판 지원 확대 축소 추가 추진 발표 이전 반발 논란 개편 개선 합의 결정'.split())

def vague_topic(keyword):
    words=_TOKEN.findall(keyword)
    return bool(words) and all(w in _GENERIC_SUBJECT or w in _CONTEXT_SKIP or _event(w) or w.isdigit() for w in words)

def common_context(row):
    """Exact shared headline terms only; no guessing a person or event."""
    if not row.get('articles'): return []
    shared=set.intersection(*[_headline_words(a['title']) for a in row['articles']])
    required=_topic_words(row['keyword'])
    result=[]
    for word in _TOKEN.findall(row.get('source_title') or row['articles'][0]['title']):
        key=_word_key(word)
        if key not in shared or key in required or key in {'종합','속보','단독','관련','추가','기자','의혹'}: continue
        if len(word)<2 or re.match(r'^\d',word) or word in _GENERIC_SUBJECT or word in _CONTEXT_SKIP or _event(word): continue
        if word not in result: result.append(word)
    return result[:3]

def topic_display(row, families):
    """Restore an unambiguous missing actor from the actual evidence."""
    keyword=row['keyword']
    if len(families)!=1:
        if vague_topic(keyword):
            context=common_context(row)
            if context: return ' '.join(context)+' 관련 · '+keyword
        return keyword
    family=next(iter(families))
    if family=='한국은행 이전' and '이전' in keyword and not any(a in keyword for a in ('한국은행','한은')):
        return '한국은행 '+keyword
    if family=='공공기관 이전' and '이전' in keyword:
        if '공공기관' not in keyword:
            keyword='공공기관 '+keyword
        if '2차' not in keyword and all('2차' in normalize(a['title']) for a in row['articles']):
            keyword='2차 '+keyword
    return keyword

def followup_picks(rows, asof=None, limit=5):
    # Related coverage is separate from new-topic priority. Never imply new facts.
    candidates=recommendations([r for r in rows if r.get('duplicate')],(),False)
    candidates.sort(key=lambda r:(-r['priority'],-r.get('hosts',0),-r['total'],-r.get('specificity',0),r['keyword']))
    picked=[]
    for row in candidates:
        ids=article_ids(row)
        families=set(row.get('event_families',[]))
        if any((families & set(old.get('event_families',[]))) or
               (ids and len(ids & article_ids(old))/len(ids | article_ids(old))>=.5)
               for old in picked):
            continue
        picked.append(dict(row,momentum=None))
        if len(picked)>=limit: break
    return picked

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
        families=shared_families(row) if specific else set()
        row['event_families']=sorted(families)
        # An underspecified relocation phrase shared by unrelated actors
        # is not a useful standalone recommendation.
        partial_families=set().union(*(event_families(a['title']) for a in row['articles'])) if specific else set()
        row['ambiguous_actor']=bool(not families and partial_families and '이전' in row['keyword']
             and all(w in {'지방','지역','이전','반발','확정','논란','추진','계획','발표','검토','본격화'} for w in row['keyword'].split()))
        row['display_topic']=topic_display(row,families)
        if specific and vague_topic(row['keyword']) and row['display_topic']==row['keyword']:
            row['ambiguous_actor']=True
        family_titles=[title for title in posts if families & event_families(title)]
        family_posts=[p for p in own if families & event_families(p['title'])]
        related={p['title']:p for p in near+family_posts}
        row['related']=list(related.values())[:5]
        matches=list(dict.fromkeys(row['duplicate']+list(related)+family_titles))
        if matches and not row['duplicate']: row['score']=max(0,row['score']-35)
        row['duplicate']=matches
        row['followup_review']=bool(matches)
    return sorted(rows,key=lambda r:(-r['score'],-r['recent'],-r['total'],r['keyword']))

def article_ids(row):
    return {a.get('url') or normalize(a.get('title','')) for a in row.get('articles',[])}

def top_picks(rows, traffic=(), asof=None, limit=5, post_views=()):
    """Filter redundant recommendations sharing most of their article evidence."""
    ranked=recommendations([r for r in rows if not r.get('ambiguous_actor')],traffic,True,post_views)
    if any(r.get('specific') for r in ranked):
        ranked.sort(key=lambda r:(-r['priority'],-r['base_score'],-r['hosts'],-r.get('specificity',0),-max(a['date'].timestamp() for a in r['articles']),r['keyword']))
    picked=[]
    for row in ranked:
        ids=article_ids(row)
        if not ids: continue
        key=normalize(row['keyword'])
        redundant=False
        for prior in picked:
            old=article_ids(prior); other=normalize(prior['keyword'])
            overlap=len(ids & old)/len(ids | old) if ids | old else 0
            if (set(row.get('event_families',[])) & set(prior.get('event_families',[])) and overlap>=.2) or overlap>=.7 or ((key in other or other in key) and overlap>=.4) or (row.get('specific') and _topic_words(row['keyword']).issubset(_topic_words(prior['keyword'])) and overlap>=.4):
                redundant=True; break
        if redundant: continue
        sig=signals([row],asof,6) if not row.get('specific') or row['total']>=2 else []
        picked.append(dict(row,momentum=sig[0] if sig else None))
        if len(picked)>=limit: break
    return picked

def work_packet(row, asof, facts='', chapters=10, demo=False, blog_id='jhw93_'):
    review=[] if demo else audit(row.get('articles',[]),asof)
    related=[] if demo else row.get('related',[])
    body=worksheet(row.get('display_topic',row['keyword']),facts,review,{x:False for x in CHECKS},chapters,related,blog_id)
    prefix=['# 마켓 인사이트 통합 기획 패킷','',f'수집 기준: {asof.isoformat()}',
            '데이터: 가상 예제 (실제 뉴스 아님)' if demo else '데이터: 수집 표본 (원문 내용 미검증)',
            f"기획 우선순위: {row['priority']}/100 (조회수 예측 아님)",
            f"최근 48시간 표본: {row['total']}건", '']
    if row.get('post_matches') or row.get('traffic_matches'):
        prefix+=['개인 블로그 입력 성과와 주제 유사도에 따른 편집 참고 (조회수 예측 아님).']
        prefix.extend(f'관련 인기 글: {title} | 입력 조회수 {n}회 | {reason}' for title,n,reason in row.get('post_matches',[]))
        prefix.extend(f'관련 유입 검색어: {k} | 입력 유입 {n}회' for k,n in row.get('traffic_matches',[]))
    if row.get('followup_review'):
        prefix+=['기존 주제 후속 검토 — 새 사실이 확인된 경우에만 후속 글 작성.',
                 '비교할 기존 글: '+ ' / '.join(row['duplicate']),
                 '기존 글과 달라진 발표·수치·결정·일정을 원문에서 확인할 것.']
    if row.get('timing'):
        prefix.append('편집 검토 시점: '+row['timing']+' / '+row.get('timing_reason',''))
    trend=row.get('search_trend')
    if trend:
        prefix.append(f"검색 추이 참고: 데이터랩 {trend['date']} 상대 지수 {trend['latest']:.1f}, {trend.get('label','')} (실제 검색 횟수 또는 조회수 예측 아님)")
    if row.get('momentum'):
        s=row['momentum']; prefix.append(f"뉴스 증가 신호: {s['label']} / 최근 6시간 {s['current']}건, 직전 {s['previous']}건")
    prefix+=['','아래는 발행본이 아닌 검증·작성 요청용 작업지입니다.','']
    return '\n'.join(prefix)+body
