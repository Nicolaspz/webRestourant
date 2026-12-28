const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('fs');const vm=require('vm');const ts=require('typescript');
const ctx={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/utils/areaOrderAlerts.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,ctx);
const {AreaAlertTracker,pendingAreaItems}=ctx.exports;
const now=Date.parse('2026-12-28T12:00:00Z');
const item=(key,minutes=0)=>({key,createdAt:now-minutes*60000,table:'Mesa 1',product:'Peixe'});
test('initial snapshot and subsequent duplicate socket refreshes never sound as new orders',()=>{
 const tracker=new AreaAlertTracker();assert.equal(tracker.evaluate([item('old')],now,5,2).newcomers.length,0);assert.equal(tracker.evaluate([item('old')],now+1000,5,2).newcomers.length,0);
});
test('new items on an existing table are detected once and batched',()=>{
 const tracker=new AreaAlertTracker();tracker.evaluate([item('old')],now,5,2);const next=tracker.evaluate([item('old'),item('new'),item('other')],now+1000,5,2);assert.equal(next.newcomers.length,2);assert.equal(tracker.evaluate([item('old'),item('new'),item('other')],now+2000,5,2).newcomers.length,0);
});
test('first reminder at five minutes, repeat after two minutes, stop immediately after action',()=>{
 const tracker=new AreaAlertTracker();const items=[item('pending')];tracker.evaluate(items,now,5,2);assert.equal(tracker.evaluate(items,now+299999,5,2).due.length,0);
 let next=tracker.evaluate(items,now+300000,5,2);assert.equal(next.due.length,1);tracker.acknowledge(next.due,now+300000);assert.equal(tracker.evaluate(items,now+419999,5,2).due.length,0);assert.equal(tracker.evaluate(items,now+420000,5,2).due.length,1);assert.equal(tracker.evaluate([],now+600000,5,2).due.length,0);
});
test('overdue reminder is not consumed when sound is muted or playback fails',()=>{
 const tracker=new AreaAlertTracker();const items=[item('old',10)];assert.equal(tracker.evaluate(items,now,5,2).due.length,1);assert.equal(tracker.evaluate(items,now+5000,5,2).due.length,1);
});
test('prepared, preparing, delivered, cancelled and duplicate lines are excluded, including fish projections',()=>{
 const group={id:'table',name:'Mesa 1',orderIds:['order'],created_at:new Date(now).toISOString(),items:[
 {id:'pending',Product:{name:'Gin'},prepared:false},
 {id:'pending',Product:{name:'Gin'},prepared:false},
 {id:'preparing',Product:{name:'Gin'},prepared:false,status:'em_preparacao'},
 {id:'prepared',Product:{name:'Gin'},prepared:true,status:'pronto'},
 {id:'cancelled',Product:{name:'Gin'},prepared:false,canceled:true},
 {id:'delivered',Product:{name:'Gin'},prepared:false,deliveredAt:'today'},
 {id:'fish:source:grill',Product:{name:'Garoupa'},prepared:false,readOnly:true,canDeliverFish:true,status:'pendente'}]};
 const pending=pendingAreaItems([group]);assert.equal(pending.length,2);assert.equal(pending[1].key,'order:fish:source:grill');
});
test('changing panel starts a fresh baseline, and cancelled items do not reappear as new on stale refresh',()=>{
 const tracker=new AreaAlertTracker();tracker.evaluate([item('old')],now,5,2);tracker.evaluate([],now+1000,5,2);assert.equal(tracker.evaluate([item('old')],now+2000,5,2).newcomers.length,0);assert.equal(new AreaAlertTracker().evaluate([item('another area')],now,5,2).newcomers.length,0);
});
test('configurable threshold and interval and future timestamps are respected',()=>{
 const tracker=new AreaAlertTracker();const items=[item('old',3),item('future',-10)];assert.equal(tracker.evaluate(items,now,4,3).due.length,0);let next=tracker.evaluate(items,now+60000,4,3);assert.equal(next.due.length,1);tracker.acknowledge(next.due,now+60000);assert.equal(tracker.evaluate(items,now+120000,4,3).due.length,0);assert.equal(tracker.evaluate(items,now+240000,4,3).due.length,1);
});
