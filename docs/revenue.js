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
 const api={validate,clean,summarize,monthly,day};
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
