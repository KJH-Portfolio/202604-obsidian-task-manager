import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';
import moment from 'moment';
import { projectRoot } from '../scripts/build.mjs';

const files = ['i18n.js', 'vendor/CommonMark.js','Constants.js', 'SegmentGoals.js', 'DateManager.js', 'RoutineSyncEngine.js', 'TaskUtils.js', 'DailyClosingDate.js', 'DailyResetRecovery.js', 'ResetManager.js'];
const code = (await Promise.all(files.map(file => readFile(resolve(projectRoot, 'src', file), 'utf8')))).join('\n');
class Element {
  constructor(tag = 'div', options = {}, doc = {defaultView:{setTimeout,clearTimeout}}) { this.ownerDocument=doc; this.tag = tag; Object.assign(this, options); this.children = []; this.events = {}; }
  createEl(tag, options) { const element = new Element(tag, options, this.ownerDocument); this.children.push(element); return element; }
  createDiv(options) { return this.createEl('div', options); }
  createSpan(options) { return this.createEl('span', options); }
  addClass() {} setAttribute() {} focus() { this.ownerDocument.activeElement=this; } empty() { this.children = []; }
  showPicker() { this.pickerOpened = true; }
  addEventListener(event, callback) { this.events[event] = callback; }
  removeEventListener(event, callback) { if (this.events[event]===callback) delete this.events[event]; }
  contains(target) { return this.all().includes(target); }
  all() { return [this, ...this.children.flatMap(child => child.all())]; }
  querySelectorAll(selector) { return this.all().filter(element => selector.split(',').includes(element.tag)); }
  click() { if (!this.disabled) return this.events.click?.(); }
}
function schedule(month = '2026-10', weekly = false) {
  const days = moment(month + '-01').daysInMonth();
  const rows = Array.from({length: days}, (_, i) => `| ${i + 1} | ${i === 0 ? '🟩' : '-'} |`);
  const header = weekly ? '<span data-reset-cycle="weekly" data-weekly-reset="2026-10-18">Focus</span>' : 'Focus';
  return `# 루틴\nStep : next\n> [!routine]\n> ## ${header}\n> - [x] work\n# Todo\n- [ ] ordinary\n# 체크리스트\n<!--mw-checklist-month:${month}-->\n| 날짜 | Focus |\n| :-: | :--: |\n${rows.join('\n')}\n# 통계\nExisting statistics for ${month}\n# Tail\nkeep\n`;
}
function environment({ wall = '2026-10-22 14:00', source = schedule(), draft, archive = {}, weekly = false } = {}) {
  const notes = new Map(), notices = [], errors = [], storage = new Map(), writes = [], journals=new Map();
  let opened;
  class TFile { constructor(path) { this.path = path; } }
  class Modal { constructor(app) { this.app = app; this.contentEl = new Element(); } open() { opened = this; } close() { this.closed = true; this.onClose(); } }
  const obsidian = { TFile, Modal, Notice: class { constructor(message) { notices.push(message); } } };
  const clock = (...args) => args.length ? moment(...args) : moment(wall, 'YYYY-MM-DD HH:mm');
  const ctx = vm.createContext({
    window: { moment: clock, setTimeout() {} }, console: { warn() {}, error(...args) { errors.push(args); } },
    import_obsidian6: obsidian, import_obsidian7: obsidian,
    __publicField: (object, key, value) => object[key] = value
  });
  vm.runInContext(code, ctx);
  const file = new TFile('schedule.md');
  notes.set(file.path, source);
  for (const [path, content] of Object.entries(archive)) notes.set(path, content);
  if (draft) storage.set('myworld-task-manager:daily-reset:schedule.md', draft);
  const app = {
    loadLocalStorage: key => storage.get(key), saveLocalStorage: (key, value) => storage.set(key, value),
    vault: {
      configDir:'.obsidian',
      adapter:{exists:async p=>journals.has(p),read:async p=>journals.get(p),write:async(p,s)=>journals.set(p,s),remove:async p=>journals.delete(p)},
      read:async f=>notes.get(f.path),
      getAbstractFileByPath: path => notes.has(path) ? new TFile(path) : null,
      create: async (path, content) => { if (notes.has(path)) throw Error('exists'); notes.set(path, content); writes.push(path); return new TFile(path); },
      getFiles: () => [...notes.keys()].map(path => new TFile(path))
    }
  };
  const settings = { language: 'ko', midnightOffsetHour: 4, lastActiveMonth: source.match(/month:(\d{4}-\d{2})/)?.[1], archiveDirectory: 'archive' };
  const fileManager = {
    getFile:path=>notes.has(path)?new TFile(path):null,
    getActiveViewOrFileText: async target => notes.get(target.path),
    saveIfChanged: async (target, before, after) => { assert.equal(notes.get(target.path), before); notes.set(target.path, after); writes.push(target.path); }
  };
  const dateManager = new ctx.DateManager(settings);
  const utils = new ctx.TaskUtils(app, settings, dateManager, fileManager);
  utils.ensureFolder = async () => {};
  utils.getProjectFiles = () => [];
  utils.showLoadingOverlay = utils.hideLoadingOverlay = () => {};
  const manager = new ctx.ResetManager(app, settings, utils, dateManager, fileManager);
  const dayCell = (text, day) => utils.getChecklistTable(text).split('\n').find(line => Number(line.split('|')[1]?.trim()) === day);
  return { ctx, app, manager, file, notes, notices, errors, storage, writes, utils, settings, dayCell, get modal() { return opened; } };
}

