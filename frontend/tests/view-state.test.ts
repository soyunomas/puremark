import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the actual DOM-facing controllers with only their platform bindings
// supplied by the test. This avoids starting a webview just to check load state.
function controllers(bindings: Record<string,unknown>) {
 const source=ts.createSourceFile('main.ts',readFileSync('src/main.ts','utf8'),ts.ScriptTarget.Latest,true);
 const names=['saveCurrentTabState','syncSearchAfterRender','navigateSearch','isProseLoading','init','readyActiveProse','printDocument'];
 const declarations=source.statements.filter(node=>ts.isFunctionDeclaration(node)&&node.name&&names.includes(node.name.text)).map(node=>node.getText(source));
 const js=ts.transpileModule(declarations.join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 const context=vm.createContext(bindings);vm.runInContext(js,context);return context;
}
function busyDocument() {
 return {getElementById:(id:string)=>id==='prose-content'?{getAttribute:()=> 'true'}:id==='content-area'?{scrollTop:0}:null};
}

test('leaving a loading view does not save the placeholder scroll position',()=>{
 const tab={mode:'view',scrollPos:600};
 const c=controllers({getActiveTab:()=>tab,document:busyDocument()});
 c.saveCurrentTabState();assert.equal(tab.scrollPos,600);
});

test('search results from the editor are cleared before navigation in a loading view',()=>{
 const state={isActive:true,query:'hello',results:[[0,5]],currentIndex:0};
 const c=controllers({getActiveTab:()=>({mode:'view'}),document:busyDocument(),searchState:state,updateSearchUI:()=>{}});
 c.syncSearchAfterRender();assert.equal(state.results.length,0);assert.equal(state.currentIndex,-1);
 assert.doesNotThrow(()=>c.navigateSearch(1));
});

test('Enter cannot navigate stale editor results while a view is loading',()=>{
 const state={isActive:true,query:'hello',results:[[0,5]],currentIndex:0};
 const c=controllers({getActiveTab:()=>({mode:'view'}),document:busyDocument(),searchState:state,updateSearchUI:()=>{}});
 assert.doesNotThrow(()=>c.navigateSearch(1));assert.equal(state.currentIndex,0);
});

test('startup mounts the shell before waiting for backend file paths', async()=>{
 let finishHome!: (home:string)=>void;
 const home=new Promise<string>(resolve=>{finishHome=resolve;});const events:string[]=[];
 const c=controllers({render:()=>events.push('shell'),renderActive:()=>events.push('active'),GetUserHome:()=>home,GetStartupPaths:async()=>[],userHome:'',console});
 const loading=c.init();assert.deepEqual(events,['shell']);finishHome('/lab');await loading;
 assert.deepEqual(events,['shell','active']);
});

test('a pending copy or print cannot mount an obsolete document revision',async()=>{
 let finish!: (entry:unknown)=>void;
 const result=new Promise(resolve=>{finish=resolve;});const tab={mode:'view',path:'/a.md',rawContent:'old'};
 let mounted=false;
 const c=controllers({getActiveTab:()=>tab,document:{getElementById:()=>({})},proseCache:{get:()=>result},mountProse:()=>{mounted=true;}});
 const ready=c.readyActiveProse();tab.rawContent='new';finish({source:'old',path:'/a.md',html:'old HTML'});
 assert.equal(await ready,null);assert.equal(mounted,false);
});

test('printing waits for the current document instead of printing the loading message',async()=>{
 let finish!: (entry:unknown)=>void;const result=new Promise(resolve=>{finish=resolve;});
 const tab={mode:'view',path:'/a.md',rawContent:'source'};let printed=0;
 const c=controllers({getActiveTab:()=>tab,document:{getElementById:()=>({})},proseCache:{get:()=>result},mountProse:()=>{},window:{print:()=>printed++},showToast:()=>{throw new Error('unexpected error');},t:(key:string)=>key});
 const printing=c.printDocument();assert.equal(printed,0);
 finish({source:'source',path:'/a.md',html:'ready'});await printing;assert.equal(printed,1);
});
