import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const ctx=vm.createContext({console,window:{}});
vm.runInContext(await readFile(new URL('../src/RoutineSyncEngine.js',import.meta.url),'utf8'),ctx);
const engine=ctx.RoutineSyncEngine;
test('editing routines on LF and CRLF notes retains items, IDs, partial checks, Step and the file line endings',()=>{
 const structure={step:'목표',sections:[],categories:[{id:'move',name:'운동',items:['걷기','뛰기'],itemIds:['walk','run']}]};
 const generated=engine.generateRoutineCalloutMarkdown(structure).replace('[ ] 걷기','[/] 걷기').replace('[ ] 뛰기','[x] 뛰기');
 for(const eol of ['\n','\r\n']){
  const note=['# 루틴',generated,'','# 회고','보존'].join('\n').replace(/\n/g,eol);
  const reopened=engine.parseRoutineStructureFromMarkdown(note);
  assert.equal(reopened.step,'목표');
  assert.deepEqual(Array.from(reopened.categories[0].items),['걷기','뛰기']);
  reopened.categories.push({id:'read',name:'독서',items:['읽기'],itemIds:['book']});
  const saved=engine.syncRoutineToMarkdown(note,reopened,new Map(),'ko',1);
  assert(saved.includes('[/] 걷기 <!--mw-item:walk-->'));assert(saved.includes('[x] 뛰기 <!--mw-item:run-->'));
  assert(saved.includes('[ ] 읽기 <!--mw-item:book-->'));assert(saved.endsWith('# 회고'+eol+'보존'));
  assert(saved.split(eol).every(line=>!/[\r\n]/.test(line)));
  assert.equal(engine.calculateRoutineEmojiMap(note).get('운동'),'🟩');
 }
});
test('routine descriptions preserve quotes, markup and literal entities across repeated saves',()=>{
 const description='책 "한 장" & <읽기> &quot;';
 let structure={categories:[{id:'r',name:'독서',items:[],description}]};
 for(let i=0;i<2;i++){
  structure=engine.parseRoutineStructureFromMarkdown(engine.generateRoutineCalloutMarkdown(structure));
  assert.equal(structure.categories[0].description,description);
 }
});
const old='# 루틴\nStep : 1시에 취침하기\n> [!routine]\n> 확언 : 잘하자\n> ## 운동\n> - [x] 실행\n\n# 회고\nStep : 과거 기록';
test('Step migration stays inside routine, preserves checks and archived prose, is idempotent',()=>{
 const result=engine.placeRoutineStep(old);
 assert(result.startsWith('# 루틴\n> [!routine]\n> Step : 1시에 취침하기\n>'));
 assert(result.includes('> - [x] 실행'));
 assert(!result.includes('> 확언'));
 assert(result.endsWith('Step : 과거 기록'));
 assert.equal(engine.placeRoutineStep(result),result);
 assert.equal(engine.parseRoutineStructureFromMarkdown(old).step,'1시에 취침하기');
 const changed=engine.placeRoutineStep(result,'2시에 취침하기');
 assert(changed.includes('> Step : 2시에 취침하기'));
 assert(!changed.includes('1시에 취침하기'));
 assert(!engine.placeRoutineStep(changed,'').includes('> Step :'));
});
test('modal generated routine places edited Step above affirmation and preserves it on reopen',()=>{
 const structure=engine.parseRoutineStructureFromMarkdown(old);
 structure.step='새 목표';
 const result=engine.generateRoutineCalloutMarkdown(structure,'ko',engine.parseExistingCheckStates(old));
 assert(result.includes('> Step : 새 목표\n>'));
 assert(result.includes('> - [x] 실행'));
 assert(!result.includes('> 확언'));
 assert.equal(engine.parseRoutineStructureFromMarkdown(result).step,'새 목표');
});
test('named sections survive reorder/rename and preserve item IDs and checks',()=>{
 const original=engine.parseRoutineStructureFromMarkdown('> [!routine]\n> ## A\n> - [x] one\n> ## B\n> - [/] two');
 engine.ensureIdentity(original);
 const states=engine.parseExistingCheckStates(engine.generateRoutineCalloutMarkdown(original,'ko'));
 // Use explicit task states, keyed by stable IDs, while moving both routines.
 states.set(original.categories[0].id+':::'+original.categories[0].itemIds[0],true);
 states.set(original.categories[1].id+':::'+original.categories[1].itemIds[0],0.5);
 original.sections=[{id:'second',name:'생활 & 집중'},{id:'first',name:''}];
 original.categories[0].sectionId='first';original.categories[1].sectionId='second';
 const generated=engine.generateRoutineCalloutMarkdown(original,'ko',states);
 const reopened=engine.parseRoutineStructureFromMarkdown(generated);
 assert.equal(reopened.sections[0].name,'생활 & 집중');
 assert.equal(reopened.categories[0].name,'B');
 assert.equal(reopened.categories[0].sectionId,'second');
 assert(generated.includes('[x] one'));assert(generated.includes('[/] two'));
 original.sections=[];original.categories.forEach(cat=>cat.sectionId='');
 const removed=engine.parseRoutineStructureFromMarkdown(engine.generateRoutineCalloutMarkdown(original));
 assert.equal(removed.categories.length,2);assert.equal(removed.sections.length,0);
});
test('empty sections survive saving',()=>{
 const structure={sections:[{id:'empty',name:'나중에'}],categories:[]};
 const reopened=engine.parseRoutineStructureFromMarkdown(engine.generateRoutineCalloutMarkdown(structure));
 assert.equal(reopened.sections.at(-1).name,'나중에');
});
test('section boundaries assign contiguous ranges without moving leading ungrouped routines',()=>{
 const structure={sections:[{id:'focus',name:'집중',startRoutineId:'b'},{id:'life',name:'생활',startRoutineId:'d'}],categories:['a','b','c','d'].map(id=>({id,name:id,items:['do'],itemIds:[id+'-item']}))};
 engine.ensureSections(structure);
 assert.equal(structure.categories.map(cat=>cat.sectionId).join(','),',focus,focus,life');
 const output=engine.generateRoutineCalloutMarkdown(structure);
 const reopened=engine.parseRoutineStructureFromMarkdown(output);
 assert.equal(reopened.categories.map(cat=>cat.id).join(','),'a,b,c,d');
 assert.equal(reopened.sections[0].startRoutineId,'b');
 reopened.sections[0].startRoutineId='c';engine.ensureSections(reopened);
 assert.equal(reopened.categories.map(cat=>cat.sectionId).join(','),',,focus,life');
 reopened.sections.splice(0,1);engine.ensureSections(reopened);
 assert.equal(reopened.categories.map(cat=>cat.sectionId).join(','),',,,life');
});

