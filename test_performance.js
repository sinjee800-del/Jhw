'use strict';
const assert=require('node:assert/strict');
const {validate,cleanList,summarize,identity}=require('./docs/performance.js');
const r={title:'테스트 글',published:'2026-12-10T17:39',type:'검색형',category:'사회 이슈',views:'100',search:'80'};
const a=validate(r);
assert.equal(a.views,100);
assert.equal(a.search,80);
assert.equal(validate({...r,search:''}).search,null);
for(const invalid of [{views:'-1'},{search:'101'},{published:'2026-02-30T12:00'},{views:''},{type:'잘못된 값'}]){
 assert.throws(()=>validate({...r,...invalid}));
}
const b=validate({...r,title:'다른 글',published:'2026-12-11T18:00',views:50,search:null});
const s=summarize([a,b]);
assert.equal(s.mean,75);
assert.equal(s.searchShare,80);
assert.equal(s.searchN,1);
assert.equal(s.hours[0].label,'12~17시');
assert.equal(s.hours[1].label,'18~23시');
assert.equal(summarize([]).mean,null);
assert.equal(summarize([validate({...r,views:0,search:0})]).searchShare,null);
assert.equal(cleanList({schema:1,posts:[a,b]}).length,2);
assert.throws(()=>cleanList({schema:1,posts:[a,a]}));
assert.equal(identity(a),identity({...a,title:' 테스트 글 '}));
console.log('Post performance tests passed');
