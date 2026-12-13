/* Local report: separate publication cohort, blog-wide views and recorded revenue. */
'use strict';
(function(root){
 const DAY=86400000;
 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 function period(days,asof){
  if(![1,7].includes(days)||!Number.isFinite(asof))throw Error('보고 기간 오류');
  return {start:day(asof-days*DAY),end:day(asof-DAY),days};
 }
 function summarize(data,p,asof){
  const within=d=>typeof d==='string'&&d>=p.start&&d<=p.end;
  const plans=(data.planner||[]).filter(r=>r.status==='발행 완료'&&within(r.published));
  const posts=(data.performance||[]).filter(r=>within(r.published.slice(0,10))&&Date.parse(r.published+':00+09:00')+DAY<=asof);
  const revenue=(data.revenue||[]).filter(r=>within(r.date));
  const paired=revenue.filter(r=>r.views!==null);
  const total=rs=>rs.reduce((s,r)=>s+Math.round(r.revenue*100),0)/100;
  const sumViews=paired.reduce((s,r)=>s+r.views,0);
  return {published:plans.length,types:Object.fromEntries(['검색형','홈피드형','장기 정보형','기타'].map(t=>[t,plans.filter(r=>r.type===t).length])),
   postCount:posts.length,mean:posts.length?posts.reduce((s,r)=>s+r.views,0)/posts.length:null,
   top:[...posts].sort((a,b)=>b.views-a.views).slice(0,3),
   revenueDays:revenue.length,revenue:revenue.length?total(revenue):null,
   viewDays:paired.length,views:paired.length?sumViews:null,
   rpm:sumViews?total(paired)/sumViews*1000:null};
 }
 function build(data,days=7,asof=Date.now()){
  const p=period(days,asof),prev=period(days,asof-days*DAY),s=summarize(data,p,asof),b=summarize(data,prev,asof);
  const fmt=n=>n==null?'미입력':n.toLocaleString('ko-KR',{maximumFractionDigits:2});
  const delta=(current,prior,n,m)=>n!==days||m!==days?'비교 보류 (양쪽 기간 모두 입력 필요)':fmt(current-prior)+(prior>0?' · '+fmt((current-prior)/prior*100)+'%':' · 이전 값 0으로 비율 계산 불가');
  const lines=['# 마켓 인사이트 '+(days===1?'일일':'주간')+' 운영 보고서',p.start+' ~ '+p.end+' (KST, 완료된 날짜 기준)','이전 비교 기간: '+prev.start+' ~ '+prev.end,'',
   '## 발행 현황','- 직접 발행 완료로 기록한 글: '+s.published+'개 (미기록 글 제외)',
   '- 유형: '+Object.entries(s.types).map(([k,v])=>k+' '+v+'개').join(' / '),'',
   '## 게시물 성과','- 해당 기간 발행 후 24시간 집계가 끝난 기록: '+s.postCount+'개','- 게시물당 첫 24시간 평균 조회수: '+fmt(s.mean),
   ...s.top.map((r,i)=>'- '+(i+1)+'위 '+r.title+' | '+fmt(r.views)+'회'),
   '- 위 지표는 블로그 전체 일별 조회수와 별개입니다.','',
   '## 블로그 일별 조회수 및 애드포스트','- 수익 기록: '+s.revenueDays+'/'+days+'일 · 합계 '+fmt(s.revenue)+'원',
   '- 전체 조회수 기록: '+s.viewDays+'/'+days+'일 · 합계 '+fmt(s.views)+'회',
   '- 조회수 1,000회당 수익 (같은 날짜의 양쪽 기록만): '+fmt(s.rpm)+'원',
   '- 이전 기간 대비 기록 수익 변화: '+delta(s.revenue,b.revenue,s.revenueDays,b.revenueDays),
   '- 이전 기간 대비 전체 조회수 변화: '+delta(s.views,b.views,s.viewDays,b.viewDays),'',
   '## 다음 운영 점검'];
  if(s.revenueDays<days||s.viewDays<days)lines.push('- 누락된 일별 통계를 먼저 보완하세요. 미입력은 0이 아닙니다.');
  if(s.postCount<5)lines.push('- 성과 표본이 적습니다. 발행 후 첫 24시간 기록을 추가하고 단일 인기 글로 전략을 결정하지 마세요.');
  else lines.push('- 성과 상위 글의 검색 의도와 독자 질문을 검토하고, 다른 조건이 비슷한 글로 비교 실험하세요.');
  lines.push('- 다음 글감은 최신 공식 자료와 기존 글 중복 여부를 확인한 뒤 선정하세요.','- 수익·조회수 상승을 보장하지 않으며, 직접 입력된 기록만 요약합니다.');
  return lines.join('\n');
 }
 if(typeof module==='object'&&module.exports){module.exports={period,summarize,build};return;}
 const $=id=>document.getElementById(id);if(!$('reportperiod'))return;
 function render(){
  if(!root.marketPlanner?.reportRows||!root.marketPerformance?.reportRows||!root.marketRevenue?.reportRows){$('reporttext').textContent='개인 기록 모듈을 불러오지 못했습니다. 새로고침하세요.';$('reportcopy').disabled=true;$('reportsave').disabled=true;return;}
  const data={planner:root.marketPlanner.reportRows(),performance:root.marketPerformance.reportRows(),revenue:root.marketRevenue.reportRows()};
  $('reporttext').textContent=build(data,Number($('reportperiod').value));$('reportcopy').disabled=false;$('reportsave').disabled=false;
 }
 $('reportperiod').onchange=render;$('reportrefresh').onclick=render;
 $('reportcopy').onclick=async()=>{try{await navigator.clipboard.writeText($('reporttext').textContent);$('reportstatus').textContent='보고서 복사 완료';}catch{$('reportstatus').textContent='보고서를 직접 선택해 복사하세요.';}};
 $('reportsave').onclick=()=>{const u=URL.createObjectURL(new Blob([$('reporttext').textContent],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='market_insight_report_'+day(Date.now())+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 for(const e of ['plannerchange','performancechange','revenuechange'])document.addEventListener(e,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
