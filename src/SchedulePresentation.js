// Decorate Obsidian-owned preview blocks in place. Never move/wrap those blocks:
// the preview virtualizer owns their order, lifetime and height measurements.
function schedulePresentationIndex(text) {
  const lines=text.split("\n"), visible=documentHeadingLines(lines), sections=[];
  const bodyLine=text.slice(0,frontmatterEnd(text)).split("\n").length-1;
  let current=null;
  const finish=end=>{
    if(!current)return;
    current.end=end;
    while(current.end>current.start && (!lines[current.end].trim() || /^\s*<!--.*-->\s*$/.test(lines[current.end])))current.end--;
    if(current.goalStart!==undefined && current.goalEnd===undefined)current.goalEnd=current.end;
    sections.push(current);
  };
  for(let i=bodyLine;i<lines.length;i++) {
    const line=visible[i], heading=markdownHeading(line);
    if(heading?.level===1) {
      finish(i-1);
      const title=heading.title.toLowerCase();
      const kind=/^(루틴|routine)$/.test(title)?"routine":title==="todo"?"todo":/^(project|프로젝트)$/.test(title)?"project":/^(체크리스트|checklist)$/.test(title)?"checklist":/^(통계|statistics|stats)$/.test(title)?"stats":null;
      current=kind?{kind,start:i,end:i}:null;
    } else if(current?.kind==="todo") {
      if(heading?.level===2) {
        if(current.goalStart!==undefined && current.goalEnd===undefined)current.goalEnd=i-1;
        if(isSegmentGoalHeading(heading))current.goalStart=i;
      }
      if(current.goalStart!==undefined && current.goalEnd===undefined) {
        const segment=line.match(/^- \*\*([1-6])구간\*\*\s*$/);
        if(segment)current.segment=segment[1];
      }
    }
  }
  finish(lines.length-1);
  return sections;
}
function isTodoGoalLine(sections, line) {
  return sections.some(section => section.kind === "todo" && line >= section.goalStart && line <= section.goalEnd);
}

function containsRoutineCallout(element) {
  const selector='.callout[data-callout="routine"]';
  return Boolean(element.closest?.(selector) || element.querySelector?.(selector));
}

function applyRoutineBonusClasses(element) {
  const selector='.callout[data-callout="routine"]';
  const root=element.closest?.(selector) || element;
  const callouts=[...(root.matches?.(selector) ? [root] : []),...root.querySelectorAll(selector)];
  for(const callout of callouts) {
    let target=0,index=0;
    for(const node of callout.querySelectorAll('h2, li.task-list-item')) {
      if(node.closest(selector)!==callout)continue;
      if(node.tagName==="H2") {
        target=Number(node.querySelector('[data-target]')?.getAttribute('data-target')) || 0;
        index=0;
      } else {
        index++;
        const bonus=target>0 && index>target;
        if(node.classList.contains('myworld-routine-bonus')!==bonus)node.classList.toggle('myworld-routine-bonus',bonus);
      }
    }
  }
}

function applySchedulePanelClasses(element,info,section) {
  element.classList.toggle('myworld-panel-piece',Boolean(section));
  element.classList.toggle('myworld-panel-start',Boolean(section && info.lineStart<=section.start && info.lineEnd>=section.start));
  element.classList.toggle('myworld-panel-end',Boolean(section && info.lineEnd>=section.end));
  if(section)element.dataset.myworldPanel=section.kind;
  else delete element.dataset.myworldPanel;
}

function schedulePresentationForText(plugin,path,text) {
  let cache=plugin.schedulePresentationCache;
  if(!cache || cache.path!==path || cache.text!==text) {
    cache={path,text,sections:schedulePresentationIndex(text)};
    plugin.schedulePresentationCache=cache;
  }
  return cache;
}

function prepareScheduleBlockLayout(element,context,plugin,info=context.getSectionInfo?.(element)) {
  if(!info)return;
  // A replacement list can be painted before the latest note read finishes.
  // Use the render snapshot or the last layout for this note immediately.
  let cache=plugin.schedulePresentationCache;
  if(info.text && (cache?.path!==context.sourcePath || cache.text!==info.text) && info.text.split("\n").length>info.lineEnd) {
    cache=schedulePresentationForText(plugin,context.sourcePath,info.text);
  }
  if(cache?.path===context.sourcePath)applyScheduleBlockLayout(element,info,cache.sections);
}