test('daily closing syncs real execution IDs and preserves fenced examples in both sections', async () => {
  const env = environment();
  const example = ['~~~md', '- [x] example ^task-1', '- [ ] example ^task-2', '~~~'].join('\n');
  env.notes.set('project.md', '# 계획\n- [ ] first ^task-1\n- [ ] second ^task-2\n' + example +
    '\n# 실행\n- [x] real ^task-2\n' + example + '\n');
  env.utils.getProjectFiles = () => [env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'), true);
  const saved = env.notes.get('project.md');
  assert.ok(saved.includes('- [ ] first ^task-1\n- [x] second ^task-2'));
  assert.equal(saved.split(example).length - 1, 2);
  assert.ok(!saved.includes('- [x] real ^task-2'));
});

test('daily closing sorts Todo using the next day after resetting repeating and completed tasks',async()=>{
  const todos=['## 할 일','- [ ] undated','- [ ] tomorrow 📅 2026-10-23','- [x] repeating ⭐ 🔁 daily 📅 2026-10-21',
    '  - [x] child','    attached note','- [ ] overdue 📅 2026-10-20','- [x] finished'];
  const env=environment({source:schedule().replace('- [ ] ordinary',todos.join('\n'))});
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  const text=env.notes.get(env.file.path);
  assert.ok(text.includes(['# Todo','## 할 일','- [ ] overdue 📅 2026-10-20','- [ ] repeating ⭐ 🔁 daily 📅 2026-10-22',
    '  - [ ] child','    attached note','- [ ] tomorrow 📅 2026-10-23','- [ ] undated','# 체크리스트'].join('\n')));
});

test('daily closing preserves the original indentation of the first surviving Todo and execution rows',async()=>{
  const todo=['# Todo','  - [ ] A','  - [ ] B',''];
  const source=schedule().replace('# Todo\n- [ ] ordinary\n',todo.join('\n'));
  const env=environment({source});
  const execution=['# 실행','  - [ ] C','  - [ ] D','','# 기타','그대로',''].join('\r\n');
  env.notes.set('project.md',execution);
  env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  assert(env.notes.get(env.file.path).includes(todo.join('\n')));
  assert.equal(env.notes.get('project.md'),execution.replace('\r\n\r\n# 기타','\r\n# 기타'));
});

test('daily closing removes standalone Obsidian comments and the decorated goals section only inside Todo',async()=>{
  const todo=['  # Todo ###','%%','- [ ] hidden in Todo','# fake heading','%%',
    '> [!example]','> ```md','> - [x] kept in quoted code','> %% literal %%','> ```',
    ' ## 구간 목표 ##','### deeper goal','- [ ] today only','## 할 일 ##','- [ ] carry over'];
  const outside=['# Tail','%% keep outside Todo %%','- [x] outside'];
  const env=environment({source:schedule().replace('# Todo\n- [ ] ordinary',todo.join('\n')).replace('# Tail\nkeep',outside.join('\n'))});
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  const saved=env.notes.get(env.file.path);
  assert(!/hidden in Todo|fake heading|today only|deeper goal/.test(saved));
  assert(saved.includes(todo.slice(5,10).join('\n')));
  assert(saved.includes('## 할 일 ##\n- [ ] carry over'));
  assert(saved.includes(outside.join('\n')));
});

test('daily closing skips nested Obsidian comments and keeps literal percent markers in code',async()=>{
  for (const [indent,newline] of [['    ','\n'],['\t','\r\n']]) {
    const comment=[indent+'%%',indent+'- [x] hidden ^linked',indent+'# fake heading',indent+'%%'];
    const code=['','~~~md','    %%','    - [x] fenced','    %%','~~~','','    %%',
      '    - [x] indented code','    %%'];
    const parent='- [ ] Parent', visible=indent+'- [ ] Visible';
    const projectPath='project.md';
    const project=['# 계획','- [ ] Linked ^linked','# 실행',parent,...comment,visible,...code,'',
      '- [x] Remove normally',''].join(newline);
    const todo=['# Todo',parent,...comment,visible,...code,'','- [x] Remove normally'].join('\n');
    const env=environment({source:schedule().replace('# Todo\n- [ ] ordinary',todo)});
    env.notes.set(projectPath,project);
    env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath(projectPath)];
    await env.manager.runDailyReset(env.file);
    assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
    const savedTodo=env.notes.get(env.file.path), savedProject=env.notes.get(projectPath);
    assert(!savedTodo.includes('hidden ^linked'));
    assert(savedTodo.includes([parent,visible,...code].join('\n')));
    assert(savedProject.includes([parent,...comment,visible,...code].join(newline)));
    assert(savedProject.includes('- [ ] Linked ^linked'));
    assert(!savedTodo.includes('Remove normally') && !savedProject.includes('Remove normally'));
  }
});

