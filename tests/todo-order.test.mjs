import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const context=vm.createContext({});
for(const file of ['vendor/CommonMark.js','Constants.js','SegmentGoals.js','SchedulePresentation.js']) {
 vm.runInContext(await readFile(new URL('../src/'+file,import.meta.url),'utf8'),context);
}
test('six date groups follow calendar dates through month/year boundaries',()=>{
 const group=context.todoDateGroup;
 assert.equal(group({date:'2026-12-30'},'2026-12-31'),'overdue');
 assert.equal(group({date:'2026-12-31'},'2026-12-31'),'today');
 assert.equal(group({date:'2027-01-01'},'2026-12-31'),'tomorrow');
 assert.equal(group({date:'2027-01-02'},'2026-12-31'),'later');
 assert.equal(group({},'2026-12-31'),'undated');
 assert.equal(group({date:'2026-02-30'},'2026-12-31'),'undated');
 assert.equal(group({completed:true,date:'2026-12-30'},'2026-12-31'),'complete');
 assert.equal(group({date:'2028-02-29'},'2028-02-28'),'tomorrow');
});
test('Todo Markdown sorts root blocks in each list and leaves embedded Markdown and other sections intact',()=>{
 const today='2026-12-31';
 const linked=['- [ ] today 📅 2026-12-31 ^parent','  - [ ] child','    ~~~md','    - [ ] example','    ~~~'];
 const boundaries=['## 다른 목록','- [ ] task in the other list','# Notes','- [ ] outside 📅 2000-01-01',''];
 const prefix=['# Todo','## 구간 목표','- **1구간**','  - [ ] segment','## 할 일'];
 const todo=['- [ ] no date ⭐','- [ ] later 📅 2027-01-02','- [x] done','- [ ] tomorrow 📅 2027-01-01',...linked,
  '- [ ] today important ⭐ 📅 2026-12-31','- [ ] overdue 📅 2026-12-30'];
 const sorted=['- [ ] overdue 📅 2026-12-30','- [ ] today important ⭐ 📅 2026-12-31',...linked,
  '- [ ] tomorrow 📅 2027-01-01','- [ ] later 📅 2027-01-02','- [ ] no date ⭐','- [x] done'];
 const source=[...prefix,...todo,...boundaries].join('\r\n');
 const expected=[...prefix,...sorted,...boundaries].join('\r\n');
 assert.equal(context.sortTodoMarkdown(source,today),expected);
 assert.equal(context.sortTodoMarkdown(expected,today),expected);
});

test('Todo sorting leaves numbered checkboxes as source context and sorts bullet tasks',()=>{
 const before='# Todo\n할 일 목록\n1. [ ] Keep number\n2) [x] Keep next number\n- [ ] Later\n- [ ] Due 📅 2026-12-01\n';
 const sorted=context.sortTodoMarkdown(before,'2026-12-01');
 assert.equal(sorted,'# Todo\n할 일 목록\n1. [ ] Keep number\n2) [x] Keep next number\n- [ ] Due 📅 2026-12-01\n- [ ] Later\n');
 assert.deepEqual(Array.from(context.projectTaskRows(sorted.split('\n')),r=>r.text),['Due 📅 2026-12-01','Later']);
});

