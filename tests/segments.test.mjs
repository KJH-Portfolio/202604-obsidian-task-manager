import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { projectRoot } from '../scripts/build.mjs';

const load = file => readFile(resolve(projectRoot, 'src', file), 'utf8');
const context = vm.createContext({
  require: () => ({ Modal: class {}, setIcon() {} }),
  __publicField: (target, key, value) => target[key] = value
});
vm.runInContext(await load('vendor/CommonMark.js') + await load('Constants.js') + await load('SegmentGoals.js') + await load('ui/TodoManagerModal.js'), context);
const normalize = context.normalizeSegmentGoals;
const expand = context.expandSegmentGoals;
const segmentForTime=context.currentTodoSegment;
const at=(hour,minute=0)=>new Date(2026,11,14,hour,minute);
let openTime=at(5,59);
context.currentTodoSegment=()=>segmentForTime(openTime);
const parse = content => new context.TodoManagerModal({}, 'ko', { path: 'schedule.md' }, content, () => {});
const note = '# 루틴\nuntouched\n# Todo\n## 구간 목표\n- **5구간**\n\t- [ ] alpha\n\t- [x] done\n- **6구간**\n\t- [ ] beta\n\t- [/] gamma ^stable-id\n\n## 할 일\n- [ ] ordinary ⭐ 📅 2026-10-21 🔁 daily\n# Project\nuntouched project\n';

test('schedule shows only earliest unfinished segment and preserves other sections', () => {
  const out = normalize(note);
  assert(out.includes('**5구간**'));
  assert(!out.includes('**6구간**'));
  assert(out.startsWith('# 루틴\nuntouched\n'));
  assert(out.endsWith('# Project\nuntouched project\n'));
  assert(out.includes('ordinary ⭐ 📅 2026-10-21 🔁 daily'));
  assert(expand(out).includes('**6구간**'));
});

test('normalization is idempotent and modal sees all pending goals exactly once', () => {
  const out = normalize(note);
  assert.equal(normalize(out), out);
  const modal = parse(out);
  assert.equal(modal.selectedQuarter, 5);
  assert.equal(modal.items.filter(i => i.isQuarterGoal).length, 4);
  assert.equal(modal.items.filter(i => i.content === '6구간 : beta').length, 1);
  assert.equal(modal.items.find(i => i.content.includes('gamma')).blockId, '^stable-id');
});

test('completing active segment displays next without discarding archived records', () => {
  const out = normalize(normalize(note).replace('[ ] alpha', '[x] alpha'));
  assert(!out.includes('**5구간**'));
  assert(out.includes('**6구간**'));
  assert.equal(parse(out).selectedQuarter, 6);
  assert(expand(out).includes('[x] alpha'));
  assert.equal(context.completedQuarterRanges(expand(out)).length, 1);
});

test('earlier empty/completed segments are skipped and all-complete hides all groups', () => {
  const sample = '# Todo\n## 구간 목표\n- **1구간**\n- **2구간**\n\t- [x] done\n- **4구간**\n\t- [-] pending\n## 할 일\n';
  assert.equal(parse(normalize(sample)).selectedQuarter, 4);
  const allDone = normalize(sample.replace('[-]', '[x]'));
  assert(!/\*\*[1-6]구간\*\*/.test(allDone));
  assert.equal(parse(allDone).items.filter(i => i.isQuarterGoal).length, 2);
});

test('only goal metadata is stripped; flags in ordinary tasks remain available', () => {
  const out = normalize(note.replace('alpha', 'alpha ⭐ 📅 2026-10-21 🔁 daily ^goal-id'));
  assert(out.includes('alpha ^goal-id'));
  const modal = parse(out);
  assert(modal.items.filter(i => i.isQuarterGoal).every(i => !i.date && !i.repeatDaily && !i.isImportant));
  const ordinary = modal.items.find(i => !i.isQuarterGoal);
  assert.equal(ordinary.date, '2026-10-21');
  assert.equal(ordinary.repeatDaily, true);
  assert.equal(ordinary.isImportant, true);
});

test('moving one row updates its segment, keeps state/id, and appends to destination', () => {
  const modal = parse(normalize(note));
  const item = modal.items.find(i => i.content.includes('gamma'));
  const neighbour = modal.items.find(i => i.content.includes('beta'));
  const oldId = item.id;
  assert(context.moveSegmentItem(modal.items, item, -1));
  assert.equal(item.content, '5구간 : gamma');
  assert.equal(item.id, oldId);
  assert.equal(item.blockId, '^stable-id');
  assert.equal(item.checkState, '/');
  assert.equal(neighbour.content, '6구간 : beta');
  const goals5 = modal.items.filter(i => context.segmentNumber(i) === 5);
  assert.equal(goals5.at(-1), item);
});

test('moving last unfinished goal forward advances MD; moving earlier restores earlier display', () => {
  const modal = parse(note);
  const item = modal.items.find(i => i.content.includes('alpha'));
  context.moveSegmentItem(modal.items, item, 1);
  const serialize = () => '# Todo\n## 구간 목표\n' + context.groupQuarterTaskLines(modal.items.filter(i => i.isQuarterGoal).map(i => `- [${i.completed ? 'x' : ' '}] ${i.content}`)).join('\n') + '\n## 할 일\n';
  assert(normalize(serialize()).includes('**6구간**'));
  context.moveSegmentItem(modal.items, item, -1);
  context.moveSegmentItem(modal.items, item, -1);
  assert(normalize(serialize()).includes('**4구간**'));
});

test('boundary movement and invalid targets do not mutate tasks', () => {
  for (const [number, direction] of [[1, -1], [6, 1]]) {
    const item = { isQuarterGoal: true, content: `${number}구간 : goal` }, items = [item];
    assert.equal(context.moveSegmentItem(items, item, direction), false);
    assert.equal(item.content, `${number}구간 : goal`);
  }
});

test('corrupt pending data aborts instead of silently dropping goals', () => {
  assert.throws(() => normalize('# Todo\n## 구간 목표\n<!--myworld-pending-segments:invalid-->\n'), /대기 구간/);
});

test('CRLF, dollar signs, HTML comment endings, and final Todo section round trip', () => {
  const sample = note.replace('beta', () => '$& $1 beta -->').replaceAll('\n', '\r\n');
  const out = normalize(sample);
  assert(expand(out).includes('$& $1 beta -->'));
  assert.equal(normalize(out), out);
  assert(normalize('# Todo\n## 구간 목표\n- **3구간**\n\t- [ ] last').includes('**3구간**'));
});

test('fenced examples and notes without goals are untouched', () => {
  const sample = '```md\n# Todo\n## 분기 목표\n- **1분기**\n\t- [ ] example\n```\n# Todo\n## 할 일\n- [ ] ordinary\n';
  assert.equal(normalize(sample), sample);
  const fenced = note.replace('\n## 할 일', '\n```md\n- **1분기**\n\t- [ ] example\n```\n## 할 일');
  assert(normalize(fenced).includes('- **1분기**\n\t- [ ] example'));
});

