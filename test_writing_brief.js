'use strict';
const assert=require('node:assert/strict');
const {build,sources}=require('./docs/writing_brief.js');
const opts={topic:'국민연금',chapters:8,mode:'검색형',kind:'정책·제도',facts:'검증 전 메모',sources:[{title:'공식 후보',url:'https://www.nps.or.kr/'},{url:'javascript:alert(1)'},{url:'https://www.nps.or.kr/'}],related:[{title:'기존 글',url:'https://blog.naver.com/jhw93_/123'},{title:'외부 글',url:'https://blog.naver.com/other/123'}]};
const b=build(opts);
assert.ok(b.includes('챕터별 별도 이미지 8장'));
assert.ok(b.includes('검증 전 메모'));
assert.ok(b.includes('https://blog.naver.com/jhw93_/123'));
assert.ok(!b.includes('https://blog.naver.com/other/123'));
assert.ok(!b.includes('javascript:'));
assert.equal(sources(opts.sources).length,1);
assert.ok(!build({...opts,demo:true}).includes('검증 전 메모'));
assert.throws(()=>build({...opts,chapters:16}));
assert.ok(build({...opts,chapters:15}).includes('본문 챕터 수: 15'));
assert.ok(build({...opts,chapters:3}).includes('본문 챕터 수: 3'));
assert.throws(()=>build({...opts,mode:'invalid'}));
assert.throws(()=>build({...opts,topic:''}));
assert.ok(build({topic:'환율'}).includes('직접 조사 필요'));
console.log('Writing brief tests passed');

assert.ok(b.includes('V4.8'));
assert.ok(b.includes('가로형/Markdown 표 대신 세로형'));
assert.ok(b.includes('독창적인 구도'));
assert.ok(b.includes('CHAPTER 01'));
assert.ok(b.includes('가짜 증거물'));

assert.ok(b.includes('사용자 별도 요청 전까지 제외'));
