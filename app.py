import os, json, importlib, inspect
from html import escape
from datetime import timedelta
import recommend
import pipeline
# Streamlit may keep imported modules across updates. Reload dependencies
# before the pipeline so its imported functions agree with the UI version.
if getattr(recommend,'RECOMMEND_VERSION',0)!=27 or getattr(pipeline,'PIPELINE_VERSION',0)!=27:
    importlib.invalidate_caches()
    importlib.reload(recommend)
    importlib.reload(pipeline)
from pipeline import candidates_for, top_picks, work_packet, followup_picks
from verification import audit, worksheet, CHECKS
from momentum import signals
from competition import analyze_titles, gap_prompt
from engine import clean
from recommend import recommendations, brief
from blog_stats import parse_daily, parse_keywords, summarize, planning_prompt
from editorial import own_blog, near_posts, titles, export_rank
from public_feeds import FEEDS, fetch_feeds
import streamlit as st
from engine import Hub,DEFAULT,lines,now,news_items,keywords_from,rank,trend_summary,draft_prompt,demo,safe_url
st.set_page_config(page_title='마켓 인사이트 | 키워드 레이더',page_icon='📡',layout='wide')
st.markdown("""<style>
.stApp{background:#f3f4f0;color:#26343e}
[data-testid="stHeader"]{background:#f3f4f0}
.block-container{max-width:840px;padding-top:2.45rem;padding-bottom:3rem}
h1,h2,h3{color:#233746!important;letter-spacing:-.025em}
h1{font-size:clamp(1.6rem,5vw,2.05rem)!important;margin-bottom:.1rem;font-weight:750}
h2{font-size:1.3rem!important}
[data-testid="stCaptionContainer"],[data-testid="stCaptionContainer"] p,[data-testid="stCaptionContainer"] span{color:#455560!important;opacity:1!important;font-size:.88rem!important;line-height:1.5!important}
[data-testid="stVerticalBlockBorderWrapper"],[data-testid="stVerticalBlock"][data-testid="stVerticalBlockBorderWrapper"]{border-color:#d8ded8!important;border-radius:12px!important;background:#fafbf8}
[data-testid="stRadio"] [role="radiogroup"]{flex-wrap:wrap;gap:.25rem .65rem}
[data-testid="stRadio"] label{min-height:38px}
[data-testid="stSidebar"]{background:#e9ede7}
[data-testid="stButton"] button,[data-testid="stDownloadButton"] button{min-height:44px;border-radius:9px}
.mi-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem;margin:.1rem 0 .35rem}
.mi-stat{background:#edf1ec;border:1px solid #dce3db;border-radius:10px;padding:.65rem .65rem;min-width:0}
.mi-stat-label{display:block;font-size:.78rem;color:#455560;white-space:normal;line-height:1.35}
.mi-stat-number{display:block;font-size:1.33rem;line-height:1.3;font-weight:750;color:#233746;font-variant-numeric:tabular-nums}
[data-testid="stSegmentedControl"] button{min-height:42px;font-weight:600}
.mi-chip{background:#e1ebe3;color:#315348;font-size:.78rem;padding:.19rem .42rem;border-radius:5px;font-weight:600}
.mi-card{color:#26343e;display:flex;flex-direction:column;gap:.55rem}
.mi-top{display:flex;align-items:flex-start;gap:.6rem}
.mi-rank{flex:none;background:#e5ebe5;color:#324c45;font-weight:700;line-height:1.25;padding:.3rem .4rem;border-radius:6px;font-size:.83rem;white-space:nowrap}
.mi-title{font-size:1.13rem;font-weight:700;line-height:1.4;flex:1;min-width:0;overflow-wrap:anywhere;color:#233746}
.mi-score{flex:none;white-space:nowrap;font-size:1rem;font-weight:700;line-height:1.45;color:#255e56;background:#e4eee8;padding:.18rem .45rem;border-radius:6px}
.mi-meta{font-size:.88rem;line-height:1.45;color:#455560;font-weight:500;display:flex;flex-wrap:wrap;gap:.2rem .7rem}
.mi-source{color:#33434e;background:#edf0e9;border-radius:7px;padding:.55rem .65rem;font-size:.92rem;line-height:1.5;overflow-wrap:anywhere}
.mi-source-label{display:block;color:#455560;font-size:.76rem;font-weight:700;margin-bottom:.18rem}
.mi-preview{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.mi-evidence{font-size:.8rem!important;color:#455560;line-height:1.45}
@media(max-width:600px){.block-container{padding-left:1rem;padding-right:1rem;padding-top:2.35rem}
h2{font-size:1.19rem!important}.mi-title{font-size:1.06rem}.mi-meta{gap:.15rem .5rem}}
</style>""",unsafe_allow_html=True)
st.caption('MARKET INSIGHT · 키워드 레이더 V2.8')
st.title('마켓 인사이트')
pages={'오늘의 통합 작업실':'오늘의 글감','크리에이터 어드바이저 분석':'트렌드',
       '내 블로그 성과':'내 블로그','시리즈 글감':'시리즈','상세 분석 도구':'분석 도구'}
if hasattr(st,'segmented_control'):
    initial=st.session_state.get('workspace_mode','오늘의 통합 작업실')
    if initial not in pages: initial='오늘의 통합 작업실'
    nav_options={}
    nav_params=inspect.signature(st.segmented_control).parameters
    if 'required' in nav_params: nav_options['required']=True
    if 'width' in nav_params: nav_options['width']='stretch'
    if 'wrap' in nav_params: nav_options['wrap']=True
    page=st.segmented_control('작업 메뉴',list(pages),format_func=lambda x:pages[x],
            default=initial,label_visibility='collapsed',key='workspace_tabs',**nav_options) or '오늘의 통합 작업실'
else:
    page=st.radio('작업 메뉴',list(pages),format_func=lambda x:pages[x],horizontal=True,
                  label_visibility='collapsed',key='workspace_mode')
st.divider()
def secret(name):
    try: return os.getenv(name) or st.secrets.get(name,'')
    except Exception: return os.getenv(name,'')
with st.sidebar:
    st.header('운영 메뉴')
    st.caption('API 및 데이터 연동 설정')
    st.header('연동 설정')
    kid=secret('NAVER_CLIENT_ID'); sk=secret('NAVER_CLIENT_SECRET')
    live=bool(kid and sk)
    mode=st.radio('데이터 모드',['실제 네이버 API','공공기관 RSS','예제 데이터'],index=0 if live else 1,key='data_mode')
    st.info('실제 API 키 설정됨' if live else 'API 키 미설정: README의 NAVER API HUB 연결 안내 참고')
    sources=st.multiselect('공공기관 RSS 출처',list(FEEDS),default=list(FEEDS))
    st.caption('키는 서버 Secrets에만 저장합니다. 이 화면에 입력하지 마세요. 현재 앱은 개인 운영용입니다. 공개 설정 시 타인이 API 호출 한도를 소비할 수 있습니다.')
    st.link_button('NAVER API HUB 안내','https://guide.ncloud-docs.com/docs/apihub-use')
    st.link_button('크리에이터 어드바이저','https://creator-advisor.naver.com/naver_blog/jhw93_/trends')
    st.caption('크리에이터 어드바이저 로그인 통계와 직접 연결되지 않습니다.')
client=Hub(kid,sk)
from performance import parse_snapshot
from radar_plus import (SECTIONS,SERIES,discovery_queries,section,annotate,collect_candidate_trends,
                        parse_title_archive,merge_public_posts,search_own_history,series_ideas)

def archive_titles(blog_id):
    archive=st.session_state.get('title_archive',{})
    return archive.get('titles',[]) if archive.get('blog_id','').lower()==str(blog_id).lower() else []

def selected_sections(rows,scope):
    return rows if scope=='전체' else [r for r in rows if section(r)==scope]

def performance_inputs():
    snapshot=st.session_state.get('performance_data')
    if snapshot is not None: return snapshot['keywords'],snapshot['posts']
    return st.session_state.get('keyword_stats',[]),[]

def performance_caption():
    snap=st.session_state.get('performance_data')
    if snap:
        st.caption(f"내 블로그 입력 성과: {snap['start']} ~ {snap['end']} · 글 {len(snap['posts'])}개 · 검색어 {len(snap['keywords'])}개")
    elif st.session_state.get('keyword_stats'): st.caption('기존 세션의 유입 검색어 입력 자료 사용')

