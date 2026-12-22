// Same-day goal state is held in the note, including hidden completed groups.
// The daily reset clears it; there is no separate completed-goal archive.
function segmentNumber(item) {
  return Number(item.content.match(/^([1-6])구간\s*[:：]/)?.[1]) || null;
}
function segmentTitle(item) {
  return item.content.replace(/^[1-6]구간\s*[:：]\s*/, "");
}
function prepareSegmentItem(item) {
  if (!item.isQuarterGoal) return item;
  delete item.date;
  item.repeatDaily = false;
  item.isImportant = false;
  return item;
}
function currentTodoSegment(now = new Date()) {
  const hour=now.getHours();
  return hour<6 ? null : Math.floor((hour-6)/3)+1;
}
function segmentStatus(items, number, closedSegments = new Set()) {
  const tasks = items.filter(item => item.isQuarterGoal && segmentNumber(item) === number && segmentTitle(item).trim());
  if (!tasks.length) return "empty";
  if (tasks.every(item => item.completed)) return "complete";
  return closedSegments.has(number) ? "closed" : "open";
}
function firstUnfinishedSegment(items, closedSegments = new Set()) {
  const numbers = items.filter(item => item.isQuarterGoal && !item.completed && !closedSegments.has(segmentNumber(item)) && segmentTitle(item).trim())
    .map(segmentNumber).filter(Boolean);
  if(numbers.length)return Math.min(...numbers);
  const used=new Set(items.filter(item=>item.isQuarterGoal && segmentTitle(item).trim()).map(segmentNumber).filter(Boolean));
  if(!used.size)return 1;
  const last=Math.max(...used);
  return [1,2,3,4,5,6].find(number=>number>last && !used.has(number)) ?? [1,2,3,4,5,6].find(number=>!used.has(number)) ?? null;
}
// Kept in the note, alongside pending tasks, so manual closure survives reopening
// and device sync. The daily reset removes the entire goals section.
function readClosedSegments(text) {
  const range = segmentTodoRange(text), closed = new Set();
  if (!range) return closed;
  let inGoals = false;
  for (const line of withoutFencedTasks(text.slice(range.start, range.end).split("\n"))) {
    const heading=markdownHeading(line);
    if (heading?.level===2) inGoals=isSegmentGoalHeading(heading);
    if (!inGoals || !line.startsWith("<!--myworld-closed-segments:")) continue;
    let values;
    try { values = JSON.parse(line.match(/^<!--myworld-closed-segments:(.*?)-->\s*$/)?.[1]); } catch (_) {}
    if (!Array.isArray(values) || values.some(value => !Number.isInteger(value) || value < 1 || value > 6)) {
      throw new Error("구간 마감 정보를 읽지 못했습니다. 원본을 보존하고 저장을 중단합니다.");
    }
    values.forEach(value => closed.add(value));
  }
  return closed;
}
function writeClosedSegments(text, closedSegments) {
  return transformSegmentTodo(text, body => {
    let inGoals = false;
    const visible = withoutFencedTasks(body.split("\n"));
    const lines = body.split("\n").filter((line, index) => {
      const heading=markdownHeading(visible[index]);
      if (heading?.level===2) inGoals=isSegmentGoalHeading(heading);
      return !(inGoals && visible[index].startsWith("<!--myworld-closed-segments:"));
    });
    const numbers = [...closedSegments].sort((a, b) => a - b);
    if (numbers.length) {
      let index = withoutFencedTasks(lines).findIndex(line => isSegmentGoalHeading(markdownHeading(line)));
      if (index < 0) { lines.unshift("## 구간 목표"); index = 0; }
      lines.splice(index + 1, 0, `<!--myworld-closed-segments:${JSON.stringify(numbers)}-->`);
    }
    return lines.join("\n");
  });
}
function moveSegmentItem(items, item, direction) {
  const current = segmentNumber(item), index = items.indexOf(item);
  if (!item.isQuarterGoal || index < 0 || ![-1, 1].includes(direction) || !current || current + direction < 1 || current + direction > 6) return false;
  prepareSegmentItem(item);
  item.content = `${current + direction}구간 : ${segmentTitle(item)}`;
  items.splice(index, 1);
  // Move just this row, not its neighbours or the entire segment.
  let target = -1;
  items.forEach((other, i) => { if (other.isQuarterGoal && segmentNumber(other) === current + direction) target = i; });
  items.splice(target < 0 ? items.length : target + 1, 0, item);
  return true;
}