function applyScheduleBlockLayout(element,info,sections) {
  const section=sections.find(section=>info.lineStart>=section.start && info.lineStart<=section.end);
  const inGoal=section?.kind==='todo' && section.segment && info.lineStart>=section.goalStart && info.lineStart<=section.goalEnd;
  const goalHeading=inGoal && info.lineStart===section.goalStart ? element.querySelector('h2') : null;
  applySchedulePanelClasses(element,info,section);
  element.classList.toggle('myworld-goal-title-piece',Boolean(goalHeading));
  element.classList.toggle('myworld-goal-list-piece',Boolean(inGoal && element.querySelector(':scope > ul')));
  return goalHeading ? {heading:goalHeading,segment:section.segment} : null;
}

function createSchedulePlanBadge(doc,language) {
  const badge=doc.createElement("span");
  badge.className="myworld-segment-plan-status";
  badge.textContent=language==="en" ? "Plan needed" : "계획 필요";
  return badge;
}

function refreshSchedulePlanBadges(root,number,{path,plans}={}) {
  for(const badge of root?.querySelectorAll(".myworld-segment-plan-status[data-schedule-path]") || []) {
    if(path!==undefined) {
      if(badge.dataset.schedulePath!==path)continue;
      badge.myworldPlannedSegments=plans;
    }
    const planned=badge.myworldPlannedSegments;
    badge.hidden=!number || !planned || planned.has(number);
    if(!badge.hidden)badge.title=`${number}구역`;
  }
}

async function applySchedulePresentation(element,context,plugin) {
  const info=context.getSectionInfo?.(element);
  if(!info)return;
  prepareScheduleBlockLayout(element,context,plugin,info);
  const file=plugin.app.vault.getAbstractFileByPath(context.sourcePath);
  const pending=plugin.scheduleBlockReads ??= new WeakMap();
  const read=file ? plugin.app.vault.cachedRead(file) : Promise.resolve(info.text);
  pending.set(element,read);
  const text=await read;
  if(pending.get(element)!==read || !text)return;
  const cache=schedulePresentationForText(plugin,context.sourcePath,text);
  cache.lines ??= text.split("\n");
  cache.tasks ??= markdownListOutline(cache.lines,{document:true}).byLine;
  const todo=cache.sections.find(section=>section.kind==="todo");
  if(todo) {
    if(!("plannedSegments" in cache))cache.plannedSegments=todoPlannedSegments(text);
    const heading=info.lineStart===todo.start ? element.querySelector?.("h1") : null;
    if(heading && !heading.querySelector(".myworld-segment-plan-status")) {
      const badge=createSchedulePlanBadge(heading.ownerDocument,plugin.settings?.language);
      badge.dataset.schedulePath=context.sourcePath;
      heading.appendChild(badge);
    }
    refreshSchedulePlanBadges(element.closest?.(".markdown-reading-view") || element,currentTodoSegment(),{path:context.sourcePath,plans:cache.plannedSegments});
  }
  syncScheduleSegmentBadges(element,context.sourcePath,cache.sections);
  mapTodoPreviewRows(element,info,text,cache.lines, value=>plugin.normalizeTaskTextForMatch(value),cache.tasks);
  const goal=applyScheduleBlockLayout(element,info,cache.sections);
  if(goal) {
    const {heading,segment}=goal;
    let badge=heading.querySelector('.myworld-current-segment');
    if(!badge) {
      heading.textContent='';
      badge=heading.ownerDocument.createElement('span');
      badge.className='myworld-current-segment';
      heading.appendChild(badge);
    }
    badge.dataset.myworldSourcePath=context.sourcePath;
    const label=`${segment}구역`;
    if(badge.textContent!==label)badge.textContent=label;
  }
}

// Obsidian reuses unchanged heading blocks when only the goal list changes.
// Update the heading already mounted in this pane from every processed block.
function syncScheduleSegmentBadges(element,sourcePath,sections) {
  const root=element.closest?.(".markdown-reading-view") || element;
  const segment=sections.find(section=>section.kind==="todo")?.segment;
  for(const badge of root.querySelectorAll(".myworld-current-segment")) {
    if(badge.dataset.myworldSourcePath && badge.dataset.myworldSourcePath!==sourcePath)continue;
    if(!segment){badge.remove();continue;}
    const label=`${segment}구역`;
    if(badge.textContent!==label)badge.textContent=label;
  }
}

