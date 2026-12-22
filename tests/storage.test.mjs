import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const files=['vendor/CommonMark.js','Constants.js','SegmentGoals.js','FileManager.js','TemplateHelper.js','Synchronizer.js'];
const source=(await Promise.all(files.map(p=>readFile(new URL('../src/'+p,import.meta.url),'utf8')))).join('\n');
const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
class TFile {constructor(path){this.path=path;this.extension=path.split('.').at(-1);}}
class MarkdownView {constructor(file,editor){this.file=file;this.editor=editor;}getState(){return {mode:'source'};}}
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function setup({atomic=true}={}) {
 const notes=new Map([['a.md','base'],['b.md','other']]),writes=[],timers=new Map(),backups=[];let sequence=0;
 const ctx=vm.createContext({require:()=>({TFile,MarkdownView}),window:{setTimeout:f=>{timers.set(++sequence,f);return sequence;},clearTimeout:id=>timers.delete(id)},console:{error(){}},__publicField:(o,k,v)=>o[k]=v,
   REGEX:{TOP_HEADING_START:/^# /,EXEC_HEADER:/^# 실행/,PLAN_HEADER:/^# 계획/,MATCH_TASK:/^- \[/,EXTRACT_ID:/()\^([a-z]+)/}});
 vm.runInContext(source,ctx);
 const workspace={leaves:[],active:null,getLeavesOfType(){return this.leaves;},getActiveViewOfType(){return this.active;}};
 const vault={getAbstractFileByPath:p=>notes.has(p)?new TFile(p):null,getFiles:()=>[...notes.keys()].map(p=>new TFile(p)),read:async f=>notes.get(f.path),
   modify:async(f,s)=>{notes.set(f.path,s);writes.push(f.path);},create:async(p,s)=>{if(notes.has(p))throw Error('exists');notes.set(p,s);writes.push(p);return new TFile(p);}};
 if(atomic)vault.process=async(f,fn)=>vault.modify(f,fn(notes.get(f.path)));
 const app={vault,workspace},marks=new Map(),fm=new ctx.FileManager(app,marks);
 const utils={fileManager:fm,ensureFolder:async()=>{},documentBackups:{save:async(k,p)=>backups.push({kind:k,...p})},projectBlockIdSet:()=>new Set(),generateBlockId:()=> 'newid'};
 return {ctx,app,notes,writes,timers,backups,marks,fm,utils,file:new TFile('a.md')};
}

test('two stale saves cannot both succeed on atomic or legacy vaults',async()=>{
 for(const atomic of [true,false]){
   const e=setup({atomic});const results=await Promise.allSettled([e.fm.saveIfChanged(e.file,'base','first'),e.fm.saveIfChanged(e.file,'base','second')]);
   assert.equal(results[0].status,'fulfilled');assert.equal(results[1].status,'rejected');assert.match(results[1].reason.message,/변경/);
   assert.equal(e.notes.get('a.md'),'first');assert.equal(e.writes.length,1);
 }
});
test('saving an ordinary Todo checkbox or date preserves source order',async()=>{
 const e=setup();
 const before='# Todo\n- [ ] later 📅 2026-12-31\n  - [ ] child\n- [ ] earlier 📅 2025-01-01\n';
 const after=before.replace('[ ] later','[x] later').replace('2025-01-01','2025-01-02');
 e.notes.set(e.file.path,before);
 await e.fm.saveIfChanged(e.file,before,after);
 assert.equal(e.notes.get(e.file.path),after);
});
test('updates read inside the file queue; unrelated files do not wait',async()=>{
 const e=setup(),gate=defer(),started=defer();
 const first=e.fm.update(e.file,async text=>{started.resolve();await gate.promise;return text+' A';});
 await started.promise;
 const second=e.fm.update(e.file,text=>text+' B');
 await e.fm.update(new TFile('b.md'),text=>text+' independent');assert.equal(e.notes.get('b.md'),'other independent');
 gate.resolve();await Promise.all([first,second]);assert.equal(e.notes.get('a.md'),'base A B');
});
test('external change at atomic callback is preserved and the next save can proceed',async()=>{
 const e=setup();e.app.vault.process=async(f,fn)=>{e.notes.set(f.path,'external');return fn('external');};
 await assert.rejects(e.fm.saveIfChanged(e.file,'base','ours'),/변경/);assert.equal(e.notes.get('a.md'),'external');assert.equal(e.marks.size,0);
 e.app.vault.process=async(f,fn)=>e.app.vault.modify(f,fn(e.notes.get(f.path)));
 await e.fm.saveIfChanged(e.file,'external','next');assert.equal(e.notes.get('a.md'),'next');
});
test('disk failure rejects, clears own-write marker, and does not poison queue',async()=>{
 const e=setup();const modify=e.app.vault.modify;e.app.vault.modify=async()=>{throw Error('disk full');};
 await assert.rejects(e.fm.saveIfChanged(e.file,'base','failed'),/disk full/);assert.equal(e.marks.size,0);
 e.app.vault.modify=modify;await e.fm.saveIfChanged(e.file,'base','retry');assert.equal(e.notes.get('a.md'),'retry');
});
test('file creation failures propagate unless another writer really created the file',async()=>{
 const e=setup();e.app.vault.create=async()=>{throw Error('create failed');};await assert.rejects(e.fm.ensureFileExists('new.md'),/create failed/);
 e.app.vault.create=async(p)=>{e.notes.set(p,'other writer');throw Error('exists');};
 assert.equal((await e.fm.ensureFileExists('new.md')).path,'new.md');assert.equal(e.notes.get('new.md'),'other writer');
});
test('an editor opened during pending disk save is not overwritten',async()=>{
 const e=setup();e.app.vault.process=async(f,fn)=>{
   e.app.workspace.active=new MarkdownView(f,{getValue:()=> 'new unsaved text'});
   return e.app.vault.modify(f,fn(e.notes.get(f.path)));
 };
 await assert.rejects(e.fm.saveIfChanged(e.file,'base','ours'),/변경/);assert.equal(e.notes.get('a.md'),'base');assert.equal(e.writes.length,0);
});
test('active editor is the source of truth; editor conflict never falls back to disk overwrite',async()=>{
 const e=setup();let text='unsaved';const editor={getValue:()=>text,transaction({changes}){assert.equal(changes.length,1);text=changes[0].text;}};
 const active=new MarkdownView(e.file,editor),inactive=new MarkdownView(e.file,{getValue:()=> 'stale'});
 e.app.workspace.leaves=[{view:inactive},{view:active}];e.app.workspace.active=active;
 assert.equal(await e.fm.getActiveViewOrFileText(e.file),'unsaved');
 await e.fm.saveIfChanged(e.file,'unsaved','edited');assert.equal(text,'edited');assert.equal(e.writes.length,0);
 await assert.rejects(e.fm.saveIfChanged(e.file,'unsaved','lost'),/변경/);assert.equal(text,'edited');
});
test('own-write recognition uses contents and cannot hide external changes inside TTL',async()=>{
 const e=setup();await e.fm.saveIfChanged(e.file,'base','ours\n');
 e.notes.set('a.md','ours\r\n');assert.equal(await e.fm.isOwnWrite(e.file),true);
 e.notes.set('a.md','external');assert.equal(await e.fm.isOwnWrite(e.file),false);assert.equal(e.marks.size,0);
 const first=e.fm.markOwnWrite('a.md','first'),oldExpire=[...e.timers.values()][0];
 const second=e.fm.markOwnWrite('a.md','second');oldExpire();assert.equal(e.marks.get('a.md'),second);
 e.fm.clearOwnWrite('a.md',first);assert.equal(e.marks.get('a.md'),second);
});
test('dispose cancels an in-flight preparation before it writes and clears markers',async()=>{
 const e=setup(),gate=defer(),started=defer();e.fm.markOwnWrite('a.md','base');
 const save=e.fm.update(e.file,async text=>{started.resolve();await gate.promise;return text+' later';});
 await started.promise;e.fm.dispose();gate.resolve();await assert.rejects(save,/종료/);
 assert.equal(e.notes.get('a.md'),'base');assert.equal(e.timers.size,0);assert.equal(e.marks.size,0);
});

function helper(e){return new e.ctx.TemplateHelper(e.app,{scriptsDirectory:'scripts'},e.utils);}
test('automatic renderer sync creates once and preserves both identical and customized files',async()=>{
 const e=setup(),h=helper(e);Object.defineProperty(h,'scRenderJsContent',{value:'const generated = 1;'});
 assert.equal(await h.syncScRender(),'created');const initial=e.notes.get('scripts/scRender.js');
 for(let i=0;i<10;i++)assert.equal(await h.syncScRender(),'unchanged');assert.equal(e.writes.length,1);
 e.notes.set('scripts/scRender.js','// custom');assert.equal(await h.syncScRender(),'preserved');assert.equal(e.notes.get('scripts/scRender.js'),'// custom');
 e.notes.set('scripts/scRender.js',h.scRenderJsContent);assert.equal(await h.syncScRender(),'unchanged');assert.equal(e.writes.length,1);assert(initial.includes('myworld-sc-render-template'));
});
test('explicit renderer update backs up exact original, while failures and collisions preserve edits',async()=>{
 const e=setup(),h=helper(e);Object.defineProperty(h,'scRenderJsContent',{value:'new template'});e.notes.set('scripts/scRender.js','custom\r\n');
 assert.equal(await h.syncScRender({replaceExisting:true}),'updated');assert.equal(e.backups[0].content,'custom\r\n');assert.equal(e.backups[0].kind,'script');
 e.notes.set('scripts/scRender.js','again');e.utils.documentBackups.save=async()=>{throw Error('backup failed');};
 await assert.rejects(h.syncScRender({replaceExisting:true}),/backup failed/);assert.equal(e.notes.get('scripts/scRender.js'),'again');
 e.utils.documentBackups.save=async()=>e.notes.set('scripts/scRender.js','external edit');
 await assert.rejects(h.syncScRender({replaceExisting:true}),/변경/);assert.equal(e.notes.get('scripts/scRender.js'),'external edit');
});
test('renderer creation race preserves other writer and real create failure is reported',async()=>{
 const e=setup(),h=helper(e);e.app.vault.create=async(p)=>{e.notes.set(p,'other device');throw Error('exists');};
 assert.equal(await h.syncScRender(),'preserved');assert.equal(e.notes.get('scripts/scRender.js'),'other device');
 e.notes.delete('scripts/scRender.js');e.app.vault.create=async()=>{throw Error('no space');};await assert.rejects(h.syncScRender(),/no space/);
});
test('identifier synchronizer uses fresh queued content and propagates failures',async()=>{
 const e=setup();e.notes.set('a.md','# 실행\n- [ ] task');const sync=new e.ctx.Synchronizer(e.app,{},e.utils,{},e.fm);
 await sync.syncProjectNoteIdentifiers(e.file);assert(e.notes.get('a.md').endsWith('^newid'));
 e.notes.set('a.md','# 실행\n- [ ] new');e.app.vault.modify=async()=>{throw Error('disk full');};await assert.rejects(sync.syncProjectNoteIdentifiers(e.file),/disk full/);
});

test('outer action queue returns failure to caller and executes later work',async()=>{
 const code=main.slice(main.indexOf('  enqueueFileWrite(filePath, task) {'),main.indexOf('  async handleVaultModify'));
 const notices=[];const C=vm.runInNewContext('(class {'+code+'})',{console:{error(){}},import_obsidian17:{Notice:class{constructor(s){notices.push(s);}}}});
 const obj=new C();obj.fileWriteQueue=new Map();
 await assert.rejects(obj.enqueueFileWrite('same',async()=>{throw Error('failure');}),/failure/);
 assert.equal(await obj.enqueueFileWrite('same',async()=>42),42);assert.equal(notices.length,1);
});
test('only schedule changes trigger automatic note processing',async()=>{
 const code=main.slice(main.indexOf('  async handleVaultModify(file) {'),main.indexOf('  async saveProjectExecutionCopy'));
 const C=vm.runInNewContext('(class {'+code+'})',{import_obsidian17:{TFile}});const obj=new C();
 const processed=[];
 obj.utils={isScheduleFile:path=>path==='schedule.md'};obj.fileManager={};
 obj.archiveCompletedQuarters=async file=>processed.push(file.path);
 const markdown=path=>Object.assign(new TFile(path),{extension:'md'});
 await obj.handleVaultModify(markdown('project.md'));
 await obj.handleVaultModify(markdown('schedule.md'));
 assert.deepEqual(processed,['schedule.md']);
});


test('archive cache invalidates external writes and never hides an open editor',async()=>{
 const e=setup();e.file.stat={mtime:1,size:4};let reads=0;const read=e.app.vault.read;e.app.vault.read=async f=>{reads++;return read(f);};
 assert.equal(await e.fm.getCachedArchiveText(e.file),'base');assert.equal(await e.fm.getCachedArchiveText(e.file),'base');assert.equal(reads,1);
 e.notes.set('a.md','edit');e.fm.invalidateRead('a.md');assert.equal(await e.fm.getCachedArchiveText(e.file),'edit');assert.equal(reads,2);
 e.app.workspace.active=new MarkdownView(e.file,{getValue:()=> 'unsaved'});assert.equal(await e.fm.getCachedArchiveText(e.file),'unsaved');
 e.app.workspace.active=null;e.notes.set('a.md','late');e.file.stat.mtime=2;assert.equal(await e.fm.getCachedArchiveText(e.file),'late');
});
test('in-flight archive reads cannot resurrect invalidated cache entries',async()=>{
 const e=setup();e.file.stat={mtime:1,size:4};const gate=defer();e.app.vault.read=async()=>{await gate.promise;return 'old';};
 const read=e.fm.getCachedArchiveText(e.file);e.fm.invalidateRead('a.md');gate.resolve();await read;assert.equal(e.fm.archiveReads.size,0);
});