test('re-adding a deleted routine connects the existing history and starts its check unchecked',async()=>{
 const initial='# 루틴\n> [!routine]\n> ## Exercise\n> - [x] Walk\n# 체크리스트\n| 날짜 | Exercise |\n| :-: | :--: |\n| 01 | 🟩 |\n| 02 | |\n';
 const previous=engine.parseRoutineStructureFromMarkdown(initial);
 const deleted={sections:[],categories:[]};
 const withoutRoutine=engine.syncRoutineToMarkdown(initial,deleted,await engine.planRecordKeys(previous,deleted,()=>assert.fail('deletion loaded archives')),'ko',2);
 assert(withoutRoutine.includes('| 01 | 🟩 |'));
 const next={sections:[],categories:[{id:'replacement',name:'exercise',items:['Walk'],itemIds:['new-item']}]};
 engine.validateStructure(next,'ko');
 const renames=await engine.planRecordKeys(engine.parseRoutineStructureFromMarkdown(withoutRoutine),next,()=>[withoutRoutine]);
 const saved=engine.syncRoutineToMarkdown(withoutRoutine,next,renames,'ko',2);
 assert.equal(renames.size,0);
 assert.equal(next.categories[0].recordKey,'Exercise');
 assert.match(saved,/> - \[ \] Walk <!--mw-item:new-item-->/);
 assert.match(saved,/\| 날짜 \| Exercise \|/);
 assert.match(saved,/\| 01 \| 🟩 \|/);
});

test('routine save rejects duplicate active names across daily and weekly categories',()=>{
 const structure={sections:[],categories:[
  {id:'day',name:'Exercise',items:['Walk']},
  {id:'week',name:' exercise ',items:['Stretch'],resetCycle:'weekly'}
 ]};
 assert.throws(()=>engine.validateStructure(structure,'ko'),/이미 있습니다/);
 structure.categories[1].name='Stretch';
 assert.doesNotThrow(()=>engine.validateStructure(structure,'ko'));
});

