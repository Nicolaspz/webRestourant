const {test}=require('node:test');const assert=require('node:assert/strict');const ts=require('typescript');const vm=require('node:vm');const fs=require('node:fs');
function form(){const states=[];let index=0;const react={useRef:value=>({current:value}),useMemo:fn=>fn(),useCallback:fn=>fn,useState:initial=>{const i=index++;if(!(i in states))states[i]=initial;return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];}};const ctx={exports:{},crypto:require('node:crypto'),require:()=>react};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/hooks/useCheckoutForm.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,ctx);return()=>{index=0;return ctx.exports.useCheckoutForm(1000);};}
test('pending kitchen items do not block closing, while payment and customer validations remain',()=>{
 const render=form();let f=render();assert.equal(f.canConfirm(true),false);
 f.setMethod('dinheiro');f.setCashReceived('500');f=render();assert.equal(f.canConfirm(true),false);
 f.setCashReceived('1000');f=render();assert.equal(f.canConfirm(true),true);
 f.setCustomerType('empresa');f=render();assert.equal(f.canConfirm(true),false);
});
