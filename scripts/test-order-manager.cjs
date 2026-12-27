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

const labelContext={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../src/utils/managedItemLabel.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,labelContext);
const {managedItemLabel,managedItemPrice}=labelContext.exports;
test('same mufete remains distinguishable by chosen fish and recorded unit price in cancellation confirmation',()=>{
 const first={Product:{name:'Mufete'},selectedIngredient:{name:'Garoupa'},unitPrice:'15000'};
 const second={Product:{name:'Mufete'},selectedIngredient:{name:'Cacusso'},unitPrice:8000};
 assert.ok(managedItemLabel(first).includes('Garoupa'));assert.ok(managedItemLabel(second).includes('Cacusso'));
 assert.notEqual(managedItemLabel(first),managedItemLabel(second));assert.ok(managedItemPrice(first).endsWith('Kz'));
 assert.equal(managedItemPrice({unitPrice:null}),'Preço não registado');assert.notEqual(managedItemPrice({unitPrice:0}),'Preço não registado');
});
test('loading identical products preserves separate item IDs, fish and saved prices',async()=>{
 const items=[{id:'fish-a',Product:{name:'Mufete'},selectedIngredient:{name:'Garoupa'},unitPrice:'15000'},{id:'fish-b',Product:{name:'Mufete'},selectedIngredient:{name:'Cacusso'},unitPrice:'8000'}];
 const result=await loadManagedOrderItems(['order'],async()=>items);
 assert.equal(result.length,2);assert.equal(result[0].unitPrice,'15000');assert.equal(result[1].selectedIngredient.name,'Cacusso');
});