test('modal rebuild replaces pending data instead of duplicating it', () => {
  const normalized = normalize(note);
  const modal = parse(normalized);
  const range = context.segmentTodoRange(normalized);
  const goals = modal.items.filter(i => i.isQuarterGoal).map(i => `- [${i.completed ? 'x' : ' '}] ${i.content}`);
  const body = context.rebuildTodoBody(normalized.slice(range.start, range.end), goals, modal.items.filter(item=>!item.isQuarterGoal));
  const out = normalize('# Todo\n' + body);
  assert.equal(parse(out).items.filter(i => i.content === '6구간 : beta').length, 1);
});

class Element {
  constructor(tag, options = {}) { this.tag = tag; Object.assign(this, options); this.dataset = {}; this.children = []; this.events = {}; this.style = {}; this.attributes = {...options.attr}; this.classes = new Set((options.cls || '').split(' ')); this.classList = { toggle: (name,on) => on ? this.classes.add(name) : this.classes.delete(name) }; }
  createEl(tag, options) { const child = new Element(tag, options); child.ownerDocument=this.ownerDocument; child.parentElement=this; this.children.push(child); return child; }
  createDiv(options) { return this.createEl('div', options); }
  createSpan(options) { return this.createEl('span', options); }
  setAttribute(name,value) { this.attributes[name]=value; }
  addEventListener(name, fn) { this.events[name] = fn; }
  click() { if (!this.disabled) return this.events.click?.(); }
  querySelectorAll(selector) { return this.all().filter(e=>e.classes.has(selector.slice(1))); }
  focus() { this.focused=true; }
  getBoundingClientRect() { return {left:20,bottom:60}; }
  contains(element) { return this.all().includes(element); }
  remove() { this.parentElement.children=this.parentElement.children.filter(e=>e!==this); }
  all() { return [this, ...this.children.flatMap(c => c.all())]; }
}
test('actual goal row has < >, checkbox, text, delete; no date/repeat/star controls', () => {
  const modal = parse(note); modal.taskItemChanged = () => {}; modal.render = () => {};
  const item = modal.items.find(i => i.content.includes('alpha')), container = new Element('div');
  modal.renderTaskRow(container, item, modal.items.indexOf(item), true);
  const elements = container.all();
  assert.deepEqual(elements.filter(e => e.tag === 'input').map(e => e.type), ['checkbox']);
  assert.equal(elements.filter(e=>e.tag==='textarea').length,1);
  assert.equal(elements.find(e=>e.tag==='textarea').value,'alpha');
  assert.deepEqual(elements.filter(e => e.tag === 'button').map(e => e.text || e.title), ['<', '>', '삭제']);
  elements.find(e => e.text === '>').click();
  assert.equal(item.content, '6구간 : alpha');
  assert.equal(modal.selectedQuarter, 5);
});

test('first and sixth row buttons are disabled at boundaries', () => {
  for (const [number, label] of [[1, '<'], [6, '>']]) {
    const modal = parse(`# Todo\n## 구간 목표\n- **${number}구간**\n\t- [ ] goal\n`);
    const container = new Element('div');
    modal.renderTaskRow(container, modal.items[0], 0, true);
    assert(container.all().find(e => e.text === label).disabled);
  }
});

// Exercise actual plugin save/archive methods with an in-memory vault.
const pluginSource = await load('main.js');
const archiveStart = pluginSource.indexOf('  async handleVaultModify(file) {');
const archiveEnd = pluginSource.indexOf('  async onload() {', archiveStart);
const openStart = pluginSource.indexOf('  async openTodoManagerModal(file) {');
const openEnd = pluginSource.indexOf('  // 4. 공용 프로젝트', openStart);
context.import_obsidian17 = { TFile: class { constructor() { this.path = 'schedule.md'; this.extension='md'; } }, Notice: class {} };
context.t = () => '';
vm.runInContext('var SegmentPluginHarness=class {\n' + pluginSource.slice(archiveStart, archiveEnd) + pluginSource.slice(openStart, openEnd) + '\n};', context);
context.TodoManagerModal.prototype.open = function () { context.lastOpened = this; };
function harness(initial = note, stored = null) {
  const state = { text: initial, stored, fail: false, reads:0, writes:0 };
  const plugin = new context.SegmentPluginHarness();
  plugin.modifiedFiles=new Set();
  const file = new context.import_obsidian17.TFile();
  plugin.settings = { language: 'ko', mainSchedulePath: file.path };
  plugin.app = { loadLocalStorage: () => state.stored, saveLocalStorage: (_, value) => state.stored = value };
  plugin.utils = {
    documentBackups:{save:async(_kind,payload)=>{state.backup=payload;}},
    isScheduleFile: () => true,
    getSectionRange(text) {
      const range = context.segmentTodoRange(text);
      return range && { start: text.lastIndexOf('# Todo', range.start), end: range.end };
    },
    processSectionLogic: text => text
  };
  plugin.dateManager = { getTodayStart() {} };
  plugin.fileManager = {
    getActiveViewOrFileText: async () => {state.reads++;return state.text;},
    saveIfChanged: async (_, before, after) => {
      if (state.fail) throw Error('simulated write failure');
      assert.equal(state.text, before);
      state.writes++;
      state.text = normalize(after);
    }
  };
  plugin.enqueueFileWrite = (_, callback) => callback();
  return { plugin, state, file };
}

test('opening the Todo popup selects the current time slot even if its plan is empty or already complete',async()=>{
  const source=normalize(note.replace('[ ] alpha','[x] alpha'));
  const {plugin,file,state}=harness(source);
  try {
    for(const [hour,minute,expected] of [[5,59,6],[6,0,1],[8,59,1],[9,0,2],[12,0,3],[15,0,4],[18,0,5],[21,0,6],[23,59,6],[0,0,6]]) {
      openTime=at(hour,minute);
      await plugin.openTodoManagerModal(file);
      assert.equal(context.lastOpened.selectedQuarter,expected);
    }
    assert.equal(state.text,source);
    assert.equal(state.writes,0);
  } finally { openTime=at(5,59); }
});

test('actual modal save persists movement, defaults correctly on reopen and retains ordinary metadata', async () => {
  const { plugin, state, file } = harness();
  await plugin.openTodoManagerModal(file);
  const modal = context.lastOpened;
  assert.equal(modal.selectedQuarter, 5);
  context.moveSegmentItem(modal.items, modal.items.find(i => i.content.includes('alpha')), 1);
  await modal.onSaveCallback(modal.items);
  assert(state.text.includes('**6구간**'));
  assert(!state.text.includes('**5구간**'));
  assert(state.text.includes('ordinary ⭐ 🔁 daily 📅 2026-10-21'));
  assert.equal(state.stored,null); // No separate device-local goal archive.
  await plugin.openTodoManagerModal(file);
  assert.equal(context.lastOpened.selectedQuarter, 6);
  assert.equal(context.lastOpened.items.filter(i => i.content.includes('alpha')).length, 1);
});