async function captureRoutineSource(element,context,plugin) {
  const callouts=element.matches?.('.callout[data-callout="routine"]') ? [element] : element.querySelectorAll('.callout[data-callout="routine"]');
  if(!callouts.length)return;
  const info=context.getSectionInfo?.(element);
  const file=info?.text ? null : plugin.app.vault.getAbstractFileByPath(context.sourcePath);
  const snapshot=info?.text || (file && plugin.app.vault.cachedRead(file));
  for(const callout of callouts){
    delete callout.myworldRoutineSource;
    callout.myworldRoutineSnapshot=snapshot;
  }
  const text=typeof snapshot==="string" ? snapshot : await snapshot;
  if(!text)return;
  const lines=text.split(/\r?\n/);
  const source=info && lines.length>info.lineEnd ? lines.slice(info.lineStart,info.lineEnd+1).join("\n") : text;
  for(const callout of callouts)if(callout.myworldRoutineSnapshot===snapshot){
    callout.myworldRoutineSource=source;
    delete callout.myworldRoutineSnapshot;
  }
}

function renderedRoutineTarget(callout, target) {
  const row = target.closest("li.task-list-item");
  if (!row) return null;
  let heading, index = 0;
  for (const node of callout.querySelectorAll("h2, li.task-list-item")) {
    if (node.closest('.callout[data-callout="routine"]') !== callout) continue;
    if (node.tagName === "H2") {
      heading = node;
      index = 0;
    } else if (node === row) {
      if (!heading) return null;
      const id = heading.querySelector("[data-routine-id]")?.dataset.routineId;
      // Some renderers keep the Markdown ID comment; others strip it.
      const comments=row.ownerDocument?.createTreeWalker(row,128); // SHOW_COMMENT
      let itemId;
      for(let comment=comments?.nextNode();comment;comment=comments.nextNode()) {
        if(comment.parentElement?.closest("li.task-list-item")!==row)continue;
        itemId=comment.data.trim().match(/^mw-item:([^>]+)$/)?.[1];
        if(itemId)break;
      }
      const rendered={itemId,label:readingTaskText(row),source:callout.myworldRoutineSource};
      return {id, category:heading.textContent.replace(/\s*\(누적형\)/g,"").trim(), index,rendered};
    } else index++;
  }
  return null;
}

function mapTodoPreviewRows(element, info, text, sourceLines, normalize, byLine=markdownListOutline(sourceLines,{document:true}).byLine) {
  const rows = [...element.querySelectorAll("li.task-list-item")].filter(row =>
    !isNumberedReadingTask(row) && row.closest(".markdown-embed") === element.closest(".markdown-embed"));
  if (!rows.length) return;
  for (const row of rows) delete row.myworldTodoSource;
  const lines = sourceLines.slice(info.lineStart, info.lineEnd+1);
  const block = lines.join("\n").replace(/\r\n/g,"\n").trimEnd();
  if (info.text && info.text !== text && info.text.replace(/\r\n/g,"\n").trimEnd() !== block &&
      info.text.split(/\r?\n/).slice(info.lineStart,info.lineEnd+1).join("\n").trimEnd() !== block) return;
  const tasks = lines.flatMap((raw,offset) =>
    byLine.has(info.lineStart+offset) ? [{line:info.lineStart+offset,raw,text}] : []);
  if (tasks.length !== rows.length) return;
  rows.forEach((row,index) => {
    if (row.closest('.callout[data-callout="routine"]')) return;
    // Without a rendered-source snapshot, also verify the displayed title.
    if (!info.text && normalize(readingTaskText(row)) !== normalize(tasks[index].raw.trimEnd())) return;
    row.myworldTodoSource = tasks[index];
  });
}

function resolvePresentedTodoLine(text,lines,target) {
  if(text===target.text)return target.line;
  const original = target.text.split(/\r?\n/);
  const current = lines.map(line=>line.replace(/\r$/, ""));
  const raw = target.raw.replace(/\r$/, "");
  const id = readTaskMetadata(raw).blockId;
  const body = raw.replace(REGEX.STATUS_MATCH,"").trim();
  function candidates(source) {
    const headings = [];
    const matches = [];
    const outline=markdownListOutline(source,{document:true});
    source.forEach((line,index) => {
      const heading = outline.headings.get(index);
      if (heading) {
        headings.length = heading.level;
        headings[heading.level-1] = heading.title;
      } else if (outline.byLine.has(index) &&
          (id ? readTaskMetadata(line).blockId === id : line.replace(REGEX.STATUS_MATCH,"").trim() === body)) {
        matches.push({line:index, section:JSON.stringify(headings)});
      }
    });
    return matches;
  }
  const before = candidates(original);
  const section = before.find(match=>match.line===target.line)?.section;
  if (!section || before.filter(match=>match.section===section).length !== 1) return -1;
  const after = candidates(current).filter(match=>match.section===section);
  if (after.length !== 1) return -1;
  const line = after[0].line;
  return id || current[line] === raw ? line : -1;
}