def show_affinity(row):
    if row.get('traffic_matches'):
        st.caption('유입 검색어 일치: '+', '.join(f'{k} ({n:,}회)' for k,n in row['traffic_matches']))
    if row.get('post_matches'):
        for title,n,reason in row['post_matches'][:2]:
            st.caption(f'인기 글 관련: {title} · 입력 조회수 {n:,}회 · {reason}')
    if row.get('traffic_matches') or row.get('post_matches'):
        st.caption(f"가점: 유입 {row.get('affinity',0)}점 · 인기 글 {row.get('post_affinity',0)}점")

def overview(news_count,old_count,pick_count):
    items=(('뉴스 표본',news_count),('기존 공개 글·제목',old_count),('신규 추천',pick_count))
    html=''.join(f'<div class="mi-stat"><span class="mi-stat-label">{label}</span><span class="mi-stat-number">{int(n):,}</span></div>' for label,n in items)
    st.markdown(f'<div class="mi-overview">{html}</div>',unsafe_allow_html=True)

def render_followup(row,i,prefix):
    title=escape(str(row.get('display_topic',row['keyword'])))
    source=escape(str(row.get('source_title','')))
    with st.container(border=True):
        source_html=f'<div class="mi-source"><span class="mi-source-label">대표 기사</span><span class="mi-preview">{source}</span></div>' if source else ''
        st.markdown(f'<div class="mi-card"><div class="mi-top"><span class="mi-title">{title}</span><span class="mi-chip">후속 검토</span></div>{source_html}<div class="mi-evidence">기존 글과 달라진 사실 확인 필요</div></div>',unsafe_allow_html=True)
        with st.expander('기존 글 및 기사 확인'):
            for title in row['duplicate'][:4]: st.write('비교할 글: '+title)
            for j,p in enumerate(row.get('related',[])[:3],1):
                if safe_url(p.get('url','')): st.link_button(f'{prefix} {i}-{j} 기존 글',p['url'])
            if row.get('source_title'): st.write(row['source_title'])
            st.caption('공식 발표·수치·일정의 변경이 확인된 경우에만 후속 글 작성 권장')

def render_recommendation(row,rank,demo_mode=False):
    """Compact readable summary; full headlines and evidence remain available."""
    topic=escape(str(row.get('display_topic',row['keyword'])))
    category=escape(str(row.get('category','기타')))
    score=int(row['priority'])
    field=escape(str(row.get('section','')))
    timing_text=escape(str(row.get('timing','')))
    trend=row.get('search_trend') or {}
    trend_label=escape(str(trend.get('label','')))
    trend_date=escape(str(trend.get('date','')))
    trend_html=f'<span>검색 추이: {trend_label} ({trend_date})</span>' if trend_label else ''
    context_html=f'<div class="mi-meta"><span class="mi-chip">{timing_text}</span>{trend_html}</div>' if timing_text or trend_html else ''
    source=escape(str(row.get('source_title','')))
    hosts=row.get('hosts',0)
    evidence='복수 출처 · 사실 확인 필요' if hosts>1 else '동일 출처 · 추가 확인 필요' if hosts==1 else '출처 확인 필요'
    if row.get('total',0)==1: evidence='단일 기사 · 추가 출처 확인 필요'
    source_html=f'<div class="mi-source"><span class="mi-source-label">대표 기사</span><span class="mi-preview">{source}</span></div>' if source else ''
    with st.container(border=True):
        st.markdown(f'<div class="mi-card"><div class="mi-top"><span class="mi-rank">{rank}위</span><span class="mi-title">{topic}</span><span class="mi-score">{score}점</span></div>'
                    f'<div class="mi-meta"><span>{field or category}</span><span>6시간 {int(row.get("recent",0))}건</span><span>48시간 {int(row.get("total",0))}건</span><span>출처 {int(row.get("hosts",0))}개</span></div>'
                    f'{context_html}{source_html}<div class="mi-evidence">{evidence}</div></div>',unsafe_allow_html=True)
        with st.expander('기사 및 평가 근거'):
            if row.get('source_title'): st.write(row['source_title'])
            if row.get('advisor_keywords'): st.caption('연관 입력 검색어: '+', '.join(row['advisor_keywords']))
            show_affinity(row)
            if row.get('evidence_label'): st.caption(row['evidence_label'])
            if row.get('momentum'):
                sig=row['momentum']; pct=sig.get('change_pct'); st.caption(f"뉴스 표본 신호: {sig['label']} · 최근 6시간 {sig['current']}건 / 직전 6시간 {sig['previous']}건"+(f' · {pct:+.0f}%' if pct is not None else ' · 직전 표본 0건, 증가율 계산 불가'))
            if row.get('timing_reason'): st.caption('발행 판단: '+row['timing_reason'])
            if trend:
                delta=trend.get('delta')
                st.caption(f"데이터랩 상대 지수 {trend['latest']:.1f} · 기준일 {trend['date']}"+(f" · 앞선 최대 7관측일 평균 대비 {delta:+.1f}p" if delta is not None else '')+' · 검색 상승/하락 신호 기준 ±5p · 서로 다른 조회 그룹끼리 비교 불가')
            st.caption('기획점수는 검색량이나 조회수 예측이 아니며, 기사 제목만으로 사실이 확인되는 것은 아닙니다.')
            for j,a in enumerate(row.get('articles',[])[:3],1):
                st.write(a['title'])
                url=safe_url(a.get('url',''))
                if url and not demo_mode:
                    st.link_button(f'{rank}위 기사 {j} 원문',url)

if page=='내 블로그 성과':
    if st.session_state.pop('performance_reset',False):
        for k in ('performance_data','keyword_stats','perf_posts','perf_keywords','perf_posts_csv','perf_keywords_csv'):
            st.session_state.pop(k,None)
        epoch=st.session_state.get('performance_upload_epoch',0)
        for k in (f'perf_posts_csv_{epoch}',f'perf_keywords_csv_{epoch}'): st.session_state.pop(k,None)
        st.session_state['performance_upload_epoch']=epoch+1
    st.header('내 블로그 성과')
    with st.expander('기존 글 제목 보관함',expanded=False):
        archive_blog=st.text_input('보관함 블로그 ID','jhw93_',key='archive_blog')
        archive_text=st.text_area('기존 글 제목 (한 줄에 하나, 최대 1,000개)',height=130,key='archive_text')
        archive_file=st.file_uploader('제목 TXT 또는 CSV (title 열)',type=['txt','csv'],key='archive_file')
        if st.button('보관함 저장',key='archive_save'):
            try:
                import re
                if not re.fullmatch(r'[A-Za-z0-9_-]{1,30}',archive_blog): raise ValueError('블로그 ID 확인')
                if archive_file and archive_file.size>300000: raise ValueError('최대 300KB 파일')
                titles_list=parse_title_archive(archive_file.getvalue().decode('utf-8-sig') if archive_file else archive_text)
                if not titles_list: raise ValueError('제목을 입력하세요.')
                st.session_state['title_archive']=dict(blog_id=archive_blog,titles=titles_list)
                st.success(f'{len(titles_list)}개 제목 저장 · 신규 추천 및 시리즈 중복 검사에 사용')
            except (ValueError,UnicodeError) as e: st.error(str(e))
        saved=st.session_state.get('title_archive',{})
        if saved:
            st.caption(f"{saved['blog_id']} · 기존 제목 {len(saved['titles'])}개 · 현재 세션에만 보관")
            if st.button('보관함 삭제',key='archive_clear'):
                st.session_state.pop('title_archive',None); st.rerun()

    st.caption('같은 집계 기간의 실제 게시물 조회수와 내 블로그 유입 검색어 횟수를 직접 입력하세요. 네이버 로그인 통계와 직접 연결되지 않습니다.')
    st.link_button('내 블로그 통계 확인','https://creator-advisor.naver.com/',use_container_width=True)
    today=now().date()
    start=st.date_input('집계 시작일',value=today-timedelta(days=1),max_value=today,key='perf_start')
    end=st.date_input('집계 종료일',value=today-timedelta(days=1),max_value=today,key='perf_end')
    st.subheader('인기 게시물 조회수')
    posts_text=st.text_area('글 제목 | 조회수 (한 줄에 하나)',placeholder='예시 글 제목 | 256',height=150,key='perf_posts')
    posts_file=st.file_uploader('게시물 CSV 파일 (title,views)',type=['csv'],key=f"perf_posts_csv_{st.session_state.get('performance_upload_epoch',0)}")
    st.subheader('내 블로그 유입 검색어')
    keywords_text=st.text_area('검색어 | 실제 유입 횟수 (한 줄에 하나)',placeholder='예시 검색어 | 42',height=150,key='perf_keywords')
    keywords_file=st.file_uploader('유입 CSV 파일 (keyword,keyword_visits)',type=['csv'],key=f"perf_keywords_csv_{st.session_state.get('performance_upload_epoch',0)}")
    st.caption('입력 또는 업로드 중 하나씩 사용합니다. 제목이 길면 화면에서 확인되는 핵심 주제만 입력해도 됩니다. 순위·비율은 횟수로 입력하지 마세요.')
    st.caption('세션에서만 사용합니다. 공개 앱에 개인 통계나 민감한 정보를 입력하지 마세요.')
    st.caption('운영 대시보드에서 선택일 인기 글 CSV를 저장했다면, 같은 집계 시작·종료 날짜를 지정하고 게시물 CSV에 불러오세요. 화면에서 잘린 제목은 요약 제목으로 유지됩니다.')
    if st.button('성과 저장 및 추천에 반영',type='primary',use_container_width=True,key='perf_apply'):
        try:
            if end<start: raise ValueError('종료일이 시작일보다 빠릅니다.')
            if (posts_file and posts_file.size>200000) or (keywords_file and keywords_file.size>200000): raise ValueError('CSV는 최대 200KB입니다.')
            posts_rows=parse_snapshot(posts_file.getvalue().decode('utf-8-sig') if posts_file else posts_text,'post')
            kw_rows=parse_snapshot(keywords_file.getvalue().decode('utf-8-sig') if keywords_file else keywords_text,'keyword')
            if not posts_rows and not kw_rows: raise ValueError('조회수나 검색어 중 하나 이상 입력하세요.')
            st.session_state['performance_data']=dict(start=start,end=end,posts=posts_rows,keywords=kw_rows)
            st.success('저장 완료. 오늘의 글감과 트렌드 추천에 자동 반영됩니다.')
        except (ValueError,UnicodeError) as e: st.error(str(e))
    snap=st.session_state.get('performance_data')
    if snap:
        performance_caption()
        for title,rows,unit in [('인기 글',snap['posts'],'조회'),('인기 유입 검색어',snap['keywords'],'유입')]:
            if rows:
                st.subheader(title)
                peak=max(n for _,n in rows)
                for i,(name,n) in enumerate(rows[:10],1):
                    st.write(f'{i}. {name} · {n:,}회')
                    st.progress(n/peak if peak else 0)
        st.info('가점은 최근 기사와 입력된 인기 주제의 관련성만 평가합니다. 중복 의심 글은 신규 추천에서 제외하며 예상 조회수는 제공하지 않습니다.')
    if st.button('성과 데이터와 입력 지우기',key='perf_clear'):
        # Button callback on the next rerun can clear widget state safely.
        st.session_state['performance_reset']=True
        st.rerun()
    st.stop()
