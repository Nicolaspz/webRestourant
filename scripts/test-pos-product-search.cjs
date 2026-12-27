const {test}=require('node:test');const assert=require('node:assert/strict');const ts=require('typescript');const fs=require('node:fs');const vm=require('node:vm');
const context={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/utils/posProductSearch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,context);
const {filterPosProducts,popularCategories}=context.exports;
const products=[{id:'gin',name:'Gin',Category:{name:'Bebidas'},orderCount:3},{id:'mufete',name:'Mufete',Category:{name:'Pratos'},orderCount:10},{id:'agua',name:'Água',Category:{name:'Bebidas'},orderCount:20}];
test('search finds products outside the selected category and ignores accents',()=>{assert.equal(filterPosProducts(products,'mufete','Bebidas')[0].id,'mufete');assert.equal(filterPosProducts(products,'agua','Pratos')[0].id,'agua');});
test('after category selection clears search, only that category is returned',()=>{const rows=filterPosProducts(products,'','Pratos');assert.equal(rows.length,1);assert.equal(rows[0].id,'mufete');});
test('popular products and categories come first without mutating catalogue',()=>{assert.equal(filterPosProducts(products,'','Todas')[0].id,'agua');assert.equal(popularCategories(products)[1],'Bebidas');assert.equal(products[0].id,'gin');});
test('new products without orders remain searchable',()=>{assert.equal(filterPosProducts([{name:'Novo produto',Category:{name:'Nova'}}],'novo','Pratos').length,1);});
