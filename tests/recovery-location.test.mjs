import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../src/DailyResetRecovery.js',import.meta.url),'utf8');
function setup(configDir='.obsidian'){
 const files=new Map(),dirs=new Set();
 const adapter={exists:async p=>files.has(p)||dirs.has(p),read:async p=>files.get(p),mkdir:async p=>dirs.add(p),write:async(p,s)=>files.set(p,s),remove:async p=>files.delete(p),rename:async(a,b)=>{files.set(b,files.get(a));files.delete(a);}};
 const Manager=vm.runInNewContext(source+'\nDailyResetRecovery');
 return {files,dirs,manager:new Manager({vault:{configDir,adapter}},{})};
}
test('pending journals use separate PC/mobile folders in the management tree',()=>{
 assert.equal(setup().manager.path,'10.File/01.중요/02.플러그인 관리/복구중/Task/PC/daily-reset-pending.json');
 assert.equal(setup('.obsidian-mobile').manager.path,'10.File/01.중요/02.플러그인 관리/복구중/Task/모바일/daily-reset-pending.json');
});
test('commit creates parent folders before writing recovery intent',async()=>{
 const x=setup();x.manager.apply=async()=>true;assert.equal(await x.manager.commit({writes:[]},()=>{}),true);assert(x.dirs.has(x.manager.folder));assert(x.files.has(x.manager.path));
});