if page=='크리에이터 어드바이저 분석':
    import advisor
    if getattr(advisor,'ADVISOR_VERSION',0)!=27:
        importlib.invalidate_caches(); importlib.reload(advisor)
    from advisor import parse_advisor, collect_advisor
    st.header('크리에이터 어드바이저 분석')
    st.caption('인기 유입 검색어를 직접 입력하면 뉴스와 검색 추이, 기존 블로그 글을 비교합니다. 네이버 로그인 통계를 자동으로 가져오지 않습니다.')
    st.link_button('크리에이터 어드바이저 트렌드 열기','https://creator-advisor.naver.com/naver_blog/jhw93_/trends',use_container_width=True)
    advisor_text=st.text_area('인기 유입 검색어 (한 줄에 하나, 최대 10개)',
        placeholder='대학 등록금 인상\n공공기관 지방 이전\n국민연금 인상',height=180,key='advisor_input')
    input_date=st.date_input('어드바이저 화면 기준일',value=now().date()-timedelta(days=1),max_value=now().date(),key='advisor_date')
    with st.expander('분석 설정'):
        advisor_period=st.radio('데이터랩 조회 기간',[7,15,30],index=1,horizontal=True,key='advisor_period')
        advisor_mobile=st.checkbox('모바일 검색만 비교',key='advisor_mobile')
        advisor_auto=st.checkbox('내 블로그 공개 RSS 제목과 중복 검사',value=True,key='advisor_auto')
        advisor_blog=st.text_input('블로그 ID','jhw93_',disabled=not advisor_auto,key='advisor_blog')
        advisor_old=st.text_area('추가로 비교할 기존 글 제목 또는 핵심 키워드 (한 줄에 하나)',height=90,key='advisor_old')
    st.caption('최대 뉴스 검색 10회 + 데이터랩 조회 2회. API 이용 요금 및 한도가 적용될 수 있습니다.')
    if st.button('인기 검색어 분석 시작',type='primary',use_container_width=True,key='advisor_run'):
        st.session_state.pop('advisor_result',None)
        if mode!='실제 네이버 API' or not live:
            st.error('사이드바에서 실제 네이버 API 모드를 선택하고 API 키를 설정하세요.')
        else:
            try:
                keys=parse_advisor(advisor_text)
                own=[]; own_error=None
                if advisor_auto:
                    try: own=own_blog(advisor_blog)
                    except (ValueError,RuntimeError) as e: own_error=str(e)
                with st.spinner('관련 뉴스·데이터랩·기존 글 비교 중'):
                    result=collect_advisor(client,keys,lines(advisor_old)+archive_titles(advisor_blog),own,advisor_period,advisor_mobile)
                result.update(input_date=input_date,blog_id=advisor_blog,own_error=own_error,own_enabled=advisor_auto)
                st.session_state['advisor_result']=result
            except ValueError as e: st.error(str(e))
    result=st.session_state.get('advisor_result')
    if result:
        st.caption(f"어드바이저 입력 기준일: {result['input_date']} · 뉴스 수집: {result['asof']:%Y-%m-%d %H:%M} KST")
        st.caption(f"입력 {len(result['keywords'])}개 · 최근 48시간 관련 기사 표본 {result['total']}건 · 기존 글 RSS {result['own_count']}개")
        if result['own_error']: st.warning(result['own_error'])
        if not result['own_count']: st.caption('최근 글 RSS 표본이 없습니다. 직접 입력 제목만 반영되며 전체 블로그 중복 검사는 아닙니다.')
        for error in result['errors']: st.warning(error)
        st.subheader('검색어별 분석')
        st.caption('입력 순서로 표시합니다. 데이터랩은 최근 완료일 기준 상대 지수이며, 어드바이저 유입 수·검색 순위가 아닙니다. 서로 다른 조회 그룹의 지수는 직접 비교하지 않습니다.')
        for i,k in enumerate(result['keywords'],1):
            articles=result['articles'][k]; trend=result['trends'].get(k)
            with st.container(border=True):
                st.write(f'{i}. {k}')
                st.caption(f"{result['status'][k]} · 최근 48시간 관련 기사 {len(articles)}건 · 출처 {len({a['host'] for a in articles if a['host']})}개")
                if trend:
                    delta=trend['delta']
                    st.caption(f"데이터랩 {trend['date']} · 지수 {trend['latest']:.1f}/100 · 조회 그룹 {trend['batch']}"+(f" · 이전 최대 7일 평균 대비 {delta:+.1f}p" if delta is not None else ''))
                else: st.caption('데이터랩 조회값 없음')
                if articles:
                    with st.expander('관련 기사 원문'):
                        for j,a in enumerate(sorted(articles,key=lambda a:a['date'],reverse=True)[:5],1):
                            st.write(a['title'])
                            st.caption(f"{a['date']:%m/%d %H:%M} KST · {a['host']}")
                            if safe_url(a['url']): st.link_button(f'{i}-{j} 원문 열기',a['url'])
                elif result['status'][k]=='조회 완료': st.caption('최근 관련 뉴스 표본 없음 — 검색 수요가 없다는 뜻은 아닙니다.')
        st.subheader('신규 추천 글감 TOP 10')
        advisor_history=st.checkbox('내 블로그 입력 성과 반영',value=True,key='advisor_history')
        kw_perf,post_perf=performance_inputs() if advisor_history else ([],[])
        if advisor_history: performance_caption()
        advisor_scope=st.selectbox('분야 선택',SECTIONS,key='advisor_scope')
        advisor_rows=selected_sections(result.get('candidates',result['picks']),advisor_scope)
        advisor_picks=top_picks(advisor_rows,kw_perf,result['asof'],limit=10,post_views=post_perf)
        advisor_picks=[annotate(r,result['asof']) for r in advisor_picks]
        st.caption('뉴스 기획점수와 선택한 내 블로그 입력 성과를 반영합니다. 데이터랩 지수나 입력 순위를 실제 유입 횟수로 간주하지 않습니다.')
        if not advisor_picks: st.info('신규 글감 후보가 충분하지 않습니다. 입력 검색어나 조회 오류를 확인하세요.')
        for i,row in enumerate(advisor_picks,1):
            render_recommendation(row,i)
        if result['followups']:
            st.subheader('기존 글 후속 검토')
            st.caption('기존 글과 같은 사건일 수 있으므로 새로 확인된 사실이 있을 때만 작성하세요.')
            for i,row in enumerate(result['followups'],1):
                render_followup(row,i,'트렌드 후속')
        choices={r['keyword']:r for r in advisor_picks+result['followups']}
        if choices:
            st.subheader('원문 확인 및 글 작성 작업지')
            selected=st.selectbox('작성 주제 선택',list(choices),format_func=lambda k: ('[후속 검토] ' if choices[k].get('followup_review') else '[신규] ')+choices[k].get('display_topic',k),key='advisor_topic')
            pick=choices[selected]
            for j,a in enumerate(audit(pick['articles'],result['asof'])[:8],1):
                st.write(a['title']); st.caption(a['kind']+' · '+a['date_label'])
                if safe_url(a['url']): st.link_button(f'작성 자료 {j} 원문',a['url'])
            facts=st.text_area('원문 확인 메모',key=f"advisor_facts_{result['asof'].isoformat()}_{selected}")
            chapters=st.select_slider('챕터 수',options=list(range(3,16)),value=7,key='advisor_chapters')
            packet=work_packet(pick,result['asof'],facts,chapters,False,result['blog_id'])
            st.warning('원문에서 사실·수치·기존 글과 달라진 내용을 확인한 후 발행하세요.')
            with st.expander('글 작성 요청문 미리보기'): st.code(packet,language=None)
            st.download_button('원고 작업지 저장',packet,file_name='market_insight_advisor_packet.md',mime='text/markdown',key='advisor_packet')
        if st.button('어드바이저 분석 결과 지우기',key='advisor_clear'):
            st.session_state.pop('advisor_result',None)
            st.rerun()
    st.stop()