test('ordinary Todo saves move notes with their owners and delete only the removed task block', async () => {
  const source=['# Todo','- [ ] A','    [[A link]]','    - [ ] child','        child note','    A trailing note',
    '- [ ] B','    B note','- standalone bullet','# Project','untouched',''].join('\n');
  const {plugin,state,file}=harness(source);
  await plugin.openTodoManagerModal(file);
  const modal=context.lastOpened;
  context.moveTaskSubtree(modal.items,0,1);
  await modal.onSaveCallback(modal.items);
  assert(state.text.includes('- [ ] B\n    B note\n- [ ] A\n    [[A link]]\n    - [ ] child\n        child note\n    A trailing note\n- standalone bullet'));
  await plugin.openTodoManagerModal(file);
  const reopened=context.lastOpened;
  reopened.items.splice(1,2);
  await reopened.onSaveCallback(reopened.items);
  assert(state.text.includes('- [ ] B\n    B note\n- standalone bullet'));
  assert(!state.text.includes('A link') && !state.text.includes('child note') && !state.text.includes('A trailing note'));
});

test('pasted Markdown keeps hierarchy and completion and emits one date per task', async()=>{
  const {plugin,state,file}=harness('# Todo\n- [ ] Existing\n');
  await plugin.openTodoManagerModal(file);
  const modal=context.lastOpened;
  const pasted=context.parsePastedTaskItems('- [ ] A ⭐ 📅 2026-12-01 ^old-id\r\n  - [X] B 🔁 daily\r\nplain task',
    {date:'2026-12-07',repeatDaily:false,isImportant:false});
  modal.items.push(...pasted);
  await modal.onSaveCallback(modal.items);
  assert(state.text.includes('- [ ] A ⭐ 📅 2026-12-01\n  - [X] B 🔁 daily 📅 2026-12-07\n- [ ] plain task 📅 2026-12-07'));
  assert(!state.text.includes('old-id') && !state.text.includes('2026-12-01 📅'));
});

test('pasting numbered checkbox syntax leaves it to the text field and numbered prose becomes bullet tasks',()=>{
  assert.equal(context.parsePastedTaskItems('1. [ ] One\n2) [x] Two').length,0);
  const items=context.parsePastedTaskItems('1. One\n2) Two');
  assert.deepEqual(Array.from(items,item=>context.taskLine(item)),['- [ ] One','- [ ] Two']);
});

test('legacy device-local completed history is not injected into the current goals', async () => {
  const legacy = [{ id: 'old', isQuarterGoal: true, content: '1분기 : old', completed: true }];
  const { plugin, file } = harness(note, legacy);
  await plugin.openTodoManagerModal(file);
  assert.equal(context.lastOpened.selectedQuarter, 5);
  assert(!context.lastOpened.items.some(i => i.content === '1구간 : old'));
});

test('completed groups stay in the same-day note without a local archive', async () => {
  const { plugin, state, file } = harness(normalize(note).replace('[ ] alpha', '[x] alpha'));
  await plugin.archiveCompletedQuarters(file);
  assert(state.text.includes('**6구간**'));
  assert.equal(state.stored,null);
  assert(expand(state.text).includes('alpha'));
  assert.equal(parse(state.text).items.filter(i => i.isQuarterGoal).length, 4);
});

test('actual save and archive failures preserve original note and storage', async () => {
  const legacy = [{ id: 'old', isQuarterGoal: true, content: '1분기 : old', completed: true }];
  const { plugin, state, file } = harness(note, legacy);
  await plugin.openTodoManagerModal(file);
  state.fail = true;
  await assert.rejects(context.lastOpened.onSaveCallback(context.lastOpened.items), /simulated/);
  assert.equal(state.text, note);
  assert.equal(state.stored, legacy);
  state.text = note.replace('[ ] alpha', '[x] alpha');
  const before = state.text;
  await assert.rejects(plugin.archiveCompletedQuarters(file), /simulated/);
  assert.equal(state.text, before);
  assert.equal(state.stored, legacy);
});

test('actual save rejects externally edited Todo instead of overwriting it', async () => {
  const { plugin, state, file } = harness();
  await plugin.openTodoManagerModal(file);
  state.text = note.replace('alpha', 'external edit');
  await assert.rejects(context.lastOpened.onSaveCallback(context.lastOpened.items), /다른 곳/);
  assert(state.text.includes('external edit'));
});

test('completed-only goals select next unused segment instead of reopening segment 1',()=>{
 const done=q=>({isQuarterGoal:true,content:`${q}구간 : done`,completed:true});
 assert.equal(context.firstUnfinishedSegment([done(1),done(2),done(3)]),4);
 assert.equal(context.firstUnfinishedSegment([]),1);
 assert.equal(context.firstUnfinishedSegment([done(1),{...done(3),completed:false}]),3);
 assert.equal(context.firstUnfinishedSegment([1,2,3,4,5,6].map(done)),null);
});

test('four segment states use actual tasks; all-complete takes priority over manual closure',()=>{
  const modal=parse(note), closed=new Set([5]);
  assert.equal(context.segmentStatus(modal.items,1,closed),'empty');
  assert.equal(context.segmentStatus(modal.items,6,closed),'open');
  assert.equal(context.segmentStatus(modal.items,5,closed),'closed');
  modal.items.filter(i=>context.segmentNumber(i)===5).forEach(i=>i.completed=true);
  assert.equal(context.segmentStatus(modal.items,5,closed),'complete');
});

test('closed groups stay editable but MD and automatic selection skip them',()=>{
  const marked=context.writeClosedSegments(normalize(note),new Set([5]));
  const out=normalize(marked);
  assert(out.includes('**6구간**'));assert(!out.includes('**5구간**'));
  assert(expand(out).includes('[ ] alpha'));assert.equal(normalize(out),out);
  const modal=parse(out);
  assert.equal(modal.selectedQuarter,6);assert(modal.closedSegments.has(5));
  assert.equal(modal.items.filter(i=>i.isQuarterGoal).length,4);
});

test('actual save persists closure and reopening toggle restores earliest unfinished group',async()=>{
  const {plugin,state,file}=harness();await plugin.openTodoManagerModal(file);
  const modal=context.lastOpened;modal.render=()=>modal.refreshSegmentTabs();
  assert(modal.toggleSegmentClosing(5));assert.equal(modal.selectedQuarter,6);assert(modal.hasSegmentChanges());
  await modal.onSaveCallback(modal.items);
  assert(state.text.includes('myworld-closed-segments:[5]'));assert(!state.text.includes('**5구간**'));
  await plugin.openTodoManagerModal(file);
  const reopened=context.lastOpened;reopened.render=()=>reopened.refreshSegmentTabs();
  assert.equal(reopened.selectedQuarter,6);assert(reopened.closedSegments.has(5));assert(!reopened.hasSegmentChanges());
  assert(reopened.toggleSegmentClosing(5));assert.equal(reopened.selectedQuarter,5);
  await reopened.onSaveCallback(reopened.items);
  assert(!state.text.includes('myworld-closed-segments:'));assert(state.text.includes('**5구간**'));
});