function segmentTodoRange(text) {
  let offset=frontmatterEnd(text), start=null;
  const lines=text.slice(offset).split("\n"), visible=documentHeadingLines(lines);
  for(const [index,raw] of lines.entries()) {
    const heading=markdownHeading(visible[index]);
    if(heading?.level===1){
      if(start!==null)return {start,end:offset};
      if(/^Todo$/i.test(heading.title))start=Math.min(text.length,offset+raw.length+1);
    }
    offset += raw.length + 1;
  }
  return start === null ? null : { start, end: text.length };
}
function transformSegmentTodo(text, transform) {
  const range = segmentTodoRange(text);
  if (!range) return text;
  const body = text.slice(range.start, range.end);
  const newline = text.slice(0, range.start).endsWith("\r\n") ? "\r\n" : "\n";
  const normalized = body.replace(/\r\n/g, "\n");
  const changed = transform(normalized);
  if (changed === normalized) return text;
  return text.slice(0, range.start) + changed.replace(/\n/g, newline) + text.slice(range.end);
}
function readPendingSegmentLines(body) {
  const lines = body.split("\n"), visible = withoutFencedTasks(lines), pending = [];
  let inGoals = false;
  for (const line of visible) {
    const heading=markdownHeading(line);
    if (heading?.level===2) inGoals=isSegmentGoalHeading(heading);
    if (!inGoals || !line.startsWith("<!--myworld-pending-segments:")) continue;
    const match = line.match(/^<!--myworld-pending-segments:(.*?)-->\s*$/);
    let decoded;
    try { decoded = JSON.parse(decodeURIComponent(match?.[1])); }
    catch (_) { throw new Error("대기 구간 데이터를 읽지 못했습니다. 원본을 보존하고 저장을 중단합니다."); }
    if (!Array.isArray(decoded) || decoded.some(value => typeof value !== "string" || /[\r\n]/.test(value) || !/^\s*-\s*\[[ xX/\-]\]\s*[1-6]구간\s*[:：]/.test(value))) {
      throw new Error("대기 구간 데이터 형식이 올바르지 않습니다. 원본을 확인해 주세요.");
    }
    pending.push(...decoded);
  }
  return pending;
}
function stripPendingSegmentLines(body) {
  const lines = body.split("\n"), visible = withoutFencedTasks(lines);
  let inGoals = false;
  return lines.filter((line, i) => {
    const heading=markdownHeading(visible[i]);
    if (heading?.level===2) inGoals=isSegmentGoalHeading(heading);
    return !(inGoals && visible[i].startsWith("<!--myworld-pending-segments:"));
  }).join("\n");
}
function expandSegmentGoals(text) {
  return transformSegmentTodo(text, body => {
    const pending = readPendingSegmentLines(body);
    if (!pending.length) return stripPendingSegmentLines(body);
    body = stripPendingSegmentLines(body);
    const lines = body.split("\n"), visible = withoutFencedTasks(lines);
    const index = visible.findIndex(line => isSegmentGoalHeading(markdownHeading(line)));
    lines.splice(index + 1, 0, groupQuarterTaskLines(pending).join("\n"));
    return lines.join("\n");
  });
}
function readSegmentGoalGroups(body) {
  const lines = body.split("\n"), visible = withoutFencedTasks(lines);
  const start = visible.findIndex(line => isSegmentGoalHeading(markdownHeading(line)));
  const groups = new Map(), notes = [];
  if (start < 0) return {start,groups};
  let end = start + 1;
  while(end<lines.length && markdownHeading(visible[end])?.level!==2)end++;
  let number = null;
  for (let i = start + 1; i < end; i++) {
    const line = visible[i];
    const heading = line.match(/^- \*\*([1-6])구간\*\*\s*$/);
    if (heading) { number = Number(heading[1]); continue; }
    const task = line.match(/^\s*-\s*\[([ xX/\-])\]\s*(.*?)\r?$/);
    if (!task) { if (lines[i].trim()) notes.push(lines[i]); continue; }
    const prefix = task[2].match(/^([1-6])구간\s*[:：]\s*/);
    const q = prefix ? Number(prefix[1]) : number;
    if (!q) { notes.push(lines[i]); continue; }
    const raw = prefix ? task[2].slice(prefix[0].length) : task[2];
    const title = raw.replace(/\s*📅\s*\d{4}-\d{2}-\d{2}/g, "")
      .replace(/\s*🔁\s*daily(?=\s|$)/gi, "").replace(/\s*(⭐|\[중요\])/g, "").trim();
    if (!title) continue;
    if (!groups.has(q)) groups.set(q, []);
    groups.get(q).push(`- [${task[1]}] ${q}구간 : ${title}`);
  }
  return {lines,start,end,groups,notes};
}
function todoPlannedSegments(text) {
  let expanded;
  try { expanded=expandSegmentGoals(text); }
  catch (_) { return null; }
  const range=segmentTodoRange(expanded);
  return new Set(range ? readSegmentGoalGroups(expanded.slice(range.start,range.end)).groups.keys() : []);
}
function normalizeSegmentGoals(text) {
  text = expandSegmentGoals(text);
  const closedSegments = readClosedSegments(text);
  return transformSegmentTodo(text, body => {
    const {lines,start,end,groups,notes}=readSegmentGoalGroups(body);
    if (start < 0) return body;
    const sorted = [...groups].sort((a, b) => a[0] - b[0]);
    const active = sorted.find(([q, tasks]) => !closedSegments.has(q) && tasks.some(line => !/^- \[[xX]\]/.test(line)))?.[0];
    const shown = active ? groupQuarterTaskLines(groups.get(active)).join("\n") : "";
    // Completed groups stay editable for the current day and reset with goals.
    const pending = sorted.filter(([q]) => q !== active).flatMap(([, tasks]) => tasks);
    const hidden = pending.length ? `<!--myworld-pending-segments:${encodeURIComponent(JSON.stringify(pending)).replace(/-/g, "%2D")}-->` : "";
    const section = [lines[start], shown, ...notes, hidden, ""].filter((value, i, all) => value || i === all.length - 1);
    return [...lines.slice(0, start), ...section, ...lines.slice(end)].join("\n");
  });
}