if page=='시리즈 글감':
    st.header('정규 시리즈 글감')
    st.caption('뉴스 순위와 별도로 장기적으로 읽힐 만한 질문형 소재를 기획합니다. 실제 검색량·조회수 보장이나 확인된 사실이 아닙니다.')
    series_name=st.selectbox('시리즈 선택',list(SERIES),key='series_name')
    if st.button('내 공개 글 새로 확인',key='series_refresh',use_container_width=True):
        try:
            with st.spinner('공개 블로그 RSS 확인 중'): st.session_state['series_own']=own_blog('jhw93_')
        except (ValueError,RuntimeError) as e: st.warning(str(e))
    active=st.session_state.get('radar',{})
    own_titles=[p['title'] for p in st.session_state.get('series_own',[])]
    if active.get('blog_id')=='jhw93_':
        own_titles.extend(p['title'] for p in active.get('own',[]))
        own_titles.extend(active.get('manual_titles',[]))
    own_titles+=archive_titles('jhw93_')
    own_titles=list(dict.fromkeys(own_titles))
    st.caption(f'비교할 기존 제목 {len(own_titles)}개 · 전체 과거 글 확인은 아님')
    if active.get('mode')=='실제 네이버 API' and active.get('items'):
        sector_map={'기업의 비밀':'기업·산업','세계경제의 비밀':'해외','세상을 바꾼 발명':'기업·산업','경제시사백과':'경제','만약에 경제학':'경제','경제의 뒷면':'경제'}
        related_rows=candidates_for(active['items'],active['queries'],own_titles,active.get('own',[]),active['asof'],specific=True)
        connected=top_picks(selected_sections(related_rows,sector_map[series_name]),asof=active['asof'],limit=3)
        if connected:
            with st.expander('최근 뉴스 연계 소재'):
                st.caption('수집된 뉴스와 시리즈 분야가 일치하는 후보입니다. 실제 시리즈 제목은 원문 검증 후 결정하세요.')
                for r in connected:
                    st.write(r.get('display_topic',r['keyword']))
                    if r.get('source_title'): st.caption('대표 기사: '+r['source_title'])
    ideas=series_ideas(series_name,own_titles)
    hide_series=st.checkbox('관련 기존 글이 있는 소재 숨기기',value=True,key='series_hide')
    visible_ideas=[r for r in ideas if not (hide_series and r['related'])]
    if not visible_ideas: st.info('중복 의심 소재를 제외하면 남은 후보가 없습니다.')
    for i,r in enumerate(visible_ideas,1):
        with st.container(border=True):
            st.write(r['title'])
            if r['related']: st.warning('관련 기존 글: '+' / '.join(r['related']))
            else: st.caption('비교 표본에서 관련 제목 미발견 · 추가 확인 권장')
    if visible_ideas:
        chosen=st.selectbox('기획할 소재',[r['title'] for r in visible_ideas],key='series_topic')
        packet=f'마켓 인사이트 정규 시리즈: {series_name}\n제목 후보: {chosen}\n기존 글 제목을 검토하고 공식 자료·신뢰할 수 있는 원문으로 역사, 원리, 사업 구조, 통계를 검증해. 챕터 수는 핵심에 맞춰 유연하게 정하고 표 대신 짧은 문단을 써. 같이 읽으면 좋은 글은 출처보다 위에 배치하고 대표 이미지와 챕터별 이미지를 독립 기획해. 발행 편수, 최신 수치, 확인되지 않은 사실을 임의로 만들지 마.'
        st.download_button('시리즈 글 기획 요청문 저장',packet,file_name='market_insight_series.txt',mime='text/plain',key='series_packet')
    st.stop()
if page=='오늘의 통합 작업실':
    st.subheader('오늘의 글감')
    st.caption('최신 뉴스, 검색 관심도, 기존 블로그 글을 함께 확인합니다.')
with st.expander('관심 분야 및 중복 검사 설정',expanded='radar' not in st.session_state):
    seeds=st.text_area('검색할 주제 (한 줄에 하나, 최대 10개)','\n'.join(DEFAULT[:10]),height=170)
    posts=st.text_area('이미 발행한 글 제목 또는 핵심 키워드 (한 줄에 하나)',placeholder='젠슨 황 GPU 임대 선언\n2027년 국민연금 인상',height=100)
    auto_scope=st.checkbox('경제·정치·사회·기업·해외 자동 검색 주제 추가',value=True,key='auto_scope')
    auto=st.checkbox('내 블로그 공개 RSS 제목으로 중복 검사',value=True)
    deep_history=st.checkbox('추천 후보의 내 공개 블로그 검색 추가 (최대 5회)',value=True,key='deep_history')
    auto_trends=st.checkbox('신규 후보 검색 추이 자동 확인 (최대 10개)',value=True,key='auto_trends')
    st.caption('실제 API 모드: 뉴스 최대 15회 + 교차검색 5회 + 블로그 5회 + 데이터랩 2회. 사용량·요금 가능성 확인.')
    blog_id=st.text_input('블로그 ID','jhw93_',disabled=not auto)
    hide=st.checkbox('중복 후보 숨기기',value=False)
    run=st.button('이슈 후보 발굴',type='primary',use_container_width=True)
if page=='오늘의 통합 작업실':
    run=st.button('오늘의 이슈 새로 수집',type='primary',use_container_width=True,key='quick_collect') or run
