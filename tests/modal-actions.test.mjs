import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import moment from 'moment';
const source=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
const start=source.indexOf('function decorateTaskManagerActions(');
const end=source.indexOf('\nfor(const Class of',start);
const context=vm.createContext({import_obsidian17:{setIcon:(button,icon)=>{button.icon=icon;button.textContent='';}}});
vm.runInContext(source.slice(start,end),context);
const button=(text,label='',className='')=>({textContent:text,title:label,attrs:{},classList:{add(){},contains:name=>name===className},querySelector(){return this.icon ? {} : null;},getAttribute(key){return this.attrs[key];},setAttribute(key,value){this.attrs[key]=value;},closest(){return null;}});
const run=(buttons,confirm=false)=>context.decorateTaskManagerActions({querySelectorAll:()=>buttons,closest:()=>null,classList:{contains:()=>confirm}});
test('actions preserve distinct navigation, discard and count-bearing choices',()=>{
 const controls=['추가','추가 항목 보기','저장','저장 안 함','3개 추가','기한 해제','삭제'].map(text=>button(text));run(controls);
 assert.equal(controls[0].icon,'plus');assert.equal(controls[1].icon,undefined);
 assert.equal(controls[2].icon,'save');assert.equal(controls[3].icon,undefined);
 assert.equal(controls[4].icon,undefined);assert.equal(controls[5].icon,'calendar-x');assert.equal(controls[6].icon,'trash-2');
 assert.equal(controls[6].attrs['aria-label'],'삭제');run(controls);assert.equal(controls[0].icon,'plus');
});
test('unsaved confirmation retains explicit decision labels',()=>{
 const controls=['저장 후 닫기','저장 안 함','계속 편집'].map(text=>button(text));run(controls,true);
 assert(controls.every(control=>!control.icon));
});
test('the task editor footer keeps the confirm and cancel labels visible',()=>{
 const controls=['취소','확인','Cancel','Confirm'].map(text=>button(text,'','myworld-task-footer-action'));
 run(controls);
 assert.deepEqual(controls.map(control=>control.textContent),['취소','확인','Cancel','Confirm']);
});

test('document and modal calendars stay inside the visual viewport and remove their listeners',async()=>{
  const source=await readFile(new URL('../src/ui/CalendarWidget.js',import.meta.url),'utf8');
  class Element {
    constructor(){this.children=[];this.style={};this.attrs={};this.classList={add(){}};}
    setCssStyles(styles){Object.assign(this.style,styles);}
    appendChild(child){this.children.push(child);}
    addEventListener(){} focus(){} remove(){}
    empty(){this.children=[];}
    setAttribute(name,value){this.attrs[name]=value;}
    getAttribute(name){return this.attrs[name];}
    querySelectorAll(selector){
      return this.children.flatMap(child=>[...(child.className===selector.slice(1)?[child]:[]),...child.querySelectorAll(selector)]);
    }
    getBoundingClientRect(){
      return {width:Math.min(235,parseFloat(this.style.maxWidth)),height:Math.min(260,parseFloat(this.style.maxHeight))};
    }
  }
  for(const taskMode of [false,true]){
    const listeners=()=>({events:new Map(),addEventListener(type,fn){this.events.set(type,fn);},removeEventListener(type){this.events.delete(type);}});
    const viewport=Object.assign(listeners(),{offsetLeft:25,offsetTop:40,width:390,height:300});
    const win=Object.assign(listeners(),{moment,innerWidth:800,innerHeight:600,visualViewport:viewport});
    const doc=Object.assign(listeners(),{defaultView:win,body:new Element(),querySelectorAll:()=>[]});
    const context=vm.createContext({window:win,createDiv:()=>new Element(),createEl:()=>new Element(),t:key=>key});
    vm.runInContext(source.slice(0,source.indexOf('const goalSectionsByDocument')),context);
    context.buildCalendarPopup('2026-12-10',390,320,()=>{},doc,'ko',false,taskMode);
    const popup=doc.body.children[0];
    const checkBounds=()=>{
      const left=parseFloat(popup.style.left),top=parseFloat(popup.style.top),bounds=popup.getBoundingClientRect();
      assert.ok(left>=viewport.offsetLeft+8);
      assert.ok(left+bounds.width<=viewport.offsetLeft+viewport.width-8);
      assert.ok(top>=viewport.offsetTop+8);
      assert.ok(top+bounds.height<=viewport.offsetTop+viewport.height-8);
    };
    checkBounds();
    Object.assign(viewport,{offsetLeft:10,offsetTop:15,width:210,height:180});
    viewport.events.get('resize')();
    checkBounds();
    context.closeTaskCalendar(doc);
    assert.equal(viewport.events.size,0);
    assert.equal(win.events.size,0);
    assert.equal(doc.events.size,0);
  }
});