test('routine editor reads archives only when record keys need resolving',async()=>{
 const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
 const method=main.slice(main.indexOf('  async openRoutineManagerModal()'),main.indexOf('  async loadSettings()',main.indexOf('  async openRoutineManagerModal()')));
 let draft,save,enumerations=0,archiveReads=0,grades=0;
 class File {constructor(path){this.path=path;}}
 const schedule=new File('Today.md'),archive=new File('Archive/2026-11.md');
 const archiveText='# 체크리스트\n| 날짜 | Walking |\n| :-: | :-: |\n| 01 | 🟩 |';
 let note=engine.generateRoutineCalloutMarkdown({sections:[],categories:[
   {id:'a',name:'A',items:['one'],itemIds:['i']},
   {id:'b',name:'B',recordKey:'B (2)',items:['two'],itemIds:['j']}
 ]})+'\n# 체크리스트\n| 날짜 | A | B (2) |\n| :-: | :-: | :-: |\n| 01 | 🟩 | 🟦 |';
 class Modal {constructor(app,language,structure,callback){draft=structuredClone(structure);save=callback;} open(){}}
 const Editor=vm.runInNewContext('(class {'+method+'})',{RoutineSyncEngine:engine,RoutineManagerModal:Modal,import_obsidian17:{TFile:File,Notice:class {}}});
 const editor=Object.assign(new Editor(),{
   app:{vault:{getAbstractFileByPath:()=>schedule,getMarkdownFiles(){enumerations++;return [schedule,archive];}}},
   settings:{mainSchedulePath:schedule.path,archiveDirectory:'Archive',language:'ko'},
   fileManager:{getActiveViewOrFileText(file){if(file===schedule)return note;archiveReads++;return archiveText;},
     saveIfChanged(file,before,after){assert.equal(file,schedule);assert.equal(before,note);note=after;}},
   utils:{getAdjustedNow:()=>({date:()=>3,format:()=>'2026-12'}),getChecklistTable:()=>'',getChecklistMonth:()=>'2026-12',
     getRecentRoutineScores(){grades++;return {};},updateRoutineSectionBold:text=>text,documentBackups:{save(){}}},
   saveSettings(){}
 });
 await editor.openRoutineManagerModal();
 draft.categories.reverse();
 draft.categories[0].description='changed';
 draft.categories[0].items=['new step'];
 await save(draft);
 assert.deepEqual([enumerations,archiveReads,grades],[0,0,1]);
 assert.equal(draft.categories[0].recordKey,'B (2)');
 assert.match(note,/new step/);
 await editor.openRoutineManagerModal();
 draft.categories=draft.categories.filter(cat=>cat.id!=='a');
 await save(draft);
 assert.deepEqual([enumerations,archiveReads,grades],[0,0,2]);
 assert.match(note,/🟩/);
 await editor.openRoutineManagerModal();
 draft.categories.push({id:'c',name:'walking',items:['walk']},{id:'d',name:'new',items:['do']});
 await save(draft);
 assert.deepEqual([enumerations,archiveReads,grades],[1,1,3]);
 assert.equal(draft.categories.find(cat=>cat.id==='c').recordKey,'Walking');
});

test('renaming a routine preserves both histories when the new name already has a record',async()=>{
 const table='# 체크리스트\n| 날짜 | A | B |\n| :-: | :--: | :--: |\n| 01 | 🟩 | 🟦 |\n';
 const previous={categories:[{id:'a',name:'A',recordKey:'A'}]};
 const next={categories:[{id:'a',name:'B'}]};
 const renames=await engine.planRecordKeys(previous,next,()=>[table]);
 assert.equal(next.categories[0].recordKey,'B (2)');
 const saved=engine.syncChecklistTableColumns(table,next,renames,2);
 assert.match(saved,/\| 날짜 \| B \(2\) \| B \|/);
 assert.match(saved,/\| 01 \| 🟩 \| 🟦 \|/);
});

test('existing routines with an ambiguous label can only be toggled with the matching ID',()=>{
 const text='> [!routine]\n> ## <span data-routine-id="a">운동</span>\n> - [ ] 산책\n> ## <span data-routine-id="b">운동</span>\n> - [ ] 스트레칭';
 assert.equal(engine.applyRoutineClick(text,'운동',0),text);
 assert.equal(engine.applyRoutineClick(text,'운동',0,false,'b'),text.replace('[ ] 스트레칭','[x] 스트레칭'));
});

test('source editor locates a quoted routine checkbox by category and position, including on CRLF notes',()=>{
 const lines=['> [!note]','> ## 운동','> - [ ] 일반 메모','',
   '> [!routine]','> ## <span data-routine-id="move" data-mode="step">운동</span>','> - [ ] A','> - [ ] B'];
 const doc={line:i=>({text:lines[i-1]})};
 assert.equal(engine.sourceClickTarget(doc,3),null);
 const {category,index,id}=engine.sourceClickTarget(doc,8);
 assert.equal(id,'move');assert.equal(index,1);
 const text=lines.join('\r\n');
 assert.equal(engine.applyRoutineClick(text,category,index,true,id),text.replace('[ ] A','[x] A').replace('[ ] B','[/] B'));
});
