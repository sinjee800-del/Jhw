/* Follow-up candidates from dated public metadata only. */
'use strict';
(function(root){
 const official=['rba.gov.au','census.gov','boj.or.jp','bankofengland.co.uk','bankofcanada.ca','bok.or.kr','federalreserve.gov','bls.gov','bea.gov','ecb.europa.eu','moel.go.kr','moef.go.kr','kostat.go.kr','nps.or.kr','mohw.go.kr','law.go.kr','dart.fss.or.kr'];
 const norm=s=>String(s||'').toLowerCase().replace(/[^가-힣a-z0-9]/g,'');
 function officialUrl(s){try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||!official.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return '';u.hash='';return u.href;}catch{return '';}}
 function dated(s){return typeof s==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;}
 function candidates(snapshot,posts,asof=Date.now()){
  if(!snapshot||!Array.isArray(snapshot.candidates)||!Array.isArray(posts))return [];
  const collected=dated(snapshot.collected_at);
  if(!Number.isFinite(collected)||collected>asof+60000||asof-collected>48*3600000)return [];
  const rows=[];
  for(const r of snapshot.candidates){
   const k=norm(r.keyword);if(k.length<2)continue;
   const related=posts.filter(p=>norm(p.title).includes(k)&&Number.isFinite(dated(p.date))&&dated(p.date)<=collected).sort((a,b)=>dated(b.date)-dated(a.date));
   if(!related.length)continue;
   const old=related[0], cutoff=dated(old.date);
   const seen=new Set(),fresh=[];
   for(const a of r.articles||[]){
    const url=officialUrl(a.url),t=dated(a.date),title=norm(a.title);
    if(!url||!title||!Number.isFinite(t)||t<=cutoff||t>collected||asof-t>48*3600000||seen.has(url)||related.some(p=>norm(p.title)===title))continue;
    seen.add(url);fresh.push({...a,url});
   }
   fresh.sort((a,b)=>dated(b.date)-dated(a.date));
   if(fresh.length)rows.push({keyword:r.keyword,old,articles:fresh});
  }
  rows.sort((a,b)=>dated(b.articles[0].date)-dated(a.articles[0].date)||b.articles.length-a.articles.length);
  const used=new Set(),result=[];
  for(const r of rows){const unique=r.articles.filter(a=>!used.has(a.url));if(!unique.length)continue;unique.forEach(a=>used.add(a.url));result.push({...r,articles:unique});if(result.length===5)break;}
  return result;
 }
 function prompt(r){return ['마켓 인사이트 후속 글 검토 요청','주제: '+r.keyword,'기존 글: '+r.old.title+' | '+r.old.url+' | '+r.old.date,'후속 공식 자료 후보:',...r.articles.map(a=>a.title+' | '+a.date+' | '+a.url),'기존 글 본문과 새 공식 원문을 직접 대조하여 실제로 달라진 사실·수치·시행일만 정리해. 단순 재보도라면 발행하지 말고 이유를 알려줘. 새 내용이 확인되면 검색형 제목, 해요체, 챕터별 자료 이미지 기획 및 기존 글 내부 링크를 포함해. 확인되지 않은 내용을 만들지 마.'].join('\n');}
 const api={candidates,officialUrl,prompt};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.marketFollowup=api;
})(typeof window!=='undefined'?window:globalThis);
