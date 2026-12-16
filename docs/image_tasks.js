/* Local image checklist and prompts; no image generation or upload. */
'use strict';
(function(root){
 const KEY='market-insight-image-tasks-v1',COUNTS=[3,4,5,6,7,8,9,10,11,12,13,14,15],STATES=['미제작','제작 완료','검수 완료'];
 const txt=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
 function validate(p){
  if(!p||!(/^[a-zA-Z0-9_-]{1,80}$/.test(p.id||''))||!txt(p.topic,200)||!COUNTS.includes(p.chapters)||!Array.isArray(p.tasks)||p.tasks.length!==p.chapters+1)throw Error('이미지 프로젝트 형식 오류');
  return {id:p.id,topic:txt(p.topic,200),chapters:p.chapters,tasks:p.tasks.map((t,i)=>{
   if(!t||t.index!==i||!STATES.includes(t.status))throw Error('이미지 작업 형식 오류');
   return {index:i,title:txt(t.title,200),note:txt(t.note,2000),status:t.status};
  })};
 }
 function create(id,topic,chapters,titles=[]){
  return validate({id,topic,chapters,tasks:Array.from({length:chapters+1},(_,i)=>({index:i,title:i===0?'대표이미지':txt(titles[i-1],200),note:'',status:'미제작'}))});
 }
 function clean(d){
  if(!d||d.schema!==1||!Array.isArray(d.projects)||d.projects.length>100)throw Error('백업 형식 오류');
  const projects=d.projects.map(validate);if(new Set(projects.map(p=>p.id)).size!==projects.length)throw Error('중복 프로젝트 ID');
  return projects;
 }
 function summary(p){
  const tasks=validate(p).tasks;
  return {total:tasks.length,produced:tasks.filter(t=>t.status!=='미제작').length,reviewed:tasks.filter(t=>t.status==='검수 완료').length,missing:tasks.filter(t=>t.status==='미제작').map(t=>t.index),pendingReview:tasks.filter(t=>t.status==='제작 완료').map(t=>t.index)};
 }
 function prompt(p,index){
  const v=validate(p),t=v.tasks[index];if(!t)throw Error('이미지 번호 오류');
  const heading=index===0?'대표이미지':'챕터 '+index+' — '+(t.title||'실제 원고 소제목 확인 필요');
  return ['마켓 인사이트 이미지 제작 요청 V3.0','글 주제: '+v.topic,'경제 한입은 따뜻한 시간대별 분위기, 기업의 비밀은 실화 영화 포스터, 세계경제의 비밀은 역사 다큐 포스터. 실제 인물 이미지 권리 확인 및 AI 재현 표기.','제작 대상: '+heading,index===0?'대표이미지 1장. MARKET INSIGHT 브랜드, 다크 네이비·골드·화이트, 모바일에서 읽기 쉬운 짧은 제목.':'챕터 '+index+'의 별도 이미지 1장. 번호와 실제 소제목을 명확히 표기. 다른 챕터와 합친 콜라주 금지. 실제 내용에 맞는 자료형 카드·비교표·도표를 우선.', 'MARKET INSIGHT 네이비·골드·화이트 브랜드를 유지하되 주제별 독창적인 구도와 정보 시각화를 설계한다. 경제·금융은 경제 매거진과 그래프, 사회 사건은 절제된 탐사보도 편집 디자인, 기업·산업은 기술·공급망 도식, 정책·세금은 생활형 안내 카드, 인물은 스토리텔링, 국제경제는 지도·비교 도식을 활용한다. 동일한 배경에 제목만 바꾸거나 상투적인 장식을 반복하지 않는다. 대표이미지는 모바일에서 읽히는 짧은 핵심 문구와 사실에 근거한 호기심을 유발하되 과장하지 않는다. 각 챕터는 독립 이미지 1장씩, CHAPTER 01 형식의 두 자리 번호와 실제 한글 소제목 및 MARKET INSIGHT 로고를 명확하게 표시한다. 챕터별 핵심 수치·비교·흐름·Q&A 등 서로 다른 시각적 정보에 집중하고 콜라주로 합치지 않는다.', '이미지의 날짜·숫자·단위·출처·연락처는 직접 확인한 것만 넣고 가짜 증거물·수사기록·공식 문서·현장 사진을 만들지 않는다. 실제 인물이 필요한 경우 신원 및 상업적 이용·편집 허락을 확인한 실제 사진을 우선한다. 권리가 불명확하면 인물 없는 자료형 이미지로 대체한다. AI 인물·사건 삽화는 실제 사진과 혼동되지 않게 표시한다. 수사 중인 사건은 혐의와 유죄를 구분하고 피해자 존중 및 개인정보 보호를 우선한다. 타 블로그의 이미지·워터마크·본문은 무단 복제하지 않는다. 실제 결과의 한글 오탈자·숫자·날짜·출처·챕터 번호·누락을 확인하고 오류가 있으면 해당 장만 수정한다. 이미지 생성이 지원되지 않으면 기획만 제공하고 실제 생성·검수 완료라고 하지 않는다.', index===0?'이번 요청은 대표이미지만 제작.':'이번 요청의 실제 표기: CHAPTER '+String(index).padStart(2,'0')+' — '+(t.title||'실제 원고 소제목 확인 필요')+'. 이번 요청의 챕터만 제작.', '확인한 자료 및 메모 (검증 필요): '+(t.note||'입력 없음 — 실제 원고 및 공식 원문을 먼저 확인'), '수치·기준일·단위·출처는 검증된 자료만 사용하고 공식 자료 캡처나 출처를 위조하지 마세요. 확인할 수 없는 숫자는 넣지 마세요. 한 장씩 제작하고 한글 오탈자와 챕터 번호를 검수하세요.'].join('\n');
 }
 function batchPrompt(p,indices){
  const v=validate(p);
  const ids=indices===undefined?v.tasks.slice(1).map(t=>t.index):indices;
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||!v.tasks[i]))throw Error('이미지 번호 오류');
  const tasks=[...ids].sort((a,b)=>a-b).map(i=>v.tasks[i]);
  return ['마켓 인사이트 이미지 일괄 제작 V3.0','글 주제: '+v.topic,
   '이 요청에서 아래 대상 '+tasks.length+'장 전부를 개별 저장 가능한 이미지로 제공한다. 임의 분할, 콜라주, 번호 누락 금지. 대표이미지는 별도 대상일 때만 제작.',
   '챕터 번호 CHAPTER 01~'+String(v.chapters).padStart(2,'0')+' 형식 및 실제 소제목 유지. 소제목 미확인 시 원문 확인 필요로 표시하고 임의 생성하지 않는다.',
   'MARKET INSIGHT 네이비·골드·화이트 브랜드, 모바일 가독성, 주제별 독창적 구도, 장마다 새로운 정보. 검증된 공식 자료·수치·기준일만 사용.',
   '실제 인물은 신원 및 상업 이용·편집 허락 확인된 실제 사진 우선. 권리 불명확 시 인물 없는 자료형으로 대체. AI 삽화는 표시하고 허위 사건 합성 금지.',
   '제미나이 기획 검토가 실제 실행된 경우 결과를 참고하되 검증된 사실과 원문 제목을 우선한다.',
   ...tasks.map(t=>(t.index===0?'대표이미지':'CHAPTER '+String(t.index).padStart(2,'0')+' — '+(t.title||'실제 원고 소제목 확인 필요'))+' | '+(t.note||'원고 및 공식 자료 확인 필요')),
   '실제 이미지별 번호·제목·내용·수치·오탈자·개별 파일을 검수한다. 도구 한도나 오류로 미완료인 번호는 명시하고 완료를 주장하지 않는다.'].join('\n');
 }
 if(typeof module==='object'&&module.exports){module.exports={create,validate,clean,summary,prompt,batchPrompt};return;}
 const $=id=>document.getElementById(id);if(!$('imageform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 let projects=[],active='',storageOK=true;
 const msg=t=>{$('imagestatus').textContent=t;};
 try{const raw=localStorage.getItem(KEY);if(raw)projects=clean(JSON.parse(raw));}catch{storageOK=false;msg('기록 읽기 실패. 임시 모드로 실행하며 기존 저장소는 덮어쓰지 않습니다.');}
 function persist(next){if(storageOK){try{localStorage.setItem(KEY,JSON.stringify({schema:1,projects:next}));}catch{storageOK=false;msg('저장 실패: 현재 화면의 기록을 백업하세요.');}}projects=next;render();document.dispatchEvent(new Event('imagestaskchange'));}
 function change(p,index,patch){persist(projects.map(x=>x.id===p.id?validate({...x,tasks:x.tasks.map(t=>t.index===index?{...t,...patch}:t)}):x));}
 async function copy(s){try{await navigator.clipboard.writeText(s);msg('제작 요청문 복사 완료');}catch{ $('imageprompt').textContent=s;msg('자동 복사 실패. 아래 요청문을 직접 복사하세요.');}}
 function render(){
  const select=$('imageproject'),area=$('imagelist');select.replaceChildren();area.replaceChildren();$('imageprompt').textContent='';
  if(!projects.some(p=>p.id===active))active=projects[0]?.id||'';
  for(const p of projects){const o=make('option',p.topic);o.value=p.id;select.append(o);}select.value=active;
  const p=projects.find(x=>x.id===active);
  $('imagemissing').disabled=!p||!summary(p).missing.length;$('imagedelete').disabled=!p;
  if(!p){$('imageprogress').textContent='등록된 이미지 프로젝트 없음';return;}
  const s=summary(p);$('imageprogress').textContent='제작 '+s.produced+'/'+s.total+' · 검수 '+s.reviewed+'/'+s.total+' · 미제작 '+s.missing.length+'장';
  for(const t of p.tasks){
   const card=make('article');card.append(make('h3',t.index===0?'대표이미지':'챕터 '+t.index));
   const title=make('input');title.type='text';title.maxLength=200;title.value=t.title;title.placeholder='실제 챕터 제목';title.setAttribute('aria-label','챕터 제목');
   const note=make('textarea');note.rows=3;note.maxLength=2000;note.value=t.note;note.placeholder='검증된 내용, 출처, 기준일, 이미지 구성 메모';note.setAttribute('aria-label','자료 및 이미지 메모');
   const state=make('select');state.setAttribute('aria-label','제작 상태');for(const k of STATES){const o=make('option',k);o.value=k;state.append(o);}state.value=t.status;
   const save=make('button','작업 내용 저장');save.type='button';save.onclick=()=>{msg('작업 기록 반영');change(p,t.index,{title:title.value,note:note.value,status:state.value});};
   const b=make('button','이 이미지 요청문 복사');b.type='button';b.className='secondary';b.onclick=()=>{const draft=validate({...p,tasks:p.tasks.map(x=>x.index===t.index?{...x,title:title.value,note:note.value,status:state.value}:x)});copy(prompt(draft,t.index));};
   card.append(title,note,state,save,b);area.append(card);
  }
 }
 root.marketImageTasks={openProject:id=>{if(!projects.some(p=>p.id===id))return;if(!confirm('이미지 관리 화면에 저장하지 않은 작업 메모가 있다면 먼저 저장하세요. 선택 프로젝트를 열까요?'))return;active=id;render();$('imagetasks').scrollIntoView({block:'start'});},backupAdapter:{key:KEY,read:()=>({schema:1,projects}),validate:d=>({schema:1,projects:clean(d)}),ready:()=>storageOK},setTopic:(topic,chapters)=>{$('imagetopic').value=String(topic).slice(0,200);if(COUNTS.includes(chapters))$('imagecount').value=String(chapters);$('imageform').scrollIntoView({block:'start'});}};
 $('imageform').onsubmit=e=>{e.preventDefault();try{if(projects.length>=100)throw Error('최대 100개 프로젝트');const id=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);const p=create(id,$('imagetopic').value,Number($('imagecount').value),$('imageheadings').value.split(/\r?\n/));active=p.id;msg('프로젝트 등록 완료');persist([p,...projects]);$('imageform').reset();}catch(err){msg(err.message);}};
 $('imageproject').onchange=()=>{active=$('imageproject').value;render();};
 const allButton=make('button','전체 챕터 일괄 요청문 복사');allButton.type='button';allButton.className='secondary';$('imagemissing').after(allButton);allButton.onclick=()=>{const p=projects.find(x=>x.id===active);if(p)copy(batchPrompt(p));else msg('이미지 프로젝트를 먼저 선택하세요.');};
 $('imagemissing').onclick=()=>{const p=projects.find(x=>x.id===active);if(p)copy(batchPrompt(p,summary(p).missing));};
 $('imagedelete').onclick=()=>{if(active&&confirm('선택 이미지 프로젝트를 삭제할까요?'))persist(projects.filter(p=>p.id!==active));};
 $('imagebackup').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({schema:1,projects},null,2)],{type:'application/json'}));const a=make('a');a.href=u;a.download='market_insight_image_tasks.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 $('imagerestore').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>10000000)throw Error('백업 파일 크기 제한');const incoming=clean(JSON.parse(await f.text()));if(confirm('기존 이미지 프로젝트를 백업 내용으로 교체할까요?')){active='';msg('복원 완료');persist(incoming);}}catch(err){msg(err.message);}finally{e.target.value='';}};
 render();
})(typeof window!=='undefined'?window:globalThis);
