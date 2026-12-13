/* Local-only revenue ledger; no AdPost login or network requests. */
'use strict';
(function(root){
 const KEY='market-insight-revenue-v1';
 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 function dateOK(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
 function money(v){
  if(!['number','string'].includes(typeof v)||!/^\d+(?:\.\d{1,2})?$/.test(String(v).trim()))throw Error('수익은 0원 이상, 소수점 둘째 자리까지 입력하세요.');
  const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n)||n<0||n>100000000000)throw Error('금액 범위를 확인하세요.');
  return n/100;
 }
 function views(v){if(v===null||v===undefined||v==='')return null;if(!['number','string'].includes(typeof v)||!/^\d+$/.test(String(v).trim()))throw Error('조회수는 0 이상의 정수입니다.');const n=Number(v);if(!Number.isSafeInteger(n)||n>1000000000)throw Error('조회수 범위를 확인하세요.');return n;}
 function validate(r){if(!r||!dateOK(r.date))throw Error('집계 날짜를 확인하세요.');return {date:r.date,revenue:money(r.revenue),views:views(r.views)};}
 function clean(data){
  if(!data||data.schema!==1||!Array.isArray(data.rows)||data.rows.length>1500)throw Error('지원하지 않는 백업 형식입니다.');
  const seen=new Set(),rows=data.rows.map(validate);
  for(const r of rows){if(seen.has(r.date))throw Error('중복 날짜가 있습니다.');seen.add(r.date);}
  return {schema:1,goal:money(data.goal),rows};
 }
 const cents=rows=>rows.reduce((sum,r)=>sum+Math.round(r.revenue*100),0);
 function summarize(rows,month,goal,asof=Date.now()){
  if(!dateOK(month+'-01'))throw Error('조회 월을 확인하세요.');
  const today=day(asof),selected=rows.filter(r=>r.date.startsWith(month+'-')&&r.date<today);
  const total=cents(selected)/100,paired=selected.filter(r=>r.views!==null);
  const v=paired.reduce((s,r)=>s+r.views,0);
  const [y,m]=month.split('-').map(Number);
  const days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const elapsed=month===today.slice(0,7)?Number(today.slice(8))-1:month<today.slice(0,7)?days:0;
  return {total,recorded:selected.length,elapsed,days,paired:paired.length,views:v,rpm:v?cents(paired)/100/v*1000:null,progress:goal>0?total/goal*100:null,remaining:Math.max(0,Math.round((goal-total)*100)/100),average:selected.length?total/selected.length:null};
 }
 function monthly(rows,asof=Date.now()){
  const today=day(asof),map=new Map();
  for(const r of rows){if(r.date>=today)continue;const k=r.date.slice(0,7);if(!map.has(k))map.set(k,[]);map.get(k).push(r);}
  return [...map].sort((a,b)=>b[0].localeCompare(a[0])).map(([month,rs])=>({month,total:cents(rs)/100,n:rs.length}));
 }
 function insights(rows,goal,asof=Date.now()){
  const DAY=86400000,today=day(asof),month=today.slice(0,7);
  function period(offset,days){
   const start=day(asof-(offset+days)*DAY),end=day(asof-(offset+1)*DAY);
   const selected=rows.filter(r=>r.date>=start&&r.date<=end);
   const paired=selected.filter(r=>r.views!==null),v=paired.reduce((s,r)=>s+r.views,0);
   return {start,end,days,recorded:selected.length,paired:paired.length,revenue:cents(selected)/100,views:v,rpm:v>0?cents(paired)/100/v*1000:null};
  }
  const recent=period(0,7),previous=period(7,7),last30=period(0,30);
  const comparable=recent.recorded===7&&previous.recorded===7;
  const delta=comparable?Math.round((recent.revenue-previous.revenue)*100)/100:null;
  const change=comparable&&previous.revenue>0?delta/previous.revenue*100:null;
  const monthData=summarize(rows,month,goal,asof),remainingDays=monthData.days-monthData.elapsed;
  const dailyGoal=goal>0&&monthData.recorded===monthData.elapsed&&remainingDays>0?monthData.remaining/remainingDays:null;
  // A fixed-rate arithmetic scenario, never a forecast. Require a complete 30-day paired sample.
  const scenario=goal>0&&last30.recorded===30&&last30.paired===30&&last30.rpm>0?Math.ceil(goal/last30.rpm*1000):null;
  return {recent,previous,last30,comparable,delta,change,month,remainingDays,dailyGoal,scenario};
 }
 // Symmetric arithmetic attribution, not causal evidence or an ad-impression RPM.
 function revenueDrivers(rows,asof=Date.now()){
  const {recent:a,previous:b}=insights(rows,0,asof);
  if(a.recorded!==7||b.recorded!==7||a.paired!==7||b.paired!==7||a.views<=0||b.views<=0)return {ready:false,recent:a,previous:b};
  const traffic=(a.views-b.views)*(a.rpm+b.rpm)/2000;
  const yieldEffect=(a.rpm-b.rpm)*(a.views+b.views)/2000;
  const delta=Math.round((a.revenue-b.revenue)*100)/100;
  return {ready:true,recent:a,previous:b,traffic,yieldEffect,delta};
 }
 const api={validate,clean,summarize,monthly,day,insights,revenueDrivers};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const $=id=>document.getElementById(id);if(!$('revform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 let data={schema:1,goal:100000,rows:[]},storageOK=true;
 const msg=t=>{$('revstatus').textContent=t;};
 try{const raw=localStorage.getItem(KEY);if(raw)data=clean(JSON.parse(raw));}catch(e){storageOK=false;msg('저장소 읽기 실패. 기존 기록을 덮어쓰지 않는 임시 모드입니다.');}
 const fmt=n=>n===null?'—':n.toLocaleString('ko-KR',{maximumFractionDigits:2});
 function persist(next){if(storageOK){try{localStorage.setItem(KEY,JSON.stringify(next));}catch(e){storageOK=false;msg('저장 실패: 현재 화면에서만 유지됩니다. 백업하세요.');}}data=next;render();document.dispatchEvent(new Event('revenuechange'));}
 function render(){
  const month=$('revmonth').value,area=$('revsummary');area.replaceChildren();
  try{
   const s=summarize(data.rows,month,data.goal);
   area.append(make('h3',month+' 수익 기록'),make('p','기록된 수익 합계 '+fmt(s.total)+'원 · '+s.recorded+'/'+s.elapsed+'일 입력'),make('p','기록일 평균 '+fmt(s.average)+'원 · 같은 날 조회수 입력 '+s.paired+'일'),make('p','조회수 1,000회당 수익 '+(s.rpm===null?'계산 불가':fmt(s.rpm)+'원')));
   if(s.progress!==null){area.append(make('p','월 목표 '+fmt(data.goal)+'원 · 달성률 '+fmt(s.progress)+'% · 남은 금액 '+fmt(s.remaining)+'원'));const bar=make('progress');bar.max=100;bar.value=Math.min(100,s.progress);area.append(bar);}
   if(s.recorded<s.elapsed)area.append(make('p','미입력 날짜가 있어 실제 월 수익 합계와 다를 수 있습니다.'));
  }catch(e){area.append(make('p',e.message));}
  const insight=$('revinsights');
  if(insight){
   insight.replaceChildren();
   const x=insights(data.rows,data.goal);
   for(const [label,p] of [['이전 7일',x.previous],['최근 7일',x.recent],['최근 30일',x.last30]]){
    insight.append(make('h3',label+' ('+p.start+' ~ '+p.end+')'),make('p','기록 수익 '+fmt(p.revenue)+'원 · '+p.recorded+'/'+p.days+'일 기록'),make('p','동일 날짜 조회수·수익 '+p.paired+'/'+p.days+'일 · 조회수 1,000회당 '+(p.rpm===null?'계산 불가':fmt(p.rpm)+'원')));
   }
   insight.append(make('p',x.comparable?'7일 수익 차이 '+fmt(x.delta)+'원'+(x.change===null?' · 이전 수익 0원으로 증감률 미산출':' · 증감률 '+fmt(x.change)+'%'):'7일 비교 보류: 두 기간 모두 일별 수익 기록이 필요합니다.'));
   insight.append(make('p',x.dailyGoal===null?'이번 달 남은 하루 목표 계산 보류: 완료 날짜의 수익 기록과 양수 목표가 필요합니다.':'이번 달 목표 달성에 필요한 남은 일평균 '+fmt(x.dailyGoal)+'원 ('+x.remainingDays+'일, 오늘 포함)'));
   insight.append(make('p',x.scenario===null?'월 목표 조회수 환산 보류: 최근 30일 수익·조회수 전체 기록과 양수 수익률이 필요합니다.':'최근 30일의 조회수당 수익률이 동일하다는 가정에서 월 목표에 필요한 조회수 약 '+fmt(x.scenario)+'회'));
   insight.append(make('small','목표 환산은 고정 수익률을 가정한 산술 예시이며 예상 수익이나 광고 클릭 수가 아닙니다. 광고 단가와 수익률은 변동합니다.'));
  }
  const drivers=$('revdrivers');
  if(drivers){
   drivers.replaceChildren();
   const d=revenueDrivers(data.rows);
   if(!d.ready)drivers.append(make('p','비교 보류: 최근 7일과 이전 7일의 수익·조회수 기록이 모두 있고 각 기간 조회수 합계가 양수여야 합니다.'));
   else{
    drivers.append(make('p','이전 7일: '+fmt(d.previous.views)+'회 · 1,000회당 '+fmt(d.previous.rpm)+'원'),make('p','최근 7일: '+fmt(d.recent.views)+'회 · 1,000회당 '+fmt(d.recent.rpm)+'원'));
    drivers.append(make('p','전체 수익 변화 '+fmt(d.delta)+'원'),make('p','조회수 변화에 해당하는 산술 기여 '+fmt(d.traffic)+'원'),make('p','조회수당 수익 변화에 해당하는 산술 기여 '+fmt(d.yieldEffect)+'원'));
    const advice=[];
    if(d.recent.views<d.previous.views)advice.push('유입 감소: 실제 검색어·노출·기존 글의 최신성을 확인하세요.');
    if(d.recent.rpm<d.previous.rpm)advice.push('조회수당 수익 감소: 집계 기준과 광고 설정을 점검하세요. 광고 단가·클릭률의 원인은 별도 자료 없이는 알 수 없습니다.');
    if(!advice.length)advice.push('두 지표가 유지되거나 개선되었습니다. 원인을 단정하지 말고 현재 운영 조건을 기록하세요.');
    for(const t of advice)drivers.append(make('p',t));
   }
   drivers.append(make('small','두 기간의 평균 수익률·평균 조회수를 이용한 대칭 산술 분해입니다. 인과관계, 광고 노출 RPM, 게시물별 광고 수익을 의미하지 않습니다. 반올림으로 표시 합계에 차이가 날 수 있습니다.'));
  }
  const hist=$('revhistory');hist.replaceChildren();const ms=monthly(data.rows).slice(0,12),peak=Math.max(1,...ms.map(r=>r.total));
  if(!ms.length)hist.append(make('p','아직 수익 기록이 없습니다.'));
  for(const r of ms){hist.append(make('p',r.month+' · '+fmt(r.total)+'원 · '+r.n+'일 기록'));const bar=make('progress');bar.max=peak;bar.value=r.total;hist.append(bar);}
  const list=$('revrecords');list.replaceChildren();
  for(const r of data.rows.filter(r=>r.date.startsWith(month+'-')).sort((a,b)=>b.date.localeCompare(a.date))){const card=make('article');card.append(make('p',r.date+' · '+fmt(r.revenue)+'원 · 조회수 '+fmt(r.views)));
   const b=make('button','수정');b.type='button';b.className='secondary';b.onclick=()=>{$('revdate').value=r.date;$('revamount').value=r.revenue;$('revviews').value=r.views??'';$('revform').scrollIntoView({block:'start'});};
   const del=make('button','삭제');del.type='button';del.className='secondary';del.onclick=()=>{if(confirm('이 날짜의 수익 기록을 삭제할까요?'))persist({...data,rows:data.rows.filter(x=>x.date!==r.date)});};card.append(b,del);list.append(card);}
 }
 root.marketRevenue={backupAdapter:{key:KEY,read:()=>data,validate:clean,ready:()=>storageOK},reportRows:()=>data.rows.map(({date,revenue,views})=>({date,revenue,views})),summary:(month)=>({...summarize(data.rows,month,data.goal),goal:data.goal})};
 $('revmonth').value=day(Date.now()).slice(0,7);$('revdate').value=day(Date.now()-86400000);$('revgoal').value=data.goal;
 $('revmonth').onchange=render;
 $('revform').onsubmit=e=>{e.preventDefault();try{const r=validate({date:$('revdate').value,revenue:$('revamount').value,views:$('revviews').value});if(r.date>=day(Date.now()))throw Error('집계가 끝난 어제 이전 날짜만 기록하세요.');const exists=data.rows.some(x=>x.date===r.date);if(exists&&!confirm('같은 날짜의 기록을 수정할까요?'))return;const rows=data.rows.filter(x=>x.date!==r.date);if(rows.length>=1500)throw Error('최대 1500일 기록 가능');$('revmonth').value=r.date.slice(0,7);msg('기록 반영 완료');persist({...data,rows:[...rows,r]});$('revamount').value='';$('revviews').value='';}catch(e){msg(e.message);}};
 $('revgoalsave').onclick=()=>{try{const goal=money($('revgoal').value);msg('월 목표 설정 완료');persist({...data,goal});}catch(e){msg(e.message);}};
 $('revbackup').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=make('a');a.href=u;a.download='market_insight_revenue.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 $('revrestore').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>2000000)throw Error('파일 크기 제한');const next=clean(JSON.parse(await f.text()));if(next.rows.some(r=>r.date>=day(Date.now())))throw Error('오늘 이후 날짜가 포함된 백업입니다.');if(confirm('수익 기록과 목표를 백업 내용으로 교체할까요?')){$('revgoal').value=next.goal;msg('복원 완료');persist(next);}}catch(err){msg(err.message);}finally{e.target.value='';}};
 $('revclear').onclick=()=>{if(confirm('수익 기록과 월 목표를 모두 삭제할까요?')){try{localStorage.removeItem(KEY);storageOK=true;data={schema:1,goal:100000,rows:[]};$('revgoal').value=data.goal;msg('삭제 완료');render();document.dispatchEvent(new Event('revenuechange'));}catch(e){msg('삭제 실패');}}};
 render();
})(typeof window!=='undefined'?window:globalThis);
