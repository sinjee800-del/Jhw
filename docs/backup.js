/* User-initiated local export/import. No network requests. */
'use strict';
(function(root){
 const MODULES=[
  {id:'planner',name:'글감·발행 계획',api:'marketPlanner',field:'items',key:'market-insight-planner-v1'},
  {id:'performance',name:'게시물 성과',api:'marketPerformance',field:'posts',key:'market-insight-post-performance-v1'},
  {id:'revenue',name:'애드포스트 수익·목표',api:'marketRevenue',field:'rows',key:'market-insight-revenue-v1'},
  {id:'images',name:'이미지 작업',api:'marketImageTasks',field:'projects',key:'market-insight-image-tasks-v1'},
  {id:'traffic',name:'검색 유입',api:'marketSearchTraffic',field:'rows',key:'market-insight-search-traffic-v1'},
  {id:'editorial',name:'갱신·검색 노출',api:'marketEditorialPro',field:'items',key:'market-insight-editorial-pro-v1'}
 ];
 function adapterFor(adapters,m){
  const a=adapters[m.id];
  if(!a||a.key!==m.key||typeof a.validate!=='function')throw Error(m.name+' 모듈을 확인할 수 없습니다.');
  return a;
 }
 function validate(input,adapters){
  if(!input||![1,2].includes(input.schema)||input.format!=='market-insight-backup'||typeof input.created_at!=='string'||!Number.isFinite(Date.parse(input.created_at))||!input.data||typeof input.data!=='object'||Array.isArray(input.data))throw Error('지원하지 않는 통합 백업 형식입니다.');
  const data={},modules=input.schema===1?MODULES.slice(0,5):MODULES;
  for(const m of modules){
   if(!Object.hasOwn(input.data,m.id))throw Error(m.name+' 기록이 누락되었습니다.');
   try{data[m.id]=adapterFor(adapters,m).validate(input.data[m.id]);}catch(e){throw Error(m.name+': '+e.message);}
  }
  if(Object.keys(input.data).length!==modules.length)throw Error('지원하지 않는 추가 데이터가 있습니다.');
  return {schema:input.schema,format:'market-insight-backup',created_at:input.created_at,data};
 }
 function collect(adapters,now=Date.now()){
  const data={};
  for(const m of MODULES){const a=adapterFor(adapters,m);data[m.id]=a.read();}
  return validate({schema:2,format:'market-insight-backup',created_at:new Date(now).toISOString(),data},adapters);
 }
 function counts(backup){return MODULES.filter(m=>Object.hasOwn(backup.data,m.id)).map(m=>({id:m.id,name:m.name,n:backup.data[m.id][m.field].length}));}
 function restore(input,adapters,storage){
  const v=validate(input,adapters),previous=new Map(),written=[],modules=MODULES.filter(m=>Object.hasOwn(v.data,m.id));
  for(const m of modules){
   if(!adapterFor(adapters,m).ready())throw Error(m.name+' 저장소가 임시 모드입니다. 개별 백업 후 저장소 문제를 해결하세요.');
   previous.set(m.key,storage.getItem(m.key));
  }
  try{
   for(const m of modules){storage.setItem(m.key,JSON.stringify(v.data[m.id]));written.push(m.key);}
  }catch(err){
   let failed=false;
   for(const key of written.reverse()){try{const old=previous.get(key);if(old===null)storage.removeItem(key);else storage.setItem(key,old);}catch{failed=true;}}
   throw Error(failed?'복원 실패 및 일부 원상 복구 실패. 백업 파일을 보존하고 개별 기록을 확인하세요.':'복원 실패. 변경된 저장소를 이전 상태로 되돌렸습니다.');
  }
  return counts(v);
 }
 if(typeof module==='object'&&module.exports){module.exports={MODULES,validate,collect,counts,restore};return;}
 const $=id=>document.getElementById(id);if(!$('allbackup'))return;
 const adapters=()=>Object.fromEntries(MODULES.map(m=>[m.id,root[m.api]?.backupAdapter]));
 const msg=t=>{$('backupstatus').textContent=t;};
 let incoming=null;
 function download(b){
  const blob=new Blob([JSON.stringify(b,null,2)],{type:'application/json'});
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download='market_insight_backup_'+b.created_at.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 $('allbackup').onclick=()=>{try{const b=collect(adapters());download(b);msg('현재 화면의 6개 모듈 기록 백업 파일을 생성했습니다. 저장된 파일을 확인하세요. 임시 모드 기록도 포함됩니다.');}catch(e){msg(e.message);}};
 function preview(b){
  const current=collect(adapters()),area=$('backuppreview');area.replaceChildren();
  const label=document.createElement('p');label.textContent='백업 생성 시각: '+new Date(b.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' (KST)';area.append(label);
  const a=counts(current),n=counts(b);
  for(let i=0;i<n.length;i++){const p=document.createElement('p');p.textContent=n[i].name+': 현재 '+a[i].n+'개 → 백업 '+n[i].n+'개';area.append(p);}
  if(b.schema===1){const legacy=document.createElement('p');legacy.textContent='이전 5개 모듈 형식: 현재 갱신·검색 노출 기록은 교체하지 않습니다.';area.append(legacy);}
  const goal=document.createElement('p');goal.textContent='월 수익 목표: '+current.data.revenue.goal+'원 → '+b.data.revenue.goal+'원';area.append(goal);
 }
 $('allrestore').onchange=async e=>{
  incoming=null;$('backupapply').disabled=true;$('backuppreview').replaceChildren();
  const f=e.target.files[0];if(!f)return;
  try{if(f.size>20000000)throw Error('백업 파일 크기 제한(20MB)');const b=validate(JSON.parse(await f.text()),adapters());preview(b);incoming=b;$('backupapply').disabled=false;msg('검증 완료. 복원 시 '+counts(b).length+'개 모듈을 교체합니다.');}catch(err){msg(err.message);}finally{e.target.value='';}
 };
 $('backupapply').onclick=()=>{
  if(!incoming)return;
  try{
   preview(incoming);
   if(!confirm('현재 기록을 먼저 백업하고 다른 마켓 인사이트 창을 닫았나요? 백업에 포함된 기록을 교체하고 새로고침합니다.'))return;
   restore(incoming,adapters(),localStorage);
   incoming=null;$('backupapply').disabled=true;msg('복원 저장 완료. 새로고침합니다.');location.reload();
  }catch(err){msg(err.message);}
 };
 window.addEventListener('storage',e=>{if(e.key===null||MODULES.some(m=>m.key===e.key)){incoming=null;$('backupapply').disabled=true;msg('다른 창에서 기록이 변경되었습니다. 저장하지 않은 입력을 확인하고 새로고침하세요.');}});
})(typeof window!=='undefined'?window:globalThis);
