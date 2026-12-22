import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const read = file => readFile(new URL('../src/'+file,import.meta.url),'utf8');
const main = await read('main.js');
const globalHandlers = main.slice(main.lastIndexOf('    this.registerMarkdownPostProcessor',main.indexOf('    const handleRoutineClick')),main.indexOf('    const weeklyExpanded'));
const readingHandlers = main.slice(main.indexOf('    const boundScheduleCheckboxes'),main.indexOf('    this.registerEditorExtension',main.indexOf('    const boundScheduleCheckboxes')));
const sources = await Promise.all(['vendor/CommonMark.js','Constants.js','SegmentGoals.js','SchedulePresentation.js','RoutineSyncEngine.js'].map(read));

function surface(lines, {routine=false, editorMode=false, emptySectionText=false}={}) {
  let text=lines.join('\n'), writes=0, pending;
  const handlers={}, cm={}, win={}, callout={};
  class TFile {path='schedule.md';}
  const file=new TFile();
  const editor={state:{doc:{
    line(i) {
      const lines=text.split('\n'), from=lines.slice(0,i-1).reduce((n,s)=>n+s.length+1,0);
      return {number:i,text:lines[i-1],from,to:from+lines[i-1].length};
    },
    lineAt(pos) {return this.line(text.slice(0,pos).split('\n').length);},
    toString:()=>text
  }},posAtCoords:()=>null,posAtDOM:target=>editor.state.doc.line(target.sourceLine+1).from,dispatch({changes}){
    const edits=Array.isArray(changes) ? changes : [changes];
    for(const {from,to,insert} of [...edits].reverse())text=text.slice(0,from)+insert+text.slice(to);
    writes++;
  }};
  const rows=lines.flatMap((line,i)=>/\[[ xX/]\]/.test(line) ? [{
    sourceLine:i,tagName:'LI',parentElement:{tagName:/^\s*\d+[.)] /.test(line)?'OL':'UL'},isConnected:true,events:{},
    classList:new Set(),checked:/\[[xX]\]/.test(line),
    closest(selector){return selector.includes('routine') && routine ? callout : selector==='li.task-list-item' ? this : null;},
    cloneNode(){return {querySelectorAll:()=>[],textContent:line.replace(/^.*?\[[ xX/]\]\s*/, '').replace(/\s*<!--mw-item:[^>]+-->/,'')};},
    getAttribute:()=> ' ',addEventListener(type,fn){this.events[type]=fn;}
  }] : []);
  for (const row of rows) {
    row.classList.contains=name=>row.classList.has(name);
    row.classList.toggle=(name,on)=>on ? row.classList.add(name) : row.classList.delete(name);
  }
  const targetCount=lines.find(line=>line.includes('data-target='))?.match(/data-target="(\d+)"/)?.[1];
  const heading={tagName:'H2',textContent:'운동',closest:()=>callout,querySelector:selector=>selector==='[data-target]' ? (targetCount ? {getAttribute:()=>targetCount} : null) : {dataset:{routineId:'move'}}};
  callout.querySelectorAll=()=>[heading,...rows];
  const block={dataset:{},classList:{remove(){},add(){},toggle(){}},closest:()=>null,
    querySelectorAll:selector=>selector==='li.task-list-item' ? rows : routine && selector==='.callout[data-callout="routine"]' ? [callout] : []};
  const plugin={settings:{mainSchedulePath:file.path},normalizeTaskTextForMatch:text=>text.trim(),
    registerMarkdownPostProcessor:fn=>handlers.capture=fn,registerDomEvent:(_,type,fn)=>handlers[type]=fn,registerEvent(){},
    app:{workspace:{on(){},getLeavesOfType:()=>[{view:{containerEl:{contains:()=>true},file}}]},
      vault:{getAbstractFileByPath:()=>file,cachedRead:async()=>text}},
    enqueueUiFileWrite(_,job){pending=job();},fileManager:{getActiveViewOrFileText:async()=>text,async saveIfChanged(_,before,after){assert.equal(text,before);text=after;writes++;}}};
  const ctx=vm.createContext({window:win,plugin,import_obsidian17:{TFile},import_view7:{EditorView:{findFromDOM:()=>editor}}});
  for(const source of sources)vm.runInContext(source,ctx);
  ctx.registerReadingTaskProcessor=(_,fn)=>handlers.read=fn;
  vm.runInContext('(function(){'+globalHandlers+readingHandlers+'}).call(plugin)',ctx);
  return {edit(value){text=value;},checked:index=>rows[index].checked,bonusBeforeSnapshot(){
    const snapshot=handlers.capture(block,{sourcePath:file.path,getSectionInfo:()=>({lineStart:0,lineEnd:lines.length-1,text:''})});
    return {bonus:rows.map(row=>row.classList.has('myworld-routine-bonus')),snapshot};
  },async mount(){
    const context={sourcePath:file.path,getSectionInfo:()=>({lineStart:0,lineEnd:lines.length-1,text:emptySectionText ? '' : text})};
    await handlers.capture(block,context);
    await handlers.read(block,context);
  },async click(index,type='click'){
    const row=rows[index];
    const originalChecked=row.checked;
    const target={sourceLine:row.sourceLine,checked:type==='click' ? !originalChecked : originalChecked,
      matches:()=>true,closest:selector=>selector==='.cm-editor' && editorMode ? cm : row.closest(selector)};
    const e={type,target,preventDefault(){this.canceled=true;},stopImmediatePropagation(){this.stopped=true;}};
    handlers[type](e);
    if(!e.stopped)row.events[type]?.(e);
    row.checked=e.canceled ? originalChecked : target.checked;
    await pending;
    return {text,writes};
  }};
}