test('failed closure save and concurrent external edits preserve existing note and local archive',async()=>{
  for(const conflict of [false,true]) {
    const {plugin,state,file}=harness();await plugin.openTodoManagerModal(file);
    const modal=context.lastOpened;modal.closedSegments.add(5);
    state.fail=!conflict;if(conflict)state.text=state.text.replace('alpha','external');
    const before=state.text, stored=state.stored;
    await assert.rejects(modal.onSaveCallback(modal.items));
    assert.equal(state.text,before);assert.equal(state.stored,stored);
  }
});

test('empty and complete groups cannot be closed; completing or moving remaining tasks clears closure',()=>{
  const modal=parse(note);modal.render=()=>modal.refreshSegmentTabs();
  assert.equal(modal.toggleSegmentClosing(1),false);
  modal.items.filter(i=>context.segmentNumber(i)===5).forEach(i=>i.completed=true);
  assert.equal(modal.toggleSegmentClosing(5),false);
  const alpha=modal.items.find(i=>i.content.includes('alpha'));alpha.completed=false;
  modal.closedSegments.add(5);context.moveSegmentItem(modal.items,alpha,1);modal.refreshSegmentTabs();
  assert(!modal.closedSegments.has(5));assert.equal(context.segmentStatus(modal.items,5),'complete');
  assert.equal(context.segmentStatus(modal.items,6,modal.closedSegments),'open');
  assert(!Object.keys(alpha).some(key=>/carry|defer|fail/i.test(key)));
});

test('all six manually closed groups have no active MD group or default selection',()=>{
  const sample='# Todo\n## 구간 목표\n'+[1,2,3,4,5,6].map(q=>`- [ ] ${q}구간 : task`).join('\n')+'\n## 할 일\n';
  const out=normalize(context.writeClosedSegments(sample,new Set([1,2,3,4,5,6])));
  assert.equal(parse(out).selectedQuarter,null);assert(!out.includes('**1구간**'));
  assert.equal(parse(out).items.length,6);
});

test('invalid closure metadata aborts; code examples and unrelated sections are untouched',()=>{
  for(const value of ['invalid','[0]','[7]','["1"]','{}']) {
    assert.throws(()=>normalize('# Todo\n## 구간 목표\n<!--myworld-closed-segments:'+value+'-->\n'),/구간 마감/);
  }
  const example='```\n<!--myworld-closed-segments:invalid-->\n```\n';
  const out=context.writeClosedSegments(note.replace('## 할 일',example+'## 할 일'),new Set([5]));
  assert(out.includes(example));assert.deepEqual([...context.readClosedSegments(out)],[5]);
});

function segmentMenuFixture(number=5,initial=note) {
  const listeners=new Map(),resize=new Map(),timers=new Map();let nextTimer=0;
  context.window={setTimeout:fn=>{timers.set(++nextTimer,fn);return nextTimer;},clearTimeout:id=>timers.delete(id)};
  const doc={listeners,addEventListener:(key,fn)=>listeners.set(key,fn),removeEventListener:(key,fn)=>{if(listeners.get(key)===fn)listeners.delete(key);}};
  doc.body=new Element('body');doc.body.ownerDocument=doc;
  doc.defaultView={innerWidth:800,innerHeight:600,addEventListener:(key,fn)=>resize.set(key,fn),removeEventListener:key=>resize.delete(key)};
  const modal=parse(initial);modal.modalEl=new Element('div');modal.modalEl.ownerDocument=doc;
  modal.contentEl=modal.modalEl.createDiv();
  const tab=modal.contentEl.createEl('button',{cls:'myworld-quarter-tab'});tab.dataset.segment=String(number);
  modal.render=()=>{modal.clearSegmentInteractions();modal.refreshSegmentTabs();};
  modal.clearSegmentInteractions();modal.bindSegmentClosing(tab,number);
  return {modal,tab,doc,timers,resize,toggle:()=>doc.body.all().find(e=>e.attributes.role==='switch')};
}

test('right click directly toggles closure without a menu and advances selection',()=>{
  const env=segmentMenuFixture();let prevented=false;
  const click=()=>env.tab.events.contextmenu({preventDefault(){prevented=true;},stopPropagation(){}});
  click();assert(prevented);assert(env.modal.closedSegments.has(5));assert.equal(env.modal.selectedQuarter,6);
  assert.equal(env.toggle(),undefined);assert(env.tab.classes.has('is-closed'));
  click();assert(!env.modal.closedSegments.has(5));assert.equal(env.modal.selectedQuarter,5);
});
test('empty and complete groups ignore right click; keyboard directly toggles',()=>{
  for(const [number,initial] of [[1,note],[5,note.replace('[ ] alpha','[x] alpha')]]) {
    const env=segmentMenuFixture(number,initial);
    env.tab.events.contextmenu({preventDefault(){},stopPropagation(){}});
    assert.equal(env.modal.closedSegments.size,0);assert.equal(env.toggle(),undefined);
  }
  const env=segmentMenuFixture();
  env.tab.events.keydown({key:'F10',shiftKey:true,preventDefault(){}});
  assert(env.modal.closedSegments.has(5));
});
test('long press directly toggles once and suppresses subsequent native contextmenu',()=>{
  const env=segmentMenuFixture();
  const down=()=>env.tab.events.pointerdown({pointerType:'touch',clientX:20,clientY:20});
  down();env.tab.events.pointerup();assert.equal(env.timers.size,0);
  down();env.tab.events.pointermove({clientX:40,clientY:20});assert.equal(env.timers.size,0);
  down();env.tab.events.pointercancel();assert.equal(env.timers.size,0);
  down();const [id,callback]=[...env.timers][0];env.timers.delete(id);callback();
  assert(env.modal.closedSegments.has(5));assert.equal(env.toggle(),undefined);
  env.tab.events.contextmenu({preventDefault(){},stopPropagation(){}});
  assert(env.modal.closedSegments.has(5));
  down();env.modal.clearSegmentInteractions();assert.equal(env.timers.size,0);
});

test('live tab backgrounds change from open to complete without rebuilding input fields',()=>{
  const env=segmentMenuFixture();env.modal.refreshSegmentTabs();assert(env.tab.classes.has('is-open'));
  env.modal.items.filter(i=>context.segmentNumber(i)===5).forEach(i=>i.completed=true);
  env.modal.refreshSegmentTabs();assert(env.tab.classes.has('is-complete'));assert(!env.tab.classes.has('is-open'));
  assert(env.tab.attributes['aria-label'].includes('전부 완료'));
});

test('inline Enter inserts a sibling after descendants and preserves the original task metadata',()=>{
 const items=[{id:'root',content:'parent',indentLevel:0,rawIndent:'',date:'2026-10-24',blockId:'^keep',isImportant:true},{id:'child',content:'nested',indentLevel:1,rawIndent:'\t'},{id:'next',content:'next',indentLevel:0}];
 const before=JSON.stringify(items[0]);
 const added=context.insertInlineTaskSibling(items,'root','2026-10-24');
 assert.equal(items[2],added);assert.equal(items[3].id,'next');
 assert.equal(added.date,'2026-10-24');assert.equal(added.indentLevel,0);
 assert.equal(added.completed,false);assert(!added.blockId);assert.equal(JSON.stringify(items[0]),before);
 const childSibling=context.insertInlineTaskSibling(items,'child','2026-10-24');
 assert.equal(childSibling.indentLevel,1);assert.equal(childSibling.rawIndent,'\t');
 assert.equal(context.insertInlineTaskSibling(items,added.id),null);
});
test('save drops only untouched inline blanks and keeps existing blanks or parents with children',()=>{
 const items=[{id:'existing',content:'',indentLevel:0},{id:'draft',content:'',indentLevel:0},{id:'parent',content:'',indentLevel:0},{id:'child',content:'child',indentLevel:1},{id:'written',content:'written',indentLevel:0}];
 context.discardEmptyInlineTaskDrafts(items,new Set(['draft','parent','written']));
 assert.deepEqual(items.map(item=>item.id),['existing','parent','child','written']);
});

