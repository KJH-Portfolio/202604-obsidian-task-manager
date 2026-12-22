// src/Constants.ts
const TASK_LIST_MARKER = String.raw`[-*+]`;
const NUMBERED_CHECKBOX = /^[ \t]*(?:>[ \t]*)*\d{1,9}[.)][ \t]+\[.\](?=[ \t\r]|$)/;
const TASK_PREFIX = String.raw`[ \t]*(?:>[ \t]*)*${TASK_LIST_MARKER}[ \t]+`;
var REGEX = {
  EXTRACT_ID: /^(.*?)(?:\s+\^([a-zA-Z0-9-]+))?\s*$/,
  TASK_LINE: new RegExp(String.raw`^(${TASK_PREFIX.trimEnd()})\[(.)\](?:[ \t]+(.*)|$)`),
  MATCH_TASK: new RegExp(String.raw`^${TASK_PREFIX}\[.\](?=[ \t]|$)`),
  MATCH_TASK_COMPLETED: new RegExp(String.raw`^${TASK_PREFIX}\[[xX]\](?=[ \t]|$)`),
  MATCH_TASK_CLOSED: new RegExp(String.raw`^${TASK_PREFIX}\[[xX-]\](?=[ \t]|$)`),
  STATUS_MATCH: new RegExp(String.raw`^${TASK_PREFIX}\[(.)\](?=[ \t]|$)`),
  TASK_MARKER_CAPTURE: new RegExp(String.raw`^(${TASK_PREFIX}\[)(.)(\])(?=[ \t]|$)`),
  DATE_LABEL: /📅\s*\d{4}-\d{2}-\d{2}/,
  REPEAT_DAILY: /(?:^|\s)🔁\s*daily(?=\s|$)/i,
  TOP_HEADING_START: /^#+\s+/,
  PLAN_HEADER: /^#[ \t]+(?:📅[ \t]*)?(계획|Plan)$/i,
  TODO_HEADER: /(?:^|\n)#\s+Todo(?=\n|$)/i,
  INDENT: /^\s*(?:>\s*)*/
};

const TASK_ROW = new RegExp(String.raw`^([ \t]*)(${TASK_LIST_MARKER})([ \t]+)\[(.)\](?:[ \t]+(.*)|$)`);
function parseTaskRow(line) {
  if (typeof line!=="string") return null;
  const match = TASK_ROW.exec(line.replace(/\r$/, ""));
  if (!match) return null;
  const [,rawIndent,listMarker,markerSpace,checkState,text=""] = match;
  return {rawIndent,listMarker,markerSpace,checkState,text,completed:/^[xX]$/.test(checkState)};
}

function taskIndentWidth(indent, column=0) {
  const start=column;
  for (const char of indent) column += char === "\t" ? 4 - column % 4 : 1;
  return column-start;
}

function rebaseTaskLine(line, before, after) {
  if (before===after || !line.trim()) return line;
  const indent=line.match(/^[ \t]*/)[0];
  const desired=Math.max(0,taskIndentWidth(indent)-taskIndentWidth(before)+taskIndentWidth(after));
  if (indent.startsWith(before)) {
    const next=after+indent.slice(before.length);
    if (taskIndentWidth(next)===desired) return next+line.slice(indent.length);
  }
  return " ".repeat(desired)+line.slice(indent.length);
}

// Source lines are authoritative, including edits that Obsidian has not indexed yet.
let taskBlockParser;
function taskMarkdownWalker(lines) {
  taskBlockParser ||= createTaskMarkdownParser();
  const walker=taskBlockParser.parse(lines.join("\n")).walker();
  taskBlockParser.doc=taskBlockParser.lastMatchedContainer=taskBlockParser.oldtip=null;
  taskBlockParser.refmap={};
  taskBlockParser.currentLine="";
  return walker;
}

function maskTaskComment(lines, {start,end}) {
  const placeholder=lines[start].match(/^[ \t]*/)[0]+"<!-- -->";
  lines.fill(placeholder,start,end);
}

function obsidianTaskCommentRanges(lines) {
  const ranges=[];
  let input, opaque;
  for (let index=0;index<lines.length;index++) {
    const opener=/^[ \t]*%%/.exec(lines[index]);
    if (!opener) continue;
    input ||= lines.slice();
    if (!opaque) {
      opaque=new Map();
      const walker=taskMarkdownWalker(input);
      for (let event; (event=walker.next());) {
        if (!event.entering || !["code_block","html_block"].includes(event.node.type)) continue;
        const [[first],[last]]=event.node.sourcepos;
        for (let i=first-1;i<last;i++) opaque.set(i,first-1);
      }
    }
    if (opaque.has(index)) continue;

    const start=index;
    let close=lines[index].indexOf("%%",opener[0].length);
    while (close<0 && ++index<lines.length) close=lines[index].indexOf("%%");
    const end=Math.min(index+1,lines.length);
    const range={start,end,standalone:close>=0 && !lines[index].slice(close+2).trim()};
    ranges.push(range);
    maskTaskComment(input,range);
    // A fence or HTML block opened by hidden text may have consumed later lines.
    for (let i=start;i<end;i++) {
      if (opaque.get(i)===i) {opaque=null;break;}
    }
  }
  return ranges;
}

function markdownListOutline(lines, {document=false}={}) {
  const input=lines.slice();
  const comments=obsidianTaskCommentRanges(lines);
  for (const comment of comments) maskTaskComment(input,comment);
  if (document && /^(?:\uFEFF)?---[ \t]*$/.test(input[0] || "")) {
    const body=input.join("\n"), end=frontmatterEnd(body);
    if (end) input.fill("",0,body.slice(0,end).split("\n").length);
  }
  const walker=taskMarkdownWalker(input);
  const items=[], rows=[], byLine=new Map(), headings=new Map(), stack=[];
  let quoteDepth=0, event;
  while ((event=walker.next())) {
    const {node,entering}=event;
    if (node.type==="block_quote") quoteDepth+=entering ? 1 : -1;
    if (entering && node.type==="heading" && node.parent.type==="document") {
      const index=node.sourcepos[0][0]-1, heading=markdownHeading(lines[index]);
      if (heading) headings.set(index,heading);
    }
    if (quoteDepth || node.type!=="item") continue;
    if (!entering) {stack.pop();continue;}
    const lineIndex=node.sourcepos[0][0]-1, line=lines[lineIndex];
    const parent=stack.at(-1);
    let endLineIndex=node.sourcepos[1][0];
    while (endLineIndex>lineIndex+1 && !lines[endLineIndex-1].trim()) endLineIndex--;
    const item={lineIndex,endLineIndex,parent,rawIndent:line.match(/^[ \t]*/)[0],depth:stack.length};
    const task=parseTaskRow(line);
    if (task && !byLine.has(lineIndex) && node.firstChild?.type==="paragraph" &&
        node.firstChild.sourcepos[0][0]===lineIndex+1) {
      const taskParent=parent?.nearestTask;
      const row={...task,lineIndex,endLineIndex,width:taskIndentWidth(task.rawIndent),
        markdownDepth:item.depth, parentIndent:parent?.rawIndent, plainParent:parent && !parent.task ? parent.lineIndex : undefined,
        parent:taskParent,underCompletedParent:Boolean(taskParent?.completed || taskParent?.underCompletedParent),
        indentLevel:taskParent ? taskParent.indentLevel+1 : 0};
      item.task=row;
      rows.push(row);
      byLine.set(lineIndex,row);
    }
    item.nearestTask=item.task || parent?.nearestTask;
    items.push(item);
    stack.push(item);
  }
  return {items,rows,byLine,headings,comments};
}