test('a live preview Todo checkbox keeps the native visual state from its single marker edit',async()=>{
  const text='# Todo\n## 할 일\n- [ ] 읽기\n\t- [ ] 메모';
  const ui=surface(text.split('\n'),{editorMode:true});
  assert.deepEqual(await ui.click(0),{text:text.replace('[ ] 읽기','[x] 읽기'),writes:1});
  assert.equal(ui.checked(0),true);
  assert.equal(ui.checked(1),false);
  assert.deepEqual(await ui.click(0),{text,writes:2});
  assert.equal(ui.checked(0),false);
});

test('replacement routine rows have bonus outlines before asynchronous source capture finishes',async()=>{
 const header='> ## <span data-routine-id="move" data-mode="step" data-target="2">운동</span>';
 for(const marker of [' ','x','/']) {
  const ui=surface(['> [!routine]',header,'> - [x] A','> - [ ] B',`> - [${marker}] C`,'> - [ ] D'],{routine:true});
  const {bonus,snapshot}=ui.bonusBeforeSnapshot();
  assert.deepEqual(bonus,[false,false,true,true]);
  await snapshot;
 }
});

test('reading checkbox changes only the clicked duplicate in a nested numbered list',async()=>{
  const lines=['# Todo','1. [ ] Read more','2. memo','   - [ ] Read','   - [ ] Read'];
  const ui=surface(lines);
  await ui.mount();
  assert.deepEqual(await ui.click(0),{text:lines.join('\n'),writes:0});
  assert.deepEqual(await ui.click(2),{text:lines.slice(0,-1).concat('   - [x] Read').join('\n'),writes:1});
});

test('a queued reading click refuses an ambiguous changed note without saving',async()=>{
  const lines=['# Todo','- [ ] Read','- [ ] Read'];
  const ui=surface(lines);
  await ui.mount();
  ui.edit(['메모',...lines].join('\n'));
  await assert.rejects(ui.click(1),/변경되었습니다/);
  ui.edit(lines.join('\n'));
  assert.equal((await ui.click(1)).writes,1);
});

test('reading and editing apply each routine click once with identical plain, half and cumulative states',async()=>{
  for(const cumulative of [false,true])for(const editorMode of [false,true]){
    const header='> ## <span data-routine-id="move"'+(cumulative?' data-mode="step"':'')+'>운동</span>';
    const lines=['> [!routine]',header,'> - [ ] A','> - [ ] B'];
    const ui=surface(lines,{routine:true,editorMode});
    await ui.mount();
    const expected=(a,b)=>[...lines.slice(0,2),'> - ['+a+'] A','> - ['+b+'] B'].join('\n');
    assert.deepEqual(await ui.click(1),{text:expected(cumulative?'x':' ','x'),writes:1});
    assert.deepEqual(await ui.click(1,'contextmenu'),{text:expected(cumulative?'x':' ','/'),writes:2});
    assert.deepEqual(await ui.click(1,'contextmenu'),{text:expected(cumulative?'x':' ',' '),writes:3});
  }
});

test('a stale routine row follows its ID after a reorder and rename, and ignores a deleted or ambiguous ID',async()=>{
  const header='> ## <span data-routine-id="move">운동</span>';
  for(const editorMode of [false,true])for(const emptySectionText of [false,true]){
    const lines=['> [!routine]',header,'> - [ ] 산책 <!--mw-item:a-->','> - [ ] 산책 <!--mw-item:b-->'];
    const ui=surface(lines,{routine:true,editorMode,emptySectionText});
    await ui.mount();
    const reordered=[...lines.slice(0,2),lines[3],lines[2].replace('산책','걷기')].join('\n');
    ui.edit(reordered);
    assert.deepEqual(await ui.click(0),{text:reordered.replace('[ ] 걷기','[x] 걷기'),writes:1});
    for(const changed of [reordered.replace('mw-item:a','mw-item:b'),reordered.replace('mw-item:b','mw-item:a')]){
      ui.edit(changed);
      assert.deepEqual(await ui.click(0),{text:changed,writes:1});
    }
  }
});