test('removing a completed execution subtree retains its nested Obsidian comment as a comment',async()=>{
  const env=environment();
  const source=['# 실행','- [x] Closed','    %%','    - [x] hidden record','    %%','    - [ ] child','- [ ] Keep',''].join('\n');
  const path='project.md';
  env.notes.set(path,source);
  env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath(path)];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  assert.equal(env.notes.get(path),'# 실행\n%%\n- [x] hidden record\n%%\n- [ ] Keep\n');
});

test('daily closing follows top-level project sections across subheadings and stops at the next top-level heading', async () => {
  for (const [plan,execution,newline] of [['계획','실행','\n'],['📅 Plan','🏃‍♂️ Execution','\r\n']]) {
    const env = environment();
    const example = ['~~~md','# Other','- [x] example ^fake','~~~'].join(newline);
    const outside = ['# Notes','- [ ] leave as written ^done','- [x] leave checked ^outside',''].join(newline);
    const original = [`# ${plan}`,'#### 계획 설명','- [ ] linked ^done','- [ ] repeating ^repeat','- [ ] keep pending ^fake',
      `# ${execution}`,'완료한 작업 안내','## 진행 기록','### 완료','- [x] linked ^done',example,
      '###### 다음 할 일','- [x] repeating 🔁 daily 📅 2026-10-21 ^repeat','- [ ] still open ^open',outside].join(newline);
    env.notes.set('project.md',original);
    env.utils.getProjectFiles = () => [env.app.vault.getAbstractFileByPath('project.md')];
    await env.manager.runDailyReset(env.file);
    assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
    const saved = env.notes.get('project.md');
    assert.ok(saved.includes(['#### 계획 설명','- [x] linked ^done','- [x] repeating ^repeat','- [ ] keep pending ^fake'].join(newline)));
    assert.equal(saved.split('linked ^done').length - 1,1);
    assert.ok(saved.includes('###### 다음 할 일'+newline));
    assert.ok(saved.includes('## 진행 기록'+newline));
    assert.ok(saved.includes('### 완료'+newline));
    assert.ok(saved.includes('완료한 작업 안내'+newline));
    assert.ok(!saved.includes('🔁 daily 📅 2026-10-21 ^repeat'));
    assert.equal(saved.match(/\^repeat/g)?.length,1);
    assert.ok(saved.includes('still open ^open'));
    assert.ok(saved.includes(example));
    assert.ok(saved.endsWith(outside));
    if(newline==='\r\n')assert.doesNotMatch(saved,/(?<!\r)\n/);
  }
});

test('daily closing keeps an open sibling after completing a tab-indented sibling', async () => {
  const env = environment();
  const group = '- [ ] parent\n\t- [x] completed sibling\n  - [ ] open sibling';
  const execution = '# 실행\n' + group + '\n';
  env.notes.set('project.md', execution);
  env.notes.set(env.file.path, schedule().replace('- [ ] ordinary', group));
  env.utils.getProjectFiles = () => [env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'), true);
  for (const path of ['project.md', env.file.path]) {
    const saved = env.notes.get(path);
    assert.match(saved, /- \[ \] parent\n  - \[ \] open sibling/);
    assert.doesNotMatch(saved, /completed sibling/);
  }
});

test('daily reset completes linked tasks through ordinary list items and retains a separate two-space peer',async()=>{
  const env=environment();
  const projectPath='project.md';
  const plan=['# 계획','- [ ] 원본 ^child','- [ ] 별도 ^peer'];
  const mixed=['-   [x] 마감','    - 준비물','      - [ ] 수정한 실행 <!-- myworld-plan:child -->','','  - [ ] 남길 실행 <!-- myworld-plan:peer -->'];
  env.notes.set(projectPath,[...plan,'# 실행',...mixed,''].join('\r\n'));
  env.notes.set(env.file.path,schedule().replace('- [ ] ordinary',mixed.join('\n')));
  env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath(projectPath)];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  const saved=env.notes.get(projectPath);
  assert.match(saved,/- \[x\] 원본 \^child\r\n- \[ \] 별도 \^peer/);
  for (const result of [saved,env.notes.get(env.file.path)]) {
    assert(result.includes('  - [ ] 남길 실행 <!-- myworld-plan:peer -->'));
    assert(!result.includes('준비물'));
    assert(!result.includes('수정한 실행'));
  }
});

test('daily reset leaves numbered checkboxes alone in both Todo and execution',async()=>{
  const body=['1. [x] Keep numbered','   - [ ] Child stays open','2. [x] Keep the next number','3) [x] Keep parenthesis',
    '- [x] Remove bullet','- [ ] Keep bullet'].join('\n');
  const path='project.md';
  const env=environment({source:schedule().replace('- [ ] ordinary',body)});
  env.notes.set(path,'# 실행\n'+body+'\n');
  env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath(path)];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  for (const note of [env.notes.get(path),env.notes.get(env.file.path)]) {
    assert(note.includes(body.replace('- [x] Remove bullet\n','')));
  }
});