if run:
    st.session_state.pop('radar',None)
    queries=discovery_queries(lines(seeds),auto_scope and mode=='실제 네이버 API')
    if not queries: st.warning('관심 분야를 하나 이상 입력하세요.')
    elif mode=='실제 네이버 API' and not live: st.error('서버 API 키가 필요합니다.')
    else:
        raw=[]; errors=[]
        counts={}; own=[]; own_error=None; extra_queries=[]; extra_count=0
        history_queries=[]; history_count=0; candidate_trends={}; trend_errors=[]
        manual_titles=list(dict.fromkeys(lines(posts)+archive_titles(blog_id)))
        if auto and mode!='예제 데이터':
            try: own=own_blog(blog_id)
            except (ValueError,RuntimeError) as e: own_error=str(e)
        if mode=='예제 데이터': items=demo()
        elif mode=='공공기관 RSS':
            with st.spinner('공식 보도자료 RSS 조회 중'):
                items,errors,counts=fetch_feeds(sources)
        else:
            with st.spinner('네이버 뉴스 검색 결과 조회 중'):
                for q in queries:
                    try: raw.extend(client.search('news',q,40)['items'])
                    except (RuntimeError,KeyError,TypeError) as e: errors.append(f'{q}: {e}')
            items=news_items(raw)
            if hasattr(pipeline,'followup_queries') and 'specific' in inspect.signature(candidates_for).parameters:
                initial_count=len(items)
                first=candidates_for(items,queries,manual_titles,own,now(),specific=True)
                extra_queries=pipeline.followup_queries(first,asof=now())
                if extra_queries:
                    with st.spinner('단일 기사 후보 최대 5개 추가 검색 중'):
                        for q in extra_queries:
                            try:
                                more=client.search('news',q,20)['items']
                                raw.extend(x for x in more if pipeline.followup_matches(clean(x.get('title')), [q]))
                            except (RuntimeError,KeyError,TypeError) as e: errors.append(f'추가 검색 {q}: {e}')
                    items=news_items(raw)
                    extra_count=len(items)-initial_count
        if mode=='실제 네이버 API':
            pre=candidates_for(items,queries,manual_titles,own,now(),specific=True)
            if auto and deep_history:
                with st.spinner('내 공개 블로그 기존 글 추가 검색 중'):
                    found,history_queries,history_errors=search_own_history(client,blog_id,top_picks(pre,asof=now(),limit=5))
                before=len(own); own=merge_public_posts(own,found); history_count=len(own)-before
                errors.extend(history_errors)
                pre=candidates_for(items,queries,manual_titles,own,now(),specific=True)
            if auto_trends:
                with st.spinner('신규 글감 검색 관심도 확인 중'):
                    candidate_trends,trend_errors=collect_candidate_trends(client,top_picks(pre,asof=now(),limit=10))
        st.session_state['radar']={'mode':mode,'items':items,'queries':queries,'errors':errors,'asof':now(),'counts':counts,'own':own,'own_error':own_error,'blog_id':blog_id,'extra_queries':extra_queries,'extra_count':extra_count,'manual_titles':manual_titles,'history_queries':history_queries,'history_count':history_count,'candidate_trends':candidate_trends,'trend_errors':trend_errors}
current_candidates=[]
if 'radar' in st.session_state:
    d=st.session_state['radar']; items=d['items']; asof=d['asof']
    st.caption(f'조회 기준: {asof:%Y-%m-%d %H:%M} KST | {d["mode"]} | 네이버 검색 표본 {len(items)}건' if d['mode']=='실제 네이버 API' else ('예제 데이터 — 실제 기사·현재 검색량 아님' if d['mode']=='예제 데이터' else '공식기관 RSS 표본 — 뉴스 전체나 검색량이 아님'))
    if d['mode']=='공공기관 RSS':
        st.caption(f'공공기관 RSS 조회: {asof:%Y-%m-%d %H:%M} KST · 수집 표본 {len(items)}건')
        for source,n in d.get('counts',{}).items(): st.caption(f'{source}: {n}건')
        with st.expander('공식 발표 목록 (최신순)',expanded=page=='상세 분석 도구'):
            for j,a in enumerate(sorted(items,key=lambda a:a['date'] or asof.replace(year=2000),reverse=True)[:25],1):
                st.write(a['title']); st.caption((a['date'].strftime('%Y-%m-%d %H:%M KST') if a['date'] else '발표 시각 미제공')+' · '+a['host'])
                if a['url']: st.link_button(f'공식 원문 {j}',a['url'])
    for err in d['errors']: st.warning(err)
    own=d.get('own',[])
    if d.get('own_error'): st.warning(d['own_error'])
    if own:
        with st.expander(f'내 블로그 공개 글 표본 {len(own)}개'):
            for j,p in enumerate(own,1):
                st.write(p['title']); st.link_button(f'기존 글 {j}',p['url'])
    specific=d['mode']=='실제 네이버 API'
    if 'specific' not in inspect.signature(candidates_for).parameters:
        st.error('업데이트 적용 중입니다. Manage app → Reboot app으로 재시작한 후 다시 수집해 주세요.')
        st.stop()
    compare_titles=list(dict.fromkeys(d.get('manual_titles',[])+lines(posts)+archive_titles(d.get('blog_id','jhw93_'))))
    results=candidates_for(items,d['queries'],compare_titles,own,asof,specific=specific)
    if d.get('history_queries'): st.caption(f"기존 공개 글 추가 검색 {len(d['history_queries'])}회 · RSS 외 제목 {d.get('history_count',0)}개 추가")
    if compare_titles: st.caption(f"직접 입력·보관함 비교 제목 {len(compare_titles)}개 · 전체 과거 글 검사 아님")
    current_candidates=results
    if page=='오늘의 통합 작업실':
        st.subheader('신규 추천 글감 TOP 10')
        demo_mode=d['mode']=='예제 데이터'
        st.caption(f"수집 기준: {asof:%Y-%m-%d %H:%M} KST · {d['mode']}")
        if specific:
            st.caption('세부 이슈 모드: 기사 제목의 대상·행동을 보존하고 단일 기사 후보를 최대 5개 추가 검색합니다. 검색 결과는 사실 확인이 아닙니다.')
            if d.get('extra_queries'): st.caption(f"추가 검색 {len(d['extra_queries'])}개 · 관련 표본 {d.get('extra_count',0)}건 추가")
        if demo_mode: st.warning('가상 예제입니다. 실제 이슈로 발행하지 마세요.')
        if d.get('errors'): st.warning('일부 출처 수집 실패 — 추천 표본이 제한됩니다.')
        if d.get('own_error'): st.warning('최근 글 자동 중복 검사를 완료하지 못했습니다. 직접 입력한 제목도 확인하세요.')
        if not own: st.caption('최근 글 RSS 표본 없음. 전체 과거 글의 중복 여부는 별도 확인이 필요합니다.')
        use_history=st.checkbox('내 블로그 입력 성과 반영',value=True,key='quick_history')
        traffic,post_perf=performance_inputs() if use_history and not demo_mode else ([],[])
        if use_history and not demo_mode: performance_caption()
        scope=st.selectbox('분야별 추천',SECTIONS,key='quick_scope')
        selected_rows=selected_sections(results,scope)
        trends=d.get('candidate_trends',{})
        for error in d.get('trend_errors',[]): st.caption(error)
        preliminary=top_picks(selected_rows,traffic,asof,limit=10,post_views=post_perf)
        if specific and live and mode=='실제 네이버 API':
            if st.button('선택 분야 검색 추이 업데이트 (최대 2회)',key='scope_trends',use_container_width=True):
                with st.spinner('선택한 후보 검색 추이 확인 중'):
                    new_trends,trend_errors=collect_candidate_trends(client,preliminary)
                trends.update(new_trends); d['candidate_trends']=trends; d['trend_errors']=trend_errors
                st.session_state['radar']=d
                for error in trend_errors: st.warning(error)
        fast_only=st.checkbox('뉴스 증가 + 검색 상승 신호 후보만 보기',value=False,key='fast_only')
        all_annotated=[annotate(r,asof,trends) for r in selected_rows]
        if fast_only:
            all_annotated=[r for r in all_annotated if r['timing']=='최신 보도 우선' and (r.get('search_trend') or {}).get('label')=='상승 신호']
            st.caption('조회된 데이터랩과 기사 표본에서 두 신호가 함께 보인 후보만 표시합니다. 미조회 후보는 제외합니다.')
        picks=top_picks(all_annotated,traffic,asof,limit=10,post_views=post_perf)
        followups=[] if demo_mode else followup_picks(selected_rows,asof,limit=5)
        if trends: st.caption('데이터랩 기준일은 기사 수집일과 다를 수 있으며 그룹 간 상대 지수는 비교하지 않습니다.')
        overview(len(items),len({clean(p['title']) for p in own}|set(compare_titles)),len(picks))
        if not picks:
            st.info('추천 조건에 맞는 글감이 없습니다. 수집 결과 또는 기존 글 설정을 확인하세요.')
        else:
            st.caption('뉴스 기획점수와 선택한 내 블로그 입력 성과에 따른 추천입니다. 실제 검색량이나 조회수 예측이 아닙니다.')
            for i,row in enumerate(picks,1):
                render_recommendation(row,i,demo_mode)
        if not demo_mode and picks:
            # Share only editorial candidates; never transfer API keys or private blog stats.
            export_choices=[]
            seen_titles=set()
            for row in picks[:10]:
                title=str(row.get('display_topic') or row.get('keyword') or '').strip()[:160]
                if not title or title in seen_titles or row.get('duplicate'):
                    continue
                valid_urls=[safe_url(item.get('url','')) for item in row.get('articles',[])]
                link=next((u for u in valid_urls if u),'')
                export_choices.append({'title':title,'url':link,'date':asof.date().isoformat()})
                seen_titles.add(title)
            if export_choices:
                exchange={'schema':'market-insight-ideas-v1','items':export_choices}
                st.download_button('운영 대시보드용 추천 글감 JSON 저장',json.dumps(exchange,ensure_ascii=False,indent=2),file_name='market_insight_ideas.json',mime='application/json',key='export_dashboard_ideas')
                st.caption('대시보드 홈·관리의 추천 글감 JSON 불러오기로 가져오세요. 발행 전 검증 필요. API 키와 개인 통계는 포함하지 않습니다.')
        if followups:
            st.subheader('기존 글 후속 이슈')
            st.caption('기존 공개 글 또는 직접 입력 제목과 관련된 이슈입니다. 새 사실이 확인된 것은 아닙니다.')
            for i,row in enumerate(followups,1):
                render_followup(row,i,'오늘 후속')
        selectable=picks+followups
        if selectable:
            choices={r['keyword']:r for r in selectable}
            def quick_label(k):
                r=choices[k]
                return ('[후속 검토] ' if r.get('followup_review') else '[신규 후보] ')+r.get('display_topic',k)
            chosen_quick=st.selectbox('작성할 추천 주제',list(choices),format_func=quick_label,key='quick_topic')
            pick=choices[chosen_quick]
            st.subheader('출처 확인 및 작업지')
            if pick.get('followup_review'):
                st.warning('기존 글에 없던 새 사실을 원문에서 확인하고 메모하세요. 확인되지 않으면 재발행하지 않는 것을 권장합니다.')
            for j,a in enumerate(audit(pick['articles'],asof,demo=demo_mode)[:8],1):
                st.write(a['title']); st.caption(a['kind']+' · '+a['date_label'])
                if not demo_mode and safe_url(a['url']): st.link_button(f'통합 원문 {j}',a['url'])
            facts_quick=st.text_area('원문 확인 메모',key=f'quick_facts_{asof.isoformat()}_{chosen_quick}')
            chapter_quick=st.radio('챕터 수',list(range(3,16)),index=7,horizontal=True,key='quick_chapters')
            packet=work_packet(pick,asof,facts_quick,chapter_quick,demo_mode,d.get('blog_id',blog_id))
            st.warning('발행 전 원문·수치·사건일을 직접 검증하세요. 완성 원고와 이미지를 자동 생성하지 않습니다.')
            with st.expander('통합 작업지 미리보기',expanded=False): st.code(packet,language=None)
            st.download_button('통합 원고 작업지 저장',packet,file_name='market_insight_packet.md',mime='text/markdown',key='quick_packet')
        st.stop()
    visible=[r for r in results if r['total']>0 and not(hide and r['duplicate'])]
    st.subheader('② 이슈 후보 순위')
    st.caption('기획점수: 최근 6시간 기사 40 + 48시간 표본 20 + 출처 도메인 20 + 최근 증가 신호 20 − 중복 35. 검색량·조회수 예측 아님. 뉴스 날짜는 네이버 제공 시각일 수 있음.')
    if not visible: st.info('표본에서 일치하는 최신 후보가 없습니다. 검색어를 변경하거나 오류를 확인하세요.')
    else:
        for r in visible[:10]:
            with st.container(border=True):
                st.markdown('**'+r['keyword'].replace('*','')+'**  ·  기획점수 '+str(r['score'])+'/100')
                st.progress(r['score']/100)
                st.caption(f'6시간 {r["recent"]}건 | 48시간 {r["total"]}건 | 출처 도메인 {r["hosts"]}개'+(' | 기존 글 중복 의심' if r['duplicate'] else ''))
                if r.get('source_title'): st.caption('원문 제목: '+r['source_title'])
                if r.get('evidence_label'): st.caption(r['evidence_label'])
                if r.get('ambiguous_actor'): st.caption('여러 대상의 기사 혼합 가능성 · 신규 추천에서 제외')
                with st.expander('검색 결과 및 확인 근거'):
                    for j,a in enumerate(r['articles'][:6],1):
                        st.write(a['title']); st.caption(f'{a["date"]:%m/%d %H:%M} KST · {a["host"]}')
                        if a['url'] and d['mode']!='예제 데이터': st.link_button(f'{r["keyword"]} · 기사 {j} 원문',a['url'])
        st.download_button('후보 순위 CSV 저장',export_rank(visible),file_name='keyword_radar.csv',mime='text/csv')
        selected=st.selectbox('글 작성 후보 선택',[r['keyword'] for r in visible])
        st.markdown('**추천 제목 초안 (사실 검증 전)**')
        for kind,title in titles(selected).items(): st.write(f'{kind}: {title}')
        related=next((r['related'] for r in visible if r['keyword']==selected),[])
        if related:
            st.caption('관련 기존 글 후보 — 실제 내용 확인 후 내부 링크로 활용')
            for j,p in enumerate(related,1):
                st.write(p['title']); st.link_button(f'관련 글 {j}',p['url'])
        st.code(draft_prompt(selected),language=None)
        st.download_button('글 기획 요청문 저장',draft_prompt(selected),file_name='blog_prompt.txt')
    st.caption('중복은 직접 입력한 제목 및 공개 RSS에 포함된 최근 게시물의 제목 비교 결과입니다. 전체 게시물·본문을 검사하지 않습니다.')
