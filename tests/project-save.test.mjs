import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import moment from 'moment';

const source = async name => (name === 'Constants' ? await source('vendor/CommonMark') : '') +
  await readFile(new URL('../src/' + name + '.js', import.meta.url), 'utf8');
const [constants, utils, execution, plan, main] = await Promise.all(
  ['Constants', 'TaskUtils', 'ui/ProjectTaskManagerModal', 'ui/ProjectPlanModal', 'main'].map(source)
);
const file = {path: 'Project.md', basename: 'Project'};
function project(note) {
  const context = vm.createContext({
    window: {}, require: () => ({Modal: class {}, Notice: class {}}),
    __publicField: (object, key, value) => object[key] = value,
    t: () => ''
  });
  vm.runInContext(constants + utils + execution + plan.slice(0, plan.indexOf('function installTaskEditor')), context);
  const tools = Object.create(context.TaskUtils.prototype);
  tools.issuedIds = new Set();
  const disk = {text: note};
  tools.getProjectFiles = () => [file];
  tools.getCache = () => null;
  tools.fileManager = {
    async getActiveViewOrFileText() { return disk.text; },
    async saveIfChanged(_, before, after) {
      assert.equal(disk.text, before, 'file changed');
      disk.text = after;
    }
  };
  const entry = main.slice(main.indexOf('  openProjectPlanModal(file) {'), main.indexOf('  async openRoutineManagerModal()'));
  const plugin = vm.runInContext('(class {' + entry + '})', context);
  const owner = Object.assign(new plugin(), {fileManager: tools.fileManager, utils: tools, settings: {language:'ko'},
  });
  let modal;
  context.ProjectPlanModal.prototype.open = function() { modal = this; };
  owner.openProjectPlanModal(file);
  modal.originalContent = note;
  modal.items = tools.parseProjectPlan(note).items;
  modal.closeAfterTaskSave = () => { modal.closed = true; };
  return {disk, tools, modal, context};
}

test('execution manager reads and updates only the exact execution section', async () => {
  for (const heading of ['# 실행', '# 🏃‍♂️ Execution']) {
    const prefix = '# 실행 예시\n- [ ] example\n```md\n# 실행\n- [ ] fenced\n```\n';
    const {disk, tools, context} = project(prefix + heading + '\n- [ ] first\n- [ ] second\n');
    const modal = new context.ProjectTaskManagerModal({}, 'ko', tools);
    await modal.loadAllProjectSections();
    const [section] = modal.projectSections;
    assert.deepEqual(Array.from(section.items, item => item.content), ['first', 'second']);
    section.items[0].content = 'edited';
    await modal.saveAllProjectSections();
    assert.equal(disk.text, prefix + heading + '\n- [ ] edited\n- [ ] second\n');
  }
});

test('saving a different project task preserves native Markdown hard breaks in plan and execution',async()=>{
  for(const eol of ['\n','\r\n']){
    const note=['# 계획','- [ ] 첫 줄 ^plan  ','\t둘째 줄','- [ ] 수정할 계획',
      '# 실행','- [ ] 실행 첫 줄 ^exec  ','\t실행 둘째 줄','- [ ] 수정할 실행',''].join(eol);
    const {disk,tools,modal,context}=project(note);
    modal.items[1].content='수정한 계획';
    await modal.submitAndClose();
    const manager=new context.ProjectTaskManagerModal({},'ko',tools);
    await manager.loadAllProjectSections();
    manager.projectSections[0].items[1].content='수정한 실행';
    await manager.saveAllProjectSections();
    assert.equal(disk.text,note.replace('수정할 계획','수정한 계획').replace('수정할 실행','수정한 실행'));
  }
});

test('project deadline is read and saved only in the overview, even with an earlier task deadline',async()=>{
  const initial=['# 실행','- [ ] work','    - 기한: 2026-12-01','# Overview','```md','- Deadline: 2026-12-05','```',
    '- Period: 📅 2026-12-30','# 계획','- [ ] plan ^a',''].join('\r\n');
  const {disk,tools,context}=project(initial);
  const manager=new context.ProjectTaskManagerModal({},'en',tools);
  await manager.loadAllProjectSections();
  const [section]=manager.projectSections;
  assert.deepEqual(Array.from(section.period),['','2026-12-30']);
  section.period=['','2026-12-20'];section.periodDirty=true;
  disk.text=initial.replace('2026-12-01','2026-12-02');
  await manager.saveAllProjectSections();
  assert.equal(disk.text,initial.replace('2026-12-01','2026-12-02').replace('- Period: 📅 2026-12-30','- Period : 📅 2026-12-20'));
});

test('editing or clearing a project period preserves memo dates and unrelated edits', async () => {
  const note='# 실행\r\n- [ ] work\r\n# 개요\r\n- 기한 : 📅 2026-12-20 (사전 점검 2026-12-10)\r\n';
  const {context,tools,disk}=project(note);
  const manager=new context.ProjectTaskManagerModal({},'ko',tools);
  await manager.loadAllProjectSections();
  const [section]=manager.projectSections;
  assert.deepEqual(Array.from(section.period),['','2026-12-20']);
  disk.text=note.replace('2026-12-10)','2026-12-11)');
  section.period=['2026-12-01',''];
  section.periodDirty=true;
  await manager.saveAllProjectSections();
  const startOnly=note.replace('📅 2026-12-20 (사전 점검 2026-12-10)','📅 2026-12-01 ~ (사전 점검 2026-12-11)');
  assert.equal(disk.text,startOnly);
  const overview=tools.parseProjectOverview(disk.text);
  assert.equal(overview.startDate,'2026-12-01');
  assert.equal(overview.endDate,undefined);
  const range=tools.updateProjectOverviewSection(startOnly,{...overview,endDate:'2026-12-22'},'ko');
  assert.equal(range,startOnly.replace('~ (','~ 📅 2026-12-22 ('));
  assert.equal(tools.parseProjectOverview(range).endDate,'2026-12-22');
  const endOnly=range.replace(' 📅 2026-12-01 ~',' ~');
  assert.equal(tools.parseProjectOverview(endOnly).startDate,undefined);
  assert.equal(tools.parseProjectOverview(endOnly).endDate,'2026-12-22');
  const cleared=tools.updateProjectOverviewSection(range,{...overview,startDate:undefined,endDate:undefined},'ko');
  assert.equal(cleared,note.replace(' 📅 2026-12-20','').replace('2026-12-10)','2026-12-11)'));
  assert.equal(tools.parseProjectOverview(cleared).endDate,undefined);
});

test('project plan and its linked execution preserve their own notes when tasks are moved or removed',async()=>{
  const initial=['# 계획','- [ ] A ^a','    plan A note','- [ ] B ^b','    plan B note','# 실행','- [ ] A ^a','    execution A note',
    '- [ ] B ^b','    execution B note','- independent bullet',''].join('\n');
  const first=project(initial);
  first.context.moveTaskSubtree(first.modal.items,0,1);
  await first.modal.submitAndClose();
  assert(first.disk.text.includes('- [ ] B ^b\n    plan B note\n- [ ] A ^a\n    plan A note'));
  assert(first.disk.text.includes('- [ ] A ^a\n    execution A note\n- [ ] B ^b\n    execution B note'));
  const second=project(first.disk.text);
  second.modal.items.splice(1,1);
  await second.modal.submitAndClose();
  assert(second.disk.text.includes('- [ ] B ^b\n    plan B note'));
  assert(second.disk.text.includes('- [ ] B ^b\n    execution B note\n- independent bullet'));
  assert(!second.disk.text.includes('plan A note'));
  assert(second.disk.text.includes('- [ ] A ^a\n    execution A note'));
  const windows=project(initial.replace(/\n/g,'\r\n'));
  windows.modal.items.splice(0,1);
  await windows.modal.submitAndClose();
  assert(windows.disk.text.includes('- [ ] B ^b\r\n    execution B note\r\n- independent bullet'));
  assert(!/(^|[^\r])\n/.test(windows.disk.text));
});

const note = '# 계획\n- [ ] first ^a\n- [ ] second ^b\n# 실행\n- [ ] first ^a\n';

test('execution deadline save fills missing overview fields and preserves adjacent Markdown', async () => {
  const yaml = '---\n# 개요\ntags: [study]\n---';
  const date = '- 기한 : 📅 2026-12-20 ~';
  const overview = ['# 개요',date,'- 목표 :'].join('\n');
  for (const [initial,expected] of [
    [yaml,yaml+'\n'+overview],
    [yaml+'\n# 계획\n내 메모',yaml+'\n'+overview+'\n# 계획\n내 메모'],
    ['# 실행\n- [ ] A\n# 계획','# 실행\n- [ ] A\n'+overview+'\n# 계획'],
    ['# 개요\n설명\n# 계획','# 개요\n'+date+'\n설명\n# 계획']
  ]) for (const newline of ['\n','\r\n']) {
    const {disk,tools,context} = project(initial.replaceAll('\n',newline));
    const manager = new context.ProjectTaskManagerModal({},'ko',tools);
    await manager.loadAllProjectSections();
    Object.assign(manager.projectSections[0],{period:['2026-12-20',''],periodDirty:true});
    await manager.saveAllProjectSections();
    assert.equal(disk.text,expected.replaceAll('\n',newline));
    await manager.loadAllProjectSections();
    assert.deepEqual(Array.from(manager.projectSections[0].period),['2026-12-20','']);
  }
});

test('plan save replaces the Korean template placeholder and repairs duplicate progress lines', async () => {
  const marker = '> **진행도**: **🚨 작성 필요!**';
  const example = ['~~~',marker,'~~~','> **진행도**: 직접 작성'].join('\n');
  for (const legacy of [false,true]) {
    const initial = ['# 계획',marker,...(legacy ? ['> **진행도**: 25% (1/4)','- [x] A ^a'] : []),example,'# 실행'].join('\n');
    const {modal,disk}=project(initial);
    if (!legacy) modal.items.push({content:'A',completed:true,indentLevel:0});
    await modal.submitAndClose();
    assert.ok(disk.text.includes(example));
    assert.equal(disk.text.split(marker).length-1,1);
    assert.equal(disk.text.split('100% (1/1)').length-1,1);
    assert.ok(!disk.text.includes('25%'));
  }
});

test('overview edits preserve over-indented literal text and use the Markdown goal tree',()=>{
  const literal='# 개요\n- 목표 :\n        - A\n            - B\n        - C\n';
  const {tools}=project(literal);
  const data=tools.parseProjectOverview(literal);
  assert.equal(data.goals.length,0);
  assert.equal(tools.updateProjectOverviewSection(literal,data,'ko'),literal);
  const mixed='# 개요\n- 목표 :\n\n  10. Alpha\n      - Child\n  11. Beta\n';
  const valid=tools.parseProjectOverview(mixed);
  assert.deepEqual(Array.from(valid.goals,g=>g.indentLevel),[0,1,0]);
  valid.goals[1].content='Edited';
  assert.equal(tools.updateProjectOverviewSection(mixed,valid,'ko'),mixed.replace('Child','Edited'));
});

test('overview edits and appends goals below intervening Markdown without moving it',()=>{
  for (const newline of ['\n','\r\n']) {
    const initial=['# 개요','- 목표 :','  - A','    A 메모','',
      '    ~~~md','    - 예시 목록','    ~~~','',
      '    - B','  - C','- 담당 : 별도 필드','# 계획','- [ ] 별도 계획',''].join(newline);
    const {tools}=project(initial);
    const data=tools.parseProjectOverview(initial);
    const outline=items=>Array.from(items,g=>[g.content,g.indentLevel]);
    assert.deepEqual(outline(data.goals),[['A',0],['B',1],['C',0]]);
    assert.equal(tools.updateProjectOverviewSection(initial,data,'ko'),initial);
    data.goals[1].content='B 수정';
    data.goals.push({content:'D',indentLevel:0});
    const saved=tools.updateProjectOverviewSection(initial,data,'ko');
    const expected=initial.replace('    - B','    - B 수정').replace('  - C'+newline,'  - C'+newline+'  - D'+newline);
    assert.equal(saved,expected);
    assert.deepEqual(outline(tools.parseProjectOverview(saved).goals),[['A',0],['B 수정',1],['C',0],['D',0]]);
  }
});

test('moving or deleting an overview goal preserves its associated Markdown text',()=>{
  const initial='# 개요\n- 목표 :\n  - A\n    A 메모\n    - B\n  - C\n    C 메모\n# 계획\n';
  const {tools,context}=project(initial);
  const data=tools.parseProjectOverview(initial);
  assert(context.moveTaskSubtree(data.goals,0,1));
  assert.equal(tools.updateProjectOverviewSection(initial,data,'ko'),
    '# 개요\n- 목표 :\n  - C\n    C 메모\n  - A\n    A 메모\n    - B\n# 계획\n');
  const draft=tools.parseProjectOverview(initial);
  draft.goals.splice(0,1);
  const saved=tools.updateProjectOverviewSection(initial,draft,'ko');
  assert.match(saved,/A 메모/);
  assert.match(saved,/C 메모/);
});

test('removing a middle parent promotes its children and preserves the parents of other goals', async () => {
  const initial = '# 개요\n- 목표 :\n    1. A\n        - B\n            - C\n                - D\n        - E\n    2. F\n';
  const {tools,context}=project(initial);
  vm.runInContext(await source('ui/ProjectOverviewModal'),context);
  const modal=new context.ProjectOverviewModal({},file,tools,'ko',()=>{});
  modal.render=()=>{};
  const outline=goals=>Array.from(goals,g=>g.content+g.indentLevel);
  const expected=['A0','E1','C0','D1','F0'];
  modal.data=tools.parseProjectOverview(initial);
  modal.deleteGoal(1);
  assert.deepEqual(outline(modal.data.goals),expected);
  const saved=tools.updateProjectOverviewSection(initial,modal.data,'ko');
  assert.deepEqual(outline(tools.parseProjectOverview(saved).goals),expected);
  modal.data=tools.parseProjectOverview(initial);
  modal.data.goals.find(g=>g.content==='D').content='edited';
  modal.data.goals[1].content='';
  const cleared=tools.updateProjectOverviewSection(initial,modal.data,'ko');
  assert.deepEqual(outline(tools.parseProjectOverview(cleared).goals),['A0','E1','C0','edited1','F0']);
  modal.data=tools.parseProjectOverview(initial);
  modal.deleteGoal(0);
  modal.deleteGoal(2);
  assert.deepEqual(outline(modal.data.goals),['B0','C1','E0','F0']);
});

test('deleting a second root never attaches its children to the preceding root', async () => {
  const {tools,context}=project('');
  vm.runInContext(await source('ui/ProjectOverviewModal'),context);
  const modal=new context.ProjectOverviewModal({},file,tools,'ko',()=>{});
  modal.render=()=>{};
  modal.data=tools.parseProjectOverview('# 개요\n- 목표 :\n    1. A\n    2. B\n        - C');
  modal.deleteGoal(1);
  assert.deepEqual(Array.from(modal.data.goals,g=>g.indentLevel),[0,0]);
});

