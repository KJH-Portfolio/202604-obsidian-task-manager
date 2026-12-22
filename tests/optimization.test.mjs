import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import moment from 'moment';
const source=async file=>readFile(new URL('../src/'+file,import.meta.url),'utf8');
const code=await source('vendor/CommonMark.js')+await source('Constants.js')+await source('SegmentGoals.js')+await source('TemplateHelper.js');
const fresh=()=>{const ctx=vm.createContext({console:{warn(){}},__publicField:(obj,key,value)=>obj[key]=value});vm.runInContext(code,ctx);return ctx;};

test('dashboard queries only its configured folder and distinguishes literal importance markers',()=>{
  const ctx=fresh(),helper=new ctx.TemplateHelper({}, {projectDirectory:'work/projects'},{}),script=helper.scRenderJsContent;
  new Function('dv','input',script);
  const expression=script.match(/const pages = dv.pages\((.*?)\).where/)[1];
  assert.equal(vm.runInNewContext(expression),'"work/projects"');
  const important=text=>ctx.readTaskMetadata(text).isImportant;
  for(const text of ['공부 중','요약 정리','ordinary','⭐ 작성 방법'])assert.equal(important(text),false);
  for(const text of ['important ⭐','task [중요]'])assert.equal(important(text),true);
  assert(script.includes('data-task-line='));assert(script.includes('data-task-id='));
  helper.updateSettings({projectDirectory:'new/projects'});assert(helper.scRenderJsContent.includes('new/projects'));
});

test('dashboard uses the overview deadline, weighted plan progress and exact execution bounds',async()=>{
  const ctx=fresh();
  vm.runInContext(await source('TaskUtils.js'),ctx);
  const utils=Object.create(ctx.TaskUtils.prototype);
  const installed=await readFile(new URL('../../../../3. Resource/01.Tools/Obsidian tools/Scripts/scRender.js',import.meta.url),'utf8');
  const template=new ctx.TemplateHelper({}, {}, {}).scRenderJsContent;
  const note=['#   실행 #','- [ ] 고객 기한 : 📅 2026-11-27 확인','###### 세부','- [ ] literal "📅 2026-11-30" 📅 2026-12-04 <!-- myworld-plan:second --> ^exec',
    '# Overview','Period : 📅 2026-12-10 (review 2026-12-07)','# 📅 Plan','- [ ] parent','  - [x] first','  - [ ] second ^second','  - [ ] third','- [x] independent','# 기타','## 실행','- [ ] outside'].join('\n');
  const headings=note.split('\n').flatMap((raw,line)=>{
    const heading=ctx.markdownHeading(raw);
    return heading ? [{heading:heading.title,level:heading.level,position:{start:{line}}}] : [];
  });
  class Tasks extends Array {
    where(predicate){return this.filter(predicate);}
    sort(key){return super.sort((a,b)=>Number(key(a)[0])-Number(key(b)[0]) || key(a)[1]-key(b)[1]);}
  }
  for(const [index,script] of [installed,template,installed,template].entries()){
    const taskRows=Tasks.from(note.split('\n').flatMap((raw,line)=>{
      const task=ctx.parseTaskRow(raw);
      const parent=line>=8 && line<=10 ? 7 : undefined;
      return task ? [{line,parent,text:task.text,status:task.checkState,completed:task.completed,task:true}] : [];
    }));
    taskRows.push({line:2,text:'Ignored number',status:' ',completed:false,task:true,symbol:'1.'});
    const pages=Tasks.from([{file:{path:'1. Project/00.Tasks/Example.md',name:'Example',lists:[{line:5,text:note.split('\n')[5],task:false},...taskRows],tasks:taskRows}}]);
    const spans=[];
    let visible;
    const dv={pages:()=>pages,io:index<2 ? {load:async()=>note} : {},container:{closest:()=>null,dataset:{},addEventListener(){}},
      span:html=>spans.push(html),paragraph:html=>spans.push(html),taskList:tasks=>{visible=tasks;}};
    const app={metadataCache:{getCache:()=>({headings})},plugins:{plugins:{'myworld-task-manager':{utils}}}};
    const render=new Function('dv','input','app','moment','setTimeout',script);
    await render(dv,undefined,app,(...args)=>args.length ? moment(...args) : moment('2026-11-29'),()=>{});
    assert.match(spans.join('\n'),/67% \(2\/5\)/);
    assert.deepEqual(Array.from(visible,task=>task.line),[1,3]);
    assert.match(visible[1].visual,/literal "📅 2026-11-30" <span [^>]+>📅 2026-12-04/);
    if(index<2) assert.match(visible[1].visual,/class="myworld-project-linked"/);
    assert.match(visible[1].visual,/data-task-id="exec"/);
    assert.match(visible[1].visual,/data-task-plan-id="second"/);
    assert.doesNotMatch(visible[1].visual,/myworld-plan:second/);
  }
});