test('preview preserves source order and repeated rendering keeps links to original task lines',()=>{
 class Node {
  constructor(name='li') {this.name=name;this.children=[];this.dataset={};this.attributes={};this.classList={add(){}};this.ownerDocument={createElement:name=>new Node(name)};}
  matches(selector){return this.name==='li' && selector==='li.task-list-item';}
  closest(){return null;}
  querySelector(selector){return this.children.find(n=>n.className==='myworld-todo-date-heading') || null;}
  querySelectorAll(selector){
   if(this.name==='block')return list.querySelectorAll(selector);
   if(selector==='li.task-list-item')return this.children.flatMap(node=>[...(node.name==='li' ? [node] : []),...node.querySelectorAll(selector)]);
   return [];
  }
  setAttribute(key,value){this.attributes[key]=value;}
  insertBefore(node){node.parent=this;this.children.unshift(node);}
  appendChild(node){if(node.parent)node.parent.children.splice(node.parent.children.indexOf(node),1);node.parent=this;this.children.push(node);}
  remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);}
 }
 const list=new Node('ul'),block=new Node('block');
 const regular=new Node(),important=new Node(),completed=new Node(),child=new Node(),duplicate=new Node();
 regular.id='regular';important.id='important';completed.id='completed';duplicate.id='duplicate';
 const nested=new Node('ul');nested.appendChild(child);important.appendChild(nested);
 for(const item of [regular,completed,important,duplicate])list.appendChild(item);
 const source='# Todo\n## 할 일\n- [ ] task\n- [x] completed\n- [ ] task ⭐ 📅 2026-11-29\n  - [ ] child\n- [ ] task\n';
 const render=()=>context.mapTodoPreviewRows(block,{lineStart:2,lineEnd:6,text:source},source,source.split('\n'));
 render();render();
 assert.deepEqual(list.children.map(item=>item.id),['regular','completed','important','duplicate']);
 assert.deepEqual(important.children,[nested]);
 const resolve=(text,item)=>context.resolvePresentedTodoLine(text,text.split('\n'),item.myworldTodoSource);
 assert.equal(resolve(source,important),4);
 assert.equal(resolve(source,child),5);
 assert.equal(resolve(source,duplicate),6);
 assert.equal(resolve('메모\n'+source,important),5);
 assert.equal(resolve('메모\n'+source,duplicate),-1);
});

test('bullet checklists within numbered context keep duplicate and prefix titles bound to the clicked section',()=>{
 const lines=['# Todo','## 오전','- [ ] 읽기 연습','- [ ] 읽기','## 오후','1. 참고','   - [ ] 읽기','   - [ ] 읽기 연습 ^stable'];
 const source=lines.join('\r\n');
 const rows=[{closest:()=>null},{closest:()=>null}];
 const block={closest:()=>null,querySelectorAll:()=>rows};
 const map=()=>context.mapTodoPreviewRows(block,{lineStart:5,lineEnd:7,text:source},source,source.split('\n'));
 map();
 const resolve=(text,row)=>context.resolvePresentedTodoLine(text,text.split('\n'),row.myworldTodoSource);
 assert.equal(resolve(source,rows[0]),6);
 const changed=['메모',...lines].join('\r\n').replace('읽기 연습 ^stable','책 ^stable');
 assert.equal(resolve(changed,rows[0]),7);
 assert.equal(resolve(changed,rows[1]),8);
 assert.equal(resolve(changed+'\r\n   - [ ] 읽기',rows[0]),-1);
 assert.equal(resolve(changed+'\r\n   + [ ] 읽기',rows[0]),-1);
 assert.equal(resolve(lines.slice(0,5).join('\r\n'),rows[0]),-1);
 context.mapTodoPreviewRows(block,{lineStart:1,lineEnd:1,text:source},source,source.split('\n'));
 assert.equal(rows[0].myworldTodoSource,undefined);
});

test('empty render context verifies the visible task before trusting cached line positions',()=>{
 const row={closest:()=>null,cloneNode:()=>({textContent:'Read',querySelectorAll:()=>[]})};
 const block={closest:()=>null,querySelectorAll:()=>[row]};
 const map=title=>{
   const lines=['# Todo','- [ ] '+title];
   context.mapTodoPreviewRows(block,{lineStart:1,lineEnd:1,text:''},lines.join('\n'),lines,text=>text.replace(/^- \[ \] /,''));
 };
 map('Read');assert.equal(row.myworldTodoSource.line,1);
 map('Read more');assert.equal(row.myworldTodoSource,undefined);
});