test('reading processors skip Live Preview and run only against their own reading pane',()=>{
 let callback,calls=0;
 context.registerReadingTaskProcessor({registerMarkdownPostProcessor:fn=>callback=fn},()=>calls++);
 const element={isConnected:true,source:false,reading:true,closest(selector){return selector.includes('.cm-editor') ? this.source : this.reading;}};
 callback(element,{});assert.equal(calls,1);
 element.source=true;callback(element,{});assert.equal(calls,1);
 element.source=false;element.reading=false;callback(element,{});assert.equal(calls,1);
});
test('detached preview blocks are classified after attachment and cancelled on unload',()=>{
 let callback,child,calls=0,frame;const cancelled=[];
 context.import_obsidian17={...context.import_obsidian17,MarkdownRenderChild:class{constructor(element){this.containerEl=element;}}};
 context.registerReadingTaskProcessor({registerMarkdownPostProcessor:fn=>callback=fn},()=>calls++);
 const win={requestAnimationFrame:fn=>{frame=fn;return 7;},cancelAnimationFrame:id=>cancelled.push(id)};
 const element={isConnected:false,source:false,ownerDocument:{defaultView:win},closest(selector){return selector.includes('.cm-editor') ? this.source : true;}};
 callback(element,{addChild:value=>child=value});assert.equal(calls,0);child.onload();
 element.isConnected=true;element.source=true;frame();assert.equal(calls,0);
 element.isConnected=false;element.source=false;
 callback(element,{addChild:value=>child=value});child.onload();element.isConnected=true;frame();assert.equal(calls,1);
 element.isConnected=false;callback(element,{addChild:value=>child=value});child.onload();child.onunload();assert.deepEqual(cancelled,[7]);
});

test('routine layout runs on attachment before the next animation frame, once and only in reading mode',()=>{
 let callback,child,attachment,frame,calls=0;const cancelled=[];
 context.import_obsidian17={...context.import_obsidian17,MarkdownRenderChild:class{constructor(element){this.containerEl=element;}}};
 context.registerReadingTaskProcessor({registerMarkdownPostProcessor:fn=>callback=fn},()=>calls++,{beforePaint:true});
 const win={requestAnimationFrame:fn=>{frame=fn;return 7;},cancelAnimationFrame:id=>cancelled.push(id),
   MutationObserver:class{constructor(fn){attachment=fn;}observe(){}disconnect(){}}};
 const element={isConnected:false,source:false,ownerDocument:{defaultView:win},closest(selector){return selector.includes('.cm-editor') ? this.source : true;}};
 callback(element,{addChild:value=>child=value});child.onload();assert.equal(calls,0);
 element.isConnected=true;attachment();assert.equal(calls,1);assert.deepEqual(cancelled,[7]);
 frame();assert.equal(calls,1);
 element.isConnected=false;callback(element,{addChild:value=>child=value});child.onload();
 element.isConnected=true;element.source=true;attachment();assert.equal(calls,1);
 element.isConnected=false;element.source=false;callback(element,{addChild:value=>child=value});child.onload();
 child.onunload();element.isConnected=true;attachment();assert.equal(calls,1);
 element.isConnected=false;callback(element,{addChild:value=>child=value});
 element.isConnected=true;attachment();assert.equal(calls,2);child.onload();assert.equal(calls,2);
});

const dateMethod=pluginSource.slice(pluginSource.indexOf('  updateTaskLineDate('),pluginSource.indexOf('  openCalendarPopupForElement('));
vm.runInContext('var DateEditHarness=class {\n'+dateMethod+'\n};',context);
const dateEditor=new context.DateEditHarness();
test('project period changes the clicked end date without changing the start date',()=>{
 const line='- 기한 : 📅 2026-10-01 ~ 📅 2026-10-31 ^keep';
 assert.equal(dateEditor.updateTaskLineDate(line,'2026-11-05',false,1,'2026-10-31'),'- 기한 : 📅 2026-10-01 ~ 📅 2026-11-05 ^keep');
 assert.equal(dateEditor.updateTaskLineDate(line,'2026-09-20',false,0,'2026-10-01'),'- 기한 : 📅 2026-09-20 ~ 📅 2026-10-31 ^keep');
 const same='- 기한 : 📅 2026-10-24 ~ 📅 2026-10-24';
 assert.equal(dateEditor.updateTaskLineDate(same,'2026-10-25',false,1),'- 기한 : 📅 2026-10-24 ~ 📅 2026-10-25');
});

test('project date clicks preserve memo stars and reject an inverted period',()=>{
  const line='- 기한 : 📅 2026-12-01 ~ 📅 2026-12-20 (⭐ 점검 [중요]) ^keep';
  assert.equal(dateEditor.updateTaskLineDate(line,'2026-12-02',false,0,'2026-12-01'),line.replace('12-01','12-02'));
  assert.equal(dateEditor.updateTaskLineDate(line,'2026-12-21',true,1,'2026-12-20'),line.replace('12-20','12-21'));
  assert.throws(()=>dateEditor.updateTaskLineDate(line,'2026-12-24',false,0,'2026-12-01'),/시작일은 마감일 이후/);
  assert.throws(()=>dateEditor.updateTaskLineDate(line,'2026-11-30',false,1,'2026-12-20'),/시작일은 마감일 이후/);
});
test('live preview distinguishes title stars from task importance when changing a date',async()=>{
  const calendar=await load('ui/CalendarWidget.js');
  const file={path:'Projects/Project.md'};
  const app={workspace:{getLeavesOfType:()=>[{view:{file,containerEl:{contains:()=>true}}}]}};
  const plugin={settings:{language:'ko',projectDirectory:'Projects'},updateTaskLineDate:dateEditor.updateTaskLineDate};
  let initialImportant,allowImportant;
  const preview=vm.createContext({
    window:{moment:()=>({format:()=>'2026-12-01'}),setTimeout(){}},
    __publicField:(object,key,value)=>{object[key]=value;},
    editorTodoGoalLine:()=>false,
    import_state:{StateEffect:{define:()=>({of:()=>({})})},RangeSetBuilder:class {
      entries=[];
      add(from,to,mark){this.entries.push({from,to,mark});}
      finish(){return this.entries;}
    }},
    import_view:{ViewPlugin:{fromClass:(Plugin,config)=>({Plugin,config})},Decoration:{mark:value=>value}},
    buildCalendarPopup(_date,_left,_top,onSelect,_doc,_lang,important,_taskMode,allowed){
      initialImportant=important;
      allowImportant=allowed;
      onSelect('2026-12-09',important);
    }
  });
  vm.runInContext(await load('vendor/CommonMark.js') + await load('Constants.js')+calendar.slice(calendar.indexOf('function isDateClickableRange('),calendar.indexOf('var TodayEmojiWidget')),preview);
  const {Plugin,config}=preview.buildDateClickablePlugin(app,()=>plugin);
  for(const [original,important,task] of [
    ['- [ ] 시험 ⭐ 핵심 범위 📅 2026-12-08',false,true],
    ['- [ ] 시험 ⭐ 핵심 범위 [중요] 📅 2026-12-08 ^stable',true,true],
    ['- 메모와 일정 📅 2026-12-08 (⭐ 확인)',false,false]
  ]){
    let source=original;
    const doc={lineAt:()=>({from:0,to:source.length,number:1,text:source})};
    const view={state:{doc},dom:{ownerDocument:{}},visibleRanges:[{from:0,to:source.length}],
      posAtDOM:()=>source.indexOf('📅'),dispatch({changes}){source=changes.insert;}};
    const event={preventDefault(){},target:{classList:{contains:()=>true},getBoundingClientRect:()=>({left:0,top:0,width:20,height:20})}};
    const hidden=new Plugin(view).decorations.filter(entry=>entry.mark.class==='myworld-hidden-star');
    assert.deepEqual(Array.from(hidden,entry=>original.slice(entry.from,entry.to).trim()),important?['[중요]']:[]);
    assert.equal(config.eventHandlers.mousedown(event,view),true);
    assert.equal(initialImportant,important);
    assert.equal(allowImportant,task);
    assert.equal(source,original.replace('12-08','12-09'));
  }
});

