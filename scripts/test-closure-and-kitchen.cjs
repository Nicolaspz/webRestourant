const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
function load(file,deps){const context={exports:{},require:key=>key in deps?deps[key]:require(key),Blob};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,context);return context.exports;}
const tag=({children,...props})=>React.createElement('div',{},children);
test('pending kitchen items show full descriptions notes and fish before preparation, including the fourth item',()=>{
 const icons=new Proxy({},{get:()=>()=>null});
 const {OrderCard}=load('src/components/dashboard/order/OrderCard.tsx',{'lucide-react':icons,'@/components/ui/badge':{Badge:tag},'@/components/ui/button':{Button:tag},'@/components/ui/card':{Card:tag,CardContent:tag,CardDescription:tag,CardHeader:tag,CardTitle:tag}});
 const items=Array.from({length:4},(_,i)=>({id:String(i),sourceOrderId:'order-123',orderedAt:'2026-12-27T10:00:00Z',waiterName:'Manuel',amount:1,prepared:false,status:'pendente',Product:{name:'Prato '+i,description:'Descrição '+i},notes:'Sem sal '+i,selectedIngredient:{name:'Garoupa '+i}}));
 const html=renderToStaticMarkup(React.createElement(OrderCard,{order:{id:'m',name:'Mesa 1',created_at:new Date().toISOString(),items,orderIds:['o']},showAllItems:true,expanded:false,pendingItems:new Set(),finishing:false,onToggleExpand(){},onUpdateStatus(){},onFinish(){}}));
 assert.ok(html.includes('Manuel'));assert.ok(html.includes('11:00'));assert.ok(html.includes('whitespace-nowrap'));
 for(let i=0;i<4;i++){assert.ok(html.includes('Descrição '+i));assert.ok(html.includes('Sem sal '+i));assert.ok(html.includes('Garoupa '+i));}
});
test('closure PDF paginates long product lists on thermal and A4 paper without losing last product',async()=>{
 const {createCashClosurePdf}=load('src/components/dashboard/caixa/cashDeclarationPdf.ts',{'@/utils/printPdf':{printPdf(){}}});
 const data={vendedor:'Operador',produtosVendidos:Array.from({length:100},(_,i)=>({produto:'Produto '+i,quantidade:2,precoUnitario:50,desconto:0,subtotal:100})),totalProdutos:10000,totalVendas:10000,totaisPorMetodo:{dinheiro:10000},totalEsperadoEmDinheiro:10000};
 for(const width of ['58','80','a4']){const blob=createCashClosurePdf(data,width);const pdf=Buffer.from(await blob.arrayBuffer()).toString('latin1');assert.ok(pdf.includes('Produto 99'));const counts=[...pdf.matchAll(/\/Count (\d+)/g)].map(m=>Number(m[1]));assert.ok(counts.some(n=>n>1));}
});

test('grill fish display cannot prepare or deliver the parent dish',()=>{
 const icons=new Proxy({},{get:()=>()=>null});
 const {OrderCard}=load('src/components/dashboard/order/OrderCard.tsx',{'lucide-react':icons,'@/components/ui/badge':{Badge:tag},'@/components/ui/button':{Button:tag},'@/components/ui/card':{Card:tag,CardContent:tag,CardDescription:tag,CardHeader:tag,CardTitle:tag}});
 const item={id:'fish:line:grill',amount:2,readOnly:true,sourceProductName:'Mufete',unit:'un',prepared:true,status:'pronto',Product:{name:'Garoupa'}};
 const html=renderToStaticMarkup(React.createElement(OrderCard,{order:{id:'table',name:'Mesa 8',created_at:new Date().toISOString(),items:[item],orderIds:['order']},showAllItems:true,expanded:false,pendingItems:new Set(),finishing:false,onToggleExpand(){},onUpdateStatus(){},onFinish(){}}));
 assert.ok(html.includes('Garoupa'));
 assert.ok(html.includes('Mesa 8'));
 assert.ok(html.includes('Para: Mufete'));
 assert.ok(!html.includes('Marcar entregue'));
 assert.ok(!html.includes('Fechar pedidos entregues'));
});


for(const [status,label] of [['pendente','A preparar'],['em_preparacao','Feito'],['pronto','Entregue']]) test('grill shows independent action '+label,()=>{
 const icons=new Proxy({},{get:()=>()=>null});
 const {OrderCard}=load('src/components/dashboard/order/OrderCard.tsx',{'lucide-react':icons,'@/components/ui/badge':{Badge:tag},'@/components/ui/button':{Button:tag},'@/components/ui/card':{Card:tag,CardContent:tag,CardDescription:tag,CardHeader:tag,CardTitle:tag}});
 const item={id:'fish:line:g',sourceItemId:'line',amount:1,readOnly:true,canDeliverFish:true,sourceProductName:'Mufete',prepared:status==='pronto',status,Product:{name:'Garoupa'}};
 const html=renderToStaticMarkup(React.createElement(OrderCard,{order:{id:'m',name:'Mesa 8',created_at:new Date().toISOString(),items:[item],orderIds:['o']},showAllItems:true,expanded:false,pendingItems:new Set(),finishing:false,onToggleExpand(){},onUpdateStatus(){},onFinish(){}}));
 assert.ok(html.includes(label));assert.ok(!html.includes('Iniciar preparação'));assert.ok(!html.includes('Fechar pedidos entregues'));
});

test('overdue pending lines are highlighted while prepared lines are not',()=>{
 const icons=new Proxy({},{get:()=>()=>null});
 const {OrderCard}=load('src/components/dashboard/order/OrderCard.tsx',{'lucide-react':icons,'@/components/ui/badge':{Badge:tag},'@/components/ui/button':{Button:tag},'@/components/ui/card':{Card:tag,CardContent:tag,CardDescription:tag,CardHeader:tag,CardTitle:tag}});
 const props={order:{id:'m',name:'Mesa 1',created_at:new Date(Date.now()-600000).toISOString(),items:[{id:'line',amount:1,prepared:false,status:'pendente',Product:{name:'Peixe'}}],orderIds:['o']},overdueMinutes:5,showAllItems:true,expanded:false,pendingItems:new Set(),finishing:false,onToggleExpand(){},onUpdateStatus(){},onFinish(){}};
 let html=renderToStaticMarkup(React.createElement(OrderCard,props));assert.ok(html.includes('Sem acção'));assert.ok(html.includes('border-amber-500'));
 props.order.items[0].status='em_preparacao';html=renderToStaticMarkup(React.createElement(OrderCard,props));assert.ok(!html.includes('Sem acção'));
});
