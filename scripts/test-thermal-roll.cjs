const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
const context={exports:{},require:key=>key==='@/../config'?{getMediaUrl:x=>x}:key==='@/utils/printPdf'?{printPdf(){}}:key==='@/utils/paymentDetails'?{paymentSummary:()=>'',paymentMethodLabel:x=>x}:require(key)};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/dashboard/mesas/pdfNpago.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,context);
const data=n=>({mesaNumero:8,codigoAbertura:'test',abertaEm:new Date(),totalGeral:n*100,organization:{name:'Mesaro',nif:'123456789',address:'Luanda'},pedidos:[{nomePedido:'Pedido',atendidoPor:'Manuel',items:Array.from({length:n},(_,i)=>({produto:'Produto '+i,quantidade:1,precoUnitario:100,subtotal:100}))}]});
for(const width of ['58','80'])for(const count of [0,1,30,100])test(`${width}mm receipt with ${count} products uses one trimmed roll page`,()=>{
 const doc=context.exports.buildReceiptPdf(data(count),undefined,width,false);
 assert.equal(doc.getNumberOfPages(),1);
 assert.ok(Math.abs(doc.internal.pageSize.getWidth()-Number(width))<0.1);
 const height=doc.internal.pageSize.getHeight();assert.ok(height<5000);
 if(count>=30)assert.ok(height>297);
 if(count<=1)assert.ok(height<200);
 const pdf=doc.output();if(count)assert.ok(pdf.includes('Produto '+(count-1)));
 assert.ok(pdf.includes('TOTAL A PAGAR'));
});
test('A4 retains normal pagination',()=>{const doc=context.exports.buildReceiptPdf(data(100),undefined,false,false);assert.ok(doc.getNumberOfPages()>1);assert.ok(Math.abs(doc.internal.pageSize.getHeight()-297)<0.1);});

test('minimal item metadata shows sending time and waiter while table and opener appear once',()=>{
 const receipt={...data(1),abertoPorNome:'Opener',pedidos:[{nomePedido:'Mesa 8 repetida',criadoEm:'2026-12-27T10:05:00Z',atendidoPor:'Waiter',items:[{produto:'Agua',quantidade:1,precoUnitario:100,subtotal:100}]}]};
 const pdf=context.exports.buildReceiptPdf(receipt,undefined,'80',false).output();
 assert.ok(pdf.includes('11:05'));assert.ok(pdf.includes('Waiter'));assert.ok(pdf.includes('Aberto por: Opener'));
 assert.equal((pdf.match(/Mesa: 8/g)||[]).length,1);assert.ok(!pdf.includes('Mesa 8 repetida'));
});