else:
    st.info('이슈 후보 발굴 버튼을 누르면 분석을 시작합니다.')
    if page=='오늘의 통합 작업실': st.stop()
st.divider()
st.subheader('③ 검색어 트렌드 비교')
kw=st.text_input('비교할 검색어 (쉼표로 구분, 최대 5개)','국민연금, 반도체, 환율')
period=st.select_slider('조회 기간',options=[7,15,30,90],value=15)
mobile=st.checkbox('모바일 검색만 비교')
if st.button('데이터랩 조회',use_container_width=True):
    st.session_state.pop('trend',None)
    keys=list(dict.fromkeys(x.strip() for x in kw.split(',') if x.strip()))
    if mode!='실제 네이버 API' or not live: st.warning('실제 검색 추이는 API 키 설정 후 조회 가능합니다. 가짜 검색량은 제공하지 않습니다.')
    elif not 1<=len(keys)<=5: st.error('검색어 1~5개를 입력하세요.')
    else:
        try: st.session_state['trend']=client.trend(keys,period,'mo' if mobile else '')
        except (RuntimeError,ValueError) as e: st.error(str(e))
if mode=='실제 네이버 API' and 'trend' in st.session_state:
    import pandas as pd
    result=st.session_state['trend']; columns={}
    for row in result.get('results',[]):
        points=row.get('data',[]); summary=trend_summary(points)
        if not summary: continue
        delta=summary['delta']; st.metric(row['title'],f"{summary['latest']:.1f}",f'{delta:+.1f}p vs 앞선 최대 7개 관측일 평균' if delta is not None else None)
        st.caption('최근 데이터 기준일: '+summary['date'])
        columns[row['title']]=pd.Series({x['period']:x['ratio'] for x in points})
    if columns: st.line_chart(pd.DataFrame(columns).sort_index())
    else: st.warning('조회 가능한 검색 추이가 없습니다.')
    st.caption('출처: 네이버 데이터랩. 동일 요청에서 최고 검색량을 100으로 정규화한 상대 지수이며 실제 검색 횟수가 아닙니다. 최신 데이터는 지연될 수 있습니다.')
st.divider(); st.subheader('④ 경쟁 블로그 확인')
q=st.text_input('경쟁 게시물을 확인할 검색어','국민연금 인상')
if st.button('블로그 검색',use_container_width=True):
    st.session_state.pop('blogs',None)
    if mode!='실제 네이버 API' or not live: st.warning('실제 API 연결이 필요합니다.')
    elif not q.strip(): st.warning('검색어를 입력하세요.')
    else:
        try: st.session_state['blogs']=(q,client.search('blog',q,30,'sim'))
        except RuntimeError as e: st.error(str(e))
