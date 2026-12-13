'use strict';
const assert=require('node:assert/strict');
const {validate,clean,summarize,monthly,day,insights,revenueDrivers}=require('./docs/revenue.js');
const t=Date.parse('2026-12-13T00:01:00+09:00');
const rows=[
 validate({date:'2026-12-10',revenue:'10.25',views:'100'}),
 validate({date:'2026-12-11',revenue:'20.75',views:'300'}),
 validate({date:'2026-12-12',revenue:'100',views:''}),
 validate({date:'2026-11-30',revenue:5,views:0}),
 validate({date:'2026-12-13',revenue:99,views:100})
];
const s=summarize(rows,'2026-12',200,t);
assert.equal(day(t),'2026-12-13');
assert.equal(s.total,131);
assert.equal(s.recorded,3);
assert.equal(s.elapsed,12);
assert.equal(s.paired,2);
assert.equal(s.views,400);
assert.equal(s.rpm,77.5);
assert.equal(s.remaining,69);
assert.equal(s.progress,65.5);
assert.equal(summarize(rows,'2026-11',0,t).rpm,null);
assert.equal(summarize(rows,'2026-11',0,t).progress,null);
assert.equal(summarize(rows,'2026-11',0,t).elapsed,30);
assert.equal(summarize([],'2026-12',100,t).average,null);
assert.equal(monthly(rows,t)[0].total,131);
assert.equal(clean({schema:1,goal:100000,rows}).rows.length,5);
assert.throws(()=>clean({schema:1,goal:100,rows:[rows[0],rows[0]]}));
for(const x of [{date:'2026-02-30'},{revenue:-1},{revenue:''},{revenue:'1.234'},{views:-1}])assert.throws(()=>validate({...rows[0],...x}));
const full=Array.from({length:30},(_,i)=>validate({date:day(t-(i+1)*86400000),revenue:i<7?20:10,views:100}));
const x=insights(full,1000,t);
assert.equal(x.comparable,true);
assert.equal(x.delta,70);
assert.equal(x.change,100);
assert.equal(x.last30.recorded,30);
assert.equal(x.scenario,8109);
assert.equal(x.remainingDays,19);
assert.equal(x.dailyGoal,810/19);
assert.equal(insights(full.slice(1),1000,t).delta,null);
assert.equal(insights(full.slice(1),1000,t).scenario,null);
assert.equal(insights(full.slice(1),1000,t).dailyGoal,null);
assert.equal(insights(full.map(r=>({...r,views:null})),1000,t).scenario,null);
assert.equal(insights(full,0,t).dailyGoal,null);
const zero=full.map((r,i)=>({...r,revenue:i<7?20:0}));
assert.equal(insights(zero,1000,t).change,null);
assert.equal(insights(zero,1000,t).delta,140);
const drivers=revenueDrivers(full,t);
assert.equal(drivers.ready,true);
assert.equal(drivers.traffic,0);
assert.equal(drivers.yieldEffect,70);
assert.equal(drivers.delta,70);
const mix=full.map((r,i)=>({...r,views:i<7?200:100}));
const d2=revenueDrivers(mix,t);
assert.equal(d2.traffic,70);
assert.equal(d2.yieldEffect,0);
assert.equal(d2.delta,70);
const d3=revenueDrivers(full.map((r,i)=>({...r,views:i<7?150:100})),t);
assert.ok(Math.abs(d3.traffic+d3.yieldEffect-d3.delta)<1e-8);
assert.equal(revenueDrivers(full.slice(1),t).ready,false);
assert.equal(revenueDrivers(full.map((r,i)=>({...r,views:i===0?null:r.views})),t).ready,false);
assert.equal(revenueDrivers(full.map(r=>({...r,views:0})),t).ready,false);
console.log('Revenue tests passed');