function previewDocument(text) {
  let from=0;
  const lines=text.split('\n').map((value,index)=>{
    const line={text:value,number:index+1,from,to:from+value.length};
    from=line.to+1;
    return line;
  });
  return {length:text.length,toString:()=>text,line:number=>lines[number-1],lineAt:pos=>lines.find(line=>pos<=line.to)};
}

async function calendarControlPreview(text,path,selectDate) {
  const timers=new Map(),events={};
  let timerId=0,source=text;
  const preview=vm.createContext({
    __publicField:(object,key,value)=>{object[key]=value;},t:()=>'',createSpan:()=>({addEventListener(name,fn){events[name]=fn;}}),
    window:{moment:()=>({format:()=>'2026-12-04'}),
      setTimeout(fn){const id=++timerId;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}},
    import_view:{WidgetType:class {},ViewPlugin:{fromClass:(Plugin,spec)=>({Plugin,spec})},
      Decoration:{widget:({widget})=>widget,mark:mark=>mark}},
    import_state:{StateEffect:{define:()=>({of:()=>({is:()=>true})})},RangeSetBuilder:class {
      entries=[];
      add(from,to,value){this.entries.push({from,to,value});}
      finish(){return {entries:this.entries,map(){return this;}};}
    }},
    buildCalendarPopup(date,_left,_top,onSelect){selectDate?.(date,onSelect);}
  });
  const calendar=await load('ui/CalendarWidget.js');
  vm.runInContext(await load('vendor/CommonMark.js')+await load('Constants.js')+await load('SchedulePresentation.js')+
    calendar.slice(calendar.indexOf('const goalSectionsByDocument')),preview);
  const file={path};
  const app={workspace:{getLeavesOfType:()=>[{view:{file,containerEl:{contains:()=>true}}}]}};
  const getPlugin=()=>({settings:{mainSchedulePath:'Schedule.md',projectDirectory:'Projects'},
    utils:{isProjectFile:file=>file.path.startsWith('Projects/')},updateTaskLineDate:dateEditor.updateTaskLineDate});
  const today=preview.buildTodayButtonExtension(app,getPlugin);
  const dates=preview.buildDateClickablePlugin(app,getPlugin);
  let instances=[];
  const view={state:{},dom:{},posAtDOM:()=>source.length,
    dispatch({changes,effects}){
      if (changes) set(source.slice(0,changes.from)+changes.insert+source.slice(changes.to));
      if (effects) for (const instance of instances) instance.update({view,transactions:[{effects:[effects],isUserEvent:()=>false}]});
    }};
  function set(value){
    source=value;
    view.state.doc=previewDocument(value);
    view.visibleRanges=[{from:0,to:value.length}];
  }
  set(text);
  const todayView=new today.Plugin(view),dateView=new dates.Plugin(view);
  instances=[todayView,dateView];
  return {todayView,dateView,view,dates,events,preview,source:()=>source,
    type(value){set(value);for (const instance of instances) instance.update({view,docChanged:true,transactions:[{effects:[],isUserEvent:event=>event==='input'}]});},
    flush(){for (const [id,fn] of [...timers])if(timers.delete(id))fn();}};
}

test('today button writes the deadline before the plan link and ignores a second click',async()=>{
  for (const id of ['', ' ^own']){
    const line='- [ ] 복습 <!-- myworld-plan:study -->'+id;
    const editor=await calendarControlPreview('# 실행\n'+line,'Projects/Project.md');
    const [entry]=editor.todayView.decorations.entries;
    entry.value.toDOM();
    const click=()=>editor.events.mousedown({preventDefault(){},stopPropagation(){}});
    click();
    assert.equal(editor.source(),'# 실행\n- [ ] 복습 📅 2026-12-04 <!-- myworld-plan:study -->'+id);
    assert.equal(editor.preview.readTaskMetadata(editor.source().split('\n').at(-1)).planBlockId,'^study');
    assert.equal(editor.todayView.decorations.entries.length,0);
    click();
    assert.equal(editor.source().match(/📅/g).length,1);
  }
});

test('schedule today controls follow the top-level section and skip segment goals',async()=>{
  const lines=['# Todo','## 구간 목표','- [ ] 오늘 목표','## 할 일','- [ ] 일반 할 일',
    '### 집','- [ ] 다음 항목','  # Project ###','## 집','- [ ] 프로젝트 할 일','# 기록','## Todo','- [ ] 별도'];
  const editor=await calendarControlPreview(lines.join('\n'),'Schedule.md');
  const rows=editor.todayView.decorations.entries.map(entry=>editor.view.state.doc.lineAt(entry.from).number);
  assert.deepEqual(Array.from(rows),[5,7,10]);
  const row=editor.view.state.doc.line(7);
  editor.view.visibleRanges=[{from:row.from,to:row.to}];
  assert.deepEqual(Array.from(editor.todayView.buildDecorations(editor.view).entries,entry=>entry.from),[row.to]);
});