if mode=='실제 네이버 API' and 'blogs' in st.session_state:
    from engine import clean
    query, b=st.session_state['blogs']; st.caption(f'조회 검색어: {query} · 네이버 검색 결과')
    st.metric('API 검색 결과 총수 (경쟁 난이도 아님)',f"{b.get('total',0):,}")
    for i,a in enumerate(b.get('items',[]),1):
        st.write(f"{i}. {clean(a.get('title'))}"); st.caption(f"{clean(a.get('bloggername'))} · {a.get('postdate','')}")
        url=safe_url(a.get('link')); 
        if url: st.link_button(f'게시물 {i} 확인',url)
    st.caption('API 유사도 정렬이며 실제 모바일 통합검색 순위와 다를 수 있습니다.')
st.divider()
st.subheader('⑤ 자동 수집 결과 불러오기')
st.link_button('GitHub 자동 수집·테스트 기록','https://github.com/sinjee800-del/Jhw/actions')
st.caption('Actions의 예약 실행 결과에서 public-rss-snapshot 파일을 다운로드하고 압축을 푼 뒤 snapshot.json을 선택하세요. 공개 경제 RSS만 포함됩니다.')
uploaded=st.file_uploader('공식 RSS 스냅샷 JSON',type=['json'])
if uploaded is not None:
    try:
        if uploaded.size>1000000: raise ValueError('파일이 너무 큽니다.')
        snap=json.loads(uploaded.getvalue())
        if not isinstance(snap,dict) or snap.get('schema')!=1 or not isinstance(snap.get('candidates'),list): raise ValueError('지원하지 않는 파일 형식입니다.')
        st.write('수집 시각: '+str(snap['collected_at']))
        st.caption(f"전체 표본 {int(snap['sample_size'])}건 · 최근 48시간 표본 {int(snap['recent_sample_size'])}건")
        for error in snap.get('errors',[])[:20]: st.warning(str(error))
        if not snap['candidates']: st.info('이 스냅샷에는 최근 키워드 후보가 없습니다.')
        for j,r in enumerate(snap['candidates'][:20],1):
            with st.container(border=True):
                st.write(f"{j}. {r['keyword']} · 기획점수 {int(r['score'])}/100")
                st.caption(f"6시간 {int(r['recent'])}건 · 48시간 {int(r['total'])}건")
                for i,a in enumerate(r.get('articles',[])[:3],1):
                    st.write(str(a['title']))
                    url=safe_url(a.get('url'))
                    if url: st.link_button(f'스냅샷 {j}-{i} 원문',url)
    except (ValueError,TypeError,KeyError,AttributeError) as e: st.error('스냅샷 읽기 실패: 형식과 데이터 값을 확인하세요.')
st.divider()
st.subheader('⑥ 블로그 성과 분석')
st.caption('직접 입력 또는 표준 CSV 업로드. 크리에이터 어드바이저와 직접 연결되지 않습니다. 입력값은 서버 세션에서 처리하며 GitHub에 저장하지 않습니다. 공개 앱에는 민감한 통계를 입력하지 마세요.')
with st.expander('일별 조회수·방문수 분석'):
    st.download_button('일별 CSV 빈 양식','date,views,visits,search_visits\\n'.replace('\\n','\n'),file_name='daily_template.csv',key='daily_template')
    daily_upload=st.file_uploader('일별 CSV (UTF-8)',type=['csv'],key='daily_csv')
    daily_input=st.text_area('또는 CSV 형식으로 직접 입력',placeholder='date,views,visits,search_visits\n2026-01-01,100,90,60',key='daily_text')
    st.caption('검색 방문수는 선택 입력입니다. 동일한 집계 기준의 완료된 일별 데이터만 비교하세요.')
    if st.button('일별 통계 분석',key='daily_run'):
        st.session_state.pop('daily_stats',None)
        try:
            if daily_upload and daily_upload.size>500000: raise ValueError('파일 크기 제한 초과')
            text=daily_upload.getvalue().decode('utf-8-sig') if daily_upload else daily_input
            st.session_state['daily_stats']=parse_daily(text)
        except (ValueError,UnicodeError) as e: st.error(str(e))
    if 'daily_stats' in st.session_state:
        import pandas as pd
        rows=st.session_state['daily_stats']; stats=summarize(rows)
        st.caption(f"{rows[0]['date']} ~ {rows[-1]['date']} · 입력 {stats['days']}일")
        c1,c2=st.columns(2)
        c1.metric('총 조회수',f"{stats['views']:,}")
        c2.metric('총 방문 횟수',f"{stats['visits']:,}")
        c1.metric('방문당 조회수',f"{stats['views_per_visit']:.2f}" if stats['views_per_visit'] is not None else '—')
        c2.metric('검색 방문 비율',f"{stats['search_pct']:.1f}%" if stats['search_pct'] is not None else '—')
        st.caption(f"검색 방문 비율 산출 가능: {stats['search_days']}일")
        st.line_chart(pd.DataFrame(rows).set_index('date')[['views','visits']])
        c1,c2=st.columns(2)
        c1.metric(f"평일 평균 조회 ({stats['weekday_days']}일)",f"{stats['weekday_mean']:.1f}" if stats['weekday_mean'] is not None else '—')
        c2.metric(f"주말 평균 조회 ({stats['weekend_days']}일)",f"{stats['weekend_mean']:.1f}" if stats['weekend_mean'] is not None else '—')
        if stats['last_change'] is not None: st.write(f"마지막 날 전일 대비 조회수 변화: {stats['last_change']:+.1f}%")
        st.caption('평일·주말 차이는 입력 표본의 관찰값이며 주말 효과를 입증하지 않습니다.')
with st.expander('유입 검색어 분석'):
    st.download_button('검색어 CSV 빈 양식','keyword,keyword_visits\n',file_name='keyword_template.csv',key='keyword_template')
    keyword_upload=st.file_uploader('검색어 CSV (UTF-8)',type=['csv'],key='stats_kw_csv')
    keyword_input=st.text_area('또는 CSV 형식으로 직접 입력',placeholder='keyword,keyword_visits\n예시 검색어,10',key='stats_kw_text')
    if st.button('유입 검색어 분석',key='stats_kw_run'):
        st.session_state.pop('keyword_stats',None)
        try:
            if keyword_upload and keyword_upload.size>500000: raise ValueError('파일 크기 제한 초과')
            text=keyword_upload.getvalue().decode('utf-8-sig') if keyword_upload else keyword_input
            st.session_state['keyword_stats']=parse_keywords(text)
        except (ValueError,UnicodeError) as e: st.error(str(e))
    if 'keyword_stats' in st.session_state:
        import pandas as pd
        rows=st.session_state['keyword_stats']
        if rows:
            st.bar_chart(pd.DataFrame(rows[:10],columns=['keyword','visits']).set_index('keyword'))
            st.dataframe(pd.DataFrame(rows,columns=['검색어','유입 횟수']),hide_index=True)
            st.caption('입력된 유입 횟수만 합산하며 네이버 전체 검색량이나 순위가 아닙니다.')
            st.code(planning_prompt(rows),language=None)
        else: st.info('입력한 검색어가 없습니다.')
if st.button('분석 결과 세션에서 지우기'):
    for k in ('daily_stats','keyword_stats','performance_data'): st.session_state.pop(k,None)
    st.rerun()
st.divider()
st.subheader('⑦ 내 블로그 맞춤 글감 추천')
st.caption('뉴스 기반 기획점수와 직접 입력한 유입 검색어의 문자열 일치도를 활용합니다. 검색량이나 예상 조회수가 아닙니다.')
if not current_candidates:
    st.info('①에서 이슈 후보를 먼저 발굴하세요.')
else:
    data_mode=st.session_state['radar']['mode']
    if data_mode=='예제 데이터': st.warning('예제 기사 기반 추천입니다. 실제 뉴스 추천이 아닙니다.')
    use_traffic=st.checkbox('내 블로그 입력 성과 반영',value=True,key='rec_traffic')
    traffic,post_perf=performance_inputs() if use_traffic and data_mode!='예제 데이터' else ([],[])
    if traffic or post_perf:
        performance_caption()
        st.caption('한 종류 자료는 뉴스 80% + 가점 20점, 두 종류는 뉴스 70% + 각각 최대 15점')
    else: st.caption('성과 자료 없음 또는 미반영: 기존 뉴스 기획점수 사용')
    exclude=st.checkbox('기존 글 중복 의심 후보 제외',value=True,key='rec_exclude')
    ranked=recommendations(current_candidates,traffic,exclude,post_perf)
    if not ranked: st.info('조건에 맞는 최근 이슈 후보가 없습니다.')
    for i,row in enumerate(ranked[:5],1):
        with st.container(border=True):
            st.write(f"{i}위 · {row['keyword']} | {row['priority']}점")
            st.progress(row['priority']/100)
            st.caption(f"{row['category']} · 뉴스 기획점수 {row['base_score']}점 · 유입 일치 가점 {row['affinity']}점")
            show_affinity(row)
            if row['duplicate']: st.warning('중복 의심: '+', '.join(row['duplicate'][:3]))
            with st.expander('작성 기획 및 출처'):
                st.code(brief(row),language=None)
                st.download_button('글 기획문 저장',brief(row),file_name=f'brief_{i}.txt',key=f'brief_{i}')
    st.caption('같은 키워드에 새 사건이 있어도 중복으로 표시될 수 있습니다. 기존 게시물 내용과 최신 사실을 확인한 후 발행하세요.')
