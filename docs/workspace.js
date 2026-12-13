/* One workspace over existing records; no new storage or automatic publishing. */
'use strict';
(function(root){
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const TYPES={'검색형':'검색형','홈피드형':'홈피드형','장기 정보형':'장기 정보형','기타':'통합형'};
 function overview(item,images=[],posts=[]){
  if(!item||!item.id||!norm(item.title))return null;
  const key=norm(item.title);
  const projects=images.filter(p=>norm(p.topic)===key).map(p=>({id:p.id,chapters:p.chapters,total:p.tasks.length,produced:p.tasks.filter(t=>t.status!=='미제작').length,reviewed:p.tasks.filter(t=>t.status==='검수 완료').length}));
  const performance=item.status==='발행 완료'?posts.filter(p=>norm(p.title)===key&&p.published.slice(0,10)===item.published):[];
  return {title:item.title,status:item.status,planned:item.planned,published:item.published||'',projects,performance:performance.map(p=>({published:p.published,views:p.views})),mode:TYPES[item.type]||'통합형'};
 }
 function request(item,options={}){
  if(!item||!norm(item.title))throw Error('글감을 선택하세요.');
  return {topic:item.title,mode:TYPES[item.type]||'통합형',kind:options.kind||'경제·시장',chapters:Number(options.chapters||10),facts:'',sources:item.source?[{title:'보관한 원문 후보',url:item.source}]:[],related:options.related||[]};
 }
 if(typeof module==='object'&&module.exports){module.exports={overview,request};return;}
 const $=id=>document.getElementById(id);if(!$('worktopic'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const planner=()=>root.marketPlanner?.backupAdapter?.read()?.items||[];
 const images=()=>root.marketImageTasks?.backupAdapter?.read()?.projects||[];
 const posts=()=>root.marketPerformance?.reportRows?.()||[];
 let active='',imageId=null,generated='';
 const msg=s=>{$('workstatus').textContent=s;};
 function selected(){return planner().find(p=>p.id===active);}
 function clear(){generated='';$('workprompt').textContent='';$('workcopy').disabled=true;}
 function render(){
  const items=planner(),s=$('worktopic'),area=$('workoverview');s.replaceChildren();area.replaceChildren();clear();
  const empty=make('option','저장한 글감 선택');empty.value='';s.append(empty);
  for(const p of [...items].sort((a,b)=>Number(a.status==='발행 완료')-Number(b.status==='발행 완료')||a.planned.localeCompare(b.planned))){const o=make('option',p.title+' · '+p.status);o.value=p.id;s.append(o);}
  if(!items.some(p=>p.id===active))active='';s.value=active;
  const item=selected(),v=overview(item,images(),posts());
  for(const id of ['worksearch','workbrief','workimage','workreview','workedit'])$(id).disabled=!v;
  $('workperformance').disabled=!v||v.status!=='발행 완료';
  const img=$('workimagechoice');img.replaceChildren();const none=make('option','새 프로젝트 준비 / 미선택');none.value='';img.append(none);
  if(!v){area.append(make('p','보관함에서 글감을 먼저 저장한 뒤 선택하세요.'));return;}
  area.append(make('h3',v.title),make('p','직접 기록 상태: '+v.status+' · 계획일 '+v.planned+(v.published?' · 실제 발행일 '+v.published:'')));
  for(const p of v.projects){const o=make('option',p.chapters+'챕터 · 검수 '+p.reviewed+'/'+p.total+' · '+p.id.slice(-8));o.value=p.id;img.append(o);}
  if(imageId===null)imageId=v.projects.length===1?v.projects[0].id:'';else if(imageId&&!v.projects.some(p=>p.id===imageId))imageId='';img.value=imageId;
  const p=v.projects.find(x=>x.id===imageId);
  area.append(make('p',p?'이미지 작업 기록: 제작 '+p.produced+'/'+p.total+' · 검수 '+p.reviewed+'/'+p.total:v.projects.length>1?'같은 제목의 이미지 프로젝트가 여러 개입니다. 직접 선택하세요.':'일치하는 이미지 프로젝트 미선택'));
  area.append(make('p',v.performance.length===1?'동일 제목·날짜 성과 기록: 첫 24시간 '+v.performance[0].views+'회':v.performance.length>1?'같은 제목·날짜 성과 기록 여러 개: 직접 확인 필요':'일치하는 첫 24시간 성과 기록 없음'));
  area.append(make('small','제목의 직접 일치로 연결한 후보입니다. 실제 원고·이미지·사실 확인과 발행 여부는 직접 검증하세요.'));
 }
 $('worktopic').onchange=()=>{active=$('worktopic').value;imageId=null;render();};
 $('workimagechoice').onchange=()=>{imageId=$('workimagechoice').value;render();};
 for(const id of ['workchapters','workkind'])$(id).onchange=clear;
 $('worksearch').onclick=()=>{const p=selected();if(p)root.marketSourceSearch?.setKeyword(p.title);};
 $('workbrief').onclick=()=>{try{const p=selected();if(!p)return;generated=root.marketWritingBrief.build(request(p,{chapters:$('workchapters').value,kind:$('workkind').value,related:root.marketWorkspaceRelated?.(p.title)||[]}));$('workprompt').textContent=generated;$('workcopy').disabled=false;msg('보관 글감의 원고 제작 요청문을 만들었습니다. 최신 원문은 별도 확인하세요.');}catch(e){msg(e.message);}};
 $('workcopy').onclick=async()=>{if(!generated)return;try{await navigator.clipboard.writeText(generated);msg('요청문 복사 완료');}catch{msg('아래 요청문을 직접 복사하세요.');}};
 $('workimage').onclick=()=>{const p=selected();if(!p)return;if(imageId)root.marketImageTasks?.openProject?.(imageId);else {if($('imagetopic').value.trim()&&!confirm('현재 이미지 프로젝트 등록 제목을 교체할까요?'))return;root.marketImageTasks?.setTopic(p.title,Number($('workchapters').value));}};
 $('workreview').onclick=()=>{const p=selected();if(!p)return;const img=images().find(x=>x.id===imageId);root.marketPreflight?.openWorkspace?.(p.title,img?.chapters||Number($('workchapters').value),img?.id||'');};
 $('workedit').onclick=()=>{const p=selected();if(p)root.marketPlanner?.openItem?.(p.id);};
 $('workperformance').onclick=()=>{const p=selected();if(!p||p.status!=='발행 완료')return;if([...$('postform').querySelectorAll('input')].some(x=>x.value)&&!confirm('현재 성과 입력 내용을 교체할까요?'))return;$('postform').reset();$('posttitle').value=p.title;$('posttype').value=p.type;$('poststatus').textContent='실제 발행 시각과 첫 24시간 조회수를 직접 입력하세요. 발행일 기록: '+p.published;$('postform').scrollIntoView({block:'start'});};
 root.marketWorkspace={select:id=>{active=id;imageId=null;render();$('workspace').scrollIntoView({block:'start'});}};
 for(const e of ['plannerchange','performancechange','imagestaskchange'])document.addEventListener(e,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
