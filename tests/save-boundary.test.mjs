import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('UI boundary consumes rejection once while service callers still receive it',async()=>{
 const source=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
 const fragment=source.slice(source.indexOf('  enqueueFileWrite(filePath, task) {'),source.indexOf('  async handleVaultModify'));
 let notices=0;const ctx=vm.createContext({console:{error(){}},import_obsidian17:{Notice:class{constructor(){notices++;}}}});
 vm.runInContext('var plugin=new (class {constructor(){this.fileWriteQueue=new Map();}'+fragment+'})();',ctx);
 ctx.plugin.enqueueUiFileWrite('a',async()=>{throw Error('disk');});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(notices,1);
 assert.equal(await ctx.plugin.enqueueFileWrite('a',async()=>42),42);
 await assert.rejects(ctx.plugin.enqueueFileWrite('a',async()=>{throw Error('caller');}),/caller/);
 assert.equal(notices,2);
 assert(!source.includes('this.enqueueFileWrite(targetFile.path'));
});