st.divider()
st.subheader('⑧ 경쟁 글 제목 비교')
st.caption('제목에 표현된 관점만 확인합니다. 본문을 분석하거나 실제 검색 순위·경쟁 난이도를 계산하지 않습니다.')
comp_mode=st.radio('제목 표본 출처',['직접 입력','④ 네이버 API 검색 결과'],horizontal=True,key='comp_mode')
if comp_mode=='직접 입력':
    comp_query=st.text_input('분석 주제',key='comp_query')
    comp_text=st.text_area('비교할 제목을 한 줄에 하나씩 입력 (최대 100개)',key='comp_text')
    comp_titles=lines(comp_text)
else:
    if 'blogs' in st.session_state:
        comp_query, comp_result=st.session_state['blogs']
        comp_titles=[clean(a.get('title')) for a in comp_result.get('items',[])]
        st.caption('조회 검색어: '+comp_query)
    else:
        comp_query=''; comp_titles=[]
        st.info('④에서 블로그 검색을 먼저 실행하세요.')
report=analyze_titles(comp_titles)
if report['titles']:
    import pandas as pd
    st.metric('중복 제거한 제목 수',len(report['titles']))
    st.bar_chart(pd.Series(report['counts'],name='제목 수'))
    st.caption('제목에서 관찰되지 않은 관점: '+(', '.join(report['unseen']) or '없음'))
    with st.expander('관점별 일치 제목 확인'):
        for label, hits in report['hits'].items():
            st.write(f'{label} ({len(hits)}개)')
            for title in hits: st.text(title)
    if comp_query.strip():
        plan=gap_prompt(comp_query,report)
        st.code(plan,language=None)
        st.download_button('차별화 기획 요청문 저장',plan,file_name='competition_brief.txt')
    else: st.info('분석 주제를 입력하면 차별화 기획문이 표시됩니다.')
st.divider()
st.subheader('⑨ 신규 이슈·뉴스 증가 신호')
st.caption('동일한 수집 표본에서 같은 길이의 두 발행 시간대를 비교합니다. 네이버 검색량 급상승을 의미하지 않습니다.')
if not current_candidates:
    st.info('①에서 뉴스 수집을 먼저 실행하세요.')
else:
    radar=st.session_state['radar']
    if radar['mode']=='예제 데이터': st.warning('가상 예제 데이터입니다.')
    st.caption(f"수집 기준 {radar['asof']:%Y-%m-%d %H:%M} KST · {radar['mode']}")
    window=st.selectbox('비교 시간대 (시간)',[3,6,12],index=1,key='momentum_window')
    no_duplicates=st.checkbox('중복 의심 후보 제외',value=True,key='momentum_dedup')
    only_rising=st.checkbox('증가 후보만 표시',value=True,key='momentum_rising')
    momentum=signals(current_candidates,radar['asof'],window)
    shown=[r for r in momentum if (not no_duplicates or not r['duplicate']) and (not only_rising or r['delta']>0)]
    if radar.get('errors'): st.warning('일부 출처 수집 실패: 비교 표본이 제한됩니다.')
    if not shown: st.info('선택 조건에서 증가 후보가 발견되지 않았습니다.')
    else:
        import pandas as pd
        st.bar_chart(pd.DataFrame([{'키워드':r['keyword'],'최근':r['current'],'이전':r['previous']} for r in shown[:10]]).set_index('키워드'))
        for i,r in enumerate(shown[:10],1):
            with st.container(border=True):
                st.write(f"{r['keyword']} · {r['label']}")
                c1,c2=st.columns(2)
                c1.metric(f'최근 {window}시간',r['current'],f"{r['delta']:+d}건")
                c2.metric(f'이전 {window}시간',r['previous'])
                st.caption(f"최근 출처 도메인 {r['hosts']}개 · "+(f"기사 수 변화 {r['change_pct']:+.0f}%" if r['change_pct'] is not None else '이전 표본 0건: 변화율 산출 불가'))
                if r['duplicate']: st.warning('기존 글 중복 의심')
                with st.expander('최근 발표 근거'):
                    for j,a in enumerate(r['articles'][:5],1):
                        st.write(a['title']); st.caption(a['date'].strftime('%m/%d %H:%M KST'))
                        if a['url'] and radar['mode']!='예제 데이터': st.link_button(f'증가 신호 {i}-{j} 원문',a['url'])
    st.caption('최근 등장 후보: 최근 2건 이상, 이전 0건. 증가 신호: 최근 3건 이상, 이전의 2배 이상, 차이 2건 이상. 이전 기사 미수집으로도 나타날 수 있으며 실제 사건의 최초 발생 시점은 별도 확인해야 합니다.')
st.divider()
st.subheader('⑩ 공식 출처 확인 · 원고 작업지')
st.caption('V1.8 출처 도메인·발행 시각 점검 / V1.9 원고 구성 및 이미지 기획. 원문 내용이나 사실 여부를 자동 검증하지 않습니다.')
topic_options=list(dict.fromkeys(r['keyword'] for r in current_candidates if r['total']))
chosen=st.selectbox('수집된 글감 선택',['직접 입력']+topic_options,key='verify_topic_select')
topic=st.text_input('원고 주제',key='verify_topic_manual') if chosen=='직접 입력' else chosen
candidate=next((r for r in current_candidates if r['keyword']==chosen),{})
radar=st.session_state.get('radar',{})
is_demo=radar.get('mode')=='예제 데이터'
review=audit(candidate.get('articles',[]),radar.get('asof'),demo=is_demo)
if is_demo and review: st.warning('가상 뉴스는 실제 출처가 아니므로 원고 작업지에 포함하지 않습니다.')
if review:
    st.metric('공식기관 도메인 후보',sum(a['kind']=='공식기관 도메인 후보' for a in review))
    for j,a in enumerate(review[:12],1):
        with st.container(border=True):
            st.write(a['title'])
            st.caption(a['kind']+' · '+a['agency']+' · '+a['date_label'])
            if a['date']: st.caption(a['date'].strftime('%Y-%m-%d %H:%M KST'))
            if not is_demo and safe_url(a['url']): st.link_button(f'출처 확인 {j}',a['url'])
else: st.info('수집된 글감을 선택하면 출처 목록이 표시됩니다. 직접 입력 주제도 작업지 생성이 가능합니다.')
facts=st.text_area('원문을 읽고 확인한 사실·수치·기준일 메모',key='verify_facts',height=140)
chapters=st.radio('원고 챕터 수',list(range(3,16)),index=7,horizontal=True,key='verify_chapters')
st.caption('아래 체크는 사용자가 직접 확인한 항목이며 자동 사실 판정이 아닙니다.')
checks={x:st.checkbox(x,key=f'verify_check_{i}_{topic}') for i,x in enumerate(CHECKS)}
if topic.strip():
    related=candidate.get('related',[])
    work=worksheet(topic,facts,[] if is_demo else review,checks,chapters,related,blog_id)
    if not all(checks.values()): st.warning('확인되지 않은 항목이 있습니다. 이 작업지는 발행용 완성 원고가 아닙니다.')
    with st.expander('원고 작업지 및 챕터별 이미지 기획',expanded=True):
        st.code(work,language=None)
        st.download_button('원고 작업지 저장',work,file_name='market_insight_draft.md',mime='text/markdown',key='verify_download')
st.caption('공식기관 도메인 분류는 주소만 확인합니다. 링크 접근 가능 여부, 자료 진위, 본문과 주장 일치는 별도로 검증해야 합니다. 자동 글 발행 및 이미지 생성은 지원하지 않습니다.')
st.divider(); st.caption('V2.0 · 자동 발행 없음 · 시간별 GitHub 예약 수집 설정 (실행 확인 필요) · 기사 및 게시물은 네이버 검색 결과로 출처 표시 · 이용 약관과 API 호출량을 확인하세요.')
