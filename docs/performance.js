/* Local-only post performance tracker. No external requests. */
'use strict';
(function(root){
const KEY='market-insight-post-performance-v1';
const TYPES=['검색형','홈피드형','장기 정보형','기타'];
const CATS=['생활경제','금융·시장','산업·기업','고용·정책','사회 이슈','기타'];
function validDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s))return false;
 const t=new Date(s+':00+09:00');
 return Number.isFinite(t.getTime())&&new Date(t.getTime()+9*3600000).toISOString().slice(0,16)===s;
}
function count(v,optional=false){
 if(optional&&(v===''||v===null||v===undefined))return null;
 if(typeof v==='string'&&!/^\d+$/.test(v.trim()))throw Error('조회수는 0 이상의 정수로 입력하세요.');
 if(typeof v!=='string'&&typeof v!=='number')throw Error('조회수 형식 오류');
 const n=Number(v);
 if(!Number.isSafeInteger(n)||n<0||n>1000000000)throw Error('조회수 범위를 확인하세요.');
 return n;
}
function validate(r){
 if(!r||typeof r!=='object')throw Error('기록 형식 오류');
 const title=typeof r.title==='string'?r.title.trim():'';
 if(!title||title.length>200)throw Error('제목은 1~200자로 입력하세요.');
 if(!validDate(r.published))throw Error('한국시간 발행 날짜와 시간을 확인하세요.');
 if(!TYPES.includes(r.type)||!CATS.includes(r.category))throw Error('글 유형 및 분야를 확인하세요.');
 const views=count(r.views),search=count(r.search,true);
 if(search!==null&&search>views)throw Error('검색 유입 조회수는 전체 조회수 이하로 입력하세요.');
 const milestones={};
 if(r.milestones!==undefined){
  if(!r.milestones||typeof r.milestones!=='object'||Array.isArray(r.milestones)||Object.keys(r.milestones).some(k=>!['7','30','90'].includes(k)))throw Error('장기 성과 기록 형식 오류');
  let previousViews=views,previousSearch=search;
  for(const d of [7,30,90]){
   const p=r.milestones[d];if(p===undefined)continue;
   if(!p||typeof p!=='object')throw Error('장기 성과 기록 오류');
   const v=count(p.views),q=count(p.search,true);
   if(v<previousViews||q!==null&&(q>v||previousSearch!==null&&q<previousSearch))throw Error('누적 조회수·검색 유입의 순서 또는 범위를 확인하세요.');
   if(q!==null)previousSearch=q;
   previousViews=v;milestones[d]={views:v,search:q};
  }
 }
 return {title,published:r.published,type:r.type,category:r.category,views,search,...(Object.keys(milestones).length?{milestones}:{})};
}
function identity(r){return r.published+'|'+r.title.trim().toLowerCase().replace(/\s+/g,' ');}
function cleanList(data){
 if(!data||data.schema!==1||!Array.isArray(data.posts)||data.posts.length>1000)throw Error('지원하지 않는 백업 형식입니다 (최대 1000개).');
 const seen=new Set();
 return data.posts.map(validate).filter(r=>{const id=identity(r);if(seen.has(id))throw Error('중복 기록이 있습니다.');seen.add(id);return true;});
}
function summarize(rows){
 const group=(key)=>{
  const map=new Map();
  for(const r of rows){const k=key(r);if(!map.has(k))map.set(k,{label:k,n:0,total:0});const a=map.get(k);a.n++;a.total+=r.views;}
  return [...map.values()].map(a=>({...a,mean:a.total/a.n})).sort((a,b)=>b.mean-a.mean||b.n-a.n||a.label.localeCompare(b.label));
 };
 const known=rows.filter(r=>r.search!==null);
 const knownViews=known.reduce((s,r)=>s+r.views,0);
 return {n:rows.length,total:rows.reduce((s,r)=>s+r.views,0),mean:rows.length?rows.reduce((s,r)=>s+r.views,0)/rows.length:null,
 searchShare:knownViews?100*known.reduce((s,r)=>s+r.search,0)/knownViews:null,searchN:known.length,
 types:group(r=>r.type),categories:group(r=>r.category),hours:group(r=>{const h=Number(r.published.slice(11,13));return h<6?'00~05시':h<12?'06~11시':h<18?'12~17시':'18~23시';})};
}
function median(values){
 if(!values.length)return null;
 const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);
 return a.length%2?a[i]:(a[i-1]+a[i])/2;
}
function strategy(rows,days=30,asof=Date.now()){
 if(![30,90,365].includes(days)||!Number.isFinite(asof))throw Error('분석 기간 오류');
 const valid=rows.filter(r=>{const t=Date.parse(r.published+':00+09:00');return t>=asof-days*86400000&&t+86400000<=asof;});
 const baseline=median(valid.map(r=>r.views));
 const group=key=>{
  const map=new Map();
  for(const r of valid){const k=key(r);if(!map.has(k))map.set(k,[]);map.get(k).push(r.views);}
  const all=[...map].map(([label,values])=>({label,n:values.length,median:median(values),mean:values.reduce((s,v)=>s+v,0)/values.length}));
  const eligible=all.filter(g=>g.n>=5).sort((a,b)=>b.median-a.median||b.n-a.n||a.label.localeCompare(b.label,'ko'));
  const first=eligible[0],second=eligible[1];
  const candidate=valid.length>=10&&first&&second&&first.median>second.median&&first.median>baseline?first:null;
  return {groups:all.sort((a,b)=>b.median-a.median||b.n-a.n),candidate,reason:valid.length<10?'전체 표본 10개 미만':eligible.length<2?'그룹별 5개 이상인 비교 대상이 2개 미만':!candidate?'뚜렷한 중앙값 차이 없음':'후속 실험 후보'};
 };
 return {n:valid.length,baseline,days,types:group(r=>r.type),categories:group(r=>r.category),hours:group(r=>{const h=Number(r.published.slice(11,13));return h<6?'00~05시':h<12?'06~11시':h<18?'12~17시':'18~23시';})};
}
function longTerm(rows,asof=Date.now()){
 const age=(r,d)=>Date.parse(r.published+':00+09:00')+d*86400000<=asof;
 const periods=[7,30,90].map(d=>{
  const eligible=rows.filter(r=>age(r,d)),recorded=eligible.filter(r=>r.milestones?.[d]);
  const search=recorded.filter(r=>r.milestones[d].search!==null);
  const groups=TYPES.map(type=>{const e=eligible.filter(r=>r.type===type),a=recorded.filter(r=>r.type===type);return {type,eligible:e.length,n:a.length,median:median(a.map(r=>r.milestones[d].views))};});
  return {d,eligible:eligible.length,n:recorded.length,median:median(recorded.map(r=>r.milestones[d].views)),searchN:search.length,searchMedian:median(search.map(r=>r.milestones[d].search)),groups};
 });
 const matched=rows.filter(r=>age(r,90)&&r.milestones?.[30]&&r.milestones?.[90]).map(r=>{
  const a=r.milestones[30],b=r.milestones[90];
  return {title:r.title,type:r.type,increment:b.views-a.views,searchIncrement:a.search!==null&&b.search!==null?b.search-a.search:null};
 }).sort((a,b)=>b.increment-a.increment);
 return {periods,matched};
}
function setMilestone(r,d,views,search,asof=Date.now()){
 if(![7,30,90].includes(d)||Date.parse(r.published+':00+09:00')+d*86400000>asof)throw Error('해당 발행 후 기간이 아직 완료되지 않았습니다.');
 return validate({...r,milestones:{...r.milestones,[d]:{views,search}}});
}
const api={validate,cleanList,summarize,identity,median,strategy,longTerm,setMilestone};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
const $=id=>document.getElementById(id);
if(!$('postform'))return;
let rows=[],storageOK=true;
const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const status=message=>{$('poststatus').textContent=message;};
try{const raw=localStorage.getItem(KEY);if(raw)rows=cleanList(JSON.parse(raw));}catch(e){storageOK=false;status('저장된 기록을 읽지 못했습니다. 기존 데이터를 덮어쓰지 않도록 임시 모드로 사용합니다.');}
function persist(next){
 if(storageOK){try{localStorage.setItem(KEY,JSON.stringify({schema:1,posts:next}));}catch(e){storageOK=false;status('브라우저 저장 실패: 현재 화면에서만 유지됩니다. 백업 파일을 저장하세요.');}}
 rows=next;render();document.dispatchEvent(new Event('performancechange'));
}
function fmt(n){return n===null?'—':n.toLocaleString('ko-KR',{maximumFractionDigits:1});}
function renderStrategy(){
 const area=$('strategyresults');if(!area)return;area.replaceChildren();
 const report=strategy(rows,Number($('strategyrange').value));
 area.append(make('p','최근 '+report.days+'일 · 완료된 게시물 '+report.n+'개 · 전체 중앙값 '+fmt(report.baseline)+'회'));
 for(const [title,group] of [['추천 주제 분야',report.categories],['추천 글 유형',report.types],['추천 발행 시간대 (KST)',report.hours]]){
  const card=make('article');card.append(make('h3',title));
  if(group.candidate){const g=group.candidate;card.append(make('p',g.label+' · 중앙값 '+fmt(g.median)+'회 · '+g.n+'개'),make('p','다음 주 소규모 비교 실험 후보입니다. 고정 전략이나 조회수 보장이 아닙니다.'));}
  else card.append(make('p','추천 보류: '+group.reason));
  for(const g of group.groups){card.append(make('small',g.label+' · 중앙값 '+fmt(g.median)+'회 · 평균 '+fmt(g.mean)+'회 · '+g.n+'개'+(g.n<5?' (표본 부족)':'')),make('br'));}
  area.append(card);
 }
 area.append(make('p','운영 제안: 동일 분야와 글 유형의 게시물을 다른 시간대에 발행하고 첫 24시간 성과를 추가 기록하세요. 세 가지 추천은 각각 계산하므로 조합의 효과를 입증하지 않습니다.'));
}
if($('strategyrange'))$('strategyrange').onchange=renderStrategy;
function render(){
 const area=$('postanalysis');area.replaceChildren();const s=summarize(rows);
 area.append(make('p','비교 대상 '+s.n+'개 · 24시간 평균 조회수 '+fmt(s.mean)+'회'));
 area.append(make('p','검색 유입 조회 비율 '+(s.searchShare===null?'미입력 또는 분모 0':fmt(s.searchShare)+'%')+' (입력 '+s.searchN+'개 기준)'));
 for(const [title,groups] of [['글 유형별',s.types],['주제 분야별',s.categories],['발행 시간대별 (KST)',s.hours]]){
  area.append(make('h3',title));if(!groups.length){area.append(make('p','기록 없음'));continue;}
  const peak=Math.max(1,...groups.map(g=>g.mean));
  for(const g of groups){const p=make('p',g.label+' · 평균 '+fmt(g.mean)+'회 · '+g.n+'개'+(g.n<3?' (표본 부족)':''));const bar=make('progress');bar.max=peak;bar.value=g.mean;area.append(p,bar);}
 }
 const list=$('postrecords');list.replaceChildren();
 for(const r of [...rows].sort((a,b)=>b.views-a.views||b.published.localeCompare(a.published))){
  const card=make('article');card.append(make('h3',r.title),make('p',r.published.replace('T',' ')+' KST · '+r.type+' · '+r.category),make('p','24시간 '+fmt(r.views)+'회 · 검색 '+fmt(r.search)));
  const b=make('button','기록 삭제');b.type='button';b.className='secondary';b.onclick=()=>{if(confirm('이 게시물의 기록을 삭제할까요?'))persist(rows.filter(x=>identity(x)!==identity(r)));};card.append(b);list.append(card);
 }
 $('postbackup').disabled=!rows.length;
 renderStrategy();
 renderLongTerm();
}
root.marketPerformance={backupAdapter:{key:KEY,read:()=>({schema:1,posts:rows}),validate:d=>({schema:1,posts:cleanList(d)}),ready:()=>storageOK},reportRows:()=>rows.map(({title,published,type,category,views,search})=>({title,published,type,category,views,search})),dashboard:()=>{const t=Date.now();return summarize(rows.filter(r=>{const p=Date.parse(r.published+':00+09:00');return p>=t-30*86400000&&p+86400000<=t;}));}};
$('postform').onsubmit=e=>{
 e.preventDefault();
 try{
  const r=validate({title:$('posttitle').value,published:$('postdate').value,type:$('posttype').value,category:$('postcat').value,views:$('postviews').value,search:$('postsearch').value});
  if(Date.parse(r.published+':00+09:00')+86400000>Date.now())throw Error('발행 24시간이 지난 게시물만 기록하세요.');
  const old=rows.find(x=>identity(x)===identity(r));
  if(old&&!confirm('동일 게시물의 기존 기록을 수정할까요?'))return;
  const updated=validate({...r,milestones:old?.milestones});
  const next=rows.filter(x=>identity(x)!==identity(r));if(next.length>=1000)throw Error('최대 1000개 기록까지 저장할 수 있습니다.');
  status('기록 반영 완료');persist([...next,updated]);$('postform').reset();
 }catch(err){status(err.message);}
};
$('postbackup').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({schema:1,posts:rows},null,2)],{type:'application/json'}));const a=make('a');a.href=url;a.download='market_insight_posts.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('postrestore').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{if(f.size>2000000)throw Error('백업 파일 크기 제한 초과');const incoming=cleanList(JSON.parse(await f.text()));
 if(!confirm('현재 기록을 백업 파일의 기록으로 교체할까요?'))return;
 status('백업 불러오기 완료');persist(incoming);}catch(err){status(err.message);}finally{e.target.value='';}
};
$('postclear').onclick=()=>{if(confirm('이 브라우저의 게시물 성과 기록을 모두 삭제할까요?')){try{localStorage.removeItem(KEY);storageOK=true;rows=[];render();document.dispatchEvent(new Event('performancechange'));status('기록 삭제 완료');}catch(e){status('저장소 삭제 실패. 브라우저 사이트 데이터 설정을 확인하세요.');}}};
function renderLongTerm(){
 const area=$('longresults'),sel=$('longpost');if(!area||!sel)return;
 const previous=sel.value;sel.replaceChildren();const empty=make('option','기록된 게시물 선택');empty.value='';sel.append(empty);
 for(const [i,r] of rows.entries()){const o=make('option',r.title+' · '+r.published.replace('T',' '));o.value=identity(r);sel.append(o);}
 if(rows.some(r=>identity(r)===previous))sel.value=previous;
 area.replaceChildren();const x=longTerm(rows);
 for(const p of x.periods){
  const c=make('article');c.append(make('h3','발행 후 '+p.d+'일 누적'),make('p','입력 '+p.n+'/'+p.eligible+'개 · 조회수 중앙값 '+fmt(p.median)+'회'),make('p','검색 유입 중앙값 '+fmt(p.searchMedian)+'회 · '+p.searchN+'개 입력'));
  for(const g of p.groups)if(g.eligible)c.append(make('p',g.type+' · '+g.n+'/'+g.eligible+'개 · 중앙값 '+fmt(g.median)+'회'+(g.n<5?' (표본 부족)':'')));
  area.append(c);
 }
 area.append(make('h3','31~90일 추가 유입 (동일 게시물 비교)'));
 if(!x.matched.length)area.append(make('p','30일 및 90일 누적 기록을 모두 입력한 게시물이 없습니다.'));
 else for(const r of x.matched.slice(0,20))area.append(make('p',r.title+' · 추가 조회 '+fmt(r.increment)+'회 · 추가 검색 유입 '+fmt(r.searchIncrement)+'회'));
 area.append(make('small','서로 다른 기간의 중앙값을 빼지 않습니다. 같은 글의 누적 기록 차이만 계산하며 미입력 기록은 0으로 처리하지 않습니다.'));
}
if($('longform')){
 const get=()=>rows.find(r=>identity(r)===$('longpost').value);
 function loadLong(){const r=get(),d=Number($('longday').value),p=r?.milestones?.[d];$('longviews').value=p?.views??'';$('longsearch').value=p?.search??'';$('longstatus').textContent=p?'기존 누적 기록을 불러왔습니다.':'해당 기간의 누적 기록을 입력하세요.';}
 $('longpost').onchange=loadLong;$('longday').onchange=loadLong;
 $('longform').onsubmit=e=>{e.preventDefault();try{
  const r=get(),d=Number($('longday').value);if(!r)throw Error('게시물을 먼저 선택하세요.');
  if(r.milestones?.[d]&&!confirm('해당 기간 기록을 수정할까요?'))return;
  const next=setMilestone(r,d,$('longviews').value,$('longsearch').value);
  persist(rows.map(x=>identity(x)===identity(r)?next:x));$('longstatus').textContent='누적 성과 기록을 반영했습니다.';
 }catch(err){$('longstatus').textContent=err.message;}};
 $('longdelete').onclick=()=>{const r=get(),d=Number($('longday').value);if(!r?.milestones?.[d])return;if(!confirm('선택한 기간의 누적 기록만 삭제할까요?'))return;const m={...r.milestones};delete m[d];persist(rows.map(x=>identity(x)===identity(r)?validate({...r,milestones:m}):x));loadLong();};
}
render();
})(typeof window!=='undefined'?window:globalThis);