test('bulk date updates the calendar controls and survives saving and reopening the plan', async () => {
  for (const date of ['2026-12-21','']) {
    const {context,tools,disk,modal}=project('# 계획\n- [ ] A 📅 2026-12-01\n- [ ] B 📅 2026-12-02\n- [ ] C ^c\n');
    const save = modal.submitAndClose.bind(modal);
    context.TodoManagerModal=class {};
    context.import_obsidian10={setIcon(){}};
    vm.runInContext(plan.slice(plan.indexOf('function installTaskEditor'),plan.indexOf('installTaskEditor(TodoManagerModal);'))+'installTaskEditor(ProjectPlanModal);',context);
    const rows=modal.items.map(item=>{
      const button={setAttribute(){},classList:{toggle(){}},addEventListener(){}};
      const controls={createEl:()=>button,classList:{toggle(){}}};
      const input={value:item.date || '',addClass(){},after(){},addEventListener(){},parentElement:{createDiv:()=>controls,addEventListener(){}}};
      context.setupTaskDate(input,()=>assert.fail('bulk change emitted a second edit'),'ko');
      return {input,button,myworldTaskItem:item,style:{},classList:{toggle(){}},querySelector:sel=>sel==='.myworld-todo-item-date' ? input : null};
    });
    Object.assign(modal,{contentEl:{ownerDocument:{},querySelector:()=>({}),querySelectorAll:()=>rows,contains:()=>false},
      taskOriginalItems:new Map(),taskChangedItems:new Set(),taskSelected:new Set(modal.items.slice(0,2).map(item=>item.id)),
      applyTaskFilters(){},refreshTaskProgress(){},getItemBorderColor:()=>''});
    modal.render=()=>assert.fail('changing dates should not rebuild the editor');
    modal.applyBulkTaskDate(date);
    for (const row of rows.slice(0,2)) {
      assert.equal(row.input.value,date);
      assert.equal(row.button.title,date || '날짜 선택');
    }
    modal.applyBulkTaskDate(date);
    await save();
    assert.deepEqual(Array.from(tools.parseProjectPlan(disk.text).items,i=>i.date || ''),[date,date,'']);
  }
});

test('project opening batches reads and prefers unsaved source editor text',async()=>{
  const {tools,context}=project(note);
  const files=Array.from({length:7},(_,i)=>({path:`p${i}.md`,basename:`p${i}`}));
  const editorFile=files[0];
  const pending=[];
  class MarkdownView {
    file=editorFile;
    editor={getValue:()=> '# 개요\n- 기한: 2026-11-20 ~ 2026-11-30\n# 실행\n- [ ] draft from editor\n'};
    getState(){return {mode:'source'};}
  }
  vm.runInContext(await source('FileManager'),context);
  context.import_obsidian8={MarkdownView};
  const view=new MarkdownView();
  tools.getProjectFiles=()=>files;
  tools.fileManager=new context.FileManager({
    workspace:{getActiveViewOfType:()=>view,getLeavesOfType:()=>[{view}]},
    vault:{read:file=>new Promise(resolve=>pending.push({file,resolve}))}
  },new Map());
  const modal=new context.ProjectTaskManagerModal({},'ko',tools);
  const loading=modal.loadAllProjectSections();
  assert.deepEqual(pending.map(({file})=>file.path),['p1.md','p2.md','p3.md']);
  for(const entry of pending.splice(0))entry.resolve(note);
  await new Promise(setImmediate);
  assert.deepEqual(pending.map(({file})=>file.path),['p4.md','p5.md','p6.md']);
  for(const entry of pending)entry.resolve(note);
  await loading;
  const section=modal.projectSections.find(section=>section.file===editorFile);
  assert.equal(section.items[0].content,'draft from editor');
  assert.deepEqual(Array.from(section.period),['2026-11-20','2026-11-30']);
});
test('project edits preserve markers, indentation and weighted progress across reopening', async () => {
  for (const unit of ['  ', '    ', '\t']) {
    const plan = ['# 계획','- [ ] root ^a',unit+'- [/] partial ^b',unit.repeat(2)+'- [X] done ^c','- [-] other ^d'];
    const {disk, tools, modal, context} = project([...plan,'# 실행','- [-] partial ^b','- [-] other ^d',''].join('\n'));
    assert.deepEqual(Array.from(modal.items, row => row.indentLevel), [0,1,2,0]);
    modal.items[3].content = 'edited';
    await modal.submitAndClose();
    const manager = new context.ProjectTaskManagerModal({}, 'ko', tools);
    await manager.loadAllProjectSections();
    manager.projectSections[0].items[1].content = 'edited again';
    await manager.saveAllProjectSections();
    const reopened = tools.parseProjectPlan(disk.text).items;
    assert.equal(tools.calculateTreeProgress(reopened).pct, 50);
    assert.deepEqual(Array.from(reopened, row => row.checkState), [' ','/','X','-']);
    assert.deepEqual(Array.from(reopened, row => row.rawIndent), ['',unit,unit.repeat(2),'']);
    assert.ok(disk.text.includes('# 실행\n- [-] partial ^b'));
  }
});

