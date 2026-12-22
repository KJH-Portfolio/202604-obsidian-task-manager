import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('reprocessing weekly routines binds once and folds only task lists',async()=>{
 const source=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
 const start=source.indexOf("        let sectionLabel=callout.querySelector('.myworld-weekly-section-label');");
 const code=source.slice(start,source.indexOf('      }\n      applyRoutineBonusClasses(element);',start));
 function element(tag){
   let classes=new Set();const attrs={},events={};
   return {tagName:tag,attrs,events,get className(){return [...classes].join(' ');},set className(v){classes=new Set(v.split(' '));},
     classList:{add:c=>classes.add(c),contains:c=>classes.has(c),toggle(c,on){if(on)classes.add(c);else classes.delete(c);}},
     setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],addEventListener(k,f){(events[k]??=[]).push(f);},
     querySelectorAll:()=>[],remove(){},nextElementSibling:null};
 }
 let label;const lists=[element('UL'),element('UL')];
 const callout={querySelector:()=>label,querySelectorAll:()=>headings};
 const headings=lists.map(list=>{
   const h=element('H2'),meta=element('SPAN');meta.attrs['data-target']='2';
   h.querySelector=()=>meta;h.closest=()=>callout;h.ownerDocument={createElement:element};
   h.before=x=>{label=x;h.previousElementSibling=x;};h.nextElementSibling=list;return h;
 });
 lists[0].nextElementSibling=headings[1];
 const ctx=vm.createContext({callout,context:{sourcePath:'schedule.md'},weeklyExpanded:new Map(),settings:{language:'ko'}});
 for(let i=0;i<10;i++)vm.runInContext('(function(){'+code+'}).call({settings})',ctx);
 assert.equal(label.events.click.length,1);assert.equal(label.events.keydown.length,1);
 assert(lists.every(l=>l.classList.contains('myworld-weekly-collapsed')));
 const event={preventDefault(){},stopPropagation(){}};
 label.events.click[0](event);
 assert.equal(label.attrs['aria-expanded'],'true');
 assert(lists.every(l=>!l.classList.contains('myworld-weekly-collapsed')));
 label.events.keydown[0]({...event,key:'Enter'});
 assert.equal(label.attrs['aria-expanded'],'false');
 label.events.keydown[0]({...event,key:' '});
 assert.equal(label.attrs['aria-expanded'],'true');
 assert(headings.every(h=>!h.classList.contains('myworld-weekly-collapsed')));
});