// Shared calendar-day priority for insertion, manual sorting, and daily closing.
function todoLocalDay(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
}
function todoDateGroup(item,today = todoLocalDay()) {
  if(item.completed)return "complete";
  const date=item.date;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date || ""))return "undated";
  const parsed=new Date(`${date}T12:00:00`);
  if(Number.isNaN(parsed.getTime()) || todoLocalDay(parsed)!==date)return "undated";
  if(date<today)return "overdue";
  if(date===today)return "today";
  const next=new Date(`${today}T12:00:00`);next.setDate(next.getDate()+1);
  return date===todoLocalDay(next) ? "tomorrow" : "later";
}
function compareTodoPriority(a,b,today = todoLocalDay()) {
  const keys=["overdue","today","tomorrow","later","undated","complete"];
  return keys.indexOf(todoDateGroup(a,today))-keys.indexOf(todoDateGroup(b,today)) || Number(!!b.isImportant)-Number(!!a.isImportant);
}
// A chunk contains one contiguous list and any Markdown before it.
function todoTaskChunks(lines) {
  const chunks=[];
  const {items,byLine}=markdownListOutline(lines);
  const plainRoots=new Map(items.filter(item=>!item.parent && !item.task).map(item=>[item.lineIndex,item]));
  let chunk={lines:[],firstTask:0,taskCount:0}, nextTask=0, taskEnd=0, plainEnd=-1;
  const startChunk=()=>{
    if (chunk.lines.length) chunks.push(chunk);
    chunk={lines:[],firstTask:nextTask,taskCount:0};
  };
  const visible=documentHeadingLines(lines);
  for (let i=0;i<lines.length;i++) {
    const task=byLine.get(i), root=plainRoots.get(i);
    if (i===plainEnd || (root && chunk.taskCount) || (i>=taskEnd && !task && lines[i].trim() &&
        (chunk.taskCount || markdownHeading(visible[i])) && i>=plainEnd)) startChunk();
    if (root) plainEnd=root.endLineIndex;
    if (task) {taskEnd=Math.max(taskEnd,task.endLineIndex);chunk.taskCount++;nextTask++;}
    chunk.lines.push(lines[i]);
  }
  if (chunk.lines.length || !chunks.length) chunks.push(chunk);
  return chunks;
}