for (const newline of ['\n', '\r\n']) test('ordinary Todo save and reopen with ' + JSON.stringify(newline), async () => {
  const prefix = '# Notes\noriginal  \n', suffix = '# Archive\r\nunchanged  \r\n';
  const {tools, disk, context} = project(prefix + ['# Todo','- [/] partial','- [-] cancelled','- [ ] other',''].join(newline) + suffix);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'), context);
  const TFile = class {};
  context.import_obsidian17 = {TFile, Notice:class {}};
  let modal;
  context.TodoManagerModal.prototype.open = function() { modal=this; };
  const method = main.slice(main.indexOf('  async openTodoManagerModal(file)'), main.indexOf('  // 4. 공용 프로젝트'));
  const plugin = vm.runInContext('({' + method + '})', context);
  Object.assign(plugin,{settings:{language:'ko'},utils:tools,fileManager:tools.fileManager,
    dateManager:{getTodayStart:()=>new Date()},app:{loadLocalStorage:()=>null}});
  const schedule = Object.assign(new TFile(), {path:'schedule.md'});
  await plugin.openTodoManagerModal(schedule);
  modal.items.find(row => row.content==='other').content='edited';
  modal.items.push({content:'new task', completed:false});
  await modal.onSaveCallback(modal.items);
  await plugin.openTodoManagerModal(schedule);
  assert.deepEqual(Object.fromEntries(modal.items.map(row => [row.content,row.checkState])), {partial:'/',cancelled:'-',edited:' ','new task':' '});
  assert.ok(disk.text.startsWith(prefix) && disk.text.endsWith(suffix));
  const body = disk.text.slice(prefix.length, -suffix.length);
  assert.equal(body.match(/^# Todo/gm).length, 1);
  assert.ok(!/[\r\n]/.test(body.split(newline).join('')));
});

test('overview moves a goal with its children and undo retains later edits', async () => {
  const {context}=project(note);
  vm.runInContext(await source('ui/ProjectOverviewModal'),context);
  const modal=new context.ProjectOverviewModal({},file,{},'ko',()=>{});
  modal.render=()=>{};
  const a={content:'A',indentLevel:0}, b={content:'B',indentLevel:0}, child={content:'child',indentLevel:1};
  modal.data.goals=[a,b,child];
  modal.moveItem(1,-1);
  assert.deepEqual(modal.data.goals,[b,child,a]);
  context.deleteEditorRow(modal,modal.data.goals,2);
  child.content='edited child';
  modal.data.endDate='2026-12-05';
  modal.protectedUndo.pop()();
  assert.deepEqual(modal.data.goals.map(goal=>goal.content),['B','edited child','A']);
  assert.equal(modal.data.endDate,'2026-12-05');
});

test('Todo inherits the nearest dated parent at two levels of indentation',async()=>{
  const {context}=project(note);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  for(const unit of ['  ','    ','\t']){
    const rows=['# Todo','- [ ] A 📅 2026-12-01',unit+'- [ ] B 📅 2026-12-05',unit.repeat(2)+'- [ ] C'];
    const modal=new context.TodoManagerModal({},'ko',file,rows.join('\n'),()=>{});
    assert.deepEqual(Array.from(modal.items,item=>item.indentLevel),[0,1,2]);
    assert.equal(modal.getEffectiveDate(2),'2026-12-05');
    assert.equal(modal.items[2].rawIndent,unit.repeat(2));
  }
});

test('overview preserves the draft through help and uses whole-editor cancellation after a deletion', async () => {
  const {tools,context}=project(note);
  vm.runInContext(await source('ui/ProjectOverviewModal'),context);
  vm.runInContext(main.slice(main.indexOf('function installProtectedEditor'),main.indexOf('installProtectedEditor(ProjectOverviewModal')),context);
  const Class=context.ProjectOverviewModal;
  Class.prototype.close=function(){this.closed=true;};
  context.installProtectedEditor(Class,'overview');
  context.positionTaskHelp=()=>{};
  context.taskCalendarSessions=new WeakMap();
  context.closeTaskCalendar=()=>{};
  context.import_obsidian17={Notice:class {}};
  class Element {
    constructor(tag='div',opts={}) {
      Object.assign(this,opts);
      this.tagName=tag.toUpperCase();
      this.value=opts.value || '';
      this.dataset={};this.events={};this.children=[];
      this.classList={contains:name=>(opts.cls || '').split(' ').includes(name),toggle(){}};
    }
    addClass(){} setCssStyles(){} focus(){} setAttribute(){}
    empty(){this.children=[];}
    createEl(tag,opts){const el=new Element(tag,opts);el.parent=this;this.children.push(el);return el;}
    createDiv(opts){return this.createEl('div',opts);}
    createSpan(opts){return this.createEl('span',opts);}
    querySelector(sel){for(const el of this.children){const found=el.classList.contains(sel.slice(1)) ? el : el.querySelector(sel);if(found)return found;}}
    querySelectorAll(tag){return this.children.flatMap(el=>[...(el.tagName===tag.toUpperCase()?[el]:[]),...el.querySelectorAll(tag)]);}
    closest(sel){return this.classList.contains(sel.slice(1)) ? this : this.parent?.closest(sel);}
    addEventListener(name,fn){
      const previous=this.events[name];
      this.events[name]=previous ? e=>{previous(e);fn(e);} : fn;
    }
    click(){this.events.click();}
  }
  let saved;
  const modal=new Class({},file,tools,'ko',data=>{saved=Array.from(data.goals,g=>g.content);});
  const root=modal.contentEl=new Element();
  modal.modalEl=new Element();
  root.ownerDocument={defaultView:{}};
  modal.setupDatePickerClick=()=>{};
  await modal.onOpen();
  const input=()=>root.querySelector('.myworld-todo-add-input');
  input().value='A';
  root.events.keydown({key:'Enter',target:input(),preventDefault(){},stopImmediatePropagation(){}});
  assert.equal(input().value,'');
  input().value='B';
  for (const open of [true,false]) {
    root.querySelector('.myworld-todo-help-btn-flex').click();
    assert.equal(modal.showHelp,open);
    assert.equal(input().value,'B');
  }
  await modal.submitAndClose();
  assert.deepEqual(saved,['A','B']);

  const original='# 개요\n- 목표 :\n    1. A\n        * B\n';
  tools.fileManager.getActiveViewOrFileText=async()=>original;
  let prompt;
  context.import_obsidian17.Modal=class {
    constructor(){prompt=this;this.modalEl=new Element();this.contentEl=new Element();}
    open(){this.onOpen();}
    close(){this.onClose();}
  };
  const discarded=new Class({},file,tools,'ko',()=>assert.fail('discard must not save'));
  discarded.modalEl=new Element();
  discarded.contentEl=new Element();
  discarded.contentEl.ownerDocument={defaultView:{}};
  discarded.setupDatePickerClick=()=>{};
  await discarded.onOpen();
  discarded.contentEl.querySelector('.myworld-todo-del-btn').click();
  assert.deepEqual(Array.from(discarded.data.goals,goal=>goal.content),['B']);
  assert.equal(discarded.contentEl.querySelectorAll('button').some(button=>button.text==='삭제 취소'),false);
  discarded.contentEl.querySelector('.mod-muted').click();
  prompt.contentEl.querySelector('.myworld-unsaved-discard').click();
  assert.equal(discarded.closed,true);
  assert.equal(await tools.fileManager.getActiveViewOrFileText(file),original);
});

test('overview save includes pending input once and retains it through a failed write and retry', async () => {
  const {context} = project(note);
  vm.runInContext(await source('ui/ProjectOverviewModal'), context);
  vm.runInContext(main.slice(main.indexOf('function installProtectedEditor'), main.indexOf('installProtectedEditor(ProjectOverviewModal')), context);
  const Class = context.ProjectOverviewModal;
  Class.prototype.close = function() { this.closed=true; };
  context.installProtectedEditor(Class,'overview');
  context.closeTaskCalendar = () => {};
  context.import_obsidian17 = {Notice:class {}};
  const input = {value:'  new goal  '};
  const attempts = [];
  const modal = new Class({},file,{},'ko',async data => {
    attempts.push(data.goals.map(goal => goal.content).join(','));
    if (attempts.length===1) throw Error('disk busy');
  });
  modal.contentEl = {querySelector:()=>input,setAttribute(){}};
  modal.data.goals.push({content:'old'});
  await modal.submitAndClose();
  assert.equal(modal.closed,undefined);
  assert.equal(input.value,'  new goal  ');
  await modal.submitAndClose();
  assert.equal(modal.closed,true);
  assert.deepEqual(attempts,['old,new goal','old,new goal']);
});

test('saving or deleting execution items leaves the entire draft and its progress independent', async () => {
  const plan = '# 계획\n- [ ] draft 📅 2026-12-01 ^a\n- [ ] another ^b';
  const execution = '# 실행\n- [ ] work ^a\n- [ ] remove ^b\n';
  const {tools,context,disk}=project(plan+'\n'+execution);
  const manager = new context.ProjectTaskManagerModal({},'ko',tools);
  await manager.loadAllProjectSections();
  const [section] = manager.projectSections;
  assert.deepEqual(Array.from(section.linkedIds),['^a','^b']);
  disk.text = plan+'\n원문에서 계획만 따로 편집\n'+execution;
  Object.assign(section.items[0],{
    content:'changed',completed:true,date:'2026-12-02',repeatDaily:true,isImportant:true
  });
  section.items.splice(1,1);
  await manager.saveAllProjectSections();
  assert.ok(disk.text.startsWith(plan+'\n원문에서 계획만 따로 편집\n'));
  assert.match(disk.text,/# 실행\n- \[x\] changed ⭐ 🔁 daily 📅 2026-12-02 \^a\n$/);
  assert.deepEqual(Array.from(section.linkedIds),['^a']);
  assert.equal(section.pct,0);
});

test('project editors keep hyphenated IDs without changing the other section or fenced examples', async () => {
  const example = ['~~~~md', '# 실행', '> **Progress**: sample', '- [x] example ^task-1', '~~~~'].join('\n');
  const {disk, tools, modal, context} = project('# 계획\n- [ ] plan ^task-1\n' + example +
    '\n# 실행\n- [ ] exec ^task-1\n' + example + '\n# 메모\n[[Project#^task-1]]\n');
  assert.equal(modal.items[0].blockId, '^task-1');
  modal.items[0].content = 'from plan';
  await modal.submitAndClose();
  assert.match(disk.text,/# 실행\n- \[ \] exec \^task-1/);
  const manager = new context.ProjectTaskManagerModal({}, 'ko', tools);
  await manager.loadAllProjectSections();
  const [item] = manager.projectSections[0].items;
  assert.equal(item.blockId, '^task-1');
  item.content = 'from execution';
  item.completed = true;
  await manager.saveAllProjectSections();
  assert.match(disk.text,/# 계획\n- \[ \] from plan \^task-1/);
  assert.match(disk.text,/# 실행\n- \[x\] from execution \^task-1/);
  assert.equal(disk.text.split(example).length - 1, 2);
  assert.ok(disk.text.includes('[[Project#^task-1]]'));
});

test('copy matches a whole live ID and ignores prefixes and fenced duplicates', () => {
  const text = '# 계획\n- [ ] todo ^task-1\n# 실행\n- [ ] longer ^task-10\n~~~\n- [x] example ^task-1\n~~~\n';
  const {tools, modal} = project(text);
  const copy = body => tools.copyPlanTaskToExecution(body, modal.items[0], file, 'ko').updatedContent;
  const copied = copy(text);
  assert.match(copied, /~~~\n- \[ \] todo <!-- myworld-plan:task-1 -->\n$/);
  assert.equal(copy(copied), copied);
  const duplicate = copied + '- [ ] conflicting ^task-1\n';
  assert.throws(()=>copy(duplicate),/실행 항목 ID가 중복/);
  const conflicts=tools.projectIdConflicts(duplicate);
  assert.equal(conflicts.length,1);
  assert.equal(conflicts[0].id,'^task-1');
  assert.equal(conflicts[0].lines.length,2);
  assert.equal(tools.projectLinkedTaskIds(duplicate).size,0);
});

test('an execution link survives calendar edits and keeps a separate Obsidian block ID',()=>{
  const note='# 계획\n- [ ] original ^plan\n# 실행\n- [ ] edited <!-- myworld-plan:plan --> ^exec\n';
  const {tools,context}=project(note);
  const start=main.indexOf('  updateTaskLineDate(');
  const end=main.indexOf('  openCalendarPopupForElement(',start);
  const Editor=vm.runInContext('(class {'+main.slice(start,end)+'})',context);
  const line=note.split('\n')[3];
  const changed=new Editor().updateTaskLineDate(line,'2026-12-20',true);
  assert.equal(changed,'- [ ] edited ⭐ 📅 2026-12-20 <!-- myworld-plan:plan --> ^exec');
  assert.equal(context.readTaskMetadata(changed).blockId,'^exec');
  assert.equal(context.readTaskMetadata(changed).planBlockId,'^plan');
  assert.deepEqual(Array.from(tools.projectLinkedTaskIds(note.replace(line,changed))),['^plan']);
  assert.equal(tools.migrateLegacyProjectLinks(note),note);
});

test('saving an unrelated plan edit leaves the latest date on execution',async()=>{
  const {disk,modal}=project('# 계획\n- [ ] linked 📅 2026-11-30 ^due\n- [ ] other ^b\n# 실행\n- [ ] linked 📅 2026-12-02 ^due\n');
  modal.items[1].content='unrelated edit';
  await modal.submitAndClose();
  assert.match(disk.text,/# 실행\n- \[ \] linked 📅 2026-12-02 \^due/);
  assert.match(disk.text,/- \[ \] unrelated edit \^b/);
});

test('overview updates only its deadline and managed goals, preserving unrelated Markdown',()=>{
  const note=['#  개요 #','- 기한 : 📅 2026-11-30','- 목표 :','    1. Original','        - Child','## 배경','Keep this paragraph','- 담당 : A','# 계획','- [ ] plan ^p',''].join('\r\n');
  const {tools}=project(note);
  const data=tools.parseProjectOverview(note);
  assert.equal(data.goals[1].indentLevel,1);
  const updated=tools.updateProjectOverviewSection(note,{...data,endDate:'2026-12-02'},'ko');
  assert.equal(updated,note.replace('2026-11-30','2026-12-02'));
  data.goals[0].content='Changed';
  assert.equal(tools.updateProjectOverviewSection(note,data,'ko'),note.replace('1. Original','1. Changed'));
});

test('alternate headings and mixed checkbox bullets survive both project editors',async()=>{
  const note='#\t계획 ##\n- [ ] first ^one\n+ [ ] second ^two\n* [/] third ^three\n1. [ ] fourth ^four\n#  실행 #\n+ [ ] second ^two\n* a plain bullet\n# 기타\n- [ ] outside ^outside\n';
  const {tools,disk,modal,context}=project(note);
  assert.equal(modal.items.length,3);
  modal.items[1].content='changed';
  await modal.submitAndClose();
  assert.match(disk.text,/^#\t계획 ##\n/);
  assert.match(disk.text,/#  실행 #\n\+ \[ \] second \^two\n\* a plain bullet/);
  const execution=new context.ProjectTaskManagerModal({},'ko',tools);
  await execution.loadAllProjectSections();
  assert.equal(execution.projectSections[0].items.length,1);
  execution.projectSections[0].items[0].completed=true;
  await execution.saveAllProjectSections();
  assert.match(disk.text, /\+ \[ \] changed \^two/);
  assert.match(disk.text, /#  실행 #\n\+ \[x\] second \^two/);
  assert.match(disk.text,/\* \[\/\] third \^three\n1\. \[ \] fourth \^four/);
  assert.match(disk.text,/# 기타\n- \[ \] outside \^outside\n$/);
});

test('copying a plan parent from either entry point includes the same child and note',()=>{
  const note='# 계획\n- [ ] parent ^p\n  + [ ] child ^c\n  설명\n# 실행\n';
  const {tools,modal}=project(note);
  const item=modal.items[0];
  const fromPopup=tools.copyPlanTaskToExecution(note,item,file,'ko').updatedContent;
  const fromReading=tools.copyPlanTaskToExecution(note,item,file,'ko',1).updatedContent;
  assert.equal(fromPopup,fromReading);
  assert.match(fromPopup,/# 실행\n- \[ \] parent <!-- myworld-plan:p -->\n  \+ \[ \] child <!-- myworld-plan:c -->\n  설명\n$/);
});

test('copying the selected draft leaves other identical titles and notes untouched', async () => {
  const original = '# 계획\n## First\n- [ ] same\n## Second\n- [ ] same\n# 메모\nkeep  \n';
  const {disk,tools,modal} = project(original);
  modal.pendingExecutionCopies = new Set([modal.items[1].id]);
  await modal.submitAndClose();
  const [first,second] = tools.parseProjectPlan(disk.text).items;
  assert.equal(first.blockId,undefined);
  assert.ok(second.blockId);
  assert.ok(disk.text.includes('## First\n- [ ] same\n## Second\n- [ ] same '+second.blockId+'\n# 메모\nkeep  \n'));
  assert.ok(disk.text.endsWith('# 실행\n- [ ] same <!-- myworld-plan:'+second.blockId.slice(1)+' -->\n'));
  assert.deepEqual(Array.from(tools.projectLinkedTaskIds(disk.text)),[second.blockId]);
});

test('the editing button copies a checked source row and marks genuine links', async () => {
  const original = '# 계획\n- [x] same\n- [ ] same ^linked\n# 실행\n- [ ] renamed ^linked\n- [ ] standalone ^single\n';
  const {context,tools,disk} = project(original);
  const createElement=()=>({
    children:[], events:{}, setAttribute(){},
    appendChild(node){this.children.push(node);return node;},
    addEventListener(name,handler){this.events[name]=handler;}
  });
  context.require = () => ({
    WidgetType: class {},
    ViewPlugin:{fromClass:Class=>Class},
    Decoration:{
      widget:options=>({range:position=>({...options,position})}),
      mark:options=>({range:(from,to)=>({...options,from,to})}),
      set:entries=>entries
    }
  });
  vm.runInContext(await source('ui/CopyToExecutionWidget'),context);
  const start=main.indexOf('  async saveProjectExecutionCopy('), end=main.indexOf('  async archiveCompletedQuarters',start);
  const Plugin=vm.runInContext('(class {'+main.slice(start,end)+'})',context);
  context.import_obsidian17={Notice:class{}};
  const queue=[];
  tools.isProjectFile = () => true;
  const plugin=Object.assign(new Plugin(),{utils:tools,settings:{language:'ko'},fileManager:tools.fileManager,
    enqueueUiFileWrite:(_,action)=>queue.push(action)});
  const lines=original.split('\n');
  const from=lines.map((_,index)=>lines.slice(0,index).reduce((offset,line)=>offset+line.length+1,0));
  const doc={toString:()=>original,lineAt:(position)=>{
    const index=from.findLastIndex(offset=>offset<=position);
    return {from:from[index],to:from[index]+lines[index].length,number:index+1,text:lines[index]};
  }};
  const view={dom:{ownerDocument:{createElement}},state:{doc},visibleRanges:[{from:0,to:original.length}]};
  const Extension=context.buildCopyToExecutionButtonExtension({workspace:{getLeavesOfType:()=>[
    {view:{containerEl:{contains:()=>true},file}}
  ]}},()=>plugin);
  const decorations=new Extension(view).decorations;
  const buttons=decorations.filter(entry=>entry.widget);
  assert.equal(buttons.length,2);
  assert.deepEqual(Array.from(decorations.filter(entry=>entry.class==="myworld-project-linked"),
    ({from,to})=>original.slice(from,to)),["same","renamed"]);
  view.posAtDOM=()=>decorations[0].position;
  const [button]=decorations[0].widget.toDOM(view).children;
  button.events.click({preventDefault(){},stopPropagation(){}});
  await queue[0]();
  const [copied,existing]=tools.parseProjectPlan(disk.text).items;
  assert.equal(existing.blockId,'^linked');
  assert.ok(copied.blockId && copied.blockId!==existing.blockId);
  assert.ok(disk.text.includes('- [ ] renamed <!-- myworld-plan:linked -->\n- [ ] standalone ^single'));
  assert.ok(disk.text.endsWith('- [x] same <!-- myworld-plan:'+copied.blockId.slice(1)+' -->\n'));
});

test('checking a parent in the plan popup checks its descendants and leaves the next group alone', () => {
  const {modal} = project('# 계획\n## A\n- [ ] parent\n  - [ ] child\n    - [ ] grandchild\n## B\n- [ ] peer\n# 실행\n');
  const tracked=[];
  let refresh=0;
  modal.taskItemChanged=(item,defer)=>{assert.equal(defer,true);tracked.push(item.content);};
  modal.refreshTaskLayout=()=>refresh++;
  modal.updatePlanTaskCompletion(modal.items[0],true);
  assert.deepEqual(tracked,['parent','child','grandchild']);
  assert.deepEqual(Array.from(modal.items,item=>item.completed),[true,true,true,false]);
  assert.equal(refresh,1);
  modal.updatePlanTaskCompletion(modal.items[0],false);
  assert.deepEqual(Array.from(modal.items,item=>item.completed),[false,true,true,false]);
});

test('a plan marker edit appends only descendant changes to the same editor transaction', async () => {
  const original = '# 계획\n- [ ] parent\n  - [ ] child\n    - [ ] grandchild\n' +
    '  ```md\n  - [ ] example\n  ```\n## Other\n- [ ] peer\n# 실행\n- [ ] parent\n  - [ ] execution child\n';
  const {context,tools}=project(original);
  const editorInfo=Symbol('editor');
  context.require = () => ({
    WidgetType:class{}, editorInfoField:editorInfo,
    EditorState:{transactionFilter:{of:filter=>filter}}
  });
  vm.runInContext(await source('ui/CopyToExecutionWidget'),context);
  tools.isProjectFile=()=>true;
  const filter=context.buildProjectPlanCompletionExtension(()=>({utils:tools}));
  const textDoc = text => {
    const lines=text.split('\n');
    let offset=0;
    const mapped=lines.map((text,index)=>{
      const line={from:offset,to:offset+text.length,number:index+1,text};
      offset=line.to+1;
      return line;
    });
    return {toString:()=>text,lineAt:position=>mapped.findLast(line=>line.from<=position)};
  };
  const dispatch = (position, event) => {
    const changed=original.slice(0,position)+'x'+original.slice(position+1);
    const transaction={
      docChanged:true,isUserEvent:value=>value===event,
      startState:{doc:textDoc(original),field:key=>key===editorInfo ? {file} : null},
      newDoc:textDoc(changed),changes:{iterChanges:callback=>callback(position,position+1,position,position+1)}
    };
    return {changed,transaction,result:filter(transaction)};
  };
  const first=original.indexOf('[ ]')+1;
  const plan=dispatch(first);
  assert.equal(plan.result[0],plan.transaction);
  assert.equal(plan.result[1].sequential,true);
  assert.deepEqual(Array.from(plan.result[1].changes,change=>[change.from,change.insert]),
    ['child','grandchild'].map(name=>[original.indexOf('[ ] '+name)+1,'x']));
  const execution=dispatch(original.lastIndexOf('[ ] parent')+1);
  assert.equal(execution.result,execution.transaction);
  const undo=dispatch(first,'undo');
  assert.equal(undo.result,undo.transaction);
});

test('editing task metadata preserves a literal date and changes only the deadline suffix',async()=>{
  const row='- [ ] 알림 "📅 2026-11-30"과 ⭐ 아이콘 확인 📅 2026-12-04 ^due';
  const {disk,modal,context}=project('# 계획\n'+row+'\n# 실행\n');
  assert.equal(modal.items[0].content,'알림 "📅 2026-11-30"과 ⭐ 아이콘 확인');
  assert.equal(modal.items[0].date,'2026-12-04');
  assert.equal(modal.items[0].isImportant,false);
  modal.items[0].date='2026-12-06';
  await modal.submitAndClose();
  assert.match(disk.text,/"📅 2026-11-30"과 ⭐ 아이콘 확인 📅 2026-12-06 \^due/);
  assert.equal(context.replaceTaskDateToken(row,'2026-12-08',1,'2026-12-04'),row.replace('2026-12-04','2026-12-08'));
});

test('multiline task titles survive plan save, copy, execution edit and reopen as one task', async () => {
  const note = '# 계획\n- [ ] first ^task-1\n# 실행\n';
  const {disk, tools, modal, context} = project(note);
  modal.items[0].content = '첫 번째 줄\n두 번째 줄';
  modal.pendingExecutionCopies = new Set([modal.items[0].id]);
  await modal.submitAndClose();
  const planItem = tools.parseProjectPlan(disk.text).items[0];
  assert.equal(planItem.content, '첫 번째 줄\n두 번째 줄');
  assert.equal(tools.parseProjectPlan(disk.text).items.length, 1);
  const execution = new context.ProjectTaskManagerModal({}, 'ko', tools);
  await execution.loadAllProjectSections();
  const [section] = execution.projectSections;
  assert.equal(section.items.length, 1);
  assert.equal(section.items[0].content, planItem.content);
  section.items[0].content = '첫 번째 줄\n수정한 줄';
  await execution.saveAllProjectSections();
  assert.equal(tools.parseProjectPlan(disk.text).items[0].content, '첫 번째 줄\n두 번째 줄');
  assert.match(disk.text, /수정한 줄 <!-- myworld-plan:task-1 -->/);
  assert.equal((disk.text.match(/\^task-1/g)||[]).length,1);
  assert.equal(section.items[0].planBlockId,'^task-1');
});

test('project presentation keeps explanatory Markdown between task rows and out of progress', () => {
  const body = '### 1단계\n**백엔드**\n- [ ] first ^task-1\n###### 상세\n일반 줄\n- [ ] second ^task-2';
  const {tools, modal, context} = project('# 계획\n' + body);
  const entries = context.taskBlockEntries(body, modal.items, item => item);
  assert.deepEqual(Array.from(entries, entry => typeof entry === 'string' ? entry : entry.content),
    ['### 1단계', '**백엔드**', 'first', '###### 상세', '일반 줄', 'second']);
  assert.equal(tools.calculateTreeProgress(modal.items).totalCount, 2);
});

test('reading copy resolves formatted or repeated titles in Plan and keeps the copied subtree', () => {
  const lines = ['# 개요', '- [ ] `same` ^unrelated', '# 계획', '#### group', '- [ ] `same` ^first',
    '    설명', '    - [ ] child ^child', '- [ ] `same` ^second', '# 실행', '##### 분류', '- [ ] existing ^exec', '# 기타'];
  const body = lines.join('\r\n');
  const {tools, modal, context} = project(body);
  const range = {first: 3, end: 8};
  const normalize = value => value.replace(/^- \[ \] |`| \^[\w-]+$/g, '');
  assert.throws(() => context.resolveReadingTaskLine(lines, range, null, 'same', normalize), /구분할 수 없습니다/);
  const line = context.resolveReadingTaskLine(lines, range, {id:'^first'}, 'same', normalize);
  assert.equal(line, 4);
  assert.equal(context.resolveReadingTaskLine(lines, range, null, 'child', value=>normalize(value.trim())), 6);
  const copy = text => tools.copyPlanTaskToExecution(text, modal.items[0], file, 'ko', line).updatedContent;
  const updated = copy(body);
  assert.match(updated, /##### 분류\r\n- \[ \] existing \^exec\r\n- \[ \] `same` <!-- myworld-plan:first -->\r\n    설명\r\n    - \[ \] child <!-- myworld-plan:child -->\r\n# 기타$/);
  assert.equal(copy(updated), updated);
});

test('reading actions activate once by click or keyboard and use matching Markdown rows', () => {
  const note = '# 계획\n- [ ] \x60first\x60 ^task-1\n- [ ] second ^task-2\n';
  const {context} = project(note);
  const events = new Map();
  const row = {classList:{contains:()=>true}}, other = {classList:row.classList};
  const element = {querySelectorAll:()=>[row,other]};
  const section = {getSectionInfo:()=>({text:note,lineStart:1,lineEnd:2})};
  const normalize = value => value.replace(/^- \[ \] |`| \^[\w-]+$/g, '');
  assert.equal(context.readingTaskSource(element,section,row,'first',normalize).id, '^task-1');
  assert.equal(context.readingTaskSource(element,section,row,'second',normalize), null);
  const event = {preventDefault(){},stopPropagation(){}};
  const control = {setAttribute(){},addEventListener(type,handler){events.set(type,handler);},click(){events.get('click')(event);}};
  let opened = 0;
  context.bindReadingTaskAction(control,()=>opened++);
  control.click();
  events.get('keydown')({...event,key:'Enter'});
  events.get('keydown')({...event,key:'Enter',repeat:true});
  assert.equal(opened,2);
});

test('auto ID assignment skips code and covers tasks under project subheadings', async () => {
  const example = '~~~md\n# 실행\n- [ ] example\n~~~';
  const {tools, disk, context} = project('# 계획\n' + example + '\n## 세부\n- [ ] real\n- [ ] linked ^task-1\n');
  vm.runInContext(await source('Synchronizer'), context);
  tools.generateBlockId = () => 'new';
  const sync = new context.Synchronizer({}, {}, tools, {}, {update: async (_, change) => {disk.text = change(disk.text);}});
  await sync.syncProjectNoteIdentifiers(file);
  assert.equal(disk.text, '# 계획\n' + example + '\n## 세부\n- [ ] real ^new\n- [ ] linked ^task-1\n');
});

test('batch ID assignment scans the folder once and reserves cached and unsaved IDs',async()=>{
  const randoms=[.1,.2,.3,.1,.4];
  const ids=randoms.map(value=>value.toString(36).slice(2,8).padEnd(6,'0'));
  const {tools,disk,context}=project('# 계획\n- [ ] first\n- [ ] second\n# 실행\n- [ ] existing ^'+ids[1]+'\n');
  vm.runInContext(await source('Synchronizer'),context);
  vm.runInContext('Math.random=()=>sequence.shift()',context);
  context.sequence=randoms.slice();
  tools.issuedIds=new Set();
  let enumerations=0,caches=0;
  tools.getProjectFiles=()=>{enumerations++;return [file,{path:'Other.md'}];};
  tools.getCache=project=>{caches++;return project===file ? null : {blocks:{[ids[0]]:{}}};};
  const sync=new context.Synchronizer({}, {}, tools, {}, {update:async (_,change)=>{disk.text=change(disk.text);}});
  await sync.syncProjectNoteIdentifiers(file);
  await sync.syncProjectNoteIdentifiers(file);
  assert.equal(enumerations,1);
  assert.equal(caches,2);
  assert(disk.text.includes('first ^'+ids[2]));
  assert(disk.text.includes('second ^'+ids[4]));
  assert(disk.text.includes('existing ^'+ids[1]));
});

test('plan save rejects an external change between validation and write', async () => {
  const {disk, tools, modal} = project(note);
  modal.items[0].content = 'local';
  const remote = note.replace('second', 'remote');
  tools.fileManager.getActiveViewOrFileText = async () => {
    const before = disk.text;
    disk.text = remote;
    return before;
  };
  await assert.rejects(modal.submitAndClose());
  assert.equal(disk.text, remote);
  assert.equal(modal.closed, undefined);
  assert.equal(modal.items[0].content, 'local');
});

test('plan edits save alongside independent execution and outside edits', async () => {
  const {disk, modal} = project(note);
  modal.items[0].content = 'local';
  disk.text = note.replace('# 실행\n- [ ] first', '# 실행\n- [ ] remote') + '# 메모\nremote\n';
  await modal.submitAndClose();
  assert.match(disk.text, /# 계획\n- \[ \] local \^a/);
  assert.match(disk.text, /# 실행\n- \[ \] remote \^a/);
  assert.match(disk.text, /# 메모\nremote/);
  assert.equal(modal.closed, true);
});

test('completed project parents dim their unchecked descendants without changing any markers', () => {
  const {modal, context} = project('# 계획\n- [x] parent\n  - [ ] child\n    - [/] grandchild\n- [ ] next\n  - [ ] other child\n');
  const ids = () => Array.from(context.tasksUnderCompletedParents(modal.items));
  assert.deepEqual(ids(), [modal.items[1].id, modal.items[2].id]);
  assert.deepEqual(Array.from(modal.items, item => context.taskCheckMarker(item)), ['x',' ','/',' ',' ']);
  modal.items[0].completed = false;
  assert.deepEqual(ids(), []);
});

test('inline project tasks stay before the following group in both editors', async () => {
  const group = '## A\n- [ ] parent\n  - [ ] child\n    child note\n## B\n- [ ] other\n';
  const {disk, tools, modal, context} = project('# 계획\n'+group+'# 실행\n'+group);
  const insert = items => {
    const first = context.insertInlineTaskSibling(items, items[1].id);
    first.content = 'new child';
    context.insertInlineTaskSibling(items, first.id).content = 'newer child';
  };
  insert(modal.items);
  await modal.submitAndClose();
  const manager = new context.ProjectTaskManagerModal({}, 'ko', tools);
  await manager.loadAllProjectSections();
  insert(manager.projectSections[0].items);
  await manager.saveAllProjectSections();
  assert.equal(disk.text.match(/child note\n  - \[ \] new child[^\n]*\n  - \[ \] newer child[^\n]*\n## B\n- \[ \] other/g)?.length, 2);
});

test('deleting the inline insertion anchor keeps its replacement in the original heading', async () => {
  const {disk, modal, context} = project('# 계획\n## Earlier\n- [ ] before\n## A\n- [ ] old\n## B\n- [ ] after\n# 실행\n');
  const inserted = context.insertInlineTaskSibling(modal.items, modal.items[1].id);
  inserted.content = 'new';
  modal.items.splice(1,1);
  await modal.submitAndClose();
  assert.match(disk.text, /## A\n- \[ \] new[^\n]*\n## B/);
});

test('plan save and progress refresh preserve handwritten progress explanations', async () => {
  const manual = '> **진행도 확인 요령**: 원문 설명\n> **Progress**: 설명\n';
  const initial = '# 계획\n> **진행도**: 0% (0/1)\n'+manual+'- [x] done ^done\n# 실행\n';
  const {disk, tools, modal} = project(initial);
  const refreshed = tools.refreshProjectProgress(initial, file, 'ko');
  assert.ok(refreshed.includes(manual));
  assert.match(refreshed, /\|진행도\]\]\*\*: 100% \(1\/1\)/);
  modal.items[0].content = 'changed';
  await modal.submitAndClose();
  assert.ok(disk.text.includes(manual));
  assert.equal(disk.text.match(/100% \(1\/1\)/g)?.length, 1);
});

const inboxList=['1. 김지환','\t1. [ ] 감자','\t2. [ ] 고구마','2. [ ] 김치','- [ ] 밥',
  '\t- [ ] 우아아','\t1. 감자','\t2. 고구마','\t   - [ ] 라라라'];

test('Inbox mixed lists have the same physical parents, dates and checkbox ancestry in Todo, plan and execution',async()=>{
  for (const newline of ['\n','\r\n']) {
    const list=inboxList.map(line=>line.replace('밥','밥 📅 2026-12-04')).join(newline);
    const seed=['# 계획',list,'# 실행',list].join(newline);
    const {tools,context,modal:plan,disk}=project(seed);
    vm.runInContext(await source('SegmentGoals')+await source('ui/TodoManagerModal'),context);
    const todo=new context.TodoManagerModal({},'ko',file,'# Todo'+newline+list,()=>{});
    const exec=new context.ProjectTaskManagerModal({},'ko',tools);
    await exec.loadAllProjectSections();
    for (const items of [todo.items,plan.items,exec.projectSections[0].items]) {
      assert.deepEqual(Array.from(items,r=>r.markdownDepth),[0,1,2]);
      assert.deepEqual(Array.from(items,r=>r.indentLevel),[0,1,1]);
      assert.deepEqual(Array.from(items,(_,i)=>context.projectTaskDate(items,i)),['2026-12-04','2026-12-04','2026-12-04']);
      assert.equal(context.moveTaskSubtree(items,1,1),undefined,'cannot swap tasks from different Markdown parents');
    }
    const outline=context.markdownListOutline(inboxList);
    assert.equal(outline.items.at(-1).parent.lineIndex,7);
    assert.equal(outline.byLine.get(8).parent.lineIndex,4);
    const updated=tools.completeProjectPlan(seed,row=>row.text.startsWith('밥'));
    const expected=list.replace('[ ] 밥','[x] 밥').replace('[ ] 우아아','[x] 우아아').replace('[ ] 라라라','[x] 라라라');
    assert.equal(updated,'# 계획'+newline+expected+newline+'# 실행'+newline+list);
    assert.equal(tools.calculateTreeProgress(plan.items).totalCount,3);
    plan.items.at(-1).content='다시 확인';
    await plan.submitAndClose();
    assert.equal(disk.text,seed.replace('라라라','다시 확인'));
    assert.equal(context.rebuildTodoBody(list.split(newline).join('\n'),[],todo.items),list.split(newline).join('\n')+'\n');
  }
});

test('copy, completion and daily cleanup stop at the same wide bullet boundary',()=>{
  for (const separator of ['','\n']) {
    const list='-   [ ] 작성 ^p\n    - 자료\n      - [ ] 첨부 ^c\n'+separator+'  - [ ] 별도 ^peer';
    const note='# 계획\n'+list+'\n# 실행\n설명\n';
    const {tools,modal}=project(note);
    const result=tools.copyPlanTaskToExecution(note,modal.items[0],file,'ko').updatedContent;
    const execution=result.slice(result.indexOf('# 실행'));
    assert.match(execution,/\n-   \[ \] 작성 <!-- myworld-plan:p -->\n    - 자료\n      - \[ \] 첨부 <!-- myworld-plan:c -->/);
    assert(!execution.includes('별도'));
    assert(!tools.completeProjectPlan(note,row=>row.text.endsWith('^p')).includes('[x] 별도'));
    const closed=tools.filterResetTasks(list.replace('[ ] 작성','[x] 작성').split('\n'),true).join('\n');
    assert.equal(closed.trimStart(),'- [ ] 별도 ^peer');
  }
});

test('raw markup boundaries exclude code and comments, retain wide marker spacing and nested headings',async()=>{
  const before=['# 계획','-   [ ] 시작','    # 내부 제목','    - [ ] 진짜 자식','',
    '~~~md','- [x] 예제','~~~','','    - [x] 코드','','%%','- [x] 주석','%%','- [ ] 끝','# 실행',''].join('\n');
  const {tools,modal,disk}=project(before);
  assert.deepEqual(Array.from(modal.items,i=>i.content),['시작','진짜 자식','끝']);
  assert.deepEqual(Array.from(modal.items,i=>i.indentLevel),[0,1,0]);
  modal.items[0].content='편집';
  await modal.submitAndClose();
  assert.equal(disk.text,before.replace('시작','편집'));
  assert.match(tools.completeProjectPlan(disk.text,row=>row.text==='편집'),/    - \[x\] 진짜 자식/);
});

test('smart Tab and Shift-Tab use the actual marker width and preserve the subtree',()=>{
  const {context,modal}=project('# 계획\n-    [ ] parent\n- [ ] chosen\n  - [ ] nested\n');
  const rows=modal.items, move=direction=>context.indentEditorRows(rows,new Set([rows[1].id]),direction);
  assert(move(1));
  assert.deepEqual(Array.from(rows,r=>r.indentLevel),[0,1,2]);
  assert(move(-1));
  assert.deepEqual(Array.from(rows,r=>r.indentLevel),[0,0,1]);
  assert.equal(context.taskIndentWidth(' \t  '),6);
});

test('numbered checkbox lines stay as Markdown context in plans, execution and progress',async()=>{
  const group='1. [x] Parent ^number\n   - [x] Child\n   - [ ] Sibling\n10) [x] Other ^other\n';
  const initial='# 계획\n'+group+'# 실행\n'+group;
  const {tools,modal,context,disk}=project(initial);
  assert.deepEqual(Array.from(modal.items,item=>[item.content,item.markdownDepth,item.indentLevel]),[['Child',1,0],['Sibling',1,0]]);
  const progress=tools.calculateTreeProgress(modal.items);
  assert.equal(progress.totalCount,2);
  assert.equal(progress.pct,50);
  assert.deepEqual(Array.from(context.markdownListOutline(group.split('\n')).rows,r=>r.plainParent),[0,0]);
  const manager=new context.ProjectTaskManagerModal({},'ko',tools);
  await manager.loadAllProjectSections();
  assert.deepEqual(Array.from(manager.projectSections[0].items,item=>item.content),['Child','Sibling']);
  assert.throws(()=>tools.copyPlanTaskToExecution(initial,{blockId:'^number'},file,'ko'),/찾을 수 없습니다/);
  modal.items[1].content='Edited';
  await modal.submitAndClose();
  assert.equal(disk.text,initial.replace('Sibling','Edited'));
});

test('copying an already copied parent never adds back deleted or new children', () => {
  const body = '# 계획\n- [ ] parent ^p\n  - [ ] child ^c\n    - [ ] grandchild ^g\n      plan note\n  - [ ] new sibling\n';
  const present = '- [x] execution parent 📅 2026-12-05 ^p\n  - [x] execution child 📅 2026-12-06 ^c\n    execution note';
  for (const separator of ['\n','\r\n']) {
    const note = (body+'# 실행\n'+present+'\n## Other\n- [ ] independent ^i\n').replaceAll('\n',separator);
    const {tools, modal} = project(note);
    const result = tools.copyPlanTaskToExecution(note,modal.items[0],file,'ko');
    assert.equal(result.copied,false);
    assert.equal(result.updatedContent,note);
  }
});

test('moving a two-space root beside a flush-left sibling keeps both at the root on save',async()=>{
  const {context,modal,disk,tools}=project('# 계획\n  - [ ] A\n    1. 설명\n       - [ ] Child\n- [ ] B\n');
  context.moveTaskSubtree(modal.items,0,1);
  await modal.submitAndClose();
  assert.deepEqual(Array.from(tools.parseProjectPlan(disk.text).items,r=>[r.content,r.markdownDepth]),[['B',0],['A',0],['Child',2]]);
  assert.match(disk.text,/\n- \[ \] B\n- \[ \] A\n  1\. 설명\n     - \[ \] Child/);
});

test('copying a mixed branch preserves its plain numbered parent under a previously copied task',()=>{
  const plan='# 계획\n- [ ] Root ^root\n  - [ ] Existing ^existing\n    1. 설명\n       - [ ] Child ^child\n';
  const note=plan+'# 실행\n-   [ ] Renamed <!-- myworld-plan:existing -->\n';
  const {tools,modal,context}=project(note);
  const result=tools.copyPlanTaskToExecution(note,modal.items[0],file,'ko').updatedContent;
  const lines=result.slice(result.indexOf('# 실행')).split('\n');
  const outline=context.markdownListOutline(lines);
  assert.deepEqual(Array.from(outline.rows,r=>context.readTaskMetadata(r.text).planBlockId),['^existing','^child','^root']);
  const child=outline.items.find(i=>i.task?.text.startsWith('Child'));
  assert.equal(lines[child.parent.lineIndex].trim(),'1. 설명');
  assert.equal(child.task.parent.text.startsWith('Renamed'),true);
});

test('deleting the task before an ordinary list header leaves the header above its child',async()=>{
  const original='# 계획\n- [ ] Root\n  - [ ] Earlier\n  1. Group\n     - [ ] Child\n';
  const {modal,disk}=project(original);
  modal.items.splice(1,1);
  await modal.submitAndClose();
  assert.equal(disk.text,original.replace('  - [ ] Earlier\n',''));
});

test('first parent copy keeps existing execution children and brings over checked and unchecked descendants', () => {
  const body = '# 계획\n- [ ] parent ^p\n  - [ ] child ^c\n    - [x] grandchild ^g\n      plan note\n  - [ ] new sibling ^s\n';
  const childFirst = body+'# 실행\n- [x] standalone child 📅 2026-12-06 ^c\n';
  const {tools, modal} = project(childFirst);
  const result = tools.copyPlanTaskToExecution(childFirst, modal.items[0], file, 'ko').updatedContent;
  assert.match(result, /# 실행\n- \[x\] standalone child .*<!-- myworld-plan:c -->\n  - \[x\] grandchild <!-- myworld-plan:g -->\n    plan note\n- \[ \] parent <!-- myworld-plan:p -->\n  - \[ \] new sibling <!-- myworld-plan:s -->/);
});

test('reading today resolves a shared plan and execution ID in the clicked heading only', () => {
  const note = '# 계획\n- [ ] work ^a\n# 실행\n## Details\n- [ ] work ^a\n# Notes\n- [ ] another ^a\n';
  const {context} = project(note);
  const row = {classList:{contains:()=>true}};
  const dom = {querySelectorAll:()=>[row]};
  const view = {getSectionInfo:()=>({text:note,lineStart:4,lineEnd:4})};
  const normalize = value => value.replace(/^- \[ \] | \^[\w-]+$/g, '');
  const source = context.readingTaskSource(dom,view,row,'work',normalize);
  assert.equal(source.heading, '실행');
  const fresh = ('# Overview\n'+note).split('\n');
  const range = context.readingTaskSectionRange(fresh, source);
  const line = context.resolveReadingTaskLine(fresh, range, source, 'work', normalize);
  assert.equal(line, 5);
  assert.throws(() => context.resolveReadingTaskLine(fresh, {first:0,end:fresh.length}, source, 'work', normalize), /구분할 수 없습니다/);
});

test('a stale calendar cannot write to the matching plan row through the note or dashboard', async () => {
  const initial = '# 계획\n- [ ] work 📅 2026-12-03 ^a\n# 🏃‍♂️ Execution\n- [ ] work 📅 2026-12-03 ^a\n';
  const {tools, context, disk} = project(initial);
  class TFile { path = file.path; stat = {mtime:1}; }
  const target = new TFile(), queue = [], callbacks = [];
  context.import_obsidian17 = {TFile, Notice:class{}};
  context.buildCalendarPopup = (_date,_x,_y,select) => { callbacks.push(select); };
  const start = main.indexOf('  normalizeTaskTextForMatch(text) {');
  const end = main.indexOf('  // 2.', main.indexOf('  openCalendarPopupForElement('));
  const Editor = vm.runInContext('(class {' + main.slice(start,end) + '})', context);
  const editor = Object.assign(new Editor(), {
    utils:tools, settings:{language:'ko'}, fileManager:tools.fileManager,
    resolveProjectFile:()=>target,
    enqueueUiFileWrite:(_,write)=>queue.push(write)
  });
  const row = {
    closest:()=>null, dataset:{}, classList:{contains:()=>false},
    querySelectorAll:()=>[span],
    cloneNode:()=>({querySelectorAll:()=>[], textContent:'work 📅 2026-12-03'})
  };
  const span = {
    getAttribute:()=>null, dataset:{taskId:'a',taskLine:'3'}, ownerDocument:{},
    closest:()=>row, getBoundingClientRect:()=>({left:0,bottom:0})
  };
  const source = context.readingTaskSectionSource({text:initial,lineStart:3,lineEnd:3});
  editor.openCalendarPopupForElement(span,'2026-12-03',row,target,source);
  callbacks.at(-1)('2026-12-04',false);
  span.getAttribute = name => name === 'data-project-path' ? file.path : null;
  editor.openCalendarPopupForElement(span,'2026-12-03',row);
  callbacks.at(-1)('2026-12-05',false);
  await queue[0]();
  target.stat.mtime++;
  await assert.rejects(queue[1](), /날짜가 변경/);
  assert.equal(disk.text, initial.replace(/12-03(?= \^a\n$)/,'12-04'));
});

test('one reading-mode calendar keeps its own writes and still rejects a changed Todo',async()=>{
  const initial='# Todo\n## 할 일\n- [ ] 자료 정리 📅 2026-12-04\n';
  const {tools,context,disk}=project(initial);
  vm.runInContext(await source('SchedulePresentation'),context);
  class TFile {path='Schedule.md';stat={mtime:1};}
  const target=new TFile(),queue=[];
  let select;
  context.import_obsidian17={TFile,Notice:class{}};
  context.buildCalendarPopup=(_date,_x,_y,callback)=>{select=callback;};
  const start=main.indexOf('  normalizeTaskTextForMatch(text) {');
  const end=main.indexOf('  // 2.',main.indexOf('  openCalendarPopupForElement('));
  const Editor=vm.runInContext('(class {'+main.slice(start,end)+'})',context);
  const editor=Object.assign(new Editor(),{utils:tools,settings:{language:'ko'},fileManager:tools.fileManager,
    enqueueUiFileWrite:(_,write)=>queue.push(write)});
  const row={closest:()=>null,dataset:{},classList:{contains:()=>false},querySelectorAll:()=>[span],
    myworldTodoSource:{text:initial,line:2,raw:initial.split('\n')[2]},
    cloneNode:()=>({querySelectorAll:()=>[],textContent:'자료 정리 📅 2026-12-04'})};
  const span={getAttribute:()=>null,dataset:{},ownerDocument:{},closest:()=>row,getBoundingClientRect:()=>({left:0,bottom:0})};
  editor.openCalendarPopupForElement(span,'2026-12-04',row,target);
  const take=async()=>{await queue.shift()();target.stat.mtime++;};
  select('2026-12-04',true);
  select('2026-12-04',false);
  select('2026-12-05',true);
  await take();
  assert.match(disk.text,/자료 정리 ⭐ 📅 2026-12-04/);
  await take();
  assert.equal(disk.text,initial);
  await take();
  assert.match(disk.text,/자료 정리 ⭐ 📅 2026-12-05/);
  select('2026-12-06',false);
  const external=disk.text.replace('자료 정리','이미 수정된 일');
  disk.text=external;
  await assert.rejects(take(),/변경되었습니다/);
  assert.equal(disk.text,external);
});

test('calendars follow the plan link without an execution block ID when identical rows move', async () => {
  const first='- [ ] work 📅 2026-12-03 <!-- myworld-plan:a -->';
  const second='- [ ] work 📅 2026-12-03 <!-- myworld-plan:b -->';
  const header='# 계획\n- [ ] A ^a\n- [ ] B ^b\n# 실행\n';
  const initial=header+first+'\n'+second+'\n';
  for(const dashboard of [false,true]){
    const {tools,context,disk}=project(initial);
    class TFile {path=file.path;stat={mtime:1};}
    const target=new TFile(),queue=[];
    let select;
    context.import_obsidian17={TFile,Notice:class{}};
    context.buildCalendarPopup=(_date,_x,_y,callback)=>{select=callback;};
    const start=main.indexOf('  normalizeTaskTextForMatch(text) {');
    const end=main.indexOf('  // 2.',main.indexOf('  openCalendarPopupForElement('));
    const Editor=vm.runInContext('(class {'+main.slice(start,end)+'})',context);
    const editor=Object.assign(new Editor(),{utils:tools,settings:{language:'ko'},fileManager:tools.fileManager,
      resolveProjectFile:()=>target,enqueueUiFileWrite:(_,write)=>queue.push(write)});
    const row={closest:()=>null,dataset:{},classList:{contains:()=>false},querySelectorAll:()=>[span],
      cloneNode:()=>({querySelectorAll:()=>[],textContent:'work 📅 2026-12-03'})};
    const span={getAttribute:name=>dashboard && name==='data-project-path' ? file.path : null,
      dataset:dashboard ? {taskPlanId:'a',taskLine:'4'} : {taskLine:'4'},ownerDocument:{},
      closest:()=>row,getBoundingClientRect:()=>({left:0,bottom:0})};
    const section=dashboard ? undefined : {heading:'실행',raw:first};
    const change=()=>{editor.openCalendarPopupForElement(span,'2026-12-03',row,target,section);select('2026-12-05',false);return queue.shift();};

    const write=change();
    disk.text=header+second+'\n'+first+'\n';
    await write();
    assert.equal(disk.text,header+second+'\n'+first.replace('12-03','12-05')+'\n');

    for(const [edited,expected] of [[header+second+'\n',/변경되었습니다/],
      [header+first+'\n'+first.replace('12-03','12-04')+'\n',/여러 개/]]){
      const retry=change();
      disk.text=edited;
      await assert.rejects(retry(),expected);
      assert.equal(disk.text,edited);
    }
  }
});

test('project editor moves stay within rendered headings for drag, keyboard and indent', async () => {
  const body = '## A\n- [ ] first ^a\n\n```md\n## example\n```\n- [ ] second ^b\n### B\n- [ ] third ^c\n';
  const {tools, modal, context} = project('# 계획\n' + body + '# 실행\n');
  context.import_obsidian14.Component = class { load(){} };
  context.import_obsidian14.MarkdownRenderer = { render:async()=>{} };
  context.import_obsidian10 = {Notice:class{}};
  const editor = plan.slice(plan.indexOf('function installTaskEditor('),plan.indexOf('installTaskEditor(TodoManagerModal);'));
  vm.runInContext(editor + '\ninstallTaskEditor(ProjectPlanModal);', context);
  const container = {createDiv:()=>({querySelectorAll:()=>[]})};
  const rendered = [];
  modal.render = () => {
    rendered.length = 0;
    context.renderProjectTaskRows(modal,container,file,modal.originalContent,['# 계획'],modal.items,
      item=>rendered.push({myworldTaskItem:item,parentElement:container}));
  };
  modal.contentEl = {querySelectorAll:()=>rendered};
  modal.render();
  const [first, second, third] = modal.items;
  assert.equal(modal.projectTaskGroups.get(first.id),modal.projectTaskGroups.get(second.id));
  assert.notEqual(modal.projectTaskGroups.get(second.id),modal.projectTaskGroups.get(third.id));
  assert.equal(modal.moveTaskSelection(new Set([third.id]),second.id),false);
  modal.moveItem(2,-1);
  modal.changeIndent(2,1);
  assert.equal(modal.items[2],third);
  assert.equal(third.indentLevel,0);
  assert.equal(modal.moveTaskSelection(new Set([second.id]),first.id),true);
  const updated = tools.updateProjectPlan(modal.originalContent,modal.items,file,'ko');
  assert.match(updated, /## A\n- \[ \] second \^b[\s\S]*- \[ \] first \^a\n### B\n- \[ \] third \^c/);
});

async function mountTaskEditor(context, modal) {
  class Element {
    constructor(tag='div',options={}) {
      Object.assign(this,options);
      this.tagName=tag.toUpperCase();this.value=options.value || '';
      this.ownerDocument=doc;this.children=[];this.events={};this.dataset={};this.style={};
      const classes=new Set((options.cls || '').split(/\s+/));
      this.classList={contains:name=>classes.has(name),add:name=>classes.add(name),remove:name=>classes.delete(name),
        toggle:(name,on)=>on ? classes.add(name) : classes.delete(name)};
    }
    createEl(tag,options){const el=new Element(tag,options);this.appendChild(el);return el;}
    createDiv(options){return this.createEl('div',options);}
    createSpan(options){return this.createEl('span',options);}
    addClass(name){this.classList.add(name);}
    matches(selector){return selector.startsWith('.') ? this.classList.contains(selector.slice(1)) : this.tagName===selector.toUpperCase();}
    querySelectorAll(selector){return this.children.flatMap(el=>[...(el.matches(selector) ? [el] : []),...el.querySelectorAll(selector)]);}
    querySelector(selector){return this.querySelectorAll(selector)[0];}
    closest(selector){return this.matches(selector) ? this : this.parentElement?.closest(selector);}
    contains(el){return this===el || this.children.some(child=>child.contains(el));}
    setAttribute(){} getAttribute(){return null;} setCssStyles(){}
    addEventListener(event,handle){(this.events[event] ||= []).push(handle);}
    removeEventListener(){}
    click(){for(const handle of this.events.click || [])handle();}
    focus(){doc.activeElement=this;}
    setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}
    empty(){for(const el of [...this.children])el.remove();}
    remove(){const parent=this.parentElement;if(parent)parent.children.splice(parent.children.indexOf(this),1);this.parentElement=null;}
    appendChild(el){el.remove();this.children.push(el);el.parentElement=this;}
    before(el){const parent=this.parentElement;el.remove();parent.children.splice(parent.children.indexOf(this),0,el);el.parentElement=parent;}
    after(el){const parent=this.parentElement;el.remove();parent.children.splice(parent.children.indexOf(this)+1,0,el);el.parentElement=parent;}
    replaceWith(el){this.before(el);this.remove();}
  }
  const doc={defaultView:{addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false})}};
  const editor=plan.slice(plan.indexOf('function installTaskEditor('),plan.indexOf('installTaskEditor(TodoManagerModal);'));
    Object.assign(context,{taskDayEditors:new Set(),closeTaskCalendar(){},styleTaskActions(){}});
    context.TodoManagerModal ||= class {};
    Object.assign(context.window,{moment,setTimeout(){},clearTimeout(){}});
    context.import_obsidian10={setIcon(){}};
    context.import_obsidian14.Component=class {load(){} unload(){}};
    context.import_obsidian14.MarkdownRenderer={render:async()=>{}};
    modal.constructor.prototype.close=function(){this.closed=true;};
    context.editorClass=modal.constructor;
    vm.runInContext(editor+'\ninstallTaskEditor(editorClass, editorClass===ProjectTaskManagerModal);',context);
    delete modal.closeAfterTaskSave;
    modal.modalEl=new Element();
    modal.contentEl=modal.modalEl.createDiv();
    await modal.onOpen();
}

test('closing the project execution popup cancels remaining reads and ignores an old load after reopening',async()=>{
  const {context,tools}=project('# 실행\n- [ ] Initial\n');
  const modal=new context.ProjectTaskManagerModal({},'ko',tools);
  await mountTaskEditor(context,modal);
  modal.contentEl.ownerDocument.defaultView.clearTimeout=()=>{};
  const files=Array.from({length:5},(_,index)=>({path:`Old${index}.md`,basename:`Old${index}`}));
  const pending=[];
  tools.getProjectFiles=()=>files;
  tools.fileManager.getActiveViewOrFileText=target=>new Promise(resolve=>pending.push({target,resolve}));
  const first=modal.onOpen();
  assert.equal(pending.length,4);
  modal.onClose();
  tools.getProjectFiles=()=>[file];
  const second=modal.onOpen();
  pending[4].resolve('# 실행\n- [ ] Reopened\n');
  await second;
  for(const read of pending.slice(0,4))read.resolve('# 실행\n- [ ] Old\n');
  await first;
  assert.equal(pending.length,5);
  assert.deepEqual(Array.from(modal.projectSections[0].items,item=>item.content),['Reopened']);
  modal.onClose();
  const third=modal.onOpen();
  modal.onClose();
  pending[5].resolve('# 실행\n- [ ] Detached\n');
  await third;
  assert.equal(context.taskDayEditors.has(modal),false);
  assert.equal(modal.contentEl.querySelectorAll('.myworld-todo-item-row').length,0);
});

test('moving past a folded completed execution task reveals it and moves exactly one sibling',async()=>{
  const initial='# 실행\n- [ ] A\n\t- [ ] A child\n- [ ] B\n- [x] Completed\n\t- [ ] Completed child\n- [ ] C\n';
  const {context,tools,disk}=project(initial);
  const modal=new context.ProjectTaskManagerModal({},'ko',tools);
  await mountTaskEditor(context,modal);
  const rows=()=>modal.contentEl.querySelectorAll('.myworld-todo-item-row');
  const visible=()=>rows().filter(row=>!row.hidden).map(row=>row.myworldTaskItem.content);
  const press=(name,key)=>{
    const row=rows().find(row=>row.myworldTaskItem.content===name);
    for(const handle of row.querySelector('.myworld-todo-text-input').events.keydown)
      handle({key,altKey:true,preventDefault(){}});
  };
  assert.deepEqual(visible(),['A','A child','B','C']);
  press('A','ArrowDown');
  assert.deepEqual(visible(),['B','A','A child','C']);
  press('A','ArrowDown');
  assert.deepEqual(visible(),['B','Completed','Completed child','A','A child','C']);
  press('A','ArrowUp');
  assert.deepEqual(visible(),['B','A','A child','Completed','Completed child','C']);
  modal.taskCompletedButton.click();
  assert.deepEqual(visible(),['B','A','A child','C']);
  press('C','ArrowUp');
  assert.deepEqual(visible(),['B','A','A child','C','Completed','Completed child']);
  await modal.submitAndClose();
  assert.equal(disk.text,'# 실행\n- [ ] B\n- [ ] A\n\t- [ ] A child\n- [ ] C\n- [x] Completed\n\t- [ ] Completed child\n');
});

test('project bulk date affects only selected tasks still visible after folding and filtering',async()=>{
  for (const date of ['', '2099-12-10']) {
    const initial='# 실행\n- [ ] Visible 📅 2000-12-10\n- [x] Folded 📅 2000-12-11\n';
    const otherFile={path:'Other.md',basename:'Other'};
    const otherText='# 실행\n- [ ] Filtered 📅 2099-12-11\n';
    const {context,tools,disk}=project(initial);
    const read=tools.fileManager.getActiveViewOrFileText,save=tools.fileManager.saveIfChanged;
    tools.getProjectFiles=()=>[file,otherFile];
    tools.fileManager.getActiveViewOrFileText=target=>target===otherFile ? otherText : read(target);
    tools.fileManager.saveIfChanged=(target,...args)=>{
      assert.equal(target,file,'a filtered project must not be saved');
      return save(target,...args);
    };
    const modal=new context.ProjectTaskManagerModal({},'ko',tools);
    await mountTaskEditor(context,modal);
    const buttons=()=>modal.contentEl.querySelectorAll('button');
    const bar=()=>modal.contentEl.querySelector('.myworld-task-selectionbar');
    const count=()=>bar().querySelector('span').textContent;
    buttons().find(button=>button.title==='여러 항목 선택').click();
    modal.taskCompletedButton.click();
    buttons().find(button=>button.text==='보이는 항목 선택').click();
    assert.equal(count(),'3개 선택');
    modal.taskCompletedButton.click();
    assert.equal(count(),'2개 선택');
    const filter=modal.contentEl.querySelector('.myworld-project-filter');
    filter.value='overdue';
    for(const change of filter.events.change)change();
    assert.equal(count(),'1개 선택');
    if(date){
      const bulkDate=bar().querySelector('input');
      bulkDate.value=date;
      for(const change of bulkDate.events.change)change();
    } else buttons().find(button=>button.text==='날짜 해제').click();
    await modal.submitAndClose();
    assert.equal(disk.text,initial.replace(' 📅 2000-12-10',date ? ' 📅 '+date : ''));
  }
});

test('deleting the final plan task or toggling help keeps the new-task draft',async()=>{
  for (const action of ['delete','help']) {
    const heading=action==='help' ? '## Group\n' : '';
    const {context,modal,disk}=project('# 계획\n'+heading+'- [ ] A\n# 실행\n');
    await mountTaskEditor(context,modal);
    const input=()=>modal.contentEl.querySelector('.myworld-todo-add-input');
    if (action==='help') {
      input().value='already registered';
      input().closest('.myworld-todo-add-section').querySelector('.mod-cta').click();
      assert.equal(input().value,'');
    }
    input().value='draft';
    const selector=action==='delete' ? '.myworld-todo-del-btn' : '.myworld-todo-help-btn-flex';
    modal.modalEl.querySelector(selector).click();
    assert.equal(input().value,'draft');
    await modal.submitAndClose();
    assert.equal(modal.closed,true);
    assert.match(disk.text,/- \[ \] draft/);
  }
});

test('consecutive plan registrations consume the chosen date with or without a subheading',async()=>{
  for (const heading of ['', '## Group\n']) {
    const {context,modal,disk}=project('# 계획\n'+heading+'- [ ] existing\n# 실행\n');
    await mountTaskEditor(context,modal);
    for (const title of ['제출','발표']) {
      const date=modal.contentEl.querySelector('.myworld-todo-add-date');
      if (title==='제출') date.value='2026-12-10';
      else assert.equal(date.value,'');
      const field=modal.contentEl.querySelector('.myworld-todo-add-input');
      field.value=title;
      modal.acceptTaskInput(field);
    }
    await modal.submitAndClose();
    assert.match(disk.text,/제출[^\n]*📅 2026-12-10/);
    assert.doesNotMatch(disk.text,/발표[^\n]*📅/);
  }
});

test('consecutive todo registrations show and save the importance of each task',async()=>{
  const {context}=project('');
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  let saved;
  const modal=new context.TodoManagerModal({},'ko',file,'# Todo\n## 할 일\n- [ ] existing\n',items=>saved=items);
  await mountTaskEditor(context,modal);
  for (const title of ['A','B']) {
    const bar=modal.contentEl.querySelector('.myworld-todo-add-section');
    const star=bar.querySelector('.myworld-todo-star-btn');
    if (title==='A') star.click();
    assert.equal(star.classList.contains('is-active'),title==='A');
    const field=bar.querySelector('.myworld-todo-add-input');
    field.value=title;
    modal.acceptTaskInput(field);
  }
  await modal.submitAndClose();
  assert.deepEqual(Array.from(saved,item=>[item.content,!!item.isImportant]),[['A',true],['existing',false],['B',false]]);
});

test('Todo adds a new priority block in place, sorts on request, and saves children and notes under their own heading',async()=>{
  const initial=['# Todo','## 할 일','- [ ] 나중 📅 2099-12-01','- [ ] 기한 지난 일 📅 2000-12-01','  - [ ] 하위 일','    메모',
    '## 다른 목록','- [ ] 그대로 📅 1999-12-01',''].join('\n');
  const {context}=project(initial);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  let saved;
  const modal=new context.TodoManagerModal({},'ko',file,initial,items=>saved=context.rebuildTodoBody(initial.split('\n').slice(1).join('\n'),[],items));
  await mountTaskEditor(context,modal);
  const rows=()=>modal.contentEl.querySelectorAll('.myworld-todo-text-input').map(field=>field.value);
  assert.deepEqual(rows(),['나중','기한 지난 일','하위 일','그대로']);
  const bar=modal.contentEl.querySelector('.myworld-todo-add-section');
  bar.querySelector('.myworld-todo-add-date').value='2000-12-01';
  bar.querySelector('.myworld-todo-star-btn').click();
  const input=bar.querySelector('.myworld-todo-add-input');
  input.value='새 할 일';
  modal.acceptTaskInput(input);
  assert.deepEqual(rows(),['새 할 일','나중','기한 지난 일','하위 일','그대로']);
  assert.equal(bar.querySelector('.myworld-todo-add-date').value,'');
  const sort=modal.contentEl.querySelector('.myworld-task-header-actions').children.find(button=>button.text==='할 일 정렬');
  sort.click();
  assert.deepEqual(rows(),['새 할 일','기한 지난 일','하위 일','나중','그대로']);
  await modal.submitAndClose();
  assert.equal(saved,['## 할 일','- [ ] 새 할 일 ⭐ 📅 2000-12-01','- [ ] 기한 지난 일 📅 2000-12-01','  - [ ] 하위 일','    메모',
    '- [ ] 나중 📅 2099-12-01','## 다른 목록','- [ ] 그대로 📅 1999-12-01',''].join('\n'));
});

test('Todo delete removes only the clicked or selected rows and keeps surrounding Markdown', async () => {
  const initial = '# Todo\n## 할 일\n- [ ] Previous\n-  [ ] Parent\n   Details\n   - [ ] Child\n      Child details\n- [ ] Other\n- [ ] Keep\n';
  for (const selected of [false,true]) {
    const {context}=project(initial);
    vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
    let saved;
    const modal=new context.TodoManagerModal({},'ko',file,initial,items=>{
      saved=context.rebuildTodoBody(initial.split('\n').slice(1).join('\n'),[],items,modal.deletedTodoSources);
    });
    await mountTaskEditor(context,modal);
    if (selected) {
      modal.taskSelectionMode=true;
      modal.taskSelected=new Set(modal.items.filter(item=>['Parent','Other'].includes(item.content)).map(item=>item.id));
      modal.render();
      const remove=modal.contentEl.querySelector('.myworld-task-selectionbar').children.find(button=>button.text==='선택 삭제');
      assert.equal(remove.disabled,false);
      remove.click();
    } else {
      const parent=modal.contentEl.querySelectorAll('.myworld-todo-item-row').find(row=>row.myworldTaskItem.content==='Parent');
      parent.querySelector('.myworld-todo-del-btn').click();
    }
    await modal.submitAndClose();
    let expected=initial.slice('# Todo\n'.length).replace('-  [ ] Parent\n','');
    if (selected) expected=expected.replace('- [ ] Other\n','');
    assert.equal(saved,expected);
  }
});

test('project plan and execution delete only clicked or selected rows and preserve their child lines and notes', async () => {
  for (const heading of ['계획', '실행']) {
    const initial=`# ${heading}\n- [ ] Earlier\n- [ ] Parent\n\tParent notes\n\t- [ ] Child ^child\n\t\tChild notes\n- [ ] Other\n# Notes\nKeep\n`;
    for (const selected of [false,true]) {
      const {context,tools,disk,modal:planModal}=project(initial);
      const modal=heading==='계획' ? planModal : new context.ProjectTaskManagerModal({},'ko',tools);
      await mountTaskEditor(context,modal);
      const rows=()=>modal.contentEl.querySelectorAll('.myworld-todo-item-row');
      if (selected) {
        modal.taskSelectionMode=true;
        modal.taskSelected=new Set(rows().filter(row=>['Parent','Other'].includes(row.myworldTaskItem.content)).map(row=>row.myworldTaskItem.id));
        modal.render();
        modal.contentEl.querySelector('.myworld-task-selectionbar').children.find(button=>button.text==='선택 삭제').click();
      } else {
        rows().find(row=>row.myworldTaskItem.content==='Parent').querySelector('.myworld-todo-del-btn').click();
      }
      assert(rows().some(row=>row.myworldTaskItem.content==='Child'));
      await modal.submitAndClose();
      let expected=initial.replace('- [ ] Parent\n','');
      if (selected) expected=expected.replace('- [ ] Other\n','');
      assert.equal(disk.text,expected);
    }
  }
});

test('plan deadlines use the current parent for display and keep child dates out of Markdown', async () => {
  const initial='# 계획\n- [ ] Parent 📅 2026-12-02\n\t- [ ] Child\n\t- [ ] Own date 📅 2026-12-03\n#### Next\n\t- [ ] Unrelated\n';
  const {context,disk,modal}=project(initial);
  await mountTaskEditor(context,modal);
  context.window.moment=(...args)=>args.length ? moment(...args) : moment('2026-12-02');
  assert.equal(modal.getItemBorderColor(1),'#e93147');
  assert.equal(modal.getItemBorderColor(2),'#ffd200');
  assert.match(modal.getItemBorderColor(3),/border-color/);
  modal.items[0].date='2026-12-04';
  modal.taskItemChanged(modal.items[0]);
  const child=modal.contentEl.querySelectorAll('.myworld-todo-item-row').find(row=>row.myworldTaskItem.content==='Child');
  assert.equal(child.style.borderLeftColor,'#44cf6e');
  await modal.submitAndClose();
  assert.equal(disk.text,initial.replace('2026-12-02','2026-12-04'));
});

test('Todo folding completed tasks removes them from the selection and preserves them on save', async () => {
  const initial='# Todo\n## 할 일\n- [ ] Visible\n- [x] Completed\n';
  for (const selectAgain of [false, true]) {
    const {context}=project(initial);
    vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
    let saved;
    const modal=new context.TodoManagerModal({},'ko',file,initial,items=>{
      saved=context.rebuildTodoBody(initial.slice('# Todo\n'.length),[],items,modal.deletedTodoSources);
    });
    await mountTaskEditor(context,modal);
    const buttons=()=>modal.contentEl.querySelectorAll('button');
    buttons().find(button=>button.title==='여러 항목 선택').click();
    modal.taskCompletedButton.click();
    buttons().find(button=>button.text==='보이는 항목 선택').click();
    const selectionBar=modal.contentEl.querySelector('.myworld-task-selectionbar');
    const count=selectionBar.querySelector('span');
    assert.equal(count.textContent,'2개 선택');
    modal.taskCompletedButton.click();
    assert.equal(count.textContent,'1개 선택');
    if(selectAgain)buttons().find(button=>button.text==='보이는 항목 선택').click();
    buttons().find(button=>button.text==='선택 삭제').click();
    await modal.submitAndClose();
    assert.equal(saved,'## 할 일\n- [x] Completed\n');
  }
});

test('Todo inline Enter keeps the new sibling after the selected subtree and before the next subsection',async()=>{
  const initial='# Todo\n## 할 일\n- [ ] 부모\n  - [ ] 하위\n## 다른 목록\n- [ ] 다음 목록\n';
  const {context}=project(initial);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  let saved;
  const modal=new context.TodoManagerModal({},'ko',file,initial,items=>saved=context.rebuildTodoBody(initial.split('\n').slice(1).join('\n'),[],items));
  await mountTaskEditor(context,modal);
  const rows=()=>modal.contentEl.querySelectorAll('.myworld-todo-item-row').filter(row=>!row.myworldTaskItem.isQuarterGoal);
  modal.acceptTaskInput(rows()[0].querySelector('.myworld-todo-text-input'));
  const inline=rows()[2].myworldTaskItem;
  assert.equal(inline.insertedInline,true);
  assert.equal(inline.indentLevel,0);
  inline.content='같은 단계';
  await modal.submitAndClose();
  assert.equal(saved,initial.slice('# Todo\n'.length).replace('## 다른 목록','- [ ] 같은 단계\n## 다른 목록'));
});

test('Todo inline Enter keeps inherited parent dates out of the new task Markdown',async()=>{
  const initial='# Todo\n## 할 일\n- [ ] Parent 📅 2026-12-06\n\t- [ ] Existing child\n';
  const {context}=project(initial);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  let saved;
  const modal=new context.TodoManagerModal({},'ko',file,initial,items=>{
    saved='# Todo\n'+context.rebuildTodoBody(initial.slice('# Todo\n'.length),[],items);
  });
  await mountTaskEditor(context,modal);
  const rows=()=>modal.contentEl.querySelectorAll('.myworld-todo-item-row');
  modal.acceptTaskInput(rows()[1].querySelector('.myworld-todo-text-input'));
  const child=rows()[2].querySelector('.myworld-todo-text-input');
  child.value='New child';
  for(const handle of child.events.input)handle();
  assert.equal(modal.getEffectiveDate(2),'2026-12-06');
  const date=rows()[0].querySelector('.myworld-todo-item-date');
  date.value='2026-12-13';
  for(const handle of date.events.change)handle();
  await modal.submitAndClose();
  assert.equal(saved,initial.replace('12-06','12-13')+'\t- [ ] New child\n');
  const reopened=new context.TodoManagerModal({},'ko',file,saved,()=>{});
  assert.equal(reopened.getEffectiveDate(1),'2026-12-13');
  assert.equal(reopened.getEffectiveDate(2),'2026-12-13');
});

test('Todo manager shows source headings and keeps an inline task inside its heading',async()=>{
  const initial='# Todo\n## 집\n- [ ] 책상 정리\n## 공부\n- [ ] 기출 풀기\n';
  const {context}=project(initial);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  const modal=new context.TodoManagerModal({},'ko',file,initial,()=>{});
  await mountTaskEditor(context,modal);
  const groups=()=>modal.contentEl.querySelectorAll('.myworld-todo-source-group');
  assert.deepEqual(groups().map(group=>group.querySelector('h3').text),['집','공부']);
  const home=groups()[0], study=groups()[1];
  const input=study.querySelector('.myworld-todo-text-input');
  modal.indentTaskSelection(modal.items[1],1);
  assert.equal(modal.items[1].indentLevel,0);
  modal.acceptTaskInput(input);
  assert.equal(groups()[0],home);
  assert.equal(groups()[1],study);
  assert.deepEqual(home.querySelectorAll('.myworld-todo-text-input').map(row=>row.value),['책상 정리']);
  assert.deepEqual(study.querySelectorAll('.myworld-todo-text-input').map(row=>row.value),['기출 풀기','']);
});

test('cancelling Todo editing discards both the sort and tasks added after it',async()=>{
  const body='## 할 일\n- [ ] 자료 정리\n- [ ] 시험 준비 📅 2000-01-01\n';
  const initial='# Todo\n'+body;
  const {context}=project(initial);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  let saved;
  const modal=new context.TodoManagerModal({},'ko',file,initial,items=>saved=context.rebuildTodoBody(body,[],items));
  await mountTaskEditor(context,modal);
  modal.contentEl.querySelector('.myworld-task-header-actions').children.find(button=>button.text==='할 일 정렬').click();
  const parent=modal.contentEl.querySelectorAll('.myworld-todo-text-input').find(input=>input.value==='시험 준비');
  modal.acceptTaskInput(parent);
  const child=modal.items.find(item=>item.insertedInline);
  child.content='기출 풀기';
  modal.indentTaskSelection(child,1);
  const buttons=modal.contentEl.querySelector('.myworld-todo-modal-footer-flex').querySelectorAll('button');
  const labels=buttons.map(button=>button.textContent ?? button.text);
  assert.deepEqual(labels,['취소','확인']);
  buttons[0].click();
  assert.equal(modal.closed,true);
  assert.equal(saved,undefined);
});

test('plan and execution confirm save their edits and cancel leaves the note as it was',async()=>{
  for (const section of ['계획','실행']) {
    for (const confirm of [false,true]) {
      const initial=`# ${section}\n- [ ] 원본\n`;
      const {context,tools,modal:planModal,disk}=project(initial);
      const modal=section==='계획' ? planModal : new context.ProjectTaskManagerModal({},'ko',tools,file);
      await mountTaskEditor(context,modal);
      const field=modal.contentEl.querySelector('.myworld-todo-add-input');
      field.value='새 할 일';
      modal.acceptTaskInput(field);
      const footer=modal.contentEl.querySelector('.myworld-todo-modal-footer-flex');
      const buttons=footer.querySelectorAll('button');
      assert.deepEqual(buttons.map(button=>button.textContent ?? button.text),['취소','확인']);
      if (confirm) {
        const save=modal.submitAndClose.bind(modal);
        let pending;
        modal.submitAndClose=()=>pending=save();
        buttons[1].click();
        await pending;
        assert.match(disk.text,/- \[ \] 새 할 일/);
      } else {
        buttons[0].click();
        assert.equal(disk.text,initial);
      }
      assert.equal(modal.closed,true);
    }
  }
});

test('execution due date and daily repeat apply only to the submitted items',async()=>{
  for (const heading of ['', '## Group\n']) {
    for (const paste of [false,true]) {
      const {context,tools,disk}=project('# 실행\n'+heading+'- [ ] 준비\n');
      const modal=new context.ProjectTaskManagerModal({},'ko',tools,file);
      await mountTaskEditor(context,modal);
      const bar=()=>modal.contentEl.querySelector('.myworld-todo-add-section');
      const field=()=>bar().querySelector('.myworld-todo-add-input');
      bar().querySelector('.myworld-todo-add-date').value='2026-12-10';
      bar().querySelector('.myworld-todo-star-btn').click();
      if (paste) {
        field().value='임시 초안';
        field().setSelectionRange(0,field().value.length);
        for (const handle of field().events.paste) handle({clipboardData:{getData:()=>'복습\n연습'},preventDefault(){}});
        assert.equal(field().value,'');
      } else {
        field().value='복습';
        modal.acceptTaskInput(field());
      }
      assert.equal(bar().querySelector('.myworld-todo-add-date').value,'');
      assert.equal(bar().querySelector('.myworld-todo-star-btn').classList.contains('is-active'),false);
      field().value='제출';
      modal.acceptTaskInput(field());
      await modal.submitAndClose();
      assert.match(disk.text,/복습 🔁 daily 📅 2026-12-10/);
      if (paste) assert.match(disk.text,/연습 🔁 daily 📅 2026-12-10/);
      assert.match(disk.text,/- \[ \] 제출$/m);
      assert.doesNotMatch(disk.text,/임시 초안/);
    }
  }
});

test('execution repeat is only configurable on tasks managed directly in execution',async()=>{
  const initial='# 계획\n- [ ] 연결 ^linked\n# 실행\n- [ ] 연결 🔁 daily <!-- myworld-plan:linked -->\n- [ ] 새 반복\n';
  const {context,tools,disk}=project(initial);
  const modal=new context.ProjectTaskManagerModal({},'ko',tools,file);
  await mountTaskEditor(context,modal);
  const [linked,direct]=modal.contentEl.querySelectorAll('.myworld-todo-item-row');
  const repeat=row=>row.querySelectorAll('button').find(btn=>btn.title==='매일 반복 토글');
  assert.equal(repeat(linked),undefined);
  assert(repeat(direct));
  repeat(direct).click();
  await modal.submitAndClose();
  assert.equal(disk.text,initial.replace('새 반복','새 반복 🔁 daily'));
});

test('Todo multiline paste replaces a selected draft and leaves partial edits to the text field',async()=>{
  const initial='# Todo\n## 할 일\n- [ ] 준비\n';
  const {context}=project(initial);
  vm.runInContext(await source('SegmentGoals') + await source('ui/TodoManagerModal'),context);
  let saved;
  const modal=new context.TodoManagerModal({},'ko',file,initial,items=>{
    saved=context.rebuildTodoBody(initial.slice('# Todo\n'.length),[],items);
  });
  await mountTaskEditor(context,modal);
  const field=()=>modal.contentEl.querySelector('.myworld-todo-add-input');
  const paste=()=>{
    let intercepted=false;
    for(const handle of field().events.paste)handle({
      clipboardData:{getData:()=>'정리\n복습'},preventDefault(){intercepted=true;}
    });
    return intercepted;
  };
  field().value='임시 초안';
  field().setSelectionRange(3,5);
  assert.equal(paste(),false);
  assert.deepEqual(Array.from(modal.items,item=>item.content),['준비']);
  field().setSelectionRange(0,field().value.length);
  assert.equal(paste(),true);
  assert.equal(field().value,'');
  assert.equal(field().rows,1);
  await modal.submitAndClose();
  assert.equal(saved,'## 할 일\n- [ ] 준비\n- [ ] 정리\n- [ ] 복습\n');
});

test('project rerenders avoid scanning old cards and recalculate overdue membership across midnight',async t=>{
  let now=new Date(2026,11,3,12).getTime();
  t.mock.method(moment,'now',()=>now);
  const {context,tools}=project('# 실행\n- [ ] due 📅 2026-12-03\n');
  tools.getProjectFiles=()=>Array.from({length:30},(_,i)=>({path:'P'+i+'.md',basename:'P'+i}));
  const modal=new context.ProjectTaskManagerModal({},'ko',tools);
  modal.projectFilter='all';
  await mountTaskEditor(context,modal);
  const root=modal.contentEl, find=root.querySelectorAll.bind(root);
  let scans=0;
  root.querySelectorAll=selector=>{
    if(selector==='.myworld-project-card-flex')scans++;
    return find(selector);
  };
  modal.render();
  assert.equal(scans,0);
  assert.equal(find('.myworld-project-card-flex').length,30);
  const section=modal.projectSections[0], card=modal.projectCards.get(section);
  section.pct=37;
  modal.refreshTaskLayout({item:section.items[0]});
  assert.equal(modal.projectCards.get(section),card);
  assert.equal(card.querySelector('.myworld-project-progress-badge').textContent,'37%');
  assert.equal(scans,0);
  modal.projectFilter='overdue';
  modal.render();
  assert.equal(find('.myworld-project-card-flex').length,0);
  now=new Date(2026,11,4,0,1).getTime();
  modal.render();
  assert.equal(find('.myworld-project-card-flex').length,30);
  assert.equal(scans,0);
});

test('moving the last overdue task to the future immediately removes the project from the filter',async()=>{
  const {context,tools,disk}=project('# 실행\n- [ ] overdue 📅 2000-01-01\n');
  const modal=new context.ProjectTaskManagerModal({},'ko',tools);
  modal.projectFilter='overdue';
  await mountTaskEditor(context,modal);
  assert.equal(modal.contentEl.querySelectorAll('.myworld-project-card-flex').length,1);
  const date=modal.contentEl.querySelector('.myworld-todo-item-date');
  date.value='2099-12-10';
  for (const change of date.events.change) change();
  assert.equal(modal.contentEl.querySelectorAll('.myworld-project-card-flex').length,0);
  await modal.submitAndClose();
  assert.match(disk.text,/overdue 📅 2099-12-10/);
});

test('completing an execution parent immediately removes its descendants from project filters', async () => {
  const open = '# 실행\n- [ ] parent\n  - [ ] child\n    - [ ] grandchild 📅 2000-01-01\n';
  const completed = open.replace('[ ] parent', '[x] parent');
  for (const filter of ['active','overdue']) {
    const {context,tools,disk}=project(open);
    const modal=new context.ProjectTaskManagerModal({},'ko',tools);
    modal.projectFilter=filter;
    await mountTaskEditor(context,modal);
    assert.equal(modal.contentEl.querySelectorAll('.myworld-project-card-flex').length,1);
    const parent=modal.contentEl.querySelector('.myworld-todo-checkbox');
    parent.checked=true;
    for (const change of parent.events.change) change();
    assert.equal(modal.contentEl.querySelectorAll('.myworld-project-card-flex').length,0);
    await modal.submitAndClose();
    assert.equal(disk.text,completed);

    const reopened=new context.ProjectTaskManagerModal({},'ko',tools);
    reopened.projectFilter=filter;
    await reopened.loadAllProjectSections();
    assert.equal(reopened.projectSections[0].minDiff,Infinity);
    assert.equal(reopened.matchesProjectFilter(reopened.projectSections[0]),false);
    const [withOverdueSibling]=reopened.parseProjectSections([{file,content:completed+'- [ ] sibling 📅 2001-01-01\n'}]);
    assert.equal(reopened.matchesProjectFilter(withOverdueSibling),true);
    const [withOverdueProject]=reopened.parseProjectSections([{file,content:completed+'# 개요\n- 기한 : 📅 2002-01-01\n'}]);
    assert.equal(reopened.matchesProjectFilter(withOverdueProject),filter==='overdue');
  }
});

test('the execution completed count and fold include unchecked descendants of a completed parent', async () => {
  const note='# 실행\n- [ ] parent\n  - [ ] child\n    - [ ] grandchild\n- [ ] separate\n';
  const {context,tools,disk}=project(note);
  const modal=new context.ProjectTaskManagerModal({},'ko',tools);
  modal.projectFilter='all';
  await mountTaskEditor(context,modal);
  const rows=()=>modal.contentEl.querySelectorAll('.myworld-todo-item-row');
  const visible=()=>rows().filter(row=>!row.hidden).map(row=>row.myworldTaskItem.content);
  const parent=rows()[0].querySelector('.myworld-todo-checkbox');
  parent.checked=true;
  for (const change of parent.events.change) change();
  assert.match(modal.taskCompletedButton.textContent,/완료 3개/);
  assert.deepEqual(visible(),['separate']);
  modal.taskCompletedButton.click();
  assert.deepEqual(visible(),['parent','child','grandchild','separate']);
  assert.equal(rows()[1].querySelector('.myworld-todo-checkbox').checked,false);
  modal.taskCompletedButton.click();
  assert.deepEqual(visible(),['separate']);
  await modal.submitAndClose();
  assert.equal(disk.text,note.replace('[ ] parent','[x] parent'));
});

test('outdenting a plan task keeps the Markdown line order and completion follows the resulting outline',async()=>{
  const initial = '# 계획\n## A\n- [ ] parent\n\t- [ ] chosen\n\t\t- [ ] child\n\t- [ ] sibling\n## B\n- [ ] next\n';
  const {tools,disk,modal,context}=project(initial);
  const save=modal.submitAndClose.bind(modal);
  const editor=plan.slice(plan.indexOf('function installTaskEditor('),plan.indexOf('installTaskEditor(TodoManagerModal);'));
  vm.runInContext(editor+'\ninstallTaskEditor(ProjectPlanModal);',context);
  modal.projectTaskGroups=new Map(Array.from(modal.items,(item,i)=>[item.id,i<4 ? 0 : 1]));
  modal.render=()=>{};
  modal.taskItemChanged=()=>{};
  modal.refreshTaskLayout=()=>{};
  const chosen=modal.items[1];
  modal.changeIndent(1,-1);
  modal.updatePlanTaskCompletion(chosen,true);
  await save();
  assert.equal(disk.text,'# 계획\n## A\n- [ ] parent\n- [x] chosen\n\t- [x] child\n\t- [x] sibling\n## B\n- [ ] next\n');
  const items=tools.parseProjectPlan(disk.text).items;
  assert.deepEqual(Array.from(items,item=>item.indentLevel),[0,0,1,1,0]);
});

test('Shift-click then Tab indents the selected plan rows in place and does not pull in an unselected child',async()=>{
  const {context,modal,disk}=project('# 계획\n- [ ] A\n- [ ] B\n- [ ] C\n\t- [ ] D\n');
  await mountTaskEditor(context,modal);
  const [,first,last]=modal.contentEl.querySelectorAll('.myworld-todo-text-input');
  const event={target:last,button:0,shiftKey:true,preventDefault(){},stopImmediatePropagation(){}};
  first.focus();
  for (const handle of modal.contentEl.events.pointerdown) handle(event);
  for (const handle of modal.contentEl.events.keydown) handle({...event,key:'Tab',shiftKey:false});
  await modal.submitAndClose();
  assert.equal(disk.text,'# 계획\n- [ ] A\n\t- [ ] B\n\t- [ ] C\n\t- [ ] D\n');
});

test('overview indent has no depth cap and a range outdent moves each selected level just once',async()=>{
  const {context,tools}=project('');
  vm.runInContext(await source('ui/ProjectOverviewModal'),context);
  const modal=new context.ProjectOverviewModal({},file,tools,'ko',()=>{});
  const levels=[0,1,2,3,4,4,5,4];
  const initial='# 개요\n- 목표 :\n'+levels.map((n,i)=>'    '.repeat(n+1)+(n ? '- ' : '1. ')+i).join('\n')+'\n';
  modal.data=tools.parseProjectOverview(initial);
  modal.changeIndent(5,1);
  assert.deepEqual(Array.from(modal.data.goals,g=>g.indentLevel),[0,1,2,3,4,5,6,4]);
  modal.indentRange=new Set(modal.data.goals.slice(5,7).map(g=>g.id));
  modal.changeIndent(6,-1);
  const saved=tools.updateProjectOverviewSection(initial,modal.data,'ko');
  assert.deepEqual(Array.from(tools.parseProjectOverview(saved).goals,g=>g.indentLevel),levels);
  assert.equal(saved,initial.replace('    '.repeat(5)+'- 5','\t'.repeat(5)+'- 5').replace('    '.repeat(6)+'- 6','\t'.repeat(6)+'- 6'));
});

test('list Tab honors the editor indent unit and smart list setting',()=>{
  const {context}=project('');
  const items=['','  ','    '].map((rawIndent,id)=>({id,rawIndent}));
  const options={vault:{getConfig:key=>({useTab:false,smartIndentList:false,tabSize:4})[key]}};
  context.indentEditorRows(items,new Set([0]),1,options);
  assert.deepEqual(items.map(i=>i.rawIndent),['    ','  ','    ']);
  context.indentEditorRows(items,new Set([0]),-1,options);
  assert.deepEqual(items.map(i=>i.rawIndent),['','  ','    ']);
});

test('extending a selection past a list boundary keeps its rows for Tab or Shift-Tab',async()=>{
  for (const up of [false,true]) {
    const {context,modal,disk}=project(up ? '# 계획\n- [ ] A\n\t- [ ] B\n- [ ] C\n' : '# 계획\n- [ ] A\n- [ ] B\n- [ ] C\n');
    await mountTaskEditor(context,modal);
    const fields=modal.contentEl.querySelectorAll('.myworld-todo-text-input');
    fields[1].focus();
    const press=(target,key,shiftKey)=>{
      for(const handle of modal.contentEl.events.keydown) handle({target,key,shiftKey,preventDefault(){},stopPropagation(){},stopImmediatePropagation(){}});
    };
    const key=up ? 'ArrowUp' : 'ArrowDown',last=fields[up ? 0 : 2];
    press(fields[1],key,true);
    press(last,key,true);
    assert.equal(modal.indentRange.size,2);
    press(last,'Tab',up);
    await modal.submitAndClose();
    assert.equal(disk.text,up ? '# 계획\n- [ ] A\n- [ ] B\n- [ ] C\n' : '# 계획\n- [ ] A\n\t- [ ] B\n\t- [ ] C\n');
  }
});

test('renaming an overview goal after reopening preserves existing bullet and number markers',async()=>{
  const initial='# 개요\n- 목표 :\n    1. 중간고사\n        - 기출 풀기\n    2. 과제 제출\n';
  const {context,tools}=project(initial);
  vm.runInContext(await source('ui/ProjectOverviewModal'),context);
  const modal=new context.ProjectOverviewModal({},file,tools,'ko',()=>{});
  modal.data=tools.parseProjectOverview(initial);
  modal.changeIndent(1,-1);
  const saved=tools.updateProjectOverviewSection(initial,modal.data,'ko');
  assert.match(saved,/\n\t- 기출 풀기\n    2\. 과제 제출/);
  const reopened=tools.parseProjectOverview(saved);
  reopened.goals[2].content='과제 제출하기';
  assert.equal(tools.updateProjectOverviewSection(saved,reopened,'ko'),saved.replace('과제 제출','과제 제출하기'));
  const single='# 개요\n- 목표 :\n    * 첫 목표\n';
  const data=tools.parseProjectOverview(single);
  data.goals[0].content='새 이름';
  assert.equal(tools.updateProjectOverviewSection(single,data,'ko'),single.replace('첫 목표','새 이름'));
});

test('creating a project updates the open manager while preserving unsaved changes',async()=>{
  const initial='# 실행\n- [ ] original\n';
  const {tools,context}=project(initial);
  tools.settings={projectDirectory:'Projects'};
  tools.ensureFolder=async()=>{};
  let dialog,form,input,opened,created;
  const newFile={path:'Projects/Fresh.md',basename:'Fresh'};
  const app={
    vault:{create:async(path,content)=>{assert.equal(path,newFile.path);created=content;return newFile;}},
    workspace:{getLeaf:()=>({openFile:async file=>{opened=file;}})}
  };
  context.import_obsidian12.Modal=class {
    constructor(){dialog=this;this.titleEl={setText(){}};this.contentEl={createEl:()=>form};}
    open(){this.onOpen();}
    close(){this.closed=true;}
  };
  form={
    createEl(tag){
      if(tag==='label') return {createEl:()=>input={focus(){},value:''}};
      return {};
    },
    addEventListener(event,handle){if(event==='submit')this.submit=handle;}
  };
  const manager=new context.ProjectTaskManagerModal(app,'ko',tools);
  manager.app=app;
  manager.contentEl={isConnected:true};
  await manager.loadAllProjectSections();
  const [existing]=manager.projectSections;
  existing.items[0].content='unsaved edit';
  const renderCalls=[];
  manager.render=focus=>renderCalls.push(focus);
  context.window.moment=()=>({startOf(){return this;},format:()=> '2026-12-01T09:00'});
  manager.createProjectDialog();
  input.value='Fresh';
  await form.submit({preventDefault(){}});
  const [previous,added]=manager.projectSections;
  assert.equal(previous,existing);
  assert.equal(previous.items[0].content,'unsaved edit');
  assert.notEqual(previous.initialItems,JSON.stringify(previous.items));
  assert.equal(added.file,newFile);
  assert.equal(added.originalContent,created);
  assert.equal(added.initialItems,JSON.stringify(added.items));
  assert.equal(manager.projectFilter,'all');
  assert.deepEqual(renderCalls,['add-input-proj-1']);
  assert.equal(opened,newFile);
  assert.equal(dialog.closed,true);
});

test('a document execution manager opens and saves only its target, even when empty', async () => {
  const {tools,disk,context} = project('# 계획\n- [ ] plan ^p\n# 실행\n');
  tools.getProjectFiles = () => { throw new Error('must not enumerate other projects'); };
  const read = tools.fileManager.getActiveViewOrFileText;
  tools.fileManager.getActiveViewOrFileText = async target => {
    assert.equal(target, file);
    return read(target);
  };
  const manager = new context.ProjectTaskManagerModal({}, 'ko', tools, file);
  await manager.loadAllProjectSections();
  assert.equal(manager.projectFilter, 'all');
  assert.equal(manager.projectSections.length, 1);
  assert.equal(manager.projectSections[0].items.length, 0);
  manager.projectSections[0].items.push({id:'new',content:'first execution task',rawIndent:'',indentLevel:0});
  await manager.saveAllProjectSections();
  assert.match(disk.text, /# 실행\n- \[ \] first execution task/);
});

test('reading task controls stay in the title paragraph above nested tasks', () => {
  const {context} = project('');
  const doc = {createElement: tag => element(tag)};
  function element(tag, ...children) {
    const node = {
      nodeType:1, tagName:tag, ownerDocument:doc, className:'', childNodes:[],
      get children() { return this.childNodes.filter(child=>child.nodeType===1); },
      get firstElementChild() { return this.children[0]; },
      classList: {contains(name) { return node.className.split(' ').includes(name); }},
      matches(selector) {
        return selector.split(', ').some(match=>match === tag || (match[0] === '.' && this.classList.contains(match.slice(1))));
      },
      insertBefore(child, reference) {
        if (child.parentNode) {
          const siblings = child.parentNode.childNodes;
          siblings.splice(siblings.indexOf(child),1);
        }
        this.childNodes.splice(reference ? this.childNodes.indexOf(reference) : this.childNodes.length,0,child);
        child.parentNode = this;
        return child;
      },
      appendChild(child) { return this.insertBefore(child,null); }
    };
    children.forEach(child=>node.appendChild(child));
    return node;
  }
  for (const looseList of [false,true]) {
    const title={nodeType:3,textContent:'Linked task'};
    const checkbox=element('input');
    const nested=element('ul',element('li'));
    const bullet=element('span'), collapse=element('div');
    bullet.className='list-bullet';
    collapse.className='list-collapse-indicator';
    const row=looseList ? element('li',bullet,collapse,element('p',checkbox,title),nested) : element('li',bullet,checkbox,title,nested);
    const line=looseList ? row.children[2] : row;
    const inline=context.readingTaskInline(row);
    const copy=element('span'), calendar=element('span');
    inline.appendChild(copy);
    inline.appendChild(calendar);
    assert.deepEqual(line.childNodes,looseList ? [checkbox,inline] : [bullet,checkbox,inline,nested]);
    assert.equal(bullet.parentNode,row);
    if (looseList) assert.equal(collapse.parentNode,row);
    assert.deepEqual(inline.childNodes,[title.parentNode,copy,calendar]);
    assert.equal(title.parentNode,inline.firstElementChild);
    assert.equal(context.readingTaskInline(row),inline);
    assert.equal(nested.parentNode,row);
  }
});

test('Enter adds a plan task, then saves from the empty input or inline draft', () => {
  const {modal,context}=project('# 계획\n- [ ] existing');
  vm.runInContext(plan.slice(plan.indexOf('function installTaskEditor'),plan.indexOf('installTaskEditor(TodoManagerModal);')),context);
  context.installTaskEditor(context.ProjectPlanModal);
  let saves=0, adds=0, row=null;
  const input={value:'new task',classList:{contains:()=>false},closest:selector=>
    selector==='.myworld-todo-item-row' ? row : {querySelector:()=>({click(){adds++;input.value='';}})}};
  modal.submitAndClose=()=>{saves++;};
  modal.acceptTaskInput(input);
  assert.deepEqual([adds,saves],[1,0]);
  modal.acceptTaskInput(input);
  assert.deepEqual([adds,saves],[1,1]);
  row={myworldTaskItem:modal.items[0]};
  input.value=row.myworldTaskItem.content;
  modal.render=id=>{row={myworldTaskItem:modal.items.find(item=>item.id===id)};input.value=row.myworldTaskItem.content;};
  modal.acceptTaskInput(input);
  assert.equal(modal.items.length,2);
  modal.acceptTaskInput(input);
  assert.equal(modal.items.length,2);
  assert.equal(saves,2);
});

test('editor Enter handles a committed Korean entry once, ignores modifiers and key repeat', async () => {
  const {context}=project('# 계획');
  const events=new Map(), target={value:'할 일'}, keys=[];
  const root={contains:()=>true, ownerDocument:{defaultView:{clearTimeout,setTimeout},activeElement:target},
    addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)};
  const clear=context.bindTaskEditorKeys(root,event=>keys.push(event.key),()=>false);
  const press=options=>events.get('keydown')({key:'Enter',target,preventDefault(){},stopImmediatePropagation(){},...options});
  for(const options of [{ctrlKey:true},{metaKey:true},{repeat:true}])press(options);
  events.get('compositionstart')();
  press({isComposing:true});
  events.get('compositionend')();
  press({});
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.deepEqual(keys,['Enter']);
  press({});
  assert.deepEqual(keys,['Enter','Enter']);
  clear();
  assert.equal(events.size,0);
});