test('daily closing preserves the managed order of active execution rows', async () => {
  const env = environment();
  const execution = '# 실행\n- [ ] later 📅 2026-10-24\n- [x] done\n- [ ] earlier 📅 2026-10-22\n';
  env.notes.set('project.md', execution);
  env.utils.getProjectFiles = () => [env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'), true);
  assert.equal(env.notes.get('project.md'), execution.replace('- [x] done\n',''));
});

test('closing a completed execution parent removes its subtree and checks the linked plan subtree', async () => {
  const env=environment();
  const plan='# 계획\r\n- [ ] parent ^p\r\n  - [ ] child ^c\r\n    - [/] grandchild\r\n' +
    '  ```md\r\n  - [ ] example\r\n  ```\r\n## Other\r\n- [ ] peer\r\n';
  const execution='# 실행\r\n- [x] renamed parent ^p\r\n  - [ ] renamed child ^c\r\n  - [ ] execution-only child\r\n- [ ] open\r\n';
  env.notes.set('project.md',plan+execution);
  env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  const expected = plan.replace('[ ] parent','[x] parent').replace('[ ] child','[x] child').replace('[/] grandchild','[x] grandchild');
  assert.equal(env.notes.get('project.md'), expected+'# 실행\r\n- [ ] open\r\n');
});

test('daily closing completes linked descendants under an execution-only parent',async()=>{
  for (const repeat of ['', ' 🔁 daily 📅 2026-10-21']) {
    const env=environment();
    const plan='# 계획\n- [ ] Report ^report\n- [ ] Summary ^summary\n- [ ] Other ^other\n';
    const execution=`# 실행\n- [x] Local parent${repeat}\n  - [ ] Local child\n    - [ ] Report edited ^report\n      - [ ] Summary edited ^summary\n- [ ] Other ^other\n`;
    env.notes.set('project.md',plan+execution);
    env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath('project.md')];
    await env.manager.runDailyReset(env.file);
    assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
    const expectedPlan=plan.replace('[ ] Report','[x] Report').replace('[ ] Summary','[x] Summary');
    const remaining=repeat ? '- [ ] Local parent 🔁 daily 📅 2026-10-22\n  - [ ] Local child\n' : '';
    assert.equal(env.notes.get('project.md'),expectedPlan+'# 실행\n'+remaining+'- [ ] Other <!-- myworld-plan:other -->\n');
  }
});

test('daily closing removes a completed execution subtree across its fenced example', async () => {
  for (const [newline, fence] of [['\n', '~~~'], ['\r\n', '```']]) {
    const env = environment();
    const example = suffix => [fence + 'md', '- [x] example ' + suffix, fence];
    const plan = ['# 계획', '- [ ] parent ^p', ...example('nested').map(line => '  ' + line),
      '  - [ ] child ^c', '    - [ ] grandchild ^g'];
    const execution = ['# 실행', ...example('independent'), '- [ ] open',
      ...example('attached to open').map(line => '\t' + line), '\t- [ ] open child'];
    const project = { path: 'project.md' };
    const initial = [...plan, ...execution, ''].join(newline);
    const {updatedContent} = env.utils.copyPlanTaskToExecution(initial, {blockId:'^p'}, project, 'ko');
    const executionStart = updatedContent.indexOf('# 실행');
    const before = updatedContent.slice(0, executionStart) + updatedContent.slice(executionStart)
      .replace('- [ ] parent <!-- myworld-plan:p -->', '- [x] renamed parent <!-- myworld-plan:p -->');
    env.notes.set(project.path, before);
    env.utils.getProjectFiles = () => [env.app.vault.getAbstractFileByPath(project.path)];
    await env.manager.runDailyReset(env.file);
    assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'), true);
    const completedPlan = plan.map(line => line.replace('[ ]', '[x]'));
    assert.equal(env.notes.get(project.path), [...completedPlan, ...execution, ''].join(newline));
  }
});

