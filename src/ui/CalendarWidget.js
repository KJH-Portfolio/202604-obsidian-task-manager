// src/ui/CalendarWidget.ts
const taskCalendarSessions = new Map();
function closeTaskCalendar(doc) { taskCalendarSessions.get(doc)?.close(); }
function buildCalendarPopup(initialDate, posLeft, posTop, onSelect, doc = activeDocument, lang = "en", initialImportant = false, taskMode = false, allowImportant = true) {
  const today = window.moment();
  let baseDate = window.moment(initialDate, "YYYY-MM-DD", true);
  if (!baseDate.isValid()) {
    baseDate = today.clone();
  }
  if (baseDate.year() >= 2099) {
    baseDate = today.clone();
  }
  let currentImportant = initialImportant;
  let currentSelectedDate = initialDate;
  let monthOffset = 0;
  closeTaskCalendar(doc);
  doc.querySelectorAll(".myworld-cal-popup").forEach((el) => el.remove());
  const popup = createDiv();
  popup.className = "myworld-cal-popup" + (currentImportant ? " is-important" : "");
  popup.setCssStyles({
    position: "fixed",
    zIndex: "9999"
  });
  const ownerWindow=doc.defaultView || window;
  const viewport=ownerWindow.visualViewport;
  const placePopup=()=>{
    const margin=8;
    const x=viewport?.offsetLeft ?? 0, y=viewport?.offsetTop ?? 0;
    const width=viewport?.width ?? ownerWindow.innerWidth;
    const height=viewport?.height ?? ownerWindow.innerHeight;
    popup.setCssStyles({
      minWidth:"0",
      maxWidth:`${Math.max(0,width-2*margin)}px`,
      maxHeight:`${Math.max(0,height-2*margin)}px`,
      overflowY:"auto"
    });
    const bounds=popup.getBoundingClientRect();
    const left=taskMode ? posLeft : posLeft-bounds.width/2;
    const top=taskMode ? posTop : posTop-bounds.height/2;
    popup.style.left=`${Math.max(x+margin,Math.min(left,x+width-bounds.width-margin))}px`;
    popup.style.top=`${Math.max(y+margin,Math.min(top,y+height-bounds.height-margin))}px`;
  };
  const returnFocus=doc.activeElement;
  let keyboardDate=(initialDate ? baseDate.clone() : today.clone()).format("YYYY-MM-DD");
  const ownerModal=doc.activeElement?.closest?.(".modal");
  let closed=false;
  const outsideClickHandler=e=>{if(!popup.contains(e.target)) cleanupAndClose();};
  const escapeHandler=e=>{if(e.key === "Escape"){e.preventDefault();e.stopPropagation();cleanupAndClose();}};
  const cleanupAndClose=()=>{
    if(closed) return;
    closed=true;
    popup.remove();
    if(returnFocus?.isConnected && (doc.activeElement===doc.body || popup.contains(doc.activeElement))) returnFocus.focus();
    doc.removeEventListener("mousedown",outsideClickHandler);
    doc.removeEventListener("keydown",escapeHandler,true);
    ownerWindow.removeEventListener("pagehide",cleanupAndClose);
    ownerWindow.removeEventListener("resize",placePopup);
    viewport?.removeEventListener("resize",placePopup);
    viewport?.removeEventListener("scroll",placePopup);
    observer?.disconnect();
    if(taskCalendarSessions.get(doc)?.popup === popup) taskCalendarSessions.delete(doc);
  };
  const observer=ownerWindow.MutationObserver ? new ownerWindow.MutationObserver(()=>{
    if(!popup.isConnected || (ownerModal && !ownerModal.isConnected)) cleanupAndClose();
  }) : null;
  taskCalendarSessions.set(doc,{popup,close:cleanupAndClose});
  const changeMonth = (step) => {
    monthOffset += step;
    const month = baseDate.clone().add(monthOffset, "months");
    const day = Math.min(Number(keyboardDate.slice(8)), month.daysInMonth());
    keyboardDate = month.date(day).format("YYYY-MM-DD");
    render();
    focusDate();
  };
  const render = () => {
    popup.empty();
    const header = createDiv();
    header.className = "myworld-cal-header";
    const btnPrev = createEl("button");
    btnPrev.className = "myworld-cal-nav-btn";
    btnPrev.textContent = "\u2039";
    btnPrev.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      changeMonth(-1);
    });
    const title = createDiv();
    title.className = "myworld-cal-title";
    const displayDate = baseDate.clone().add(monthOffset, "months");
    const formatStr = lang === "ko" ? "YYYY\uB144 M\uC6D4" : "MMMM YYYY";
    title.textContent = displayDate.format(formatStr);
    const btnNext = createEl("button");
    btnNext.className = "myworld-cal-nav-btn";
    btnNext.textContent = "\u203A";
    btnNext.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      changeMonth(1);
    });
    header.appendChild(btnPrev);
    header.appendChild(title);
    header.appendChild(btnNext);
    popup.appendChild(header);
    const dows = createDiv();
    dows.className = "myworld-cal-dows";
    const dowNames = lang === "ko" ? ["\uC77C", "\uC6D4", "\uD654", "\uC218", "\uBAA9", "\uAE08", "\uD1A0"] : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    dowNames.forEach((name, i) => {
      const d = createDiv();
      d.className = "myworld-cal-dow";
      if (i === 0)
        d.classList.add("myworld-cal-sun");
      if (i === 6)
        d.classList.add("myworld-cal-sat");
      d.textContent = name;
      dows.appendChild(d);
    });
    popup.appendChild(dows);
    const grid = createDiv();
    grid.className = "myworld-cal-grid";
    const firstDayOfMonth = displayDate.clone().startOf("month");
    const startDayOfWeek = firstDayOfMonth.day();
    const startDate = firstDayOfMonth.clone().subtract(startDayOfWeek, "days");
    const primaryMonthNum = displayDate.month();
    const todayStr = window.moment().format("YYYY-MM-DD");
    for (let i = 0; i < 42; i++) {
      const currentCellDate = startDate.clone().add(i, "days");
      const ds = currentCellDate.format("YYYY-MM-DD");
      const cell = createDiv();
      cell.className = "myworld-cal-day";
      if (currentCellDate.month() !== primaryMonthNum) {
        cell.classList.add("myworld-cal-other-month");
      }
      if (ds < todayStr) {
        cell.classList.add("myworld-cal-past");
      }
      cell.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        onSelect(ds, currentImportant);
        cleanupAndClose();
      });
      if (ds === todayStr)
        cell.classList.add("myworld-cal-today");
      if (ds === initialDate)
        cell.classList.add("myworld-cal-selected");
      const dow = currentCellDate.day();
      if (dow === 0)
        cell.classList.add("myworld-cal-sun");
      if (dow === 6)
        cell.classList.add("myworld-cal-sat");
      cell.textContent = currentCellDate.format("D");
      cell.setAttribute("data-date", ds);
      cell.setAttribute("role","button");
      cell.setAttribute("aria-label",ds);
      cell.tabIndex=ds===keyboardDate ? 0 : -1;
      grid.appendChild(cell);
    }
    popup.appendChild(grid);
    const footer = createDiv();
    footer.className = "myworld-cal-footer";
    const btnDelete = createEl("button");
    btnDelete.className = "myworld-cal-foot-btn";
    btnDelete.textContent = t("cal_delete", lang);
    btnDelete.addEventListener(taskMode ? "click" : "mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      onSelect(null, currentImportant);
      cleanupAndClose();
    });
    const btnImportant = createEl("button");
    btnImportant.className = "myworld-cal-foot-btn myworld-cal-important-btn" + (currentImportant ? " is-active" : "");
    btnImportant.textContent = lang === "ko" ? "\uC911\uC694" : "Important";
    btnImportant.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      currentImportant = !currentImportant;
      btnImportant.classList.toggle("is-active", currentImportant);
      popup.classList.toggle("is-important", currentImportant);
      onSelect(currentSelectedDate, currentImportant);
    });
    const btnToday = createEl("button");
    btnToday.className = "myworld-cal-foot-btn myworld-cal-today-btn";
    btnToday.textContent = t("cal_today", lang);
    btnToday.addEventListener(taskMode ? "click" : "mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      onSelect(window.moment().format("YYYY-MM-DD"), currentImportant);
      cleanupAndClose();
    });
    if (taskMode) {
      const btnTomorrow=createEl("button");
      btnTomorrow.className="myworld-cal-foot-btn";
      btnTomorrow.textContent=lang === "ko" ? "내일" : "Tomorrow";
      btnTomorrow.addEventListener("click",()=>{onSelect(window.moment().add(1,"day").format("YYYY-MM-DD"));cleanupAndClose();});
      btnDelete.textContent=lang === "ko" ? "날짜 지우기" : "Clear date";
      footer.appendChild(btnToday);
      footer.appendChild(btnTomorrow);
      footer.appendChild(btnDelete);
    } else {
      footer.appendChild(btnDelete);
      if (allowImportant) footer.appendChild(btnImportant);
      footer.appendChild(btnToday);
    }
    popup.appendChild(footer);
  };
  render();
  doc.body.appendChild(popup);
  placePopup();
  const focusDate=()=>{const cells=[...popup.querySelectorAll(".myworld-cal-day")];const target=cells.find(cell=>cell.getAttribute("data-date")===keyboardDate) || cells[0];if(target){keyboardDate=target.getAttribute("data-date");cells.forEach(cell=>cell.tabIndex=cell===target?0:-1);target.focus();}};
  popup.addEventListener("keydown",e=>{
    if(e.isComposing || e.keyCode===229) return;
    if(e.key==="Tab") {
      const controls=[...popup.querySelectorAll("button, [tabindex='0']")].filter(control=>!control.disabled);
      const index=controls.indexOf(doc.activeElement);
      const next=controls[(index+(e.shiftKey?-1:1)+controls.length)%controls.length];
      if(next){e.preventDefault();next.focus();}return;
    }
    if((e.ctrlKey || e.metaKey) && e.key==="Enter"){e.preventDefault();e.stopPropagation();return;}
    const cell=e.target.closest?.(".myworld-cal-day");
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    if(cell && delta){
      e.preventDefault();keyboardDate=baseDate.clone().date(1).year(Number(keyboardDate.slice(0,4))).month(Number(keyboardDate.slice(5,7))-1).date(Number(keyboardDate.slice(8,10))).add(delta,"days").format("YYYY-MM-DD");
      monthOffset=(Number(keyboardDate.slice(0,4))-baseDate.year())*12+Number(keyboardDate.slice(5,7))-1-baseDate.month();render();focusDate();
    } else if(e.key==="Enter" || e.key===" ") {
      if(cell || e.target.classList.contains("myworld-cal-nav-btn") || (!taskMode && e.target.classList.contains("myworld-cal-foot-btn"))) {
        e.preventDefault();e.target.dispatchEvent(new ownerWindow.MouseEvent("mousedown",{bubbles:true,cancelable:true}));
        if(!closed && !cell) focusDate();
      }
    }
  });
  focusDate();
  doc.addEventListener("mousedown",outsideClickHandler);
  doc.addEventListener("keydown",escapeHandler,true);
  ownerWindow.addEventListener("pagehide",cleanupAndClose);
  ownerWindow.addEventListener("resize",placePopup);
  viewport?.addEventListener("resize",placePopup);
  viewport?.addEventListener("scroll",placePopup);
  observer?.observe(doc.body,{childList:true});
}
const goalSectionsByDocument = new WeakMap();
function editorScheduleSections(doc) {
  let sections=goalSectionsByDocument.get(doc);
  if (!sections) {
    sections=schedulePresentationIndex(doc.toString());
    goalSectionsByDocument.set(doc,sections);
  }
  return sections;
}
function editorTodoGoalLine(doc,lineNumber) {
  return isTodoGoalLine(editorScheduleSections(doc),lineNumber-1);
}
function isScheduleTodayTaskLine(doc,lineNumber) {
  const sections=editorScheduleSections(doc), index=lineNumber-1;
  return sections.some(section=>(section.kind==="todo" || section.kind==="project") &&
    index>=section.start && index<=section.end) && !isTodoGoalLine(sections,index);
}
function canAssignTodayToTask(line) {
  const marker=REGEX.STATUS_MATCH.exec(line);
  return Boolean(marker && line.slice(marker[0].length).trim() &&
    !REGEX.MATCH_TASK_CLOSED.test(line) && !readTaskMetadata(line).date);
}
function isDateClickableRange(view, pos) {
  const line = view.state.doc.lineAt(pos);
  const text = line.text;
  const regex = /📅\s*(\d{4}-\d{2}-\d{2})/g;
  let match, dateIndex=0;
  while ((match = regex.exec(text)) !== null) {
    const start = line.from + match.index;
    const end = start + match[0].length;
    if (pos >= start && pos <= end) {
      return { isMatch: true, dateStr: match[1], lineNo: line.number, exactFrom: start, exactTo: end, dateIndex };
    }
    dateIndex++;
  }
  return { isMatch: false, dateStr: "", lineNo: 0, exactFrom: 0, exactTo: 0 };
}
function calendarEditorFile(app, view) {
  return app.workspace.getLeavesOfType("markdown").find(leaf => leaf.view.containerEl.contains(view.dom))?.view.file;
}
function resolveEditorCalendarLine(openedDoc, openedLine, latestDoc, date, dateIndex) {
  if (latestDoc === openedDoc) return openedLine;
  const staleTarget = "클릭한 항목이 변경되었습니다. 달력을 다시 열어 주세요.";
  const id = readTaskMetadata(openedLine.text).blockId?.slice(1);
  if (!id) throw new Error(staleTarget);

  const openedText = openedDoc.toString();
  const openedIndex = openedLine.number - 1;
  const section = readingTaskSectionSource({text:openedText,lineStart:openedIndex,lineEnd:openedIndex});
  const locator = {id,date,dateIndex};
  const resolve = lines => resolveTaskDateLine(lines,locator,undefined,undefined,readingTaskSectionRange(lines,section));
  if (resolve(openedText.split("\n")) !== openedIndex) throw new Error(staleTarget);
  return latestDoc.line(resolve(latestDoc.toString().split("\n")) + 1);
}
var RebuildDecorations = import_state.StateEffect.define();
var buildDateClickablePlugin = (app, getPlugin) => import_view.ViewPlugin.fromClass(class {
  constructor(view) {
    __publicField(this, "decorations");
    this.decorations=this.buildDeco(view);
    this.refresh=taskEditorDecorationRefresh(view,RebuildDecorations,current=>this.buildDeco(current));
  }
  update(update) {
    this.decorations=this.refresh.update(update,this.decorations);
  }
  destroy() {
    this.refresh.destroy();
  }
  buildDeco(view) {
    const builder = new import_state.RangeSetBuilder();
    const activeFile = calendarEditorFile(app, view);
    if (!activeFile)
      return builder.finish();
    const plugin = getPlugin();
    const activePath = activeFile.path.replace(/\\/g, "/");
    const schedulePath = (plugin.settings.mainSchedulePath || "").replace(/\\/g, "/");
    const projectDir = (plugin.settings.projectDirectory || "").replace(/\\/g, "/");
    const dirPrefix = projectDir.endsWith("/") ? projectDir : projectDir + "/";
    const isSchedule = activePath === schedulePath;
    const isProject = activePath.startsWith(dirPrefix);
    if (!isSchedule && !isProject)
      return builder.finish();
    const processedLines = /* @__PURE__ */ new Set();
    const decoEntries = [];
    const todayStr = window.moment().format("YYYY-MM-DD");
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to; ) {
        const line = view.state.doc.lineAt(pos);
        if (!processedLines.has(line.number)) {
          processedLines.add(line.number);
          const isCompletedTask = /^[\s]*(?:>\s*)*[-*+]\s+\[[xX]\]/.test(line.text);
          const regex = /📅\s*(\d{4}-\d{2}-\d{2})/g;
          let match;
          while (!NUMBERED_CHECKBOX.test(line.text) && (!isSchedule || !editorTodoGoalLine(view.state.doc, line.number)) && (match = regex.exec(line.text)) !== null) {
            const start = line.from + match.index;
            const end = start + match[0].length;
            if (isCompletedTask) {
              decoEntries.push({ from: start, to: end, deco: import_view.Decoration.mark({ class: "myworld-hidden-completed-item" }) });
            } else {
              const dateStr = match[1];
              let cls = "myworld-date-clickable-text";
              if (dateStr < todayStr)
                cls += " myworld-overdue";
              decoEntries.push({ from: start, to: end, deco: import_view.Decoration.mark({ class: cls }) });
            }
          }
          const blockIdMatch = line.text.match(/\s+(\^[a-zA-Z0-9-]+)$/);
          if (blockIdMatch && blockIdMatch.index !== void 0) {
            const start = line.from + blockIdMatch.index;
            const end = line.to;
            decoEntries.push({ from: start, to: end, deco: import_view.Decoration.mark({ class: "myworld-hidden-block-id" }) });
          }
          const importantToken = REGEX.MATCH_TASK.test(line.text) && taskMetadataSuffix(line.text).importantToken;
          if (importantToken) {
            const start = line.from + importantToken.index;
            const end = start + importantToken[0].length;
            decoEntries.push({ from: start, to: end, deco: import_view.Decoration.mark({ class: "myworld-hidden-star" }) });
          }
        }
        pos = line.to + 1;
      }
    }
    decoEntries.sort((a, b) => {
      if (a.from !== b.from)
        return a.from - b.from;
      const aIsLine = a.to === a.from;
      const bIsLine = b.to === b.from;
      if (aIsLine && !bIsLine)
        return -1;
      if (!aIsLine && bIsLine)
        return 1;
      return a.to - b.to;
    });
    for (const e of decoEntries) {
      try {
        builder.add(e.from, e.to, e.deco);
      } catch (err) {
      }
    }
    return builder.finish();
  }
}, {
  decorations: (v) => v.decorations,
  eventHandlers: {
    mousedown: (e, view) => {
      const lang = getPlugin().settings.language || "en";
      const target = e.target;
      if (target && target.classList.contains("myworld-date-clickable-text")) {
        const openedFile = calendarEditorFile(app, view);
        if (!openedFile) return false;
        let baselineDoc=view.state.doc;
        const pos=view.posAtDOM(target);
        let baselineLine=baselineDoc.lineAt(pos);
        if (NUMBERED_CHECKBOX.test(baselineLine.text) || editorTodoGoalLine(baselineDoc,baselineLine.number)) return false;
        const { isMatch, dateStr, dateIndex } = isDateClickableRange(view, pos);
        if (isMatch) {
          e.preventDefault();
          const rect = target.getBoundingClientRect();
          const doc = view.dom.ownerDocument;
          const allowImportant=REGEX.MATCH_TASK.test(baselineLine.text);
          const initialImportant=allowImportant && readTaskMetadata(baselineLine.text).isImportant;
          let expectedDate=dateStr,currentImportant=initialImportant;
          buildCalendarPopup(dateStr, rect.left + rect.width / 2, rect.top + rect.height / 2, (newDate, isImportant) => {
            try {
              if (calendarEditorFile(app, view) !== openedFile) throw new Error("편집 중인 문서가 바뀌었습니다. 달력을 다시 열어 주세요.");
              const latestDoc = view.state.doc;
              const latestLine = resolveEditorCalendarLine(baselineDoc,baselineLine,latestDoc,expectedDate,dateIndex);
              if (NUMBERED_CHECKBOX.test(latestLine.text) || REGEX.MATCH_TASK.test(latestLine.text) !== allowImportant ||
                  REGEX.MATCH_TASK_COMPLETED.test(latestLine.text) || editorTodoGoalLine(latestDoc, latestLine.number)) {
                throw new Error("클릭한 항목이 변경되었습니다. 달력을 다시 열어 주세요.");
              }
              const importanceChange = allowImportant && isImportant !== currentImportant ? isImportant : undefined;
              const pluginInstance = getPlugin();
              const updatedLine = pluginInstance.updateTaskLineDate
                ? pluginInstance.updateTaskLineDate(latestLine.text,newDate,importanceChange,dateIndex,expectedDate)
                : latestLine.text;
              view.dispatch({
                changes:{from:latestLine.from,to:latestLine.to,insert:updatedLine},
                effects:RebuildDecorations.of(null)
              });
              const committedDoc=view.state.doc;
              const committedLine=committedDoc.lineAt(latestLine.from);
              if (committedLine.text===updatedLine) {
                baselineDoc=committedDoc;
                baselineLine=committedLine;
                expectedDate=newDate;
                currentImportant=isImportant;
              }
            } catch (err) {
              console.error("[Date Click] view dispatch \uC2E4\uD328:", err);
              new import_obsidian17.Notice(err.message || String(err));
            }
          }, doc, lang, initialImportant, false, allowImportant);
          return true;
        }
      }
    }
  }
});
var TodayEmojiWidget = class extends import_view.WidgetType {
  constructor(view,lang,isSchedule) {
    super();
    this.view=view;
    this.lang=lang;
    this.isSchedule=isSchedule;
  }
  eq(other) {
    return this.isSchedule===other.isSchedule;
  }
  ignoreEvent() {
    return true;
  }
  toDOM() {
    const span = createSpan();
    span.className = "myworld-today-btn";
    span.textContent = "\u{1F4C5}";
    span.title = t("cal_tooltip", this.lang);
    span.contentEditable = "false";
    span.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const view=this.view, doc=view.state.doc, pos=view.posAtDOM(span);
      if (!Number.isInteger(pos) || pos<0 || pos>doc.length) return;
      const line=doc.lineAt(pos);
      if (!canAssignTodayToTask(line.text) || this.isSchedule && !isScheduleTodayTaskLine(doc,line.number)) return;
      const updated=replaceTaskDateToken(line.text,window.moment().format("YYYY-MM-DD"));
      view.dispatch({changes:{from:line.from,to:line.to,insert:updated},effects:RebuildDecorations.of(null)});
    });
    return span;
  }
};
function buildTodayButtonExtension(app, getPlugin) {
  return import_view.ViewPlugin.fromClass(class {
    constructor(view) {
      __publicField(this, "decorations");
      this.decorations=this.buildDecorations(view);
      this.refresh=taskEditorDecorationRefresh(view,RebuildDecorations,current=>this.buildDecorations(current),true);
    }
    update(update) {
      this.decorations=this.refresh.update(update,this.decorations);
    }
    destroy() {
      this.refresh.destroy();
    }
    buildDecorations(view) {
      const builder = new import_state.RangeSetBuilder();
      const activeFile=calendarEditorFile(app,view);
      if (!activeFile) return builder.finish();
      const plugin=getPlugin();
      const activePath=activeFile.path.replace(/\\/g,"/");
      const schedulePath=(plugin.settings.mainSchedulePath || "").replace(/\\/g,"/");
      const isSchedule=activePath===schedulePath;
      if (!isSchedule && !plugin.utils.isProjectFile(activeFile)) return builder.finish();
      const lang=plugin.settings.language || "en";
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = view.state.doc.lineAt(pos);
          if (canAssignTodayToTask(line.text) && (!isSchedule || isScheduleTodayTaskLine(view.state.doc,line.number))) {
            builder.add(line.to,line.to,import_view.Decoration.widget({
              widget:new TodayEmojiWidget(view,lang,isSchedule),side:2
            }));
          }
          pos = line.to + 1;
        }
      }
      return builder.finish();
    }
  }, {
    decorations: (v) => v.decorations
  });
}

