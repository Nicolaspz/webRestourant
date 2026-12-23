const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/utils/loadManagedOrderItems.ts'),'utf8');
const context={exports:{}};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,context);
const {loadManagedOrderItems}=context.exports;
test('table manager includes Nutry and Lambreta from separate orders and keeps item IDs for editing',async()=>{
 const details={first:[{id:'nutry-line',amount:2,Product:{name:'NUTRY 1L'}}],second:{items:[{id:'lambreta-line',amount:1,Product:{name:'LAMBRETA'}}]}};
 const result=await loadManagedOrderItems(['first','second'],async id=>details[id]);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),[
  {...details.first[0],sourceOrderId:'first'},
  {...details.second.items[0],sourceOrderId:'second'}
 ]);
});
test('a failed order load rejects instead of silently hiding its items',async()=>{
 await assert.rejects(loadManagedOrderItems(['first','second'],async id=>{if(id==='second')throw Error('Unavailable');return [{id:'nutry-line'}];}),/Unavailable/);
});
test('duplicate order references do not duplicate items',async()=>{
 let calls=0;
 const result=await loadManagedOrderItems(['first','first'],async()=>{calls++;return [{id:'nutry-line'}];});
 assert.equal(calls,1);assert.equal(result.length,1);
});

test('overlapping attendance queries keep the original order IDs without duplicated products',async()=>{
 const rows=[{id:'nutry',sourceOrderId:'first'},{id:'lambreta',sourceOrderId:'second'}];
 const result=await loadManagedOrderItems(['first','second'],async()=>rows);
 assert.equal(result.length,2);
 assert.equal(result[0].sourceOrderId,'first');
 assert.equal(result[1].sourceOrderId,'second');
});