test('checked repeating descendants advance their own dates at daily closing', async () => {
  const env = environment();
  const tasks = [
    '- [x] repeating parent 🔁 daily 📅 2026-10-21',
    '\t- [x] repeating child 🔁 daily 📅 2026-10-20',
    '\t\t- [x] repeating grandchild 🔁 daily 📅 2026-10-22',
    '\t- [ ] unchecked repeat 🔁 daily 📅 2026-10-21',
    '\t- [x] ordinary child 📅 2026-10-21'
  ].join('\n');
  env.notes.set('project.md', '# 실행\n' + tasks + '\n');
  env.notes.set(env.file.path, schedule().replace('- [ ] ordinary', tasks));
  env.utils.getProjectFiles = () => [env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'), true);
  for (const path of ['project.md', env.file.path]) {
    const saved = env.notes.get(path);
    assert.match(saved, /- \[ \] repeating parent 🔁 daily 📅 2026-10-22/);
    assert.match(saved, /\t- \[ \] repeating child 🔁 daily 📅 2026-10-21/);
    assert.match(saved, /\t\t- \[ \] repeating grandchild 🔁 daily 📅 2026-10-23/);
    assert.match(saved, /\t- \[ \] unchecked repeat 🔁 daily 📅 2026-10-21/);
    assert.match(saved, /\t- \[ \] ordinary child 📅 2026-10-21/);
  }
});

test('daily closing deletes linked completed execution work and checks only the matching draft', async () => {
  const env = environment();
  const plan = '- [ ] 실행\n- [ ] 실행 📅 2026-11-30 ^linked\n계획 설명은 그대로\n';
  const execution = '- [ ] 실행 ^unlinked\n' +
    '- [x] 이름과 날짜를 바꾼 실행 ⭐ 🔁 daily 📅 2026-10-21 ^linked\n' +
    '- [x] 실행 전용 반복 🔁 daily 📅 2026-10-21 ^standalone\n';
  env.notes.set('project.md', '# 계획\n' + plan + '# 실행\n' + execution);
  env.utils.getProjectFiles = () => [env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'), true);
  const saved = env.notes.get('project.md');
  assert.ok(saved.startsWith('# 계획\n'+plan.replace('- [ ] 실행 📅','- [x] 실행 📅')+'# 실행\n'));
  assert.doesNotMatch(saved, /이름과 날짜를 바꾼 실행/);
  assert.match(saved, /- \[ \] 실행 \^unlinked/);
  assert.match(saved, /- \[ \] 실행 전용 반복 🔁 daily 📅 2026-10-22 \^standalone/);
});

test('daily close refreshes plan progress without completing cancelled or ambiguous links',async()=>{
  const env=environment();
  const plan=['# 계획','> **진행도**: 0% (0/4)','+ [ ] complete ^done','- [ ] canceled ^skip','- [ ] duplicate ^dup','- [ ] duplicate ^dup'];
  const execution=['# 실행','## 오늘','- [x] complete ^done','- [-] canceled ^skip','- [x] duplicate ^dup'];
  env.notes.set('project.md',[...plan,...execution,''].join('\n'));
  env.utils.getProjectFiles=()=>[env.app.vault.getAbstractFileByPath('project.md')];
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('','',[],'2026-10-21'),true);
  const saved=env.notes.get('project.md');
  assert.match(saved,/25% \(1\/4\)\n\+ \[x\] complete \^done/);
  assert.match(saved,/- \[ \] canceled \^skip/);
  assert.doesNotMatch(saved,/- \[x\] canceled|1\. \[x\] complete/);
  assert.match(saved,/# 실행\n## 오늘\n- \[x\] duplicate \^dup/);
});

test('daily closing ignores review labels in Todo titles while preserving a dedicated review and local draft',async()=>{
  const initial=schedule().replace('- [ ] ordinary',['- [ ] 주간 회고: 정리하기','- [ ] 지난 작업 Review: 확인',''].join('\n'));
  const env=environment({source:initial});
  await env.manager.runDailyReset(env.file);
  assert.equal(env.modal.review,'');
  assert.equal(await env.modal.onSubmit(env.modal.review,'',[],'2026-10-21'),true);
  assert(![...env.notes].some(([path,text])=>path!==env.file.path && /\*\*회고\*\*:/.test(text)));

  const explicit=initial+'\n# 회고\n회고: 오늘 정리\n다음에 이어서 할 내용\n# 부록\n관련 없는 메모\n';
  const own=environment({source:explicit});
  await own.manager.runDailyReset(own.file);
  assert.equal(own.modal.review,'오늘 정리\n다음에 이어서 할 내용');
  assert.equal(own.utils.extractDailyMetadata('회고: 적어 둔 회고\n\n# Todo\n- [ ] 주간 회고: 정리하기').review,'적어 둔 회고');
  assert.equal(own.utils.extractDailyMetadata('# Todo\n회고: 일반 메모').review,'미작성');

  const draftEnv=environment({source:explicit,draft:{review:'저장해 둔 회고',step:'',gratitude:[]}});
  await draftEnv.manager.runDailyReset(draftEnv.file);
  assert.equal(draftEnv.modal.review,'저장해 둔 회고');
});

test('daily reset clears closed segment flags and hidden tasks with the goals section', async () => {
  const source=schedule().replace('# Todo\n','# Todo\n## 구간 목표\n<!--myworld-closed-segments:[1]-->\n- [ ] 1구간 : closed task\n- [ ] 2구간 : next task\n## 할 일\n')
    .replace('- [ ] ordinary','- [ ] ordinary later 📅 2026-10-31\n  - [ ] child\n- [ ] ordinary earlier 📅 2026-10-19');
  const env=environment({source});
  env.notes.set(env.file.path,env.ctx.normalizeSegmentGoals(source));
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'),true);
  const saved=env.notes.get(env.file.path);
  assert(!saved.includes('myworld-closed-segments:'));
  assert(!saved.includes('myworld-pending-segments:'));
  assert(!saved.includes('closed task'));assert(!saved.includes('next task'));
  assert.match(saved,/ordinary earlier[^\n]*\n- \[[^\]]\] ordinary later[^\n]*\n  - \[ \] child/);
});

test('opening and cancelling on a new month performs no archive/reset writes', async () => {
  const env = environment({wall:'2026-11-01 10:00'});
  const before = env.notes.get('schedule.md');
  await env.manager.runDailyReset(env.file);
  assert.equal(env.modal.closingDate, '2026-11-01');
  env.modal.close();
  assert.equal(env.notes.get('schedule.md'), before);
  assert.equal(env.writes.length, 0);
});

test('yesterday closeout writes yesterday checklist, review, month and ISO-week records', async () => {
  const env = environment();
  await env.manager.runDailyReset(env.file);
  const success = await env.modal.onSubmit('yesterday review', 'next step', ['gratitude'], '2026-10-21');
  assert.equal(success, true, JSON.stringify(env.errors));
  const live = env.notes.get('schedule.md');
  assert(env.dayCell(live, 21).includes('🟦'));
  assert(env.dayCell(live, 22).includes('-'));
  assert(live.includes('> - [ ] work'));
  const week = env.notes.get('archive/2026/Weekly/2026-W43.md');
  assert(week.includes('**2026-10-21'));
  assert(week.includes('yesterday review'));
  assert(!week.includes('**2026-10-22'));
  const monthly = env.notes.get('archive/2026/Q4/10/2026-10.md');
  assert(env.dayCell(monthly, 21).includes('🟦'));
});

test('default honours midnight offset but explicit date is not shifted again', async () => {
  const env = environment({wall:'2026-10-22 02:00'});
  await env.manager.runDailyReset(env.file);
  assert.equal(env.modal.closingDate, '2026-10-21');
  assert.equal(await env.modal.onSubmit('review', '', [], '2026-10-21'), true);
  assert(env.dayCell(env.notes.get('schedule.md'),21).includes('🟦'));
  assert(env.dayCell(env.notes.get('schedule.md'),20).includes('-'));
});

test('new-month yesterday closeout keeps prior month until explicitly advancing', async () => {
  const env = environment({wall:'2026-11-01 10:00'});
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('month end', '', [], '2026-10-31'), true);
  assert(env.notes.get('schedule.md').includes('month:2026-10'));
  assert(env.dayCell(env.notes.get('schedule.md'),31).includes('🟦'));
  assert(env.notes.has('archive/2026/Q4/10/2026-10.md'));
  assert(!env.notes.has('archive/2026/Q4/11/2026-11.md'));
});