test('dashboard treats children under completed execution parents as done for deadlines without checking them',async()=>{
  const ctx=fresh();
  vm.runInContext(await source('TaskUtils.js'),ctx);
  const utils=Object.create(ctx.TaskUtils.prototype);
  const installed=await readFile(new URL('../../../../3. Resource/01.Tools/Obsidian tools/Scripts/scRender.js',import.meta.url),'utf8');
  const template=new ctx.TemplateHelper({}, {}, {}).scRenderJsContent;
  const today=moment('2026-12-04');
  class DashboardDate extends Date {
    constructor(...args){super(...(args.length ? args : [today.valueOf()]));}
  }
  const lines=['# 개요','- 기한 : 📅 2026-12-01 ~ 2026-12-31','# 계획','- [ ] 계획 남음','# 실행','- [x] 끝낸 부모',
    '\t- 참고 목록','\t\t- [ ] 오래된 자식 📅 2026-12-02','\t\t\t- [ ] 하위 할 일 📅 2026-12-01','- [ ] 실제 일정 📅 2026-12-05'];
  const headings=lines.flatMap((raw,line)=>{const title=ctx.markdownHeading(raw);return title ? [{heading:title.title,level:title.level,position:{start:{line}}}] : [];});
  class Tasks extends Array {
    where(predicate){return this.filter(predicate);}
    sort(key){return super.sort((a,b)=>Number(key(a)[0])-Number(key(b)[0]) || key(a)[1]-key(b)[1]);}
  }
  for(const code of [installed,template]) for(const useSource of [true,false]){
    const rows=Tasks.from(ctx.projectTaskRows(lines),row=>({line:row.lineIndex,text:row.text,status:row.checkState,completed:row.completed,task:true,symbol:row.listMarker}));
    const byLine=new Map(rows.map(row=>[row.line,row]));
    byLine.get(7).parent=6;
    byLine.get(8).parent=7;
    const file={path:'1. Project/00.Tasks/Example.md',name:'Example',tasks:rows,
      lists:[...rows,{line:1,text:lines[1],task:false},{line:6,parent:5,text:'참고 목록',task:false}]};
    const spans=[];
    let result;
    const dv={pages:()=>Tasks.from([{file}]),io:useSource ? {load:async()=>lines.join('\n')} : undefined,
      container:{closest:()=>null,dataset:{},addEventListener(){}},
      span:html=>spans.push(html),paragraph:html=>spans.push(html),taskList:tasks=>{result=tasks;}};
    const app={metadataCache:{getCache:()=>({headings})},plugins:{plugins:{'myworld-task-manager':{utils}}}};
    const render=new Function('dv','input','app','moment','setTimeout','Date',code);
    await render(dv,undefined,app,(...args)=>args.length ? moment(...args) : today.clone(),()=>{},DashboardDate);
    assert.match(spans.join('\n'),/data-callout="warning"/);
    assert.deepEqual(Array.from(result,t=>t.line),[9,5,7,8]);
    for(const child of [byLine.get(7),byLine.get(8)]){
      assert.equal(child.completed,false);
      assert.equal(child.status,' ');
      assert.match(child.visual,/opacity:0\.55/);
      assert.doesNotMatch(child.visual,/\[!\]|myworld-date-clickable/);
    }
    assert.match(byLine.get(9).visual,/myworld-date-clickable/);
  }
});