function todoNewTaskChunk(chunks) {
  const ordinary=chunks.findIndex(chunk=>{
    const heading=markdownHeading(chunk.lines[0] || "");
    return heading?.level===2 && heading.title==="할 일";
  });
  if (ordinary>=0) return ordinary;
  const firstList=chunks.findIndex(chunk=>chunk.taskCount);
  return firstList>=0 ? firstList : chunks.length-1;
}

function todoItemBlocks(items) {
  const blocks=[];
  for (let index=0;index<items.length;) {
    const item=items[index], width=taskIndentWidth(item.rawIndent || "");
    const end=taskSubtreeEnd(items,index);
    blocks.push({item,width,items:items.slice(index,end)});
    index=end;
  }
  return blocks;
}

function sortTodoBlocks(blocks,compare) {
  const sorted=[];
  for (let start=0;start<blocks.length;) {
    const first=blocks[start];
    let end=start+1;
    while (end<blocks.length && blocks[end].width===first.width &&
        blocks[end].item.todoChunk===first.item.todoChunk && blocks[end].item.plainParent===first.item.plainParent) end++;
    sorted.push(...blocks.slice(start,end).sort((a,b)=>compare(a.item,b.item)));
    start=end;
  }
  return sorted;
}

function sortTodoMarkdown(text,today) {
  return transformSegmentTodo(text,body=>{
    const chunks=todoTaskChunks(body.split("\n"));
    let inGoals=false;
    return chunks.map(chunk=>{
      const heading=markdownHeading(chunk.lines[0] || "");
      if (heading?.level===2) inGoals=isSegmentGoalHeading(heading);
      if (inGoals || chunk.taskCount<2) return chunk.lines;
      const rows=projectTaskRows(chunk.lines);
      const roots=rows.filter(row=>!row.parent);
      if (roots.length<2) return chunk.lines;
      const blocks=roots.map(row=>({
        item:{...readTaskMetadata(row.text),completed:row.completed,plainParent:row.plainParent},
        width:row.width, lines:chunk.lines.slice(row.lineIndex,row.endLineIndex)
      }));
      const sorted=sortTodoBlocks(blocks,(a,b)=>compareTodoPriority(a,b,today));
      if (sorted.every((block,i)=>block===blocks[i])) return chunk.lines;
      const output=[];
      let cursor=0;
      roots.forEach((row,index)=>{
        output.push(...chunk.lines.slice(cursor,row.lineIndex));
        output.push(...sorted[index].lines);
        cursor=row.endLineIndex;
      });
      return [...output,...chunk.lines.slice(cursor)];
    }).flat().join("\n");
  });
}
