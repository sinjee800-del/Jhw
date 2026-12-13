/* Local editorial planner: no network, no automatic publishing. */
'use strict';
(function(){
const KEY='market-insight-planner-v1';
const STATES=['보관','작성 중','검증 중','발행 완료'];
const TYPES=['검색형','홈피드형','장기 정보형','기타'];
const normalize=s=>String(s||'').toLowerCase().replace(/[^가-힣a-z0-9]/g,'');
const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
function dateOK(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
function safeLink(v){if(!v)return '';try{const u=new URL(v);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{}throw Error('원문 주소를 확인하세요.');}
function validate(x){
 if(!x||typeof x!=='object')throw Error('기록 형식 오류');
 const title=typeof x.title==='string'?x.title.trim():'';
 if(!title||title.length>200||!normalize(title))throw Error('글감 제목을 입력하세요 (최대 200자).');
 if(typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(x.id))throw Error('기록 ID 오류');
 if(!STATES.includes(x.status)||!TYPES.includes(x.type)||!dateOK(x.planned))throw Error('상태, 유형, 계획일 확인');
 const published=x.status==='발행 완료'?x.published:'';
 if(x.status==='발행 완료'&&!dateOK(published))throw Error('실제 발행일을 입력하세요.');
 const note=typeof x.note==='string'?x.note.slice(0,3000):'';
 return {id:x.id,title,type:x.type,status:x.status,planned:x.planned,published,source:safeLink(x.source),note};
}
function cleanList(data){
 if(!data||data.schema!==1||!Array.isArray(data.items)||data.items.length>500)throw Error('지원하지 않는 백업 형식 (최대 500개)');
 const ids=new Set();return data.items.map(validate).map(x=>{if(ids.has(x.id))throw Error('중복 ID');ids.add(x.id);return x;});
}
function duplicate(k,items){
 const key=normalize(k);
 return key.length>=2&&items.some(r=>{const n=normalize(r.title);return n.length>=2&&(n.includes(key)||key.includes(n));});
}
function weekly(items,asof=Date.now()){
 const today=day(asof),start=day(asof-6*86400000);
 const published=items.filter(r=>r.status==='발행 완료'&&r.published>=start&&r.published<=today);
 const planned=items.filter(r=>r.status!=='발행 완료'&&r.planned>=start&&r.planned<=today);
 const types=Object.fromEntries(TYPES.map(t=>[t,published.filter(r=>r.type===t).length]));
 return {today,start,published:published.length,planned:planned.length,overdue:items.filter(r=>r.status!=='발행 완료'&&r.planned<today).length,types};
}
if(typeof module==='object'&&module.exports){module.exports={validate,cleanList,weekly,duplicate,day};return;}
const $=id=>document.getElementById(id);
if(!$('plannerform'))return;
let items=[],storageOK=true,editing='';
const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const msg=t=>{$('plannerstatus').textContent=t;};
try{const raw=localStorage.getItem(KEY);if(raw)items=cleanList(JSON.parse(raw));}catch(e){storageOK=false;msg('저장된 글감 읽기 실패. 기존 저장소를 덮어쓰지 않고 임시 모드로 동작합니다.');}
function persist(next){
 if(storageOK){try{localStorage.setItem(KEY,JSON.stringify({schema:1,items:next}));}catch(e){storageOK=false;msg('브라우저 저장 실패. 현재 화면의 글감을 백업하세요.');}}
 items=next;render();document.dispatchEvent(new Event('plannerchange'));
}
function reset(){editing='';$('plannerform').reset();$('plannerdate').value=day(Date.now());$('plannerpublished').value='';$('plannerpublished').disabled=true;$('plannersubmit').textContent='글감 저장';}
function edit(r){
 editing=r.id;$('plannertitle').value=r.title;$('plannerdate').value=r.planned;$('plannertype').value=r.type;$('plannerstate').value=r.status;
 $('plannerpublished').disabled=r.status!=='발행 완료';$('plannerpublished').value=r.published;$('plannersource').value=r.source;$('plannernote').value=r.note;$('plannersubmit').textContent='기록 수정';$('plannerform').scrollIntoView({block:'start'});
}
function render(){
 const w=weekly(items),box=$('plannerweek');box.replaceChildren(make('p',w.start+' ~ '+w.today+' (KST 최근 7일)'),make('p','발행 완료 '+w.published+'개 · 기간 내 미완료 '+w.planned+'개 · 계획일 경과 '+w.overdue+'개'));
 for(const t of TYPES)box.append(make('p',t+' '+w.types[t]+'개'+(w.published?' · '+Math.round(100*w.types[t]/w.published)+'%':'')));
 box.append(make('small','발행 상태와 실제 발행일을 직접 기록한 결과입니다. 조회수 분석과 별개입니다.'));
 const filter=$('plannerfilter').value,area=$('plannerlist');area.replaceChildren();
 const shown=items.filter(r=>filter==='전체'||(filter==='오늘 계획'?r.planned===w.today:r.status===filter)).sort((a,b)=>a.planned.localeCompare(b.planned)||a.title.localeCompare(b.title,'ko'));
 if(!shown.length)area.append(make('p','표시할 글감이 없습니다.'));
 for(const r of shown){
  const card=make('article');card.append(make('h3',r.title),make('p',r.planned+' · '+r.type+' · '+r.status+(r.published?' · 실제 발행 '+r.published:'')));
  if(r.note)card.append(make('p',r.note));
  if(r.source){const a=make('a','원문 후보');a.href=r.source;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}
  const buttons=make('div');buttons.className='actions';
  for(const [label,fn] of [['수정',()=>edit(r)],['삭제',()=>{if(confirm('이 글감을 삭제할까요?')){if(editing===r.id)reset();persist(items.filter(x=>x.id!==r.id));}}]]){const b=make('button',label);b.type='button';b.className='secondary';b.onclick=fn;buttons.append(b);}
  card.append(buttons);area.append(card);
 }
 $('plannerbackup').disabled=!items.length;
}
window.marketPlanner={openItem:id=>{const p=items.find(r=>r.id===id);if(!p)return;if($('plannertitle').value.trim()&&!confirm('현재 입력 중인 글감 내용을 교체할까요?'))return;edit(p);},backupAdapter:{key:KEY,read:()=>({schema:1,items}),validate:d=>({schema:1,items:cleanList(d)}),ready:()=>storageOK},reportRows:()=>items.map(({title,type,status,planned,published})=>({title,type,status,planned,published})),dashboard:()=>({count:items.length,week:weekly(items),today:items.filter(r=>r.planned===day(Date.now())&&r.status!=='발행 완료').map(r=>({title:r.title,status:r.status}))}),publishedTitles:()=>items.filter(r=>r.status==='발행 완료').map(r=>r.title),
 addTopic:(title,source='',planned='')=>{reset();if(dateOK(planned))$('plannerdate').value=planned;$('plannertitle').value=String(title).slice(0,200);$('plannersource').value=source||'';$('plannerform').scrollIntoView({block:'start'});msg('글감의 계획일과 유형을 선택하고 저장하세요.');}};
$('plannerstate').onchange=()=>{$('plannerpublished').disabled=$('plannerstate').value!=='발행 완료';if($('plannerpublished').disabled)$('plannerpublished').value='';};
$('plannerform').onsubmit=e=>{
 e.preventDefault();
 try{
  const id=editing||('p'+Date.now().toString(36)+Math.random().toString(36).slice(2,10));
  const r=validate({id,title:$('plannertitle').value,type:$('plannertype').value,status:$('plannerstate').value,planned:$('plannerdate').value,published:$('plannerpublished').value,source:$('plannersource').value.trim(),note:$('plannernote').value});
  if(r.published&&r.published>day(Date.now()))throw Error('미래 날짜는 실제 발행일로 등록할 수 없습니다.');
  const next=items.filter(x=>x.id!==id);
  if(next.length>=500)throw Error('최대 500개 글감까지 저장할 수 있습니다.');
  if(duplicate(r.title,next)&&!confirm('비슷한 글감이 있습니다. 새 정보인지 확인하고 저장할까요?'))return;
  msg('글감 기록 반영 완료');persist([...next,r]);reset();
 }catch(e){msg(e.message);}
};
$('plannercancel').onclick=reset;$('plannerfilter').onchange=render;
$('plannerbackup').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({schema:1,items},null,2)],{type:'application/json'}));const a=make('a');a.href=u;a.download='market_insight_planner.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
$('plannerrestore').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>3000000)throw Error('파일 크기 제한');const next=cleanList(JSON.parse(await f.text()));if(confirm('기존 글감 기록을 백업 내용으로 교체할까요?')){reset();msg('복원 완료');persist(next);}}catch(err){msg(err.message);}finally{e.target.value='';}};
$('plannerclear').onclick=()=>{if(confirm('이 기기의 모든 글감 기록을 삭제할까요?')){try{localStorage.removeItem(KEY);storageOK=true;items=[];reset();render();document.dispatchEvent(new Event('plannerchange'));msg('삭제 완료');}catch(e){msg('저장소 삭제 실패');}}};
reset();render();document.dispatchEvent(new Event('plannerchange'));
})();
