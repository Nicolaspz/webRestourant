const {test}=require('node:test');const assert=require('node:assert/strict');const ts=require('typescript');const vm=require('node:vm');const fs=require('node:fs');
function form(){const states=[];let index=0;const react={useRef:value=>({current:value}),useMemo:fn=>fn(),useCallback:fn=>fn,useState:initial=>{const i=index++;if(!(i in states))states[i]=initial;return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];}};const ctx={exports:{},crypto:require('node:crypto'),require:()=>react};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/hooks/useCheckoutForm.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,ctx);return()=>{index=0;return ctx.exports.useCheckoutForm(1000);};}
test('pending kitchen items do not block closing, while payment and customer validations remain',()=>{
 const render=form();let f=render();assert.equal(f.canConfirm(true),false);
 f.setMethod('dinheiro');f.setCashReceived('500');f=render();assert.equal(f.canConfirm(true),false);
 f.setCashReceived('1000');f=render();assert.equal(f.canConfirm(true),true);
 f.setCustomerType('empresa');f=render();assert.equal(f.canConfirm(true),false);
});

 test('split payments calculate remainder, cap cash at debt and preserve the invoice total',()=>{
 const render=form();let f=render();f.toggleSplit();f=render();f.setMethod('cartao');f.setPaymentInput('400');f=render();assert.equal(f.addPayment(),null);f=render();assert.equal(f.remaining,600);assert.equal(f.canConfirm(false),false);
 f.setMethod('dinheiro');f.setPaymentInput(String(f.remaining));f=render();assert.equal(f.addPayment(),null);f=render();assert.equal(f.remaining,0);assert.equal(f.canConfirm(false),true);assert.equal(f.buildPayload().valorPago,1000);
 f.removePayment(1);f=render();assert.equal(f.remaining,600);f.setMethod('dinheiro');f.setPaymentInput('1000');f=render();assert.equal(f.addPayment(),null);f=render();assert.equal(f.payments[1].valor,600);assert.equal(f.remaining,0);
 });
