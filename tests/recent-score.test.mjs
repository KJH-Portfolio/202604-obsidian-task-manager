import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import moment from 'moment';
const files=['i18n.js','vendor/CommonMark.js','Constants.js','SegmentGoals.js','DateManager.js','RoutineSyncEngine.js','TaskUtils.js'];
const code=(await Promise.all(files.map(name=>readFile(new URL('../src/'+name,import.meta.url),'utf8')))).join('\n');
const ctx=vm.createContext({require:()=>({Modal:class{}}),window:{moment},console,__publicField:(o,k,v)=>o[k]=v});vm.runInContext(code,ctx);
const utils=new ctx.TaskUtils({vault:{getAbstractFileByPath:()=>null}},{language:'ko',archiveDirectory:'archive'},{},{});

const evaluate=values=>utils.getDeficientItems('| 날짜 | Focus |',values.map((value,i)=>`| ${i+1} | ${value} |`),moment('2026-10-01').date(Math.max(1,values.length)));
test('B start, bounded 0..3 transitions, no record means no label',()=>{
 assert.equal(evaluate([]).grades.get('Focus'),undefined);
 assert.equal(evaluate(['-']).grades.get('Focus'),undefined);
 assert.equal(evaluate(['🟦']).grades.get('Focus'),'A');
 assert.equal(evaluate(['🟩']).grades.get('Focus'),'A');
 assert.equal(evaluate(['🟨']).grades.get('Focus'),'C');
 assert.equal(evaluate(['🟥']).grades.get('Focus'),'D');
 assert.equal(evaluate(['🟥','🟦']).grades.get('Focus'),'B');
 assert.equal(evaluate(['🟥','🟩']).grades.get('Focus'),'C');
 assert(evaluate(['🟥']).has('Focus'));
 assert(evaluate(['🟥','🟩']).warningItems.has('Focus'));
 assert.equal(evaluate(['🟥','🟥','🟥']).scores.get('Focus'),0);
 assert.equal(evaluate(['🟦','🟦','🟦']).scores.get('Focus'),3);
});
test('A+ requires consecutive blue records; green breaks the blue streak',()=>{
 assert.equal(evaluate(['🟩','🟩']).grades.get('Focus'),'A');
 assert.equal(evaluate(['🟦','-','🟦']).grades.get('Focus'),'B');
 assert.equal(evaluate(['🟩','🟦','🟨']).grades.get('Focus'),'C');
 assert.equal(evaluate(['🟩','🟦','🟨','🟦']).grades.get('Focus'),'A');
 assert.equal(evaluate(['🟩','🟦','🟨','🟦','🟩']).grades.get('Focus'),'A');
});
test('blue streak resets on green and supports numeric archive markers',()=>{
 assert.equal(evaluate(['🟦','🟦']).grades.get('Focus'),'A+');
 assert.equal(evaluate(['🟦','🟦','🟩']).grades.get('Focus'),'A');
 assert.equal(evaluate(['1','1']).grades.get('Focus'),'A+');
});
test('old successes do not expire, chronological replay and same-day correction are deterministic',()=>{
 const result=utils.getDeficientItems('| 날짜 | Focus |',['| 23 | 🟩 |','| 1 | 🟦 |','| 24 | 🟥 |'],moment('2026-10-23'));
 assert.equal(result.grades.get('Focus'),'C');
 const fixed=utils.getDeficientItems('| 날짜 | Focus |',['| 1 | 🟥 |','| 1 | 🟩 |'],moment('2026-10-23'));
 assert.equal(fixed.grades.get('Focus'),'D');
});
test('grade metadata refresh is idempotent and preserves routine identity',()=>{
 const note='> [!routine]\n> ## <span data-routine-id="id" data-record-key="Focus" data-routine-name="Focus" data-mode="step">Focus <span class="routine-cumulative-badge">(누적형)</span></span>\n> - [x] one';
 const grades=evaluate(['🟦','🟦']);
 const out=utils.updateRoutineSectionBold(note,grades);
 assert(out.includes('data-recent-score="A+"'));assert(out.includes('data-mode="step"'));assert(out.includes('data-record-key="Focus"'));
 assert.equal(utils.updateRoutineSectionBold(out,grades),out);
 assert(!utils.updateRoutineSectionBold(out,evaluate([])).includes('data-recent-score'));
});
test('archive replay bridges months/years and current blank cells do not erase archived results',async()=>{
 const file={path:'archive/2026/Q4/12/2026-12.md'};
 utils.app.vault.getFiles=()=>[file,{path:'unrelated/2026-12.md'}];
 utils.fileManager.getActiveViewOrFileText=async()=> '# 체크리스트\n| 날짜 | Other | Focus |\n| :-: | :-: | :-: |\n| 31 | - | 🟥 |\n';
 const result=await utils.getRecentRoutineScores('| 날짜 | Focus |',['| 1 | 🟦 |','| 2 | 🟩 |'],moment('2027-01-02'));
 assert.equal(result.grades.get('Focus'),'A');
 const repeated=await utils.getRecentRoutineScores('| 날짜 | Focus |',['| 1 | 🟦 |','| 2 | 🟩 |'],moment('2027-01-02'));
 assert.equal(repeated.grades.get('Focus'),'A');
});
test('regenerated routine restores grade using planned renamed archive before saving',async()=>{
 const file={path:'archive/2026/Q4/12/2026-12.md'};
 utils.app.vault.getFiles=()=>[file];
 utils.fileManager.getActiveViewOrFileText=async()=>{throw new Error('must use pending archive');};
 const pending=new Map([[file.path,'# 체크리스트\n| 날짜 | Renamed |\n| :-: | :-: |\n| 31 | 🟥 |']]);
 const scores=await utils.getRecentRoutineScores('| 날짜 | Renamed |',[],moment('2027-01-02'),pending);
 assert.equal(scores.grades.get('Renamed'),'D');
 const structure=ctx.RoutineSyncEngine.parseRoutineStructureFromMarkdown('> [!routine]\n> 확언 : 오늘\n> ## <span data-routine-id="same-id" data-record-key="Renamed">Renamed</span>\n> - [x] Do');
 const regenerated=ctx.RoutineSyncEngine.generateRoutineCalloutMarkdown(structure);
 const result=utils.updateRoutineSectionBold(regenerated,scores);
 assert(result.includes('data-recent-score="D"'));
 assert(result.includes('data-routine-id="same-id"'));
});

test('yellow recovers D and preserves C; missed calendar days reset grades',()=>{
 assert.equal(evaluate(['🟥','🟨','🟨']).grades.get('Focus'),'C');
 const score=utils.getDeficientItems('| 날짜 | Focus |',['| 1 | 🟦 |'],moment('2026-10-04'));
 assert.equal(score.grades.get('Focus'),'D');
});
test('explicitly cleared current record overrides same-date archive',async()=>{
 const file={path:'archive/2026/Q4/10/2026-10.md'};
 utils.app.vault.getFiles=()=>[file];
 utils.fileManager.getActiveViewOrFileText=async()=> '# 체크리스트\n| 날짜 | Focus |\n| :-: | :-: |\n| 1 | 🟦 |\n';
 const score=await utils.getRecentRoutineScores('| 날짜 | Focus |',['| 1 | - |'],moment('2026-10-01'));
 assert.equal(score.grades.get('Focus'),undefined);
});