test('closing an archived month preserves active checklist and stats exactly', async () => {
  const old = schedule('2026-10');
  const current = schedule('2026-11');
  const env = environment({wall:'2026-11-01 10:00',source:current,archive:{'archive/2026/Q4/10/2026-10.md':old}});
  const tableBefore = env.utils.getChecklistTable(current);
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('late October', '', [], '2026-10-31'), true, JSON.stringify(env.errors));
  const live = env.notes.get('schedule.md');
  assert.equal(env.utils.getChecklistTable(live),tableBefore);
  assert(live.includes('month:2026-11'));
  assert(live.includes('Existing statistics for 2026-11'));
  const archived = env.notes.get('archive/2026/Q4/10/2026-10.md');
  assert(env.dayCell(archived,31).includes('🟦'));
  assert(env.dayCell(archived,1).includes('🟩'));
  assert.equal(env.settings.lastActiveMonth,'2026-11');
});

test('advancing to a new month archives old table without relabeling its rows', async () => {
  const env = environment({wall:'2026-11-01 10:00'});
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('new month', '', [], '2026-11-01'), true);
  assert(env.dayCell(env.notes.get('archive/2026/Q4/10/2026-10.md'),1).includes('🟩'));
  assert(env.dayCell(env.notes.get('archive/2026/Q4/11/2026-11.md'),1).includes('🟦'));
  assert(env.notes.get('schedule.md').includes('month:2026-11'));
  assert.equal(env.settings.lastActiveMonth,'2026-11');
  assert.equal(env.dayCell(env.notes.get('schedule.md'),31),undefined);
});

test('year and ISO-week boundaries use selected date', async () => {
  const env = environment({wall:'2027-01-01 12:00',source:schedule('2026-12')});
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('year end', '', [], '2026-12-31'), true);
  assert(env.notes.has('archive/2026/Q4/12/2026-12.md'));
  assert(env.notes.get('archive/2026/Weekly/2026-W53.md').includes('**2026-12-31'));
  assert(!env.notes.has('archive/2027/Q1/01/2027-01.md'));
});

test('Sunday closeout on Monday uses Sunday routine reset and week archive', async () => {
  const env = environment({wall:'2026-10-19 10:00',source:schedule('2026-10',true)});
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('Sunday', '', [], '2026-10-18'), true);
  assert(env.notes.get('archive/2026/Weekly/2026-W42.md').includes('**2026-10-18'));
  assert(env.notes.get('schedule.md').includes('data-weekly-reset="2026-10-25"'));
  assert(env.dayCell(env.notes.get('schedule.md'),18).includes('🟦'));
});

test('leap day works, impossible and future dates are rejected before any write', async () => {
  const leap = environment({wall:'2028-03-01 10:00',source:schedule('2028-02')});
  await leap.manager.runDailyReset(leap.file);
  assert.equal(await leap.modal.onSubmit('', '', [], '2028-02-29'), true);
  assert(leap.dayCell(leap.notes.get('schedule.md'),29).includes('🟦'));
  for(const date of ['2026-02-29','2026-10-32','2026-10-23','']) {
    const env = environment();await env.manager.runDailyReset(env.file);
    assert.equal(await env.modal.onSubmit('', '', [], date),false);
    assert.equal(env.writes.length,0);
  }
});