test('dashboard metadata is deterministic across line endings; writes use the guarded template service',async()=>{
  const ctx=fresh();assert.equal(ctx.managedTaskDashboard('a\r\nb'),ctx.managedTaskDashboard('a\nb'));
  const main=await source('main.js');
  assert(!main.includes('syncManagedTaskDashboard'));
  assert.equal(main.match(/await this\.templateHelper\.syncScRender\(\);/g).length,2);
  assert(main.includes('syncScRender({replaceExisting:true})'));
});

test('date targeting uses exact identities and refuses partial/ambiguous matches',()=>{
  const ctx=fresh(),normalize=line=>line.replace(/📅\s*\d{4}-\d{2}-\d{2}/g,'').replace(/\s*\^[\w-]+$/,'').trim();
  const lines=['- [ ] study 📅 2026-10-25 ^a','- [ ] study more 📅 2026-10-25 ^b','- [ ] study 📅 2026-10-25 ^c'];
  const target={id:'c',date:'2026-10-25',dateIndex:0,text:normalize(lines[2])};
  assert.equal(ctx.resolveTaskDateLine(lines,target,normalize),2);
  assert.throws(()=>ctx.resolveTaskDateLine(lines,{...target,id:null},normalize),/여러 개/);
  assert.throws(()=>ctx.resolveTaskDateLine(lines,{...target,id:'missing'},normalize),/변경/);
  assert.equal(ctx.resolveTaskDateLine(lines,{...target,id:null,line:2,mtime:10},normalize,10),2);
  assert.throws(()=>ctx.resolveTaskDateLine(lines,{...target,id:null,line:2,mtime:10},normalize,11),/여러 개/);
  assert.throws(()=>ctx.resolveTaskDateLine([lines[1]],{...target,id:null},normalize),/변경/);
});

test('date targeting ignores fenced examples and never selects a different date',()=>{
  const ctx=fresh(),normalize=line=>line;
  assert.throws(()=>ctx.resolveTaskDateLine(['```md','- [ ] example 📅 2026-10-25 ^a','```'],{id:'a',date:'2026-10-25',dateIndex:0},normalize),/변경/);
  assert.throws(()=>ctx.resolveTaskDateLine(['- [ ] task 📅 2026-10-26 ^a'],{id:'a',date:'2026-10-25',dateIndex:0},normalize),/변경/);
});

test('linear filtering keeps matching descendants and their parents, preserves editing rows',()=>{
  const ctx=fresh(),items=[{id:'a',content:'parent',indentLevel:0},{id:'b',content:'match',indentLevel:1},{id:'c',content:'peer',indentLevel:0},{id:'d',content:'match done',completed:true,indentLevel:0}];
  const result=ctx.taskFilterVisibility(items,{query:'match'});
  assert.deepEqual([...result.visible],['b','a']);assert.equal(result.completed,1);
  const editing=ctx.taskFilterVisibility(items,{query:'match',editingId:'c',showCompleted:true});
  assert(editing.visible.has('c'));assert(editing.visible.has('d'));
});

test('date rollover refreshes once and UI reactivation catches a sleeping app',()=>{
  const ctx=fresh();let day='2026-10-25',slot=2,renders=0,layouts=0,decorations=0,tick;
  const planRefreshes=[];
  ctx.currentTodoSegment=()=>slot;
  ctx.refreshSchedulePlanBadges=(_,number)=>planRefreshes.push(number);
  ctx.todoLocalDay=()=>day;ctx.window={setInterval:fn=>{tick=fn;return 1;}};ctx.document={hidden:false};ctx.ProjectTaskManagerModal=class {};
  ctx.RebuildDecorations2={of:value=>value};ctx.taskDayViews.add({dom:{isConnected:true},dispatch:()=>decorations++});
  ctx.taskDayEditors.add({contentEl:{isConnected:true},refreshTaskLayout:()=>layouts++});
  const plugin={utils:{isScheduleFile:()=>true},app:{workspace:{getLeavesOfType:()=>[{view:{getMode:()=> 'preview',file:{path:'schedule.md'},previewMode:{rerender:()=>renders++}}}],on:()=>({})}},registerInterval(){},registerEvent(){},registerDomEvent(){}};
  ctx.installTaskDayRefresh(plugin);assert.equal(plugin.checkTaskDay(),false);
  day='2026-10-26';tick();assert.equal(renders,1);assert.equal(layouts,1);assert.equal(decorations,1);
  tick();assert.equal(renders,1);
  slot=3;tick();tick();
  assert.deepEqual(planRefreshes,[3]);assert.equal(renders,1);assert.equal(layouts,1);assert.equal(decorations,2);
  day='2026-10-28';plugin.checkTaskDay();assert.equal(renders,2);
});