test('rerendering only the list refreshes a reused goal heading from the latest note',async()=>{
 const source=segment=>`# Todo\n## 구간 목표\n- **${segment}구간**\n\t- [ ] task\n## 할 일\n`;
 let text=source(4);const badge={textContent:'3구역',dataset:{myworldSourcePath:'schedule.md'},remove(){this.removed=true;}};
 const root={querySelectorAll:()=>[badge]};
 const element={closest:()=>root,querySelectorAll:()=>[],querySelector:()=>null,dataset:{},classList:{remove(){},add(){},toggle(){}}};
 const plugin={app:{vault:{getAbstractFileByPath:()=>({}),cachedRead:async()=>text}}};
 const render=()=>context.applySchedulePresentation(element,{sourcePath:'schedule.md',getSectionInfo:()=>({lineStart:2,lineEnd:3,text:source(3)})},plugin);
 await render();assert.equal(badge.textContent,'4구역');
 text=source(5);await render();assert.equal(badge.textContent,'5구역');
 text='# Todo\n## 할 일\n';await render();assert.equal(badge.removed,true);
});
test('goal badge synchronization stays within the current pane and source file',()=>{
 const own={textContent:'3구역',dataset:{myworldSourcePath:'a.md'}},embedded={textContent:'2구역',dataset:{myworldSourcePath:'b.md'}};
 context.syncScheduleSegmentBadges({closest:()=>({querySelectorAll:()=>[own,embedded]})},'a.md',[{kind:'todo',segment:'4'}]);
 assert.equal(own.textContent,'4구역');assert.equal(embedded.textContent,'2구역');
});

test('schedule plan notice follows the current slot, including after a list-only rerender',async()=>{
 const heading={ownerDocument:{createElement:()=>({dataset:{}})},querySelector:()=>badge,appendChild:child=>{badge=child;}};
 let badge;
 const root={querySelectorAll:selector=>selector.includes('myworld-segment-plan-status') && badge ? [badge] : []};
 const element=hasHeading=>({dataset:{},closest:()=>root,querySelectorAll:()=>[],querySelector:selector=>hasHeading && selector==='h1' ? heading : null,
   classList:{toggle(){}}});
 let text='# Todo\n## 할 일\n- [ ] ordinary';
 const plugin={settings:{language:'ko'},app:{vault:{getAbstractFileByPath:()=>({}),cachedRead:async()=>text}}};
 const sourcePath='schedule.md';
 const render=(line,hasHeading)=>context.applySchedulePresentation(element(hasHeading),{sourcePath,getSectionInfo:()=>({lineStart:line,lineEnd:line,text})},plugin);
 const clock=context.currentTodoSegment;
 try {
   context.currentTodoSegment=()=>3;
   await render(0,true);
   assert.equal(badge.textContent,'계획 필요');
   assert.equal(badge.hidden,false);
   assert.equal(badge.title,'3구역');
   text=context.normalizeSegmentGoals('# Todo\n## 구간 목표\n- **1구간**\n\t- [ ] earlier\n- **3구간**\n\t- [x] already done\n## 할 일\n');
   assert(!text.includes('**3구간**'));
   await render(2,false);
   assert.equal(badge.hidden,true);
   context.refreshSchedulePlanBadges(root,4);
   assert.equal(badge.hidden,false);
   assert.equal(badge.title,'4구역');
   context.refreshSchedulePlanBadges(root,null);
   assert.equal(badge.hidden,true);
   text='# Todo\n## 할 일\n- [ ] ordinary';
   await render(2,false);
   assert.equal(badge.hidden,false);
 } finally { context.currentTodoSegment=clock; }
});