test('typing a project period refreshes the date click control without moving the cursor',async()=>{
  const picked=[];
  const editor=await calendarControlPreview('# 개요\n- 기한 :','Projects/Project.md',date=>picked.push(date));
  editor.type('# 개요\n- 기한 : 📅 2026-12-10');
  assert.equal(editor.dateView.decorations.entries.length,0);
  editor.flush();
  const [entry]=editor.dateView.decorations.entries;
  assert.equal(entry.value.class,'myworld-date-clickable-text');
  editor.view.posAtDOM=()=>entry.from;
  assert.equal(editor.dates.spec.eventHandlers.mousedown({
    preventDefault(){},target:{classList:{contains:()=>true},getBoundingClientRect:()=>({left:0,top:0,width:10,height:10})}
  },editor.view),true);
  assert.deepEqual(picked,['2026-12-10']);
});

test('live preview saves a date only to the original editor task and section',async()=>{
  const calendar=await load('ui/CalendarWidget.js');
  const file={path:'Projects/Project.md'};
  const leaf={view:{file,containerEl:{contains:()=>true}}};
  const app={workspace:{getLeavesOfType:()=>[leaf]}};
  const plugin={settings:{language:'ko'},updateTaskLineDate:dateEditor.updateTaskLineDate};
  let select;
  const notices=[];
  const preview=vm.createContext({
    window:{setTimeout(){}},console:{error(){}},editorTodoGoalLine:()=>false,
    import_obsidian17:{Notice:class {constructor(message){notices.push(message);}}},
    import_state:{StateEffect:{define:()=>({of:()=>({})})}},
    import_view:{ViewPlugin:{fromClass:(_Plugin,config)=>config}},
    buildCalendarPopup(_date,_left,_top,onSelect){select=onSelect;}
  });
  vm.runInContext(await load('vendor/CommonMark.js') + await load('Constants.js')+calendar.slice(calendar.indexOf('function isDateClickableRange('),calendar.indexOf('var TodayEmojiWidget')),preview);
  const {eventHandlers}=preview.buildDateClickablePlugin(app,()=>plugin);
  const a='- [ ] Task A 📅 2026-12-08 ^a';
  const b='- [ ] Task B 📅 2026-12-08 ^b';
  const linkedPlan=`# 계획\n${a}\n# 실행\n`;
  for(const {opened,latest,expected,otherFile} of [
    {opened:`${a}\n${b}`,latest:b,expected:null},
    {opened:`${a}\n${a}`,latest:a,expected:null},
    {opened:`${a.replace(' ^a','')}\n${b}`,latest:b,expected:null},
    {opened:a,latest:a,expected:null,otherFile:true},
    {opened:a,latest:a.replace('12-08','12-07'),expected:null},
    {opened:`${linkedPlan}${a}\n${b}`,latest:`${linkedPlan}${b}\n${a}`,expected:`${linkedPlan}${b}\n${a.replace('12-08','12-09')}`},
    {opened:a,latest:a.replace(' 📅',' ⭐ 📅'),expected:a.replace(' 📅',' ⭐ 📅').replace('12-08','12-09')}
  ]){
    let source=opened;
    let writes=0;
    notices.length=0;
    leaf.view.file=file;
    const view={state:{doc:previewDocument(opened)},dom:{ownerDocument:{}},
      posAtDOM:()=>opened.indexOf('📅',opened.startsWith('# 계획')?linkedPlan.length:0),
      dispatch({changes:{from,to,insert}}){writes++;source=source.slice(0,from)+insert+source.slice(to);}};
    const event={preventDefault(){},target:{classList:{contains:()=>true},getBoundingClientRect:()=>({left:0,top:0,width:20,height:20})}};
    assert.equal(eventHandlers.mousedown(event,view),true);
    source=latest;
    view.state.doc=previewDocument(latest);
    if(otherFile) leaf.view.file={path:'Projects/Other.md'};
    select('2026-12-09',false);
    assert.equal(source,expected ?? latest);
    assert.equal(writes,expected === null ? 0 : 1);
    assert.equal(notices.length,expected === null ? 1 : 0);
  }
});

test('one live-preview calendar can toggle importance and set a date on the same Todo without a block ID',async()=>{
  let select;
  const initial='# Todo\n## 할 일\n- [ ] 자료 정리 📅 2026-12-04';
  const editor=await calendarControlPreview(initial,'Schedule.md',(_date,callback)=>{select=callback;});
  editor.view.posAtDOM=()=>editor.source().indexOf('📅');
  const click=()=>editor.dates.spec.eventHandlers.mousedown({
    preventDefault(){},target:{classList:{contains:()=>true},getBoundingClientRect:()=>({left:0,top:0,width:10,height:10})}
  },editor.view);
  assert.equal(click(),true);
  select('2026-12-04',true);
  assert.match(editor.source(),/자료 정리 ⭐ 📅 2026-12-04$/);
  select('2026-12-04',false);
  assert.equal(editor.source(),initial);
  select('2026-12-04',true);
  select('2026-12-05',true);
  assert.match(editor.source(),/자료 정리 ⭐ 📅 2026-12-05$/);
});

test('live preview inherits deadlines only through task parents used by the project manager',async()=>{
  const preview=vm.createContext({
    require:name=>name==='@codemirror/view' ? {
      WidgetType:class {},ViewPlugin:{fromClass:Plugin=>Plugin},Decoration:{widget:({widget})=>widget}
    } : {
      StateEffect:{define:()=>({})},RangeSetBuilder:class {
        entries=[];
        add(from,_to,widget){this.entries.push({from,color:widget.color});}
        finish(){return this.entries;}
      }
    },
    __publicField:(object,key,value)=>{object[key]=value;},taskDayViews:new Set(),
    window:{moment:()=>({format:()=>'2026-12-02'})}
  });
  vm.runInContext(await load('vendor/CommonMark.js') + await load('Constants.js')+await load('ui/DDayBadgePlugin.js'),preview);
  const file={path:'Projects/Project.md'};
  const app={workspace:{getLeavesOfType:()=>[{view:{file,containerEl:{contains:()=>true}}}]}};
  const Plugin=preview.buildDDayBadgePlugin(app,()=>({settings:{projectDirectory:'Projects'}}));
  const parent='\t- [ ] Parent 📅 2026-12-02';
  const child='\t\t- [ ] Child';
  const group='\t- Sibling list';
  for(const [lines,color] of [
    [['# 실행','- Group',parent,group,child],undefined],
    [['# 실행','- Group',parent,child],'#e93147'],
    [['# 실행','- [ ] Grandparent 📅 2026-12-03',parent,group,child],'#ffd200'],
    [['# 실행','- Group',parent,group,`${child} 📅 2026-12-03`],'#ffd200']
  ]){
    const doc=previewDocument(lines.join('\n'));
    const row=doc.line(lines.length);
    const view={state:{doc},dom:{},visibleRanges:[{from:row.from,to:row.to}]};
    const [badge]=new Plugin(view).decorations;
    assert.equal(badge?.color,color);
  }
});