// Fast path for ordinary ATX headings. Ambiguous indented headings can be inside a list.
function documentHeadingLines(lines) {
  const visible=withoutFencedTasks(lines);
  if (!visible.some(line=>/^ {1,3}#{1,6}(?:[ \t]|$)/.test(line))) return visible;
  const {headings}=markdownListOutline(lines);
  return visible.map((line,index)=>markdownHeading(line) && !headings.has(index) ? "" : line);
}

function projectTaskRows(lines) {
  return markdownListOutline(lines).rows;
}

function markdownTaskPresentation(lines) {
  const tasks=new Map();
  for (const row of markdownListOutline(lines,{document:true}).rows) {
    tasks.set(row.lineIndex,{
      date:readTaskMetadata(row.text).date ?? tasks.get(row.parent?.lineIndex)?.date,
      underCompletedParent:row.underCompletedParent
    });
  }
  return tasks;
}

function frontmatterEnd(text) {
  return text.match(/^(?:\uFEFF)?---[ \t]*\r?\n(?:[^\n]*\n)*?(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/)?.[0].length || 0;
}
function isProjectProgressLine(line) {
  return /^>\s*\*\*(?:\[\[[^\]|]+\|(?:진행도|Progress)\]\]|진행도|Progress)\*\*:\s*(?:\d+%\s*\(\d+\/\d+\)|\*\*🚨 (?:Needs writing|작성 필요)!\*\*)\s*$/i.test(line.trim());
}

function changeTaskMarker(line, marker) {
  return line.replace(REGEX.STATUS_MATCH, prefix => prefix.slice(0,-2) + marker + "]");
}

function markdownHeading(line) {
  const match = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*$)/.exec(line.replace(/\r$/, ""));
  if (!match) return null;
  return {level:match[1].length, title:(match[2] || "").replace(/[ \t]+#+[ \t]*$/, "").trim()};
}
function isSegmentGoalHeading(heading) {
  return heading?.level === 2 && heading.title === "구간 목표";
}
var MARKER_PRI = {
  "!": 1,
  "0": 2,
  "1": 3,
  "2": 4,
  "3": 5,
  "7": 6,
  "": 99
};
var EMOJI_MAP = {
  "1": "\u{1F7E6}",
  "2": "\u{1F7E9}",
  "3": "\u{1F7E8}",
  "4": "\u{1F7E5}"
};
var DATE_FORMATS = {
  DATE_ONLY: "YYYY-MM-DD",
  TIME_ONLY: "HH:mm",
  DATE_TIME: "YYYY-MM-DDTHH:mm",
  ARCHIVE_MONTH: "YYYY-MM",
  ARCHIVE_YEAR: "YYYY",
  ARCHIVE_WEEK: "gggg-[W]ww"
};


// Shared task data: flags are metadata, never part of the editable title.
const TASK_PLAN_LINK_SUFFIX = /[ \t]+<!-- myworld-plan:([a-zA-Z0-9-]+) -->[ \t]*$/;
function taskPlanLink(id) {
  return `<!-- myworld-plan:${id.slice(1)} -->`;
}
function executionPlanId(item) {
  return item.planBlockId || item.blockId; // Legacy execution rows shared the plan's block ID.
}
function taskMetadataSuffix(text) {
  const block = text.match(/(?:^|[ \t]+)\^([a-zA-Z0-9-]+)[ \t]*$/);
  let body = (block ? text.slice(0,block.index) : text).trimEnd();
  const plan = TASK_PLAN_LINK_SUFFIX.exec(body);
  if(plan)body=body.slice(0,plan.index).trimEnd();
  let date, dateToken, importantToken, repeatDaily = false, isImportant = false;
  while (true) {
    const token = /(?:^|[ \t]+)(?:📅[ \t]*(\d{4}-\d{2}-\d{2})|(🔁[ \t]*daily)|(⭐|\[중요\]))$/i.exec(body);
    if (!token) break;
    if (token[1]) {
      if (date) break;
      date = token[1];
      dateToken = token;
    } else if (token[2]) {
      if (repeatDaily) break;
      repeatDaily = true;
    } else {
      if (isImportant) break;
      isImportant = true;
      importantToken = token;
    }
    body = body.slice(0,token.index).trimEnd();
  }
  return {content:body.trim().replace(/<br data-myworld-task-break>/g,"\n"),blockId:block ? "^"+block[1] : undefined,
    planBlockId:plan ? "^"+plan[1] : undefined,date,repeatDaily,isImportant,dateToken,importantToken,planToken:plan};
}
function readTaskMetadata(text) {
  const {content,blockId,planBlockId,date,repeatDaily,isImportant} = taskMetadataSuffix(text);
  return {content,blockId,date,repeatDaily,isImportant,...(planBlockId ? {planBlockId} : {})};
}
function withoutFencedTasks(lines) {
  const comments=obsidianTaskCommentRanges(lines);
  let fence, commentIndex=0;
  const visible = lines.map((line,index)=>{
    const comment=comments[commentIndex];
    if (comment && index>=comment.start) {
      if (index===comment.end-1) commentIndex++;
      return "";
    }
    const quote = line.match(/^[ \t]*(?:>[ \t]*)*/)[0];
    const depth = quote.match(/>/g)?.length || 0;
    const body = line.slice(quote.length);
    const marker = body.match(/^(`{3,}|~{3,})/);
    if (fence && depth < fence.depth) {
      fence=undefined;
    }
    if (fence) {
      if(depth===fence.depth && marker?.[1][0]===fence.delimiter[0] &&
          marker[1].length>=fence.delimiter.length && !body.slice(marker[0].length).trim()){
        fence=undefined;
      }
      return "";
    }
    if(marker){
      fence={start:index,delimiter:marker[1],depth};
      return "";
    }
    return line;
  });
  return visible;
}
function writeTaskMetadata(item) {
  // Keep the checkbox and its metadata on one Markdown source line.
  return item.content.trim().replace(/\r\n?|\n/g, "<br data-myworld-task-break>") + (item.isImportant ? " ⭐" : "") + (item.repeatDaily ? " 🔁 daily" : "") + (item.date ? ` 📅 ${item.date}` : "") +
    (item.planBlockId ? " "+taskPlanLink(item.planBlockId) : "") + (item.blockId ? ` ${item.blockId.startsWith("^") ? item.blockId : "^" + item.blockId}` : "");
}
function taskCheckMarker(item) {
  if (item.completed) return item.checkState === "X" ? "X" : "x";
  return /^[^xX\r\n]$/.test(item.checkState || "") ? item.checkState : " ";
}
function taskLine(item) {
  return `${item.rawIndent ?? "\t".repeat(item.indentLevel || 0)}${item.listMarker || "-"}${item.markerSpace || " "}[${taskCheckMarker(item)}] ${writeTaskMetadata(item)}`;
}
function parsePastedTaskItems(text, defaults={}) {
  // This input turns each nonblank pasted line into a task. Parse the resulting
  // list, so plain titles participate using the marker they will actually receive.
  const source=text.split(/\r?\n/);
  if (source.some(line=>NUMBERED_CHECKBOX.test(line))) return [];
  const lines=source.map(line=>{
    if (!line.trim() || parseTaskRow(line)) return line;
    const [,indent,marker,space,body]=/^([ \t]*)(?:([-*+]|\d{1,9}[.)])([ \t]+))?(.*)$/.exec(line);
    const bullet=/^[-*+]$/.test(marker) ? marker+space : "- ";
    return indent+bullet+"[ ] "+body;
  });
  const rows=projectTaskRows(lines), items=[];
  // Preserve literal/code-like input in the text box when not every line can be converted.
  if (rows.length!==lines.filter(line=>line.trim()).length) return [];
  for (const row of rows) {
    const {content,date,repeatDaily,isImportant}=readTaskMetadata(row.text);
    if (!content) continue;
    items.push({content,completed:row.completed,checkState:row.checkState,listMarker:row.listMarker,
      markerSpace:row.markerSpace,indentLevel:row.indentLevel,rawIndent:row.rawIndent,
      date:date ?? defaults.date,repeatDaily:repeatDaily || defaults.repeatDaily,isImportant:isImportant || defaults.isImportant});
  }
  return items;
}
// Segment goals are generated as a separate list.
function replaceTaskLines(body, lines) {
  const pending = [...lines];
  const source = body.split("\n");
  const visible = withoutFencedTasks(source);
  const result = source.flatMap((line, index) => {
    if (parseTaskRow(visible[index])) return pending.length ? [pending.shift()] : [];
    return [line];
  });
  while (result.length && result.at(-1) === "") result.pop();
  return [...result, ...pending].join("\n") + "\n";
}
function rewriteTaskBlocks(body, items, render=taskLine, deletedRows) {
  return taskBlockEntries(body, items, render, deletedRows).join("\n") + "\n";
}
function taskBlockEntries(body, items, render, deletedRows) {
  // Keep independent Markdown in place and tie indented notes to source tasks.
  const slots=[], notes=[], originalIndents=[], hardBreaks=[], parents=[];
  let lastTask, blanks=[];
  const append=(lines,owner,anchor=lastTask)=>{
    if(!lines.length)return;
    if(owner===undefined || deletedRows?.has(owner))slots.push(...lines);
    else notes.push({owner,anchor,nextSource:originalIndents.length,lines});
  };
  const source=body.split("\n");
  const {byLine}=markdownListOutline(source);
  for(let index=0;index<source.length;index++) {
    const line=source[index];
    if(!line.trim()){blanks.push(line);continue;}
    const task=byLine.get(index);
    while(parents.length && parents.at(-1).end<=index)parents.pop();
    const owner=parents.at(-1)?.index;
    append(blanks,owner);blanks=[];
    if(task) {
      lastTask=originalIndents.length;
      originalIndents.push(task.rawIndent);
      hardBreaks.push(line.match(/ {2,}$/)?.[0] || "");
      slots.push(lastTask);
      parents.push({end:task.endLineIndex,index:lastTask});
      continue;
    } else append([line],owner);
    if(owner===undefined)lastTask=undefined;
  }
  append(blanks);

  const positions=new Map();
  items.forEach((item,index)=>{
    if(Number.isInteger(item.sourceTaskIndex) && originalIndents[item.sourceTaskIndex]!==undefined)positions.set(item.sourceTaskIndex,index);
  });
  const attached=new Map(), subtreeEnds=new Map();
  for(const {owner,anchor,nextSource,lines} of notes) {
    const ownerPosition=positions.get(owner);
    if(ownerPosition===undefined)continue;
    if(!subtreeEnds.has(owner))subtreeEnds.set(owner,taskSubtreeEnd(items,ownerPosition));
    const end=subtreeEnds.get(owner), anchorPosition=positions.get(anchor);
    // A trailing note stays after its original child when that child still belongs to the owner.
    let after=anchorPosition>=ownerPosition && anchorPosition<end ? anchorPosition : end-1;
    if (anchorPosition===undefined) {
      for (let i=ownerPosition+1;i<end;i++) {
        if (items[i].sourceTaskIndex>=nextSource) {after=i-1;break;}
      }
    }
    if(!attached.has(after))attached.set(after,[]);
    const before=originalIndents[owner], current=items[ownerPosition].rawIndent ?? "\t".repeat(items[ownerPosition].indentLevel || 0);
    attached.get(after).push(...lines.map(line=>rebaseTaskLine(line,before,current)));
  }

  const result=[];
  let cursor=0, remaining=positions.size;
  const emit=()=>{
    const item=items[cursor], rendered=render(item);
    // Two or more trailing spaces before a continuation are a Markdown line break.
    const continuation=attached.get(cursor) || [];
    const hardBreak=continuation[0]?.trim() && hardBreaks[item.sourceTaskIndex];
    result.push(typeof rendered==="string" && hardBreak ? rendered+hardBreak : rendered,...continuation);
    cursor++;
  };
  const waitsForInlineSlot=slot=>{
    const anchor=items[cursor]?.inlineSourceTaskIndex;
    return anchor>slot && !positions.has(anchor);
  };
  for(const slot of slots) {
    if(typeof slot!=="number"){result.push(slot);continue;}
    if(positions.has(slot)) {
      while(cursor<items.length && !positions.has(items[cursor].sourceTaskIndex))emit();
      if(cursor<items.length)emit();
      // An inline row follows its preceding task, before the next Markdown heading.
      while(items[cursor]?.insertedInline && !waitsForInlineSlot(slot))emit();
      remaining--;
    } else {
      while(items[cursor]?.inlineSourceTaskIndex===slot)emit();
    }
    if(!remaining)while(cursor<items.length && !waitsForInlineSlot(slot))emit();
  }
  while(result.length && result.at(-1)==="")result.pop();
  while(cursor<items.length)emit();
  return result;
}
function taskSubtreeEnd(items, index) {
  let end = index + 1;
  while (end < items.length && items[end].todoChunk===items[index].todoChunk && items[end].indentLevel > items[index].indentLevel) end++;
  return end;
}
function uniqueTaskItems(items, getId=item=>item.blockId) {
  const byId = new Map(), duplicates = new Set();
  for (const item of items) {
    const id = getId(item);
    if (!id || duplicates.has(id)) continue;
    if (byId.has(id)) {
      duplicates.add(id);
      byId.delete(id);
    } else byId.set(id,item);
  }
  return {byId,duplicates};
}
// Presentation-only ranges: keep completed quarter records in the Markdown.
function completedQuarterRanges(text) {
  const lines=text.split("\n"), visible=documentHeadingLines(lines), result=[];
  let todo=false, goals=false, group=null, offset=0;
  const flush=()=>{
    if(group && group.tasks>0 && group.complete===group.tasks)result.push({from:group.from,to:group.to,quarter:group.quarter});
    group=null;
  };
  for(const [index,line] of visible.entries()) {
    const title=markdownHeading(line);
    if(title?.level===1){flush();todo=/^Todo$/i.test(title.title);goals=false;}
    else if(title?.level===2){flush();goals=todo && isSegmentGoalHeading(title);}
    if(goals) {
      const heading=line.match(/^- \*\*([1-6])구간\*\*\s*$/);
      if(heading){flush();group={quarter:Number(heading[1]),from:offset,to:offset+line.length,tasks:0,complete:0};}
      else if(group) {
        const task=line.match(/^\s+-\s*\[([ xX/\-])\]/);
        if(task){group.tasks++;if(/^[xX]$/.test(task[1]))group.complete++;group.to=offset+line.length;}
        else if(line.trim()){flush();}
      }
    }
    offset+=lines[index].length+1;
  }
  flush();return result;
}
function completedQuarterItems(items) {
  const groups=new Map();
  for(const item of items) {
    if(!item.isQuarterGoal)continue;
    const match=item.content.match(/^([1-6])구간\s*[:：]\s*(.*)$/s);
    if(!match || !match[2].trim())continue;
    if(!groups.has(match[1]))groups.set(match[1],[]);
    groups.get(match[1]).push(item);
  }
  return [...groups.values()].filter(group=>group.every(item=>item.completed)).flat();
}
function groupQuarterTaskLines(lines) {
  const groups=new Map();
  for(const line of lines) {
    const task=parseTaskRow(line);
    const match=task?.text.match(/^([1-6])구간\s*[:：]\s*(.*)$/);
    if (!match) continue;
    const q=Number(match[1]);
    if(!groups.has(q))groups.set(q,[]);
    groups.get(q).push(`\t- [${task.checkState}] ${match[2]}`);
  }
  return [...groups].sort((a,b)=>a[0]-b[0]).map(([q,tasks])=>`- **${q}구간**\n${tasks.join("\n")}`);
}
function splitTodoBody(oldBody) {
  let inGoals=false, goalHeading;
  const goals=[],ordinary=[];
  const lines=oldBody.split("\n"), visible=documentHeadingLines(lines);
  for(const [index,line] of lines.entries()) {
    const heading=markdownHeading(visible[index]);
    if(heading?.level===2) {
      inGoals=isSegmentGoalHeading(heading);
      if(inGoals) {goalHeading ??= line;continue;}
    }
    if(inGoals && /^- \*\*[1-6]구간\*\*\s*$/.test(visible[index]))continue;
    (inGoals ? goals : ordinary).push(line);
  }
  return {goals,ordinary,goalHeading};
}
function rebuildTodoBody(oldBody,goalLines,ordinaryItems,deletedRows = new Set()) {
  const {goals,ordinary,goalHeading}=splitTodoBody(stripPendingSegmentLines(oldBody));
  const goalBody=replaceTaskLines(goals.join("\n"),groupQuarterTaskLines(goalLines));
  const ordinaryLines=todoDraftEntries(todoTaskChunks(ordinary),ordinaryItems,deletedRows,taskLine);
  while (ordinaryLines.at(-1)==="") ordinaryLines.pop();
  const ordinaryBody=ordinaryLines.join("\n")+"\n";
  if (!goalBody.trim()) return ordinaryBody;
  const firstOrdinary=ordinaryLines.findIndex(line=>line.trim());
  const heading=firstOrdinary>=0 ? markdownHeading(ordinaryLines[firstOrdinary]) : null;
  const ordinarySection=heading?.level===2 && heading.title==="할 일" ? ordinaryBody : "## 할 일\n"+ordinaryBody;
  return (goalHeading || "## 구간 목표")+"\n"+goalBody+"\n"+ordinarySection;
}
function todoDraftEntries(chunks,ordinaryItems,deletedRows,render) {
  const defaultChunk=todoNewTaskChunk(chunks);
  const itemsByChunk=chunks.map(()=>[]);
  for (const item of ordinaryItems) {
    const sourceIndex=item.sourceTaskIndex ?? item.inlineSourceTaskIndex;
    const chunkIndex=item.todoChunk ?? chunks.findIndex(chunk=>sourceIndex>=chunk.firstTask && sourceIndex<chunk.firstTask+chunk.taskCount);
    const target=chunks[chunkIndex] ? chunkIndex : defaultChunk;
    const {firstTask}=chunks[target];
    itemsByChunk[target].push({item,...item,
      sourceTaskIndex:item.sourceTaskIndex===undefined ? undefined : item.sourceTaskIndex-firstTask,
      inlineSourceTaskIndex:item.inlineSourceTaskIndex===undefined ? undefined : item.inlineSourceTaskIndex-firstTask});
  }
  return chunks.flatMap((chunk,index)=>{
    if (!chunk.taskCount && !itemsByChunk[index].length) return chunk.lines;
    const deletedInChunk = new Set();
    for (const row of deletedRows) {
      if (row>=chunk.firstTask && row<chunk.firstTask+chunk.taskCount) deletedInChunk.add(row-chunk.firstTask);
    }
    return taskBlockEntries(chunk.lines.join("\n"),itemsByChunk[index],entry=>render(entry.item),deletedInChunk);
  });
}

function refreshDraftOutline(entries) {
  const lines=entries.map(entry=>typeof entry==="string" ? entry : taskLine({...entry,content:entry.content || "task"}));
  const {byLine}=markdownListOutline(lines);
  entries.forEach((item,index)=>{
    if (typeof item==="string") return;
    const row=byLine.get(index);
    item.indentLevel=row?.indentLevel ?? 0;
    item.markdownDepth=row?.markdownDepth ?? 0;
    item.plainParent=row?.plainParent;
    item.parentIndent=row?.parentIndent;
  });
}
function deleteEditorRow(modal, rows, index, ids) {
  const [row] = rows.splice(index, 1);
  const id = ids?.splice(index, 1)[0];
  const anchors = ids || rows;
  const next = anchors[index];
  const previous = anchors[index - 1];
  (modal.protectedUndo ||= []).push(() => {
    const after = anchors.indexOf(next), before = anchors.indexOf(previous);
    const position = after >= 0 ? after : before >= 0 ? before + 1 : Math.min(index, rows.length);
    rows.splice(position, 0, row);
    ids?.splice(position, 0, id);
  });
}
function alignTaskSiblings(items,start,end,sibling) {
  const before=items[start].rawIndent ?? "\t".repeat(items[start].indentLevel || 0);
  const after=sibling.rawIndent ?? "\t".repeat(sibling.indentLevel || 0);
  if (taskIndentWidth(before)===taskIndentWidth(after)) return;
  for (let i=start;i<end;i++) {
    const indent=items[i].rawIndent ?? "\t".repeat(items[i].indentLevel || 0);
    items[i].rawIndent=rebaseTaskLine(indent+"-",before,after).slice(0,-1);
  }
}
function moveTaskSubtree(items, index, direction, sameGroup) {
  const end = taskSubtreeEnd(items,index), level = items[index].indentLevel;
  if (direction > 0) {
    if (end >= items.length || items[end].plainParent!==items[index].plainParent || items[end].indentLevel !== level || sameGroup?.(items[index], items[end]) === false) return;
    const sibling = items[end];
    const nextEnd = taskSubtreeEnd(items,end);
    alignTaskSiblings(items,index,end,sibling);
    items.splice(index,nextEnd-index,...items.slice(end,nextEnd),...items.slice(index,end));
    return sibling;
  } else {
    let prev = index - 1;
    while (prev >= 0 && items[prev].indentLevel > level) prev--;
    if (prev < 0 || items[prev].plainParent!==items[index].plainParent || items[prev].indentLevel !== level || sameGroup?.(items[index], items[prev]) === false) return;
    const sibling = items[prev];
    alignTaskSiblings(items,index,end,sibling);
    items.splice(prev,end-prev,...items.slice(index,end),...items.slice(prev,index));
    return sibling;
  }
}
function isTaskIndentKey(event) {
  return event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing && event.keyCode !== 229;
}

// Compute the affected lines against the original outline, then apply one edit per line.
function indentEditorRows(items, ids, direction, {vault, groups, rangeSelection=false, goals=false}={}) {
  const smart = vault?.getConfig?.("smartIndentList") !== false;
  const useTabs = vault?.getConfig?.("useTab") !== false;
  // Markdown block indentation uses four-column tab stops, independent of display width.
  const tabSize = 4;
  const unit = useTabs ? "\t" : "    ";
  const width = taskIndentWidth;
  const indents = items.map(item => item.rawIndent ?? unit.repeat(item.indentLevel || 0));
  const columns = indents.map(indent=>width(indent));
  const listDepth=items.map(item=>item.indentLevel ?? 0);
  const sameList = (i,j) => j>=0 && j<items.length && !items[j].isQuarterGoal && groups?.get(items[i].id) === groups?.get(items[j].id);
  const affected = new Map();
  for (let start=0; start<items.length;) {
    if (!ids.has(items[start].id) || items[start].isQuarterGoal) { start++; continue; }
    let end=start+1;
    while (sameList(start,end) && ids.has(items[end].id)) end++;
    let indentDelta=4;
    if (smart && direction>0) {
      let prev=start-1;
      while (sameList(start,prev) && listDepth[prev]>listDepth[start]) prev--;
      if (!sameList(start,prev) || items[start].plainParent!==items[prev].plainParent || listDepth[prev]!==listDepth[start]) { start=end; continue; }
      if (!goals) {
        const marker=items[prev].listMarker || "-", markerEnd=columns[prev]+marker.length;
        const firstContent=markerEnd+taskIndentWidth(items[prev].markerSpace || " ",markerEnd);
        const desired=Math.max(firstContent,Math.min(firstContent+3,columns[start]+4));
        indentDelta=desired-columns[start];
      }
    }
    for (let i=start;i<end;i++) {
      if (direction<0 && !columns[i]) continue;
      const delta=direction>0 ? indentDelta : smart && !goals && items[i].parentIndent!==undefined
        ? taskIndentWidth(items[i].parentIndent)-columns[i] : -4;
      affected.set(i,delta);
      if (smart && (direction<0 || !rangeSelection)) {
        for (let j=i+1;sameList(i,j) && listDepth[j]>listDepth[i];j++) {
          affected.set(j,delta);
        }
        while (i+1<end && affected.has(i+1)) i++;
      }
    }
    start=end;
  }
  if (!affected.size) return false;
  for (const [i,delta] of affected) {
    const prefix=goals ? (items[i].baseIndent ?? "    ")+indents[i] : indents[i];
    const remaining = Math.max(0,width(prefix)+delta);
    const outdent = useTabs ? "\t".repeat(Math.floor(remaining/tabSize))+" ".repeat(remaining%tabSize) : " ".repeat(remaining);
    const next=direction>0 && delta===4 ? unit+prefix : outdent;
    if (goals) items[i].baseIndent=next.match(/^(?:\t| {1,4})/)?.[0] || unit;
    indents[i] = goals ? next.slice(items[i].baseIndent.length) : next;
    columns[i] = width(indents[i]);
    items[i].rawIndent = indents[i];
  }
  for (let start=0;start<items.length;) {
    let end=start+1;
    while (sameList(start,end)) end++;
    const group=items.slice(start,end);
    if (goals) {
      const lines=["- 목표 :",...group.map(item=>(item.baseIndent ?? unit)+(item.rawIndent ?? unit.repeat(item.indentLevel))+(item.listMarker || "-")+(item.markerSpace || " ")+"goal")];
      const outline=markdownListOutline(lines);
      for (const node of outline.items) if (node.lineIndex) group[node.lineIndex-1].indentLevel=Math.max(0,node.depth-1);
    } else {
      // The modal reapplies original intervening Markdown when it renders the draft.
      refreshDraftOutline(group);
    }
    start=end;
  }
  return true;
}
// Each row has its own input. Keep the anchor and head when a selection crosses rows.
function bindIndentRange(modal,root,selector) {
  const fields=()=>[...root.querySelectorAll(selector)].filter(field=>!field.closest(".myworld-todo-item-row")?.hidden && !field.closest(".myworld-segment-item-row"));
  const paint=()=>{
    for (const field of fields()) field.closest(".myworld-todo-item-row")?.classList.toggle("is-selected",!!modal.indentRange?.has(field.dataset.itemId));
  };
  const clear=()=>{
    if (modal.indentRange) { modal.indentRange=null;paint(); }
    modal.indentAnchor=null;
  };
  const extend=(list,anchor,head)=>{
    const a=list.indexOf(anchor),b=list.indexOf(head);
    if (a<0 || b<0) return;
    modal.indentAnchor=anchor.dataset.itemId;
    modal.indentRange=new Set(list.slice(Math.min(a,b),Math.max(a,b)+1).map(field=>field.dataset.itemId));
    head.focus({preventScroll:true});
    paint();
  };
  const pointerdown=event=>{
    if (modal.taskSelectionMode) { modal.indentRange=null;modal.indentAnchor=null;return; }
    const field=event.target.closest?.(selector);
    if (field && event.shiftKey && event.button===0) {
      const list=fields(),anchor=list.find(input=>input.dataset.itemId===modal.indentAnchor) || root.ownerDocument.activeElement;
      if (list.includes(anchor) && anchor!==field) {event.preventDefault();extend(list,anchor,field);return;}
    }
    clear();
  };
  const keydown=event=>{
    if (modal.taskSelectionMode || isTaskIndentKey(event) || event.key==="Shift") return;
    const field=event.target.closest?.(selector);
    if (field && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && ["ArrowUp","ArrowDown"].includes(event.key)) {
      const up=event.key==="ArrowUp";
      const offset=field.selectionDirection==="backward" ? field.selectionStart : field.selectionEnd;
      const local=up ? field.value.slice(0,offset) : field.value.slice(offset);
      if (!modal.indentRange && local.includes("\n")) return;
      const list=fields(),head=list[list.indexOf(field)+(up ? -1 : 1)];
      if (head || modal.indentRange) {
        event.preventDefault();event.stopPropagation();
        if (head) extend(list,list.find(input=>input.dataset.itemId===modal.indentAnchor) || field,head);
        return;
      }
    }
    clear();
  };
  root.addEventListener("pointerdown",pointerdown,true);
  root.addEventListener("keydown",keydown,true);
  return ()=>{
    root.removeEventListener("pointerdown",pointerdown,true);
    root.removeEventListener("keydown",keydown,true);
    modal.indentRange=null;modal.indentAnchor=null;
  };
}
function removeTaskRows(items, ids, deletedSources) {
  let firstRemoved;
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    if (!ids.has(item.id)) continue;
    if (!item.isQuarterGoal && Number.isInteger(item.sourceTaskIndex)) deletedSources.add(item.sourceTaskIndex);
    items.splice(index, 1);
    firstRemoved = index;
  }
  return firstRemoved;
}
function projectTaskDate(items, index, groups) {
  const item = items[index];
  if (!item || item.date) return item?.date;
  const group = groups?.get(item.id);
  let indent = item.indentLevel;
  for (let i = index - 1; i >= 0 && indent > 0; i--) {
    const parent = items[i];
    if (groups?.get(parent.id) !== group) break;
    if (parent.indentLevel >= indent) continue;
    if (parent.date) return parent.date;
    indent = parent.indentLevel;
  }
}
function taskDateBorderColor(date) {
  const emptyColor = "var(--border-color, rgba(128, 128, 128, 0.2))";
  if (!date || !window.moment) return emptyColor;
  const target = window.moment(date, "YYYY-MM-DD", true);
  if (!target.isValid()) return emptyColor;
  const diff = target.diff(window.moment().startOf("day"), "days");
  if (diff < 0) return "#8c0028";
  return ["#e93147", "#ffd200", "#44cf6e", "#086ddd"][diff] || "#969696";
}
// Editors may replace the focused input after adding an item. Replay a composing
// Enter once on its original field, after the IME has committed the text.
function bindTaskEditorKeys(root, handle, busy) {
  let composing=false, pending=null, timer;
  const win=root.ownerDocument.defaultView;
  const clear=()=>{pending=null;win.clearTimeout(timer);timer=undefined;};
  const start=()=>{clear();composing=true;};
  const end=()=>{
    composing=false;
    if(!pending)return;
    timer=win.setTimeout(()=>{
      const target=pending;
      clear();
      if(!busy() && target?.value?.trim() && root.contains(target) && root.ownerDocument.activeElement===target){
        handle({key:"Enter",target,preventDefault(){},stopImmediatePropagation(){}});
      }
    },0);
  };
  const keydown=e=>{
    if(busy()){e.preventDefault();e.stopImmediatePropagation();return;}
    const enter=e.key==="Enter";
    if(composing || e.isComposing || e.keyCode===229){
      if(enter && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey)pending=e.target;
      e.stopImmediatePropagation();return;
    }
    if(enter && (e.ctrlKey || e.metaKey || e.altKey || e.repeat || timer!==undefined)){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    handle(e);
  };
  root.addEventListener("compositionstart",start,true);
  root.addEventListener("compositionend",end,true);
  root.addEventListener("keydown",keydown,true);
  return ()=>{
    clear();
    root.removeEventListener("compositionstart",start,true);
    root.removeEventListener("compositionend",end,true);
    root.removeEventListener("keydown",keydown,true);
  };
}
function setupTaskDate(input,onChange,language) {
  input.addClass("myworld-task-date-source");
  input.tabIndex=-1;
  const controls=input.parentElement.createDiv({cls:"myworld-task-date-controls"});
  input.after(controls);
  const todayButton=controls.createEl("button",{cls:"myworld-task-today-button",text:language === "ko" ? "오늘" : "Today",title:language === "ko" ? "오늘로 지정" : "Set to today"});
  todayButton.setAttribute("aria-label",todayButton.title);
  const button=controls.createEl("button",{cls:"myworld-task-date-button"});
  const todayValue=()=>{
    const now=new Date();
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
  };
  const refresh=()=>{
    const value=input.value;
    todayButton.hidden=!!value;
    controls.classList.toggle("has-date",!!value);
    button.textContent=value ? (value === todayValue() ? (language === "ko" ? "오늘" : "Today") : value.slice(5).replace("-","/")) : "";
    if(!value) import_obsidian10.setIcon(button,"calendar-days");
    button.title=value || (language === "ko" ? "날짜 선택" : "Choose date");
    button.setAttribute("aria-label",(language === "ko" ? "마감 날짜: " : "Due date: ")+button.title);
    button.classList.toggle("has-date",!!value);
  };
  input.refreshTaskDate = refresh;
  input.addEventListener("change",()=>{refresh();onChange(input.value);});
  // Existing keyboard shortcuts update the backing input directly.
  input.parentElement.addEventListener("keydown",()=>queueMicrotask(refresh));
  refresh();
  todayButton.addEventListener("click",()=>{
    input.value=todayValue();
    refresh();
    onChange(input.value);
    const root=controls.closest(".myworld-todo-modal-content-flex");
    if(root) root.dispatchEvent(new input.ownerDocument.defaultView.Event("input",{bubbles:true}));
  });
  button.addEventListener("click",()=>{
    const rect=button.getBoundingClientRect();
    buildCalendarPopup(input.value,rect.left,rect.bottom+6,value=>{
      input.value=value || "";
      refresh();
      onChange(input.value);
      input.dispatchEvent(new input.ownerDocument.defaultView.Event("input",{bubbles:true}));
    },input.ownerDocument,language,false,true);
  });
}
function assertSectionUnchanged(utils,before,latest,header) {
  const get=text=>{const r=utils.getSectionRange(text,header);return r ? text.slice(r.start,r.end).trimEnd() : "";};
  if(get(before)!==get(latest)) throw new Error("다른 곳에서 이 구역이 변경되었습니다. 덮어쓰지 않았습니다. 입력 내용을 복사한 뒤 창을 다시 열어 주세요.");
}


// Insert a sibling after the entire subtree, never between a parent and child.
function insertInlineTaskSibling(items,id,date) {
  const index=items.findIndex(item=>item.id===id),current=items[index];
  if(!current || current.isQuarterGoal || !current.content.trim())return null;
  const after=taskSubtreeEnd(items,index), preceding=items[after-1];
  const item={id:`inline-${Date.now()}-${Math.random().toString(36).slice(2)}`,content:"",completed:false,checkState:" ",isImportant:false,repeatDaily:false,isQuarterGoal:false,
    insertedInline:true,inlineSourceTaskIndex:preceding.sourceTaskIndex ?? preceding.inlineSourceTaskIndex,
    markdownDepth:current.markdownDepth,plainParent:current.plainParent,parentIndent:current.parentIndent,listMarker:current.listMarker,markerSpace:current.markerSpace,
    date:date || undefined,indentLevel:current.indentLevel || 0,rawIndent:current.rawIndent || ""};
  items.splice(after,0,item);
  return item;
}
function discardEmptyInlineTaskDrafts(items,ids) {
  for(let index=items.length-1;index>=0;index--)if(ids?.has(items[index].id) && !items[index].content.trim() && taskSubtreeEnd(items,index)===index+1)items.splice(index,1);
}
function sizeTaskTextEditor(input,expanded) {
  if(input.tagName!=="TEXTAREA")return;
  input.classList.toggle("is-editing",expanded);
  input.closest(".myworld-todo-item-row")?.classList.toggle("is-editing",expanded);
  const height=input.ownerDocument.defaultView.matchMedia("(pointer: coarse)").matches ? 30 : 26;
  const multiline=input.value.includes("\n");
  input.classList.toggle("has-task-lines",multiline);
  input.style.height=`${height+(multiline && !expanded ? 22 : 0)}px`;
  if(expanded)input.style.height=`${Math.min(180,Math.max(height,input.scrollHeight))}px`;
}

// Live Preview renders callouts/embeds through Markdown postprocessors too.
// Defer detached blocks to their render-child lifecycle so their own containing
// pane (rather than whichever pane is active) determines whether controls run.
function isReadingTaskSurface(element) {
  return !!element.isConnected && !element.closest(".cm-editor, .markdown-source-view") && !!element.closest(".markdown-reading-view");
}
function registerReadingTaskProcessor(plugin,processor,{beforePaint=false}={}) {
  plugin.registerMarkdownPostProcessor((element,context)=>{
    if(element.closest(".cm-editor, .markdown-source-view"))return;
    const run=()=>isReadingTaskSurface(element) ? processor(element,context) : undefined;
    if(element.isConnected)return run();
    if(!context.addChild)return;
    const win=element.ownerDocument.defaultView;
    const eager=typeof beforePaint==="function" ? beforePaint(element,context) : beforePaint;
    const child=new class extends import_obsidian17.MarkdownRenderChild {
      finish() {
        if(this.finished || !element.isConnected)return;
        this.finished=true;
        this.observer?.disconnect();
        if(this.frame!=null)win.cancelAnimationFrame(this.frame);
        this.frame=null;
        void Promise.resolve(run()).catch(error=>console.error("Task Manager reading view:",error));
      }
      watchAttachment() {
        // Attachment can happen after a frame has already started. Observe it
        // in the same rendering turn so routine layout is ready before paint.
        if(!this.finished && eager && win.MutationObserver && !this.observer) {
          this.observer=new win.MutationObserver(()=>this.finish());
          this.observer.observe(element.ownerDocument,{childList:true,subtree:true});
        }
        this.finish();
      }
      onload() {
        this.watchAttachment();
        if(this.finished)return;
        this.frame=win.requestAnimationFrame(()=>{
          this.frame=null;
          this.finish();
        });
      }
      onunload(){this.finished=true;this.observer?.disconnect();if(this.frame!=null)win.cancelAnimationFrame(this.frame);}
    }(element);
    context.addChild(child);
    if(eager)child.watchAttachment();
  });
}

function isNumberedReadingTask(row) {
  return row.parentElement?.tagName === "OL";
}

function readingTaskRows(element, section, lines, normalize, tasks=markdownListOutline(lines,{document:true}).byLine) {
  const rows = [...element.querySelectorAll("li.task-list-item")].filter(row=>!isNumberedReadingTask(row));
  const candidates = lines.slice(section.lineStart,section.lineEnd+1).flatMap((raw,index) =>
    tasks.has(section.lineStart+index) ? [{raw,line:section.lineStart+index}] : []);
  if (section.positional !== false && rows.length === candidates.length) {
    return new Map(rows.map((row,index)=>[row,candidates[index]]));
  }
  const result = new Map();
  if (!normalize) return result;
  const byTitle = new Map(), rendered = new Map();
  for (const candidate of candidates) {
    const title = normalize(candidate.raw);
    byTitle.set(title, byTitle.has(title) ? null : candidate);
  }
  for (const row of rows) {
    const title = normalize(readingTaskText(row));
    rendered.set(title, rendered.has(title) ? null : row);
  }
  for (const [title,row] of rendered) {
    const candidate = byTitle.get(title);
    if (row && candidate) result.set(row,candidate);
  }
  return result;
}

function readingTaskSource(element, context, taskEl, renderedText, normalize) {
  const section = context.getSectionInfo?.(element);
  if (!section || !taskEl.classList.contains("task-list-item")) return null;
  const lines = section.text.split(/\r?\n/);
  const candidate = readingTaskRows(element,section,lines,normalize).get(taskEl);
  if (!candidate || normalize(candidate.raw) !== renderedText) return null;
  const headings = readingTaskHeadings(lines);
  const heading = headings.findLast(heading => heading.line < candidate.line);
  return {...candidate, id: readTaskMetadata(candidate.raw).blockId, heading: heading?.title ?? null};
}

function readingTaskHeadings(lines) {
  return documentHeadingLines(lines).flatMap((raw, line) => {
    const heading = markdownHeading(raw);
    return heading?.level === 1 ? [{title: heading.title, line}] : [];
  });
}

function readingTaskSectionSource(section) {
  if (!section) return null;
  const headings = readingTaskHeadings(section.text.split(/\r?\n/));
  const heading = headings.findLast(({line}) => line < section.lineStart);
  if (headings.some(({line}) => line >= section.lineStart && line <= section.lineEnd)) return null;
  return {heading: heading?.title ?? null};
}

function readingTaskSectionRange(lines, source) {
  if (source?.heading === undefined) return {first: 0, end: lines.length};
  const headings = readingTaskHeadings(lines);
  if (source.heading === null) return {first: 0, end: headings[0]?.line ?? lines.length};
  const matches = headings.filter(heading => heading.title === source.heading);
  if (matches.length !== 1) throw new Error("할 일이 있던 구역을 확인할 수 없습니다. 문서를 다시 열어 주세요.");
  const heading = matches[0];
  return {first: heading.line + 1, end: headings[headings.indexOf(heading) + 1]?.line ?? lines.length};
}

function resolveReadingTaskLine(lines, range, source, renderedText, normalize) {
  const candidates = markdownListOutline(lines,{document:true}).rows.flatMap(({lineIndex:line}) =>
    line >= range.first && line < range.end ? [{raw:lines[line], line}] : []);
  const matches = source?.id ? candidates.filter(({raw}) => readTaskMetadata(raw).blockId === source.id)
    : candidates.filter(({raw}) => normalize(raw) === renderedText);
  if (matches.length === 1) return matches[0].line;
  if (!source?.id && matches.some(candidate => candidate.line === source?.line && candidate.raw === source.raw)) return source.line;
  throw new Error(matches.length ? "같은 제목의 할 일을 구분할 수 없습니다. 문서를 다시 열어 주세요." : "할 일을 찾을 수 없습니다. 문서를 다시 열어 주세요.");
}

function readingTaskText(taskEl) {
  const clone=taskEl.cloneNode(true);
  clone.querySelectorAll("ul, ol, .myworld-today-btn, .dday-virtual-badge, .myworld-copy-btn").forEach(node=>node.remove());
  clone.querySelectorAll("br").forEach(node=>node.replaceWith(" "));
  return clone.textContent || "";
}

function readingTaskInline(task) {
  const content = [...task.children].find(child=>child.matches(".list-item-content, .tasks-list-text")) ?? task;
  // Obsidian and themes can put list controls before a loose-list paragraph.
  const listControls = "input, .dday-virtual-badge, .list-bullet, .list-collapse-indicator, .collapse-indicator";
  const first = Array.from(content.childNodes).find(node=>
    node.nodeType === 3 ? node.textContent.trim() : node.nodeType === 1 && !node.matches(listControls));
  const line = first?.matches?.("p, .tasks-list-text") ? first : content;
  const existing = [...line.children].find(child=>child.classList.contains("myworld-reading-task-inline"));
  if (existing) return existing;

  const inline = task.ownerDocument.createElement("span");
  inline.className = "myworld-reading-task-inline";
  const title = task.ownerDocument.createElement("span");
  inline.appendChild(title);
  const nodes = [...line.childNodes];
  const firstBlock = nodes.findIndex(node=>node.matches?.("ul, ol, p, div, blockquote, pre, table, hr"));
  const lineNodes = firstBlock === -1 ? nodes : nodes.slice(0,firstBlock);
  line.insertBefore(inline, firstBlock === -1 ? null : nodes[firstBlock]);
  for (const node of lineNodes) {
    if (!node.matches?.(listControls)) title.appendChild(node);
  }
  return inline;
}

function bindReadingTaskAction(element, activate) {
  element.setAttribute("role","button");
  element.tabIndex=0;
  element.addEventListener("click",event=>{
    event.preventDefault();
    event.stopPropagation();
    activate();
  });
  element.addEventListener("keydown",event=>{
    if(event.key!=="Enter" && event.key!==" ") return;
    event.preventDefault();
    event.stopPropagation();
    if(!event.repeat) element.click();
  });
}

// A project period contains two dates on one line. Edit the clicked occurrence,
// including when both dates are identical, instead of replacing the first match.
function replaceTaskDateToken(line,newDate,dateIndex,expectedDate) {
  const dates=[...line.matchAll(/📅\s*(\d{4}-\d{2}-\d{2})/g)];
  const isTask=REGEX.MATCH_TASK.test(line);
  const realIndex=isTask ? (readTaskMetadata(line).date ? dates.length-1 : -1) : (dateIndex ?? 0);
  const target=dates[realIndex];
  if((!isTask && (!Number.isInteger(realIndex) || realIndex<0 || (!target && (dates.length || realIndex>0)))) || (expectedDate!==undefined && target?.[1]!==expectedDate))throw new Error("날짜가 다른 곳에서 변경되었습니다. 달력을 다시 열어 주세요.");
  if(newDate===undefined)return line;
  if(target) {
    const before=line.slice(0,target.index),after=line.slice(target.index+target[0].length);
    return newDate===null ? before.trimEnd()+after : before+`📅 ${newDate}`+after;
  }
  if(isTask) {
    if(newDate===null)return line;
    const suffix=line.match(/(?:[ \t]+<!-- myworld-plan:[a-zA-Z0-9-]+ -->)?(?:[ \t]+\^[a-zA-Z0-9-]+)?[ \t]*$/);
    return line.slice(0,suffix.index)+` 📅 ${newDate}`+suffix[0];
  }
  if(newDate===null)return line.replace(/\s*📅/,"");
  return line.includes("📅") ? line.replace(/📅/,`📅 ${newDate}`) : `${line.trimEnd()} 📅 ${newDate}`;
}

function resolveTaskDateLine(lines,target,normalize,currentMtime,range) {
  const visible=withoutFencedTasks(lines),valid=line=>REGEX.MATCH_TASK.test(line) || /^\s*(?:>\s*)*[-*+]\s+/.test(line);
  const sameDate=line=> (REGEX.MATCH_TASK.test(line) ? readTaskMetadata(line).date : [...line.matchAll(/📅\s*(\d{4}-\d{2}-\d{2})/g)][target.dateIndex]?.[1])===target.date;
  const rows=[];
  for(let i=range?.first ?? 0;i<(range?.end ?? visible.length);i++){
    const line=visible[i];
    if(!valid(line))continue;
    if(target.planId){
      if(REGEX.MATCH_TASK.test(line) && readTaskMetadata(line).planBlockId===`^${target.planId}`)rows.push(i);
    } else if(target.id ? readTaskMetadata(line).blockId===`^${target.id}` : normalize(line)===target.text)rows.push(i);
  }
  if(target.planId && rows.length>1)throw new Error("같은 계획에 연결된 실행 항목이 여러 개 있습니다. 프로젝트 원문을 확인해 주세요.");
  if (range && target.id && rows.length > 1) throw new Error("같은 구역에 같은 ID가 여러 개 있습니다. 프로젝트 원문을 확인해 주세요.");
  const candidates=rows.filter(index=>sameDate(visible[index]));
  if(candidates.length===1)return candidates[0];
  if(Number.isInteger(target.line) && target.mtime!==undefined && target.mtime===currentMtime && candidates.includes(target.line))return target.line;
  throw new Error(candidates.length ? "같은 내용의 항목이 여러 개입니다. 프로젝트 원문에서 날짜를 변경해 주세요." : "클릭한 항목이나 날짜가 변경되었습니다. 달력을 다시 열어 주세요.");
}
function taskTextHash(text) {
  let hash=0;for(let i=0;i<text.length;i++)hash=(Math.imul(hash,31)+text.charCodeAt(i))|0;
  return (hash>>>0).toString(16);
}
function managedTaskDashboard(body) {
  body=body.replace(/\r\n/g,"\n");return `// @life-os-dashboard ${taskTextHash(body)}\n`+body;
}
function taskEditorDecorationRefresh(view,effect,build,onGeometryChange=false) {
  let timer=null;
  const cancel=()=>{
    if (timer!==null) window.clearTimeout(timer);
    timer=null;
  };
  const schedule=()=>{
    cancel();
    timer=window.setTimeout(()=>{
      timer=null;
      if (!view.composing) view.dispatch({effects:effect.of(null)});
    },150);
  };
  view.dom?.addEventListener?.("compositionend",schedule);
  return {
    update(update,decorations) {
      const {transactions}=update;
      const typing=transactions.some(tr=>tr.isUserEvent("input") || tr.isUserEvent("delete"));
      const rebuild=transactions.some(tr=>tr.effects.some(change=>change.is(effect)));
      if (rebuild || !typing && !view.composing && (update.viewportChanged || onGeometryChange && update.geometryChanged)) {
        cancel();
        return build(view);
      }
      if (update.docChanged || !typing && (update.selectionSet || update.focusChanged)) schedule();
      return update.docChanged ? decorations.map(update.changes) : decorations;
    },
    destroy() {
      cancel();
      view.dom?.removeEventListener?.("compositionend",schedule);
    }
  };
}

var taskDayEditors=new Set(),taskDayViews=new Set();
function installTaskDayRefresh(plugin) {
  let day=todoLocalDay(), segment=currentTodoSegment();
  const refresh=()=>{
    const nextDay=todoLocalDay(), nextSegment=currentTodoSegment();
    const dayChanged=nextDay!==day, segmentChanged=nextSegment!==segment;
    if(!dayChanged && !segmentChanged)return false;
    day=nextDay;
    segment=nextSegment;
    if(dayChanged)plugin.schedulePresentationCache=null;
    for(const {view} of plugin.app.workspace.getLeavesOfType("markdown")) {
      if(view.getMode?.()!=="preview")continue;
      const path=view.file?.path || "";
      if(dayChanged && (plugin.utils.isScheduleFile(path) || plugin.utils.isProjectFile(path)))view.previewMode?.rerender(true);
      else if(segmentChanged && plugin.utils.isScheduleFile(path))refreshSchedulePlanBadges(view.containerEl,segment);
    }
    if(dayChanged)for(const editor of taskDayEditors)if(editor.contentEl.isConnected){if(editor instanceof ProjectTaskManagerModal)editor.render();else editor.refreshTaskLayout?.();}
    for(const view of taskDayViews)if(view.dom.isConnected)view.dispatch({effects:RebuildDecorations2.of(null)});
    return true;
  };
  plugin.checkTaskDay=refresh;
  plugin.registerInterval(window.setInterval(refresh,30000));
  plugin.registerEvent(plugin.app.workspace.on("active-leaf-change",refresh));
  plugin.registerDomEvent(document,"visibilitychange",()=>{if(!document.hidden)refresh();});
  plugin.registerEvent(plugin.app.workspace.on("window-open",win=>{const doc=win.doc || win.document || win.win?.document;if(doc)plugin.registerDomEvent(doc,"visibilitychange",()=>{if(!doc.hidden)refresh();});}));
}

function taskFilterVisibility(items,{renderedIds,query="",onlyImportant=false,onlyOpen=false,showCompleted=false,editingId,inheritedCompleted}={}) {
  const visible=new Set(),parents=[];let completed=0;
  for(const item of items) {
    const level=item.indentLevel || 0;
    const done=item.completed || inheritedCompleted?.has(item.id);
    while(parents.length && (parents.at(-1).indentLevel || 0)>=level)parents.pop();
    if((!renderedIds || renderedIds.has(item.id)) && (item.id===editingId || (item.content.toLocaleLowerCase().includes(query) && (!onlyImportant || item.isImportant) && (!onlyOpen || !done)))) {
      if(done)completed++;
      if(item.id===editingId || !done || showCompleted || item.isQuarterGoal){visible.add(item.id);for(const parent of parents)visible.add(parent.id);}
    }
    parents.push(item);
  }
  return {visible,completed};
}

function tasksUnderCompletedParents(items) {
  const inherited = new Set();
  let completedLevel = Infinity;
  for (const item of items) {
    const level = item.indentLevel || 0;
    if (level <= completedLevel) completedLevel = item.completed ? level : Infinity;
    else inherited.add(item.id);
  }
  return inherited;
}

function openProjectExecutionItems(items) {
  const inherited = tasksUnderCompletedParents(items);
  return items.filter(item => !item.completed && !inherited.has(item.id));
}

function calculateTaskTreeProgress(items) {
  const totalCount = items.length;
  const doneCount = items.filter((i) => i.completed).length;
  if (totalCount === 0) {
    return { pct: 0, doneCount: 0, totalCount: 0 };
  }
  const rootNodes = [];
  const stack = [];
  for (const item of items) {
    const node = { item, children: [] };
    const indent = item.indentLevel;
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    if (stack.length === 0) {
      rootNodes.push(node);
    } else {
      stack[stack.length - 1].node.children.push(node);
    }
    stack.push({ node, indent });
  }
  if (rootNodes.length === 0) {
    return { pct: 0, doneCount, totalCount };
  }
  const computeNodeScore = (node) => {
    if (node.item.completed) {
      return 1;
    }
    if (node.children.length === 0) {
      return 0;
    }
    const childrenSum = node.children.reduce((sum, child) => sum + computeNodeScore(child), 0);
    return childrenSum / node.children.length;
  };
  const rootSum = rootNodes.reduce((sum, root) => sum + computeNodeScore(root), 0);
  const progressRatio = rootSum / rootNodes.length;
  const pct = Math.round(progressRatio * 100);
  return { pct, doneCount, totalCount };
}
function projectPeriodField(overview, getVisibleLines=withoutFencedTasks) {
  const lines=overview.split("\n"), visible=getVisibleLines(lines);
  const dateToken=/^[ \t]*(?:📅[ \t]*)?(\d{4}-\d{2}-\d{2})(?!\d)/;
  let start=0;
  for(const [index,raw] of lines.entries()) {
    const field=visible[index].match(/^([-*+][ \t]+)?(기한|Period|Deadline)[ \t]*:/i);
    if(field) {
      const line=raw.replace(/\r$/, "");
      const value=line.slice(field[0].length);
      const endOnly=/^[ \t]*[~～]/.exec(value);
      const offset=endOnly?.[0].length || 0;
      const first=dateToken.exec(value.slice(offset));
      let startDate="", endDate=first?.[1] || "", length=offset+(first?.[0].length || 0);
      if (first && !endOnly) {
        const separator=/^(?:[ \t]*[~～]|[ \t]+[-–—](?=[ \t]))/.exec(value.slice(length));
        if (separator) {
          const second=dateToken.exec(value.slice(length+separator[0].length));
          if (second || /[~～]$/.test(separator[0])) {
            startDate=endDate;
            endDate=second?.[1] || "";
            length+=separator[0].length+(second?.[0].length || 0);
          }
        }
      }
      return {line,start,prefix:field[1] || "",label:field[2],startDate,endDate,suffix:value.slice(length)};
    }
    start+=raw.length+1;
  }
  return null;
}
function assertProjectPeriodOrder(start,end) {
  if (start && end && start>end) throw new Error("시작일은 마감일 이후일 수 없습니다.");
}