test('selected date persists in draft and restores with review text', async () => {
  const env = environment();await env.manager.runDailyReset(env.file);
  env.modal.closingDate='2026-10-21';env.modal.review='draft review';env.modal.saveDraft();
  await env.manager.runDailyReset(env.file);
  assert.equal(env.modal.closingDate,'2026-10-21');
  assert.equal(env.modal.review,'draft review');
});

test('header date opens date picker; selected date changes and submits', async () => {
  const env = environment();await env.manager.runDailyReset(env.file);env.modal.onOpen();
  const elements=env.modal.contentEl.all();
  const header=elements.find(e=>e.cls==='myworld-daily-closing-date');
  assert.equal(header.textContent,'22일');
  header.click();
  const picker=elements.find(e=>e.type==='date');
  assert(picker.pickerOpened);
  picker.value='2026-10-21';picker.events.change();
  assert.equal(header.textContent,'21일');
  assert.equal(env.modal.closingDate,'2026-10-21');
  let received;
  env.modal.onSubmit=async(...args)=>{received=args;return true;};
  await elements.find(e=>e.text===env.ctx.t('modal_submit_btn','ko')).click();
  assert.equal(received[3],'2026-10-21');assert(env.modal.closed);
});

test('failed submit keeps dialog and date draft available for retry', async () => {
  const env = environment();await env.manager.runDailyReset(env.file);env.modal.onOpen();
  env.modal.onSubmit=async()=>false;
  const submit=env.modal.contentEl.all().find(e=>e.text===env.ctx.t('modal_submit_btn','ko'));
  await submit.click();
  assert(!env.modal.closed);assert(!submit.disabled);assert(!env.modal.submitted);
  assert(env.storage.get('myworld-task-manager:daily-reset:schedule.md').closingDate);
});

test('successful UI submission clears draft without recreating it on close', async () => {
  const env = environment();await env.manager.runDailyReset(env.file);env.modal.onOpen();
  env.modal.closingDate='2026-10-21';env.modal.review='saved';
  await env.modal.contentEl.all().find(e=>e.text===env.ctx.t('modal_submit_btn','ko')).click();
  assert(env.modal.closed);
  assert.equal(env.storage.get('myworld-task-manager:daily-reset:schedule.md'),null);
});

test('external checklist edit while modal is open prevents resetting data', async () => {
  const env = environment();await env.manager.runDailyReset(env.file);
  env.notes.set('schedule.md',env.notes.get('schedule.md').replace('| 1 | 🟩 |','| 1 | 🟥 |'));
  assert.equal(await env.modal.onSubmit('', '', [], '2026-10-21'),false);
  assert.equal(env.writes.length,0);
});

test('monthly reset carries A+ history across month and year boundaries', async () => {
  for (const month of ['2026-10','2026-12']) {
    const wall=moment(month+'-01').add(1,'month').format('YYYY-MM-DD')+' 12:00';
    const source=schedule(month).replace('> ## Focus','> ## <span data-record-key="Focus" data-recent-score="A+">Focus</span>')
      .replace('| 1 | 🟩 |','| 1 | - |')
      .replace(`| ${moment(month+'-01').daysInMonth()-1} | - |`, `| ${moment(month+'-01').daysInMonth()-1} | 🟦 |`)
      .replace(`| ${moment(month+'-01').daysInMonth()} | - |`, `| ${moment(month+'-01').daysInMonth()} | 🟦 |`);
    const env=environment({wall,source});env.utils.documentBackups={save:async()=>{}};
    assert.equal(await env.manager.runMonthlyResetAndArchive(env.file,async()=>{}),true,JSON.stringify(env.errors));
    const live=env.notes.get('schedule.md');
    assert(live.includes('data-recent-score="A+"'));
    const table=env.utils.getChecklistTable(live).split('\n');
    assert(!table.some(row=>row.includes('🟦')));
    const corrected=table.map(row=>row.replace(/\|\s*1\s*\|\s*-\s*\|/,'| 1 | 🟥 |'));
    const scores=await env.utils.getRecentRoutineScores(corrected[0],corrected.slice(2),moment(wall,'YYYY-MM-DD HH:mm'));
    assert.equal(scores.grades.get('Focus'),'D');
  }
});


test('daily reset resumes every partial write and restart without duplicate records',async()=>{
 const baseline=environment();await baseline.manager.runDailyReset(baseline.file);assert.equal(await baseline.modal.onSubmit('review','step',[],'2026-10-21'),true);
 for(let failAt=1;failAt<=baseline.writes.length;failAt++)for(const afterWrite of [false,true]){
  const env=environment();let calls=0;
  const create=env.app.vault.create,save=env.manager.fileManager.saveIfChanged;
  const fault=fn=>async(...args)=>{const fail=++calls===failAt;if(fail&&!afterWrite)throw Error('disk');const result=await fn(...args);if(fail)throw Error('crash after write');return result;};
  env.app.vault.create=fault(create);env.manager.fileManager.saveIfChanged=fault(save);
  await env.manager.runDailyReset(env.file);assert.equal(await env.modal.onSubmit('review','step',[],'2026-10-21'),false);
  assert(await env.manager.getRecovery().pending());
  env.app.vault.create=create;env.manager.fileManager.saveIfChanged=save;
  const restarted=new env.ctx.ResetManager(env.app,env.settings,env.utils,env.manager.dateManager,env.manager.fileManager);
  assert.equal(await restarted.recoverDailyReset(),true);assert(!await restarted.getRecovery().pending());
  assert.deepEqual([...env.notes].sort(),[...baseline.notes].sort());
 }
});

