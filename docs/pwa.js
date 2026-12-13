/* Install and offline status; no account permissions or notifications. */
'use strict';
(function(){
 const $=id=>document.getElementById(id);
 const button=$('pwainstall'),status=$('pwastatus'),net=$('pwanetwork');
 if(!button||!status||!net)return;
 let pending=null;
 function network(){net.textContent=navigator.onLine?'온라인 상태 · 공개 자료는 별도 수집 시각 확인':'오프라인 상태 · 공개 뉴스와 경제 일정은 새로 불러올 수 없습니다. 개인 기록은 이 기기에 남아 있습니다.';}
 network();window.addEventListener('online',network);window.addEventListener('offline',network);
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;button.hidden=false;status.textContent='이 브라우저에서 앱 설치를 지원합니다.';});
 button.onclick=async()=>{if(!pending)return;const p=pending;pending=null;button.hidden=true;try{await p.prompt();const r=await p.userChoice;status.textContent=r.outcome==='accepted'?'설치 요청을 수락했습니다. 홈 화면을 확인하세요.':'설치가 취소되었습니다.';}catch{status.textContent='브라우저 메뉴에서 설치를 시도하세요.';}};
 window.addEventListener('appinstalled',()=>{pending=null;button.hidden=true;status.textContent='앱 설치가 확인되었습니다.';});
 if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true){status.textContent='앱 모드로 실행 중입니다.';button.hidden=true;}
 if(!('serviceWorker' in navigator)){status.textContent='이 브라우저는 오프라인 앱 기능을 지원하지 않습니다.';return;}
 navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
  const notice=()=>{$('pwaupdate').textContent='새 앱 버전 준비 완료. 저장하지 않은 입력을 마친 뒤 모든 마켓 인사이트 창을 닫고 다시 실행하세요.';};
  if(reg.waiting)notice();
  reg.addEventListener('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)notice();});});
  navigator.serviceWorker.ready.then(()=>{$('pwaoffline').textContent='오프라인 화면 준비 완료. 공개 자료는 인터넷 연결이 필요합니다.';});
 }).catch(()=>{$('pwaoffline').textContent='오프라인 준비 실패. 일반 웹으로 계속 이용할 수 있습니다.';});
})();