const editor=await source('ui/ProjectPlanModal.js');
test('multiline paste enters the task draft immediately and leaves single-line paste native',()=>{
  let onPaste, renders=0, prevented=0;
  const bar={querySelector:()=>({value:'2026-11-29'}),querySelectorAll:()=>[{type:'checkbox',checked:true}]};
  const input={value:"",closest:()=>bar,addEventListener:(_event,fn)=>{onPaste=fn;}};
  const root={querySelectorAll:()=>[input]};
  class TodoManagerModal {}
  const modal=Object.assign(new TodoManagerModal(),{items:[],isNewImportant:true,render(){renders++;}});
  const start=editor.indexOf('    for(const input of root.querySelectorAll(".myworld-todo-add-input"))');
  const end=editor.indexOf('    this.taskKnownItems=',start);
  const context=Object.assign(fresh(),{modal,root,project:false,TodoManagerModal});
  vm.runInContext('(function(){'+editor.slice(start,end)+'}).call(modal)',context);
  const paste=text=>onPaste({clipboardData:{getData:()=>text},preventDefault(){prevented++;}});
  paste('one line');
  assert.equal(prevented,0);
  assert.equal(modal.items.length,0);
  paste('1. first\n- [ ] second\n\n- 2구간: goal');
  assert.equal(prevented,1);
  assert.equal(renders,1);
  assert.deepEqual(Array.from(modal.items,item=>item.content),['first','second','2구간: goal']);
  assert.equal(modal.items[0].date,'2026-11-29');
  assert.equal(modal.items[0].repeatDaily,true);
  assert.equal(modal.items[2].isQuarterGoal,true);
});

test('selection toggle preserves mounted rows, draft cursor and scroll, and clears selection on exit',()=>{
  class Element {
    constructor(options={}) {
      this.options=options;this.events=new Map();this.children=[];this.attrs=new Map();
      const classes=new Set();
      this.classList={toggle:(name,value)=>value?classes.add(name):classes.delete(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)};
    }
    createEl(_tag,options){const el=new Element(options);this.children.push(el);return el;}
    createDiv(options){return this.createEl('div',options);}
    createSpan(){return this.createEl('span');}
    addEventListener(key,fn){this.events.set(key,fn);}
    removeEventListener(key){this.events.delete(key);}
    setAttribute(key,value){this.attrs.set(key,value);}
    getAttribute(key){return this.attrs.get(key);}
  }
  const root=new Element(), toolbar=new Element(), headerActions=new Element(), listRoot=new Element();
  const input={value:'still typing',selectionStart:3,matches:()=>true};
  const row=new Element();
  row.myworldTaskItem={id:'a'};
  root.ownerDocument={activeElement:input,defaultView:new Element()};
  root.contains=node=>node===input || node===row;
  root.querySelectorAll=()=>[row];
  listRoot.scrollTop=118;
  const modal={prepareTaskEditorRow(){},render(){assert.fail('selection should not rebuild the editor');}};
  const start=editor.indexOf('    this.taskSelected ||= new Set();');
  const end=editor.indexOf('    const hiddenAdded=',start);
  vm.runInNewContext('(function(){'+editor.slice(start,end)+'}).call(modal)',{
    modal,root,toolbar,headerActions,listRoot,lists:()=>[[row.myworldTaskItem]],setupTaskDate(){}
  });
  const button=headerActions.children[0],selectionBar=toolbar.children[0];
  let prevented=false;
  button.events.get('pointerdown')({button:0,preventDefault(){prevented=true;}});
  assert(prevented);
  button.events.get('click')();
  assert(root.classList.contains('myworld-selection-mode'));
  assert.equal(button.getAttribute('aria-pressed'),'true');
  selectionBar.children[1].events.get('click')();
  assert.equal(row.getAttribute('data-selected'),'true');
  button.events.get('click')();
  assert.equal(row.getAttribute('data-selected'),'false');
  assert.equal(selectionBar.hidden,true);
  assert.equal(button.getAttribute('aria-pressed'),'false');
  assert.equal(root.ownerDocument.activeElement,input);
  assert.equal(input.value,'still typing');
  assert.equal(input.selectionStart,3);
  assert.equal(listRoot.scrollTop,118);
  modal.taskPointerCleanup();
  assert(!root.events.has('pointerdown'));
});