test('live preview adds a plan-needed badge only to the actual Todo heading and only when this slot has no plan',async()=>{
  const preview=vm.createContext({
    require:name=>name==='@codemirror/view' ? {
      WidgetType:class {},ViewPlugin:{fromClass:Plugin=>Plugin},Decoration:{widget:({widget})=>widget}
    } : {
      StateEffect:{define:()=>({})},RangeSetBuilder:class {
        entries=[];
        add(from,_to,widget){this.entries.push({from,widget});}
        finish(){return this.entries;}
      }
    },
    __publicField:(object,key,value)=>object[key]=value,
    window:{moment:()=>({format:()=>'2026-12-14'})}
  });
  for(const file of ['vendor/CommonMark.js','Constants.js','SegmentGoals.js','SchedulePresentation.js','ui/DDayBadgePlugin.js']) {
    vm.runInContext(await load(file),preview);
  }
  preview.editorScheduleSections=doc=>preview.schedulePresentationIndex(doc.toString());
  preview.currentTodoSegment=()=>3;
  const file={path:'schedule.md'};
  const app={workspace:{getLeavesOfType:()=>[{view:{file,containerEl:{contains:()=>true}}}]}};
  const Plugin=preview.buildDDayBadgePlugin(app,()=>({settings:{mainSchedulePath:file.path}}));
  const missing='\x60\x60\x60md\n# Todo\n\x60\x60\x60\n# Todo\n## 할 일\n- [ ] ordinary';
  const dom={ownerDocument:{createElement:()=>({})}};
  const render=text=>new Plugin({state:{doc:previewDocument(text)},dom,visibleRanges:[{from:0,to:text.length}]}).decorations;
  const [entry,...extras]=render(missing);
  assert.equal(entry.from,missing.lastIndexOf('# Todo')+6);
  assert.equal(entry.widget.toDOM({dom}).textContent,'계획 필요');
  assert.equal(extras.length,0);
  assert.equal(render(missing.replace('## 할 일','## 구간 목표\n- **3구간**\n\t- [ ] Plan\n## 할 일')).length,0);
});

test('live preview refreshes typed deadlines after a pause and after composition finishes',async()=>{
  const timers=new Map(),events=new Map();
  let nextTimer=0,dispatches=0;
  const preview=vm.createContext({
    require:name=>name==='@codemirror/view' ? {WidgetType:class {},ViewPlugin:{fromClass:Plugin=>Plugin},Decoration:{widget:({widget})=>widget}}
      : {StateEffect:{define:()=>({of:()=>({is:()=>true})})},RangeSetBuilder:class {
        entries=[];
        add(_from,_to,widget){this.entries.push(widget);}
        finish(){return {badges:this.entries,map(){return this;}};}
      }},
    __publicField:(object,key,value)=>object[key]=value,taskDayViews:new Set(),
    window:{moment:()=>({format:()=>'2026-12-02'}),
      setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}}
  });
  vm.runInContext(await load('vendor/CommonMark.js')+await load('Constants.js')+await load('ui/DDayBadgePlugin.js'),preview);
  const file={path:'Projects/Project.md'};
  const app={workspace:{getLeavesOfType:()=>[{view:{file,containerEl:{contains:()=>true}}}]}};
  const Plugin=preview.buildDDayBadgePlugin(app,()=>({settings:{projectDirectory:'Projects'}}));
  let instance;
  const view={state:{},dom:{addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)},
    dispatch({effects}){dispatches++;instance.update({view,transactions:[{effects:[effects],isUserEvent:()=>false}]});}};
  const input=date=>{
    const text='- [ ] Task 📅 '+date;
    view.state.doc=previewDocument(text);
    view.visibleRanges=[{from:0,to:text.length}];
    if(instance)instance.update({view,docChanged:true,transactions:[{effects:[],isUserEvent:event=>event==='input'}]});
  };
  const flush=()=>{const callbacks=[...timers.values()];timers.clear();callbacks.forEach(fn=>fn());};
  const color=()=>instance.decorations.badges[0]?.color;

  input('2026-12-02');
  instance=new Plugin(view);
  assert.equal(color(),'#e93147');
  input('2026-12-03');
  input('2026-12-04');
  assert.equal(timers.size,1);
  assert.equal(color(),'#e93147');
  flush();
  assert.equal(dispatches,1);
  assert.equal(color(),'#44cf6e');

  view.composing=true;
  input('2026-12-01');
  flush();
  assert.equal(dispatches,1);
  view.composing=false;
  events.get('compositionend')();
  flush();
  assert.equal(color(),'#8c0028');
  input('2026-12-02');
  instance.destroy();
  assert.equal(events.size,0);
  assert.equal(timers.size,0);
});

test('date removal targets only the clicked occurrence and rejects stale targets',()=>{
 const line='- 기한 : 📅 2026-10-01 ~ 📅 2026-10-31';
 assert.equal(dateEditor.updateTaskLineDate(line,null,false,1),'- 기한 : 📅 2026-10-01 ~');
 assert.throws(()=>dateEditor.updateTaskLineDate(line,'2026-11-01',false,1,'2026-10-30'),/다른 곳/);
 assert.throws(()=>dateEditor.updateTaskLineDate('- 기한 : 📅 2026-10-01','2026-11-01',false,1),/다른 곳/);
 assert.equal(dateEditor.updateTaskLineDate('- [ ] task 🔁 daily ^keep','2026-10-24',true),'- [ ] task 🔁 daily ⭐ 📅 2026-10-24 ^keep');
 assert.equal(dateEditor.updateTaskLineDate('- [ ] task ^stable-id','2026-10-25',true),'- [ ] task ⭐ 📅 2026-10-25 ^stable-id');
});


test('CRLF segment goals survive normalization and reopening', () => {
  const windows = note.replace(/\n/g, '\r\n');
  const stored = normalize(windows);
  assert.equal(stored, normalize(note).replace(/\n/g, '\r\n'));
  assert.equal(parse(stored).items.filter(item => item.isQuarterGoal).length, 4);
});

test('schedule changes reuse the read and retry a real conflict with the latest note',async()=>{
  const {plugin,state,file}=harness(normalize(note),null);
  const originalNormalize=context.normalizeSegmentGoals;
  let normalizations=0;
  context.normalizeSegmentGoals=text=>{normalizations++;return originalNormalize(text);};
  try {
    plugin.fileManager.ownWriteRecord=(_,text)=>text===state.text ? {normalized:true} : null;
    await plugin.handleVaultModify(file);
    assert.equal(state.reads,1);
    assert.equal(normalizations,0);
    plugin.fileManager.ownWriteRecord=()=>null;
    state.text=state.text.replace('untouched project','edited memo');
    await plugin.handleVaultModify(file);
    assert.equal(state.reads,2);
    assert.equal(normalizations,0);
    const save=plugin.fileManager.saveIfChanged;
    plugin.fileManager.saveIfChanged=async (...args)=>{
      plugin.fileManager.saveIfChanged=save;
      state.text=state.text.replace('edited memo','newer memo');
      throw Object.assign(new Error('note changed'),{code:'NOTE_CHANGED'});
    };
    state.text=state.text.replace('[ ] alpha','[x] alpha');
    await plugin.handleVaultModify(file);
    assert.equal(state.reads,4);
    assert.equal(normalizations,2);
    assert.equal(state.writes,1);
    assert(state.text.includes('**6구간**'));
    assert(state.text.includes('newer memo'));
  } finally {context.normalizeSegmentGoals=originalNormalize;}
});
