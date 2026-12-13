/* Integrated read-only dashboard. Local metrics are never transmitted. */
'use strict';
(function(root){
 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 function overview({snapshot=null,picks=[],demo=false,events=[],calendarState='loading',planner=null,performance=null,revenue=null}={},now=Date.now()){
  const today=day(now),t=Date.parse(snapshot?.collected_at||'');
  const fresh=Number.isFinite(t)&&t<=now+60000&&now-t<=6*3600000;
  const schedule=events.filter(e=>Number.isFinite(Date.parse(e.start))&&Date.parse(e.start)>=now&&day(Date.parse(e.start))===today).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  return {today,news:demo?'demo':!snapshot?'missing':fresh?(snapshot.errors?.length?'partial':'fresh'):'stale',picks:demo?[]:picks.slice(0,3).map(r=>({keyword:r.keyword,priority:r.priority})),calendarState,schedule:schedule.slice(0,3),scheduleCount:schedule.length,planner,performance,revenue};
 }
 const api={overview,day};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const $=id=>document.getElementById(id);
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const fmt=n=>n==null?'—':n.toLocaleString('ko-KR',{maximumFractionDigits:2});
 const statuses={demo:'예제 모드 — 실제 추천 없음',missing:'공개 자료 미확인',fresh:'최근 6시간 내 수집',partial:'최근 수집 · 일부 출처 실패',stale:'수집 시각 재확인 필요'};
 function render(){
  const area=$('dashboardcards');if(!area)return;
  const x=overview(root.marketRadarSummary?.()||{});
  $('dashboarddate').textContent=x.today+' KST · 현재 화면에 불러온 기록';
  area.replaceChildren();
  function card(title,url,label,lines){const c=make('article');c.className='dashcard';c.append(make('h3',title));for(const line of lines)c.append(make('p',line));const a=make('a',label);a.href=url;c.append(a);area.append(c);}
  card('추천 글감','#radarresults','전체 추천 보기',[statuses[x.news],...(x.picks.length?x.picks.map((r,i)=>(i+1)+'위 '+r.keyword+' · '+r.priority+'점'):['실제 추천 후보 없음'])]);
  card('오늘 남은 경제 일정','#calendar','경제 일정 보기',[x.calendarState==='ok'?x.scheduleCount+'개 BLS 일정':x.calendarState==='stale'?'오래된 BLS 일정 · 재확인 필요':'공식 일정 자동 자료 미확인',...x.schedule.map(e=>new Date(e.start).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'})+' '+e.title)]);
  card('오늘의 발행 계획','#planner','글감 보관함',x.planner?['미완료 '+x.planner.today.length+'개 · 최근 7일 발행 '+x.planner.week.published+'개',...x.planner.today.slice(0,3).map(r=>r.title+' · '+r.status)]:['개인 기록 미확인']);
  card('최근 30일 게시물 성과','#performance','성과 분석 보기',x.performance?.n?['기록 '+x.performance.n+'개 · 첫 24시간 평균 '+fmt(x.performance.mean)+'회','검색 유입 조회 비율 '+(x.performance.searchShare==null?'미확인':fmt(x.performance.searchShare)+'%')]:['분석할 완료 게시물 기록 없음']);
  const rev=x.revenue;
  card('이번 달 수익 목표','#revenue','수익 관리',rev?[rev.recorded?'기록 수익 '+fmt(rev.total)+'원':'수익 기록 없음','입력 '+rev.recorded+'/'+rev.elapsed+'일 · 목표 '+fmt(rev.goal)+'원','달성률 '+(rev.progress==null||!rev.recorded?'—':fmt(rev.progress)+'%')]:['개인 수익 자료 미확인']);
 }
 root.marketDashboard={render};
 for(const event of ['plannerchange','performancechange','revenuechange','radarchange'])document.addEventListener(event,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