test('ordinary text typing marks only that row dirty without filtering or rebuilding the list',()=>{
  const ctx=vm.createContext({project:false,proto:{},Set,Map,lists:modal=>[modal.items]});
  const signature=editor.slice(editor.indexOf('  const signature='),editor.indexOf('  const order='));
  const meta=editor.slice(editor.indexOf('  const itemMeta='),editor.indexOf('  proto.queueTaskSecondaryUpdate='));
  const changed=editor.slice(editor.indexOf('  proto.taskItemChanged='),editor.indexOf('  proto.refreshTaskLayout='));
  vm.runInContext(signature+meta+changed+';var getSignature=signature,getMeta=itemMeta;',ctx);
  const item={id:'a',content:'start',completed:false};let layouts=0,secondary=0;
  const modal=Object.assign(Object.create(ctx.proto),{taskOriginalItems:new Map([['a',ctx.getSignature(item)]]),taskChangedItems:new Set(),taskObservedMeta:new Map([['a',ctx.getMeta(item)]]),refreshTaskLayout:()=>layouts++,queueTaskSecondaryUpdate:()=>secondary++});
  for(let i=0;i<200;i++){item.content='typing '+i;modal.taskItemChanged(item);}
  assert.equal(layouts,0);assert.equal(secondary,0);assert.equal(modal.taskChangedItems.size,1);
  item.date='2026-10-25';modal.taskItemChanged(item);assert.equal(layouts,1);
  modal.items=[];modal.taskKnownItems=new Map();modal.taskChangedItems.clear();
  modal.taskItemChanged(item);assert.equal(modal.taskChangedItems.size,0);
});


test('active execution filter includes undated unfinished work and uses filtered empty state',async()=>{
 const text=await source('ui/ProjectTaskManagerModal.js');
 const ctx=Object.assign(fresh(),{window:{moment:value=>moment(value ?? '2026-10-31')},require:()=>({Modal:class {}})});
 vm.runInContext(text,ctx);
 const sections=[{items:[{completed:false}],period:['',''],pct:100},{items:[{completed:false}],period:['2026-11-01','2026-12-01']},{items:[{completed:true}],period:['','']}];
 ctx.modal=Object.assign(Object.create(ctx.ProjectTaskManagerModal.prototype),{projectFilter:'active',projectSections:sections});
 const result=ctx.modal.visibleProjectSections();
 assert.equal(result.length,1);assert.equal(result[0].index,0);
 ctx.modal.projectSections=[sections[2]];assert.equal(ctx.modal.visibleProjectSections().length,0);
});

test('saving a locally edited project path refreshes the dashboard used by script creation',async()=>{
  const main=await source('main.js');
  const method=main.slice(main.indexOf('  async saveSettings() {'),main.lastIndexOf('\n};'));
  const plugin=vm.runInNewContext('({'+method+'})');
  const ctx=fresh(),settings={projectDirectory:'Projects/Old'};
  let generated;
  const helper=new ctx.TemplateHelper({vault:{getAbstractFileByPath:()=>null,create:async(_,text)=>{generated=text;}}},
    settings,{ensureFolder:async()=>{},fileManager:{getFile:()=>null}});
  Object.assign(plugin,{settings,sharedData:{save:async()=>{}},templateHelper:helper});
  settings.projectDirectory='Projects/New';
  await plugin.saveSettings();
  await helper.syncScRender({replaceExisting:true});
  assert(generated.includes('Projects/New'));
  assert(!generated.includes('Projects/Old'));
});