test('a replacement routine callout keeps its panel styling while the latest file read is pending',async()=>{
 const text='# 루틴\n> [!routine]\n> ## 운동\n> - [x] 산책\n# Todo\n- [ ] 할 일';
 const classes=new Set();let resolveRead;
 const element={dataset:{},closest:selector=>selector.includes('routine') ? {} : null,querySelectorAll:()=>[],querySelector:()=>null,
   classList:{remove(...names){names.forEach(name=>classes.delete(name));},toggle(name,on){on ? classes.add(name) : classes.delete(name);}}};
 const plugin={app:{vault:{getAbstractFileByPath:()=>({}),cachedRead:()=>new Promise(resolve=>resolveRead=resolve)}}};
 const pending=context.applySchedulePresentation(element,{sourcePath:'schedule.md',getSectionInfo:()=>({lineStart:1,lineEnd:3,text})},plugin);
 assert(classes.has('myworld-panel-piece'));assert(classes.has('myworld-panel-end'));assert.equal(element.dataset.myworldPanel,'routine');
 resolveRead(text);await pending;assert(classes.has('myworld-panel-piece'));assert(classes.has('myworld-panel-end'));
});

test('checked Todo lists keep their panel and goal spacing before a replacement block is attached',async()=>{
 const before='# Todo\n## 구간 목표\n- **1구간**\n\t- [ ] Goal\n## 할 일\n- [ ] Todo';
 const block=()=>{
   const classes=new Set();
   return {classes,dataset:{},closest:()=>null,querySelectorAll:()=>[],querySelector:selector=>selector===':scope > ul' ? {} : null,
     classList:{toggle(name,on){on ? classes.add(name) : classes.delete(name);}}};
 };
 const path='schedule.md';
 const plugin={app:{vault:{getAbstractFileByPath:()=>({}),cachedRead:async()=>before}}};
 const section=(lineStart,lineEnd,text)=>({sourcePath:path,getSectionInfo:()=>({lineStart,lineEnd,text})});
 await context.applySchedulePresentation(block(),section(5,5,before),plugin);

 for(const [from,to,goal] of [[2,3,true],[5,5,false]]) {
   const element=block();
   let resolveRead;
   plugin.app.vault.cachedRead=()=>new Promise(resolve=>resolveRead=resolve);
   const metadata=section(from,to,'');
   context.prepareScheduleBlockLayout(element,metadata,plugin);
   assert.equal(element.dataset.myworldPanel,'todo');
   assert(element.classes.has('myworld-panel-piece'));
   assert.equal(element.classes.has('myworld-panel-end'),!goal);
   assert.equal(element.classes.has('myworld-goal-list-piece'),goal);
   const pending=context.applySchedulePresentation(element,metadata,plugin);
   resolveRead(before.replace(goal ? '[ ] Goal' : '[ ] Todo',goal ? '[x] Goal' : '[x] Todo'));
   await pending;
   assert.equal(element.classes.has('myworld-goal-list-piece'),goal);
 }
});

test('date controls can distinguish segment goals from ordinary Todo lines',()=>{
 const lines=['# Todo','## 구간 목표','- **2구간**','  - [ ] goal','## 할 일','- [ ] regular'];
 const sections=context.schedulePresentationIndex(lines.join('\n'));
 assert(context.isTodoGoalLine(sections,3));
 assert(!context.isTodoGoalLine(sections,5));
});

test('reading and Todo section lookup ignore hidden headings and accept decorated headings',()=>{
 const lines=['  # Todo ###','%%','# hidden','%%',' ## 구간 목표 ##','### detail',
   '- **2구간**','  - [ ] goal','## 할 일 ##','- [ ] regular','# after','- [ ] outside'];
 const text=lines.join('\r\n'), sections=context.schedulePresentationIndex(text);
 assert.equal(sections[0].segment,'2');
 assert(context.isTodoGoalLine(sections,7));
 assert(!context.isTodoGoalLine(sections,9));
 const {start,end}=context.segmentTodoRange(text);
 assert.equal(text.slice(start,end),lines.slice(1,10).join('\r\n')+'\r\n');
});