test('recovery journal failure touches no notes; external changes block resume intact',async()=>{
 const env=environment(),before=[...env.notes];const write=env.app.vault.adapter.write;
 env.app.vault.adapter.write=async()=>{throw Error('journal disk');};
 await env.manager.runDailyReset(env.file);assert.equal(await env.modal.onSubmit('r','s',[],'2026-10-21'),false);assert.deepEqual([...env.notes],before);
 env.app.vault.adapter.write=write;
 const save=env.manager.fileManager.saveIfChanged;env.manager.fileManager.saveIfChanged=async()=>{throw Error('final note disk');};
 assert.equal(await env.modal.onSubmit('r','s',[],'2026-10-21'),false);
 env.manager.fileManager.saveIfChanged=save;env.notes.set('schedule.md',env.notes.get('schedule.md')+'external edit');
 const changed=[...env.notes];await assert.rejects(env.manager.recoverDailyReset(),/외부 수정/);assert.deepEqual([...env.notes],changed);assert(await env.manager.getRecovery().pending());
});

test('settings failure keeps journal and retries only finalization',async()=>{
 const env=environment();env.manager.persistSettings=async()=>{throw Error('settings');};
 await env.manager.runDailyReset(env.file);assert.equal(await env.modal.onSubmit('r','s',[],'2026-10-21'),false);
 const written=env.writes.length;env.manager.persistSettings=async()=>{};assert(await env.manager.recoverDailyReset());assert.equal(env.writes.length,written);
});


test('journal cleanup failure is idempotent and a corrupt journal never writes notes',async()=>{
 const env=environment();const remove=env.app.vault.adapter.remove;env.app.vault.adapter.remove=async()=>{throw Error('cleanup');};
 await env.manager.runDailyReset(env.file);assert.equal(await env.modal.onSubmit('r','s',[],'2026-10-21'),false);
 const written=env.writes.length;env.app.vault.adapter.remove=remove;assert(await env.manager.recoverDailyReset());assert.equal(env.writes.length,written);
 await env.app.vault.adapter.write(env.manager.getRecovery().path,'invalid json');
 const before=[...env.notes];await assert.rejects(env.manager.recoverDailyReset());assert.deepEqual([...env.notes],before);assert(await env.manager.getRecovery().pending());
});

test('resume rejects a concurrent request and retains a newly edited draft',async()=>{
 const env=environment();let release,entered;const started=new Promise(r=>entered=r);
 env.manager.persistSettings=async()=>{entered();await new Promise(r=>release=r);};
 await env.manager.runDailyReset(env.file);const submitting=env.modal.onSubmit('r','s',[],'2026-10-21');await started;
 await assert.rejects(env.manager.recoverDailyReset(),/진행 중/);
 env.storage.set('myworld-task-manager:daily-reset:schedule.md',{review:'new draft'});release();assert(await submitting);
 assert.equal(env.storage.get('myworld-task-manager:daily-reset:schedule.md').review,'new draft');
});

test('a note edited during final settings save keeps the recovery journal', async () => {
  const env = environment();
  let confirmed;
  env.manager.persistSettings = async () => {
    confirmed = env.notes.get(env.file.path);
    env.notes.set(env.file.path, confirmed + '\nexternal edit\n');
  };
  await env.manager.runDailyReset(env.file);
  assert.equal(await env.modal.onSubmit('review','step',[],'2026-10-21'),false);
  assert(await env.manager.getRecovery().pending());
  assert(env.notes.get(env.file.path).endsWith('external edit\n'));
  await assert.rejects(env.manager.recoverDailyReset(), /외부 수정/);
  env.notes.set(env.file.path, confirmed);
  env.manager.persistSettings = async () => {};
  const writes = env.writes.length;
  assert(await env.manager.recoverDailyReset());
  assert.equal(env.writes.length, writes);
  assert(!await env.manager.getRecovery().pending());
});

test('daily closing advances through the writing fields and only submits on the last Enter', async () => {
  const env=environment();
  await env.manager.runDailyReset(env.file);
  env.modal.onOpen();
  const root=env.modal.contentEl;
  const fields=root.querySelectorAll('textarea');
  const step=root.querySelectorAll('input').find(input=>input.type==='text');
  const enter=(target,extra={})=>root.events.keydown({target,key:'Enter',preventDefault(){},stopImmediatePropagation(){},...extra});
  fields[0].focus();
  enter(fields[0],{shiftKey:true});
  assert.equal(root.ownerDocument.activeElement,fields[0]);
  fields.forEach((field,i)=>{enter(field);assert.equal(root.ownerDocument.activeElement,fields[i+1] || step);});
  let submissions=0;
  env.modal.onSubmit=async()=>{submissions++;return true;};
  enter(step,{ctrlKey:true});
  assert.equal(submissions,0);
  enter(step);
  await new Promise(setImmediate);
  assert.equal(submissions,1);
  assert(env.modal.closed);
});
