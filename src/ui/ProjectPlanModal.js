// src/ui/ProjectPlanModal.ts
var import_obsidian14 = require("obsidian");

function renderProjectIdConflicts(modal, container, file, conflicts) {
  if (!conflicts?.length) return;
  const notice = container.createDiv({cls:"myworld-project-context",attr:{role:"status"}});
  const details = conflicts.map(({heading,id,lines})=>`${heading} ${id} (${lines.join(", ")}줄)`).join(" · ");
  notice.createSpan({text:`중복 ID의 계획·실행 연결을 건너뛰었습니다. ${details} `});
  notice.createEl("button",{text:"원문 열기"}).addEventListener("click",()=>{
    void modal.app.workspace.openLinkText(file.path,"",false);
  });
}

function renderProjectTaskRows(modal, container, file, source, headings, items, renderTask, deletedSources) {
  const range = headings.map(heading => modal.utils.getSectionRange(source, heading)).find(Boolean);
  const lines = range ? source.slice(range.start, range.end).split(/\r?\n/).slice(1) : [];
  const visible = withoutFencedTasks(lines);
  const body = lines.filter((_, index) => !isProjectProgressLine(visible[index])).join("\n");
  const entries = taskBlockEntries(body, items, item => item, deletedSources);
  refreshDraftOutline(entries);
  const visibleEntries = withoutFencedTasks(entries.map(entry => typeof entry === "string" ? entry : ""));
  const groups = modal.projectTaskGroups ||= new Map();
  const indentGroups = modal.taskIndentGroups ||= new Map();
  const notes = [];
  let index = 0, group = 0, indentGroup = 0;
  const flush = () => {
    const markdown = notes.splice(0).join("\n").trim();
    if (!markdown) return;
    const context = container.createDiv({cls:"myworld-project-context"});
    if (!modal.taskContextComponent) {
      modal.taskContextComponent = new import_obsidian14.Component();
      modal.taskContextComponent.load();
    }
    void import_obsidian14.MarkdownRenderer.render(modal.app, markdown, context, file.path, modal.taskContextComponent)
      .then(() => context.querySelectorAll("input").forEach(input => { input.disabled = true; }))
      .catch(() => { context.textContent = markdown; });
  };
  for (const [position, entry] of entries.entries()) {
    if (typeof entry === "string") {
      const heading = markdownHeading(visibleEntries[position]);
      if (heading && heading.level > 1) group++;
      if (/^\S/.test(entry)) indentGroup++;
      notes.push(entry);
    } else {
      flush();
      groups.set(entry.id, group);
      indentGroups.set(entry.id,indentGroup);
      renderTask(entry, index++);
    }
  }
  flush();
}

var ProjectPlanModal = class extends import_obsidian14.Modal {
  constructor(app, file, utils, language, onSave) {
    super(app);
    __publicField(this, "file");
    __publicField(this, "utils");
    __publicField(this, "language");
    __publicField(this, "onSaveCallback");
    __publicField(this, "items", []);
    __publicField(this, "showHelp", false);
    this.file = file;
    this.utils = utils;
    this.language = language;
    this.onSaveCallback = onSave;
    this.deletedTaskSources = new Set();
  }
  async onOpen() {
    this.modalEl.addClass("myworld-todo-modal-window");
    this.contentEl.addClass("myworld-todo-modal-content-flex");
    const rawContent = await this.utils.fileManager.getActiveViewOrFileText(this.file);
    this.originalContent=rawContent;
    this.deletedTaskSources.clear();
    this.projectIdConflicts=this.utils.projectIdConflicts(rawContent);
    const parsed = this.utils.parseProjectPlan(rawContent);
    this.items = parsed.items;
    this.linkedIds = this.utils.projectLinkedTaskIds(rawContent, this.items);
    this.render();
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
  setupDatePickerClick(input,onChange) { setupTaskDate(input,onChange,this.language); }
  getItemBorderColor(index) {
    return taskDateBorderColor(projectTaskDate(this.items, index, this.projectTaskGroups));
  }
  deleteProjectRows(ids) {
    const index = removeTaskRows(this.items, ids, this.deletedTaskSources);
    if (index === undefined) return;
    for (const id of ids) this.pendingExecutionCopies?.delete(id);
    this.render(this.items[Math.min(index, this.items.length - 1)]?.id || "ADD_INPUT_FOCUS");
  }

  moveItem(index, direction) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= this.items.length)
      return;
    const focusItem = this.items[index];
    const temp = this.items[index];
    this.items[index] = this.items[newIndex];
    this.items[newIndex] = temp;
    this.render(focusItem.id);
  }
  async submitAndClose() {
    const latest=await this.utils.fileManager.getActiveViewOrFileText(this.file);
    assertSectionUnchanged(this.utils,this.originalContent,latest,"# 계획");
    await this.onSaveCallback(this.items, this.items.filter(item=>this.pendingExecutionCopies?.has(item.id)), latest, this.deletedTaskSources);
    new import_obsidian14.Notice(t("notice_plan_saved", this.language));
    this.closeAfterTaskSave();
  }
  render(focusedItemId) {
    const { contentEl } = this;
    contentEl.empty();
    const isKo = this.language === "ko";
    const headerEl = contentEl.createDiv({ cls: "myworld-todo-modal-header-flex" });
    headerEl.createEl("h2", {
      text: `${t("plan_modal_title", this.language)} - ${this.file.basename}`,
      cls: "myworld-todo-modal-title-flex"
    });
    const helpBtn = headerEl.createEl("button", {
      text: "?",
      title: isKo ? "\uB2E8\uCD95\uD0A4 \uC0AC\uC6A9 \uC124\uBA85\uC11C" : "Keyboard Shortcuts Help",
      cls: "myworld-todo-help-btn-flex"
    });
    helpBtn.addEventListener("click", () => {
      this.showHelp = !this.showHelp;
      this.render(focusedItemId);
    });
    if (this.showHelp) {
      const helpBox = contentEl.createDiv({ cls: "myworld-todo-help-box" });
      helpBox.createDiv({ text: t("todo_modal_help_title", this.language), cls: "myworld-todo-help-title" });
      helpBox.createDiv({ text: t("todo_modal_help_enter", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_indent", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_move", this.language) });
      helpBox.createDiv({ text: isKo ? "\u2022 \u2B06\uFE0F \uBC84\uD2BC : \uD574\uB2F9 \uACC4\uD68D\uC744 \uCD5C\uC0C1\uB2E8 # \uC2E4\uD589 \uAD6C\uC5ED\uC73C\uB85C \uC989\uC2DC \uBCF5\uC81C" : "\u2022 \u2B06\uFE0F Button : Copy plan task directly to # Execution section" });
    }
    const progressCard = contentEl.createDiv({ cls: "myworld-project-overview-card" });
    const { pct, doneCount: done, totalCount: total } = this.utils.calculateTreeProgress(this.items);
    const progressHeader = progressCard.createDiv({ cls: "myworld-plan-progress-header" });
    progressHeader.createSpan({ text: t("plan_progress_label", this.language), cls: "myworld-plan-progress-title" });
    progressHeader.createSpan({
      text: `${pct}% (${done}/${total} ${isKo ? "\uC644\uB8CC" : "Done"})`,
      cls: "myworld-plan-progress-percent"
    });
    const trackEl = progressCard.createDiv({ cls: "myworld-plan-progress-track" });
    const fillEl = trackEl.createDiv({ cls: "myworld-plan-progress-fill" });
    fillEl.setCssStyles({
      width: `${pct}%`
    });
    const addSection = contentEl.createDiv({ cls: "myworld-todo-add-section" });
    const inputEl = addSection.createEl("textarea", {
      attr: {rows: "1"},
      placeholder: t("plan_add_placeholder", this.language),
      cls: "myworld-todo-add-input"
    });
    const dateInputEl = addSection.createEl("input", {
      type: "date",
      cls: "myworld-todo-add-date"
    });
    this.setupDatePickerClick(dateInputEl, () => {
    });
    const submitNewTask = () => {
      const textVal = inputEl.value.trim();
      if (!textVal)
        return;
      const newItem = {
        id: `plan-item-new-${Date.now()}-${this.taskNewItemSequence = (this.taskNewItemSequence || 0) + 1}`,
        content: textVal,
        completed: false,
        date: dateInputEl.value || void 0,
        indentLevel: 0
      };
      this.items.push(newItem);
      dateInputEl.value = "";
      dateInputEl.refreshTaskDate();
      this.render("ADD_INPUT_FOCUS", addSection);
    };
    const addBtn = addSection.createEl("button", {
      text: isKo ? "\uCD94\uAC00" : "Add",
      cls: "mod-cta"
    });
    addBtn.addEventListener("click", submitNewTask);
    const listContainer = contentEl.createDiv({ cls: "myworld-todo-list-container-flex" });
    renderProjectIdConflicts(this,listContainer,this.file,this.projectIdConflicts);
    if (this.items.length === 0) {
      listContainer.createDiv({
        text: isKo ? "계획 없음" : "No plan tasks yet.",
        cls: "myworld-todo-empty"
      });
    }
    renderProjectTaskRows(this,listContainer,this.file,this.originalContent,["# 계획","# Plan"],this.items,
      (item,idx)=>this.renderTaskRow(listContainer,item,idx,isKo),this.deletedTaskSources);
    const footerEl = contentEl.createDiv({ cls: "myworld-todo-modal-footer-flex" });
    const saveBtn = footerEl.createEl("button", {
      text: t("plan_save_btn", this.language),
      cls: "mod-cta myworld-todo-save-btn-flex"
    });
    saveBtn.addEventListener("click", () => {
      void this.submitAndClose();
    });

  }
  renderTaskRow(container,item,idx,isKo) {
        const isChild = (item.markdownDepth ?? item.indentLevel) > 0;
        const row = container.createDiv({
          cls: `myworld-todo-item-row ${item.completed ? "is-completed" : ""} ${isChild ? "is-child-task" : ""}`
        });
        row.myworldTaskItem=item;
        const borderColor = this.getItemBorderColor(idx);
        row.setCssStyles({
          marginLeft: `${(item.markdownDepth ?? item.indentLevel) * 16}px`,
          borderLeft: `3px solid ${borderColor}`
        });
        const checkbox = row.createEl("input", {
          type: "checkbox",
          cls: "myworld-todo-checkbox"
        });
        checkbox.checked = item.completed;
        checkbox.addEventListener("change", () => {
          this.updatePlanTaskCompletion(item,checkbox.checked);
        });
        const textInput = row.createEl("textarea", {
          attr: {rows:"1",wrap:"soft"},
          value: item.content,
          cls: "myworld-todo-text-input"
        });
        if (this.linkedIds?.has(item.blockId)) textInput.classList.add("myworld-project-linked");
    textInput.value=item.content;
    textInput.dataset.itemId = item.id;
        textInput.addEventListener("input", () => {
          item.content = textInput.value;
        });
        textInput.addEventListener("keydown", (e) => {
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            this.moveItem(this.items.indexOf(item), e.key === "ArrowUp" ? -1 : 1);
          }
        });
        const itemDateInput = row.createEl("input", {
          type: "date",
          value: item.date || "",
          cls: "myworld-todo-item-date"
        });
        this.setupDatePickerClick(itemDateInput, (val) => {
          item.date = val || void 0;
          this.taskItemChanged(item);
        });
        const copyBtn = row.createEl("button", {
          text: "\u2B06\uFE0F",
          title: isKo ? "\uC2E4\uD589 \uD0ED\uC73C\uB85C \uBCF5\uC0AC" : "Copy to Execution tab",
          cls: "myworld-todo-copy-exec-btn"
        });
        this.pendingExecutionCopies ||= new Set();
        copyBtn.textContent="↑";
        copyBtn.classList.toggle("is-active",this.pendingExecutionCopies.has(item.id));
        copyBtn.setAttribute("aria-pressed",String(this.pendingExecutionCopies.has(item.id)));
        copyBtn.title="전체 저장 시 실행에 추가 (다시 누르면 취소)";
        copyBtn.addEventListener("click",()=>{
          if(this.pendingExecutionCopies.has(item.id))this.pendingExecutionCopies.delete(item.id);else this.pendingExecutionCopies.add(item.id);
          copyBtn.textContent="↑";
        copyBtn.classList.toggle("is-active",this.pendingExecutionCopies.has(item.id));
        copyBtn.setAttribute("aria-pressed",String(this.pendingExecutionCopies.has(item.id)));
          this.updateTaskStatus?.();
        });
        const repeatBtn=row.createEl("button",{title:"매일 반복",cls:`myworld-todo-star-btn ${item.repeatDaily ? "is-active" : ""}`});
        repeatBtn.addEventListener("click",()=>{item.repeatDaily=!item.repeatDaily;repeatBtn.classList.toggle("is-active",item.repeatDaily);});
        const starBtn=row.createEl("button",{title:"중요 표시",cls:`myworld-todo-star-btn ${item.isImportant ? "is-active" : ""}`});
        starBtn.addEventListener("click",()=>{item.isImportant=!item.isImportant;starBtn.classList.toggle("is-active",item.isImportant);row.classList.toggle("is-important",item.isImportant);});
        const delBtn = row.createEl("button", {
          text: "\u{1F5D1}\uFE0F",
          title: isKo ? "\uC0AD\uC81C" : "Delete",
          cls: "myworld-todo-del-btn"
        });
        delBtn.addEventListener("click", () => {
          this.deleteProjectRows(new Set([item.id]));
        });
        styleTaskActions(row,repeatBtn,starBtn,delBtn,item);
  }

  updatePlanTaskCompletion(item, completed) {
    const start = this.items.indexOf(item);
    if (start < 0) return;
    const end = completed ? taskSubtreeEnd(this.items,start) : start + 1;
    for (let index=start;index<end;index++) {
      const task = this.items[index];
      if (this.projectTaskGroups?.get(task.id) !== this.projectTaskGroups?.get(item.id)) break;
      if (task.completed === completed) continue;
      task.completed = completed;
      task.checkState = completed ? "x" : " ";
      this.taskItemChanged(task,true);
    }
    this.refreshTaskLayout({item});
  }
};

function projectGoalField(overview) {
  const lines = overview.split("\n");
  const {items}=markdownListOutline(lines);
  const listItems=new Map(items.map(node=>[node.lineIndex,node]));
  let start = 0;
  for (const [index, raw] of lines.entries()) {
    const fieldItem=listItems.get(index);
    if (!fieldItem || fieldItem.parent) {start+=raw.length+1;continue;}
    const field = /^([-*+][ \t]+)(목표|Goal)[ \t]*(?::[ \t]*(.*))?[ \t]*$/i.exec(raw.replace(/\r$/, ""));
    if (field) {
      const goals=field[3]?.trim() ? [{content:field[3].trim(),indentLevel:0,sourceGoalIndex:0}] : [];
      const prefixLines=[];
      let trailingLines=prefixLines;
      let end=start+raw.replace(/\r$/, "").length;
      let offset=start+raw.length+1;
      for (let cursor=index+1;cursor<fieldItem.endLineIndex;cursor++) {
        const line=lines[cursor].replace(/\r$/, "");
        const node=listItems.get(cursor);
        const child=node && /^([ \t]+)([-*+]|\d{1,9}[.)])([ \t]+)(.+)$/.exec(line);
        if (child) {
          const baseIndent=child[1].match(/^(?:\t| {1,4})/)[0];
          trailingLines=[];
          goals.push({content:child[4].trim(),indentLevel:node.depth-1,baseIndent,
            rawIndent:child[1].slice(baseIndent.length),listMarker:child[2],markerSpace:child[3],
            sourceGoalIndex:goals.length,trailingLines});
        } else trailingLines.push(line);
        end=offset+line.length;
        offset+=lines[cursor].length+1;
      }
      return {start,end,label:field[2],prefix:field[1],goals,prefixLines};
    }
    start += raw.length + 1;
  }
  return null;
}
function normalizeGoalHierarchy(goals,keep=()=>true) {
  const roots = [];
  const parents = [];
  for (const goal of goals) {
    const depth = goal.indentLevel;
    while (parents.length && parents[parents.length-1].depth >= depth) parents.pop();
    const parent = parents[parents.length-1];
    const children = keep(goal) ? [] : null;
    if (children) {
      const siblings = parent?.depth === depth-1 && parent.children ? parent.children : roots;
      goal.indentLevel = siblings === roots ? 0 : parent.goal.indentLevel+1;
      if (goal.indentLevel!==depth) { delete goal.rawIndent; delete goal.listMarker; }
      siblings.push({goal,children});
    }
    // Keep the missing parent in the path so a previous sibling cannot adopt its children.
    parents.push({depth,goal,children});
  }
  const ordered = [];
  const visit = nodes => {
    for (const {goal,children} of nodes) {
      ordered.push(goal);
      visit(children);
    }
  };
  visit(roots);
  return ordered;
}
function readProjectPeriod(text, utils) {
  if(utils) {
    const range=utils.getSectionRange(text,"# 개요");
    text=range ? text.slice(range.start,range.end) : "";
  }
  const {line="",startDate="",endDate=""}=projectPeriodField(text) || {};
  return [line,startDate,endDate];
}
function projectPeriodLine(start,end,label="기한") {
  return `${label} :${start ? ` 📅 ${start} ~` : ""}${end ? ` 📅 ${end}` : ""}`;
}
function ensureProjectOverview(text, utils, language) {
  if (utils.getSectionRange(text,"# 개요")) return text;
  const newline = text.match(/\r?\n/)?.[0] || "\n";
  const at = utils.getSectionRange(text,"# 실행")?.end ?? frontmatterEnd(text);
  const fields = language === "en" ? ["# Overview","- Period :","- Goal :"] : ["# 개요","- 기한 :","- 목표 :"];
  const before = text.slice(0,at), after = text.slice(at);
  const prefix = before && !before.endsWith("\n") ? newline : "";
  const suffix = (after ? !after.startsWith(newline) : before.endsWith("\n")) ? newline : "";
  return before + prefix + fields.join(newline) + suffix + after;
}
function updateProjectPeriod(text, utils, [start,end], language) {
  assertProjectPeriodOrder(start,end);
  text = ensureProjectOverview(text,utils,language);
  const range=utils.getSectionRange(text,"# 개요");
  const overview=text.slice(range.start,range.end), field=projectPeriodField(overview);
  const line=(field?.prefix ?? "- ")+projectPeriodLine(start,end,field?.label ?? (language==="en" ? "Period" : "기한"));
  if(field) {
    const offset=range.start+field.start;
    return text.slice(0,offset)+line+field.suffix+text.slice(offset+field.line.length);
  }
  const headerEnd=overview.indexOf("\n"), newline=text.match(/\r?\n/)?.[0] || "\n";
  if(headerEnd<0)return text.slice(0,range.end)+newline+line+text.slice(range.end);
  const insert=range.start+headerEnd+1;
  return text.slice(0,insert)+line+newline+text.slice(insert);
}
function positionTaskHelp(modal) {
  modal.modalEl.querySelector(".myworld-corner-help")?.remove();
  const help=modal.contentEl.querySelector(".myworld-todo-help-btn-flex");
  if(help){help.classList.add("myworld-corner-help");help.setAttribute("aria-label","도움말");modal.modalEl.appendChild(help);}
}
function installTaskEditor(ModalClass, project=false) {
  const proto=ModalClass.prototype;
  const nativeClose=proto.close;
  proto.closeAfterTaskSave=function(){this.taskAllowClose=true;nativeClose.call(this);};
  proto.close=function(){
    if(this.taskSaving || this.taskClosePrompt) return;
    const draft=this.hasTaskDraft();
    if(!this.taskAllowClose && (draft || this.hasSegmentChanges?.() || this.pendingExecutionCopies?.size || this.projectSections?.some(section=>section.periodDirty) || this.taskStructureChanged || this.taskChangedItems?.size)) {
      closeTaskCalendar(this.contentEl.ownerDocument);
      const editor=this, prompt=new import_obsidian10.Modal(this.app);
      this.taskClosePrompt=prompt;
      const previous=this.contentEl.ownerDocument.activeElement;
      prompt.onOpen=()=>{
        prompt.modalEl.addClass("myworld-unsaved-modal");
        prompt.contentEl.createEl("h3",{text:"변경 사항을 저장할까요?"});
        prompt.contentEl.createEl("p",{text:draft ? "아직 추가하지 않은 입력도 있습니다. 계속 편집에서 추가한 뒤 저장해 주세요." : "변경 사항을 저장하고 닫을까요?"});
        const actions=prompt.contentEl.createDiv({cls:"myworld-unsaved-actions"});
        const resume=actions.createEl("button",{text:"계속 편집"});
        resume.addEventListener("click",()=>prompt.close());
        const discard=actions.createEl("button",{text:"저장 안 함",cls:"myworld-unsaved-discard"});
        discard.addEventListener("click",()=>{prompt.close();editor.taskAllowClose=true;nativeClose.call(editor);});
        const save=actions.createEl("button",{text:"저장 후 닫기",cls:"mod-cta"});
        save.disabled=draft;
        save.addEventListener("click",()=>{prompt.close();void editor.submitAndClose();});
        resume.focus();
      };
      prompt.onClose=()=>{editor.taskClosePrompt=null;if(previous?.isConnected)previous.focus();};
      prompt.open();return;
    }
    nativeClose.call(this);
  };
  const sameGroup = (modal, first, second) =>
    first?.plainParent === second?.plainParent && first?.todoChunk === second?.todoChunk && modal.projectTaskGroups?.get(first?.id) === modal.projectTaskGroups?.get(second?.id);
  proto.moveItem=function(a,b,c) {
    const items=project ? this.projectSections[a].items : this.items;
    const index=project ? b : a, direction=project ? c : b, id=items[index].id;
    const sibling=moveTaskSubtree(items,index,direction,(first,second)=>sameGroup(this,first,second));
    if(project && sibling && !this.taskShowCompleted && !this.taskOnlyOpen) {
      const row=[...this.contentEl.querySelectorAll(".myworld-todo-item-row")].find(row=>row.myworldTaskItem===sibling);
      if(row?.hidden && (sibling.completed || tasksUnderCompletedParents(items).has(sibling.id)))
        this.taskShowCompleted=true;
    }
    this.render(id);
  };
  proto.changeIndent=function(a,b,c) {
    const item=project ? this.projectSections[a]?.items[b] : this.items[a];
    this.indentTaskSelection(item,project ? c : b);
  };
  proto.indentTaskSelection=function(item,direction,rangeSelection=false) {
    if (!item) return;
    const selection=this.taskSelectionMode && this.taskSelected?.size ? this.taskSelected : this.indentRange;
    const ids=selection?.size ? selection : new Set([item.id]);
    const options={vault:this.app?.vault,groups:this.taskIndentGroups || this.projectTaskGroups,rangeSelection:rangeSelection || !!selection?.size};
    let changed=false;
    for (const list of lists(this)) {
      if (!list.some(row=>ids.has(row.id))) continue;
      if (!project && !this.projectTaskGroups && options.groups) {
        let group=0;
        for (const row of list) {
          group=options.groups.get(row.id) ?? group;
          options.groups.set(row.id,group);
        }
      }
      if (indentEditorRows(list,ids,direction,options)) changed=true;
    }
    if (changed) this.render(item.id);
  };
  const lists=m=>project ? m.projectSections.map(s=>s.items) : [m.items];
  proto.insertInlineTask=function(id) {
    const items=lists(this).find(items=>items.some(item=>item.id===id));
    if(!items)return;
    const index=items.findIndex(item=>item.id===id);
    const item=insertInlineTaskSibling(items,id,items[index].date);
    if(!item)return;
    if (items[index].todoChunk!==undefined) {
      item.todoChunk=items[index].todoChunk;
      this.taskIndentGroups.set(item.id,item.todoChunk);
    }
    this.taskInlineDraftIds ||= new Set();this.taskInlineDraftIds.add(item.id);
    this.render(item.id);
  };
  proto.acceptTaskInput=function(input) {
    const item=input.closest(".myworld-todo-item-row")?.myworldTaskItem;
    if (!input.value.trim() && (!item || this.taskInlineDraftIds?.has(item.id))) {
      void this.submitAndClose();
    } else if (!project && (input.classList.contains("myworld-quarter-add-input") || item?.isQuarterGoal)) {
      this.quarterDraftIds?.delete(this.selectedQuarter);
      this.render("QUARTER_INPUT_FOCUS");
    } else if (item) {
      this.insertInlineTask(item.id);
    } else {
      input.closest(".myworld-todo-add-section")?.querySelector(".mod-cta")?.click();
    }
  };
  proto.taskMoveBlocked=function(){return !!((this.taskQuery || "").trim() || this.taskOnlyImportant || this.taskOnlyOpen || (this.projectFilter && this.projectFilter!=="all"));};
  proto.moveTaskSelection=function(ids,targetId,after=false){
    if(this.taskMoveBlocked()){new import_obsidian10.Notice("프로젝트 필터를 전체로 바꾼 뒤 이동해 주세요.");return false;}
    const items=lists(this).find(items=>items.some(item=>item.id===targetId));
    if(!items || [...ids].some(id=>!items.some(item=>item.id===id))){new import_obsidian10.Notice("같은 목록 안에서만 이동할 수 있습니다.");return false;}
    const parent=index=>{const level=items[index].indentLevel || 0;for(let j=index-1;j>=0;j--)if((items[j].indentLevel || 0)<level)return items[j].id;return null;};
    const targetIndex=items.findIndex(item=>item.id===targetId),roots=[];
    for(let i=0;i<items.length;i++)if(ids.has(items[i].id)){roots.push(i);i=taskSubtreeEnd(items,i)-1;}
    if(!roots.length)return false;
    const rows=new Map([...this.contentEl.querySelectorAll(".myworld-todo-item-row")].map(row=>[row.myworldTaskItem.id,row]));
    if(roots.some(i=>!sameGroup(this,items[i],items[targetIndex]) || parent(i)!==parent(targetIndex) || (items[i].indentLevel || 0)!==(items[targetIndex].indentLevel || 0) || rows.get(items[i].id)?.parentElement!==rows.get(targetId)?.parentElement)){
      new import_obsidian10.Notice("같은 그룹의 같은 단계 항목끼리 이동해 주세요. 하위 항목은 부모와 함께 이동합니다.");return false;
    }
    const moving=new Set();roots.forEach(i=>{for(let j=i;j<taskSubtreeEnd(items,i);j++)moving.add(items[j].id);});
    if(moving.has(targetId))return false;
    const block=items.filter(item=>moving.has(item.id));
    const boundary=after ? taskSubtreeEnd(items,targetIndex) : targetIndex;
    const at=items.slice(0,boundary).filter(item=>!moving.has(item.id)).length;
    const remaining=items.filter(item=>!moving.has(item.id));remaining.splice(at,0,...block);
    if(remaining.every((item,i)=>item===items[i]))return false;
    for (const i of roots) alignTaskSiblings(items,i,taskSubtreeEnd(items,i),items[targetIndex]);
    items.splice(0,items.length,...remaining);
    this.render(block[0].id);return true;
  };
  proto.applyBulkTaskDate=function(date){
    const selected=[...this.contentEl.querySelectorAll(".myworld-todo-item-row")]
      .filter(row=>!row.hidden)
      .map(row=>row.myworldTaskItem)
      .filter(item=>!item.isQuarterGoal && this.taskSelected?.has(item.id));
    if(!selected.some(item=>(item.date || "")!==(date || "")))return;
    selected.forEach(item=>{item.date=date || undefined;if(this.taskOriginalItems.get(item.id)===signature(item))this.taskChangedItems.delete(item.id);else this.taskChangedItems.add(item.id);this.taskObservedMeta?.set(item.id,itemMeta(item));});
    this.refreshTaskLayout();
  };
  proto.hasTaskDraft=function(){
    return [...this.contentEl.querySelectorAll(".myworld-todo-add-input"),...[...(this.taskDraftBars?.values() || [])].flatMap(bar=>[...bar.querySelectorAll(".myworld-todo-add-input")])].some(input=>input.value.trim());
  };
  proto.applyTaskFilters=function(){
    const rows=[...this.contentEl.querySelectorAll(".myworld-todo-item-row")];
    const renderedIds=new Set(rows.map(row=>row.myworldTaskItem?.id));
    const query=(this.taskQuery || "").trim().toLocaleLowerCase();
    let completed=0,shown=0;
    const visible=new Set(), inherited=new Set();
    const editing=this.contentEl.ownerDocument.activeElement;
    const editingId=editing?.classList?.contains("myworld-todo-text-input") ? editing.dataset.itemId : null;
    for(const items of lists(this)) {
      const parentsDone=project || !(this instanceof TodoManagerModal) ? tasksUnderCompletedParents(items) : null;
      const result=taskFilterVisibility(items,{renderedIds,query,onlyImportant:this.taskOnlyImportant,onlyOpen:this.taskOnlyOpen,
        showCompleted:this.taskShowCompleted,editingId,inheritedCompleted:project ? parentsDone : null});
      completed+=result.completed;for(const id of result.visible)visible.add(id);
      if (parentsDone) for (const id of parentsDone) inherited.add(id);
    }
    for(const row of rows){
      const task = row.myworldTaskItem;
      row.classList.toggle("is-under-completed-parent", inherited.has(task?.id) && !task?.completed);
      row.hidden=!visible.has(task?.id);
      if(!row.hidden)shown++;
    }
    if(this instanceof TodoManagerModal) {
      for(const group of this.todoSectionContainers?.values() || []) {
        group.hidden=![...group.querySelectorAll(".myworld-todo-item-row")].some(row=>!row.hidden);
      }
    }
    const selectedBefore=this.taskSelected?.size;
    for(const id of this.taskSelected || []) {
      if(!visible.has(id))this.taskSelected.delete(id);
    }
    if(this.taskSelected?.size!==selectedBefore)this.updateTaskSelection?.();
    if(this.taskCompletedButton){this.taskCompletedButton.textContent=`완료 ${completed}개 ${this.taskShowCompleted ? "▴" : "▾"}`;this.taskCompletedButton.title=this.taskShowCompleted ? "완료 항목 접기" : "완료 항목 펼치기";this.taskCompletedButton.setAttribute("aria-expanded",String(!!this.taskShowCompleted));}
    if(this.taskFilterEmpty)this.taskFilterEmpty.hidden=shown>0;
  };
  const signature=item=>{const {date,completed,isImportant,repeatDaily,...rest}=item;return JSON.stringify({...rest,date:date || undefined,completed:!!completed,isImportant:!!isImportant,repeatDaily:!!repeatDaily});};
  const order=m=>lists(m).filter(items=>items.length).map(items=>items.map(i=>i.id).join(",")).join("|");
  const itemMeta=item=>JSON.stringify([!!item.completed,item.date || "",!!item.isImportant,!!item.repeatDaily,item.indentLevel || 0,!!(item.isQuarterGoal ? segmentTitle(item) : item.content).trim()]);
  proto.queueTaskSecondaryUpdate=function() {
    if(this.taskSecondaryTimer)window.clearTimeout(this.taskSecondaryTimer);
    this.taskSecondaryTimer=window.setTimeout(()=>{
      this.taskSecondaryTimer=null;if(!this.contentEl.isConnected)return;
      if(this.taskQuery || this.taskOnlyImportant || this.taskOnlyOpen)this.applyTaskFilters();
    },160);
  };
  proto.taskItemChanged=function(item,deferLayout=false) {
    if(!this.taskOriginalItems)return;
    if(this.taskKnownItems && this.taskKnownItems.get(item.id)!==item){if(!lists(this).some(items=>items.includes(item)))return;this.taskKnownItems.set(item.id,item);}
    if(this.taskOriginalItems.get(item.id)===signature(item))this.taskChangedItems.delete(item.id);else this.taskChangedItems.add(item.id);
    const meta=itemMeta(item),previous=this.taskObservedMeta?.get(item.id);
    (this.taskObservedMeta ||= new Map()).set(item.id,meta);
    if(deferLayout)return;
    this.updateTaskStatus?.();
    if(previous!==meta)this.refreshTaskLayout({item});
    else if(this.taskQuery)this.queueTaskSecondaryUpdate();
  };
  proto.refreshTaskLayout=function({item}={}) {
    const root=this.contentEl,list=root.querySelector(".myworld-todo-list-container-flex");if(!list)return;
    const active=root.ownerDocument.activeElement,selection=active?.selectionStart!=null ? [active.selectionStart,active.selectionEnd] : null,scroll=list.scrollTop;
    const changedSection = project && item ? this.projectSections.find(section=>section.items.includes(item)) : null;
    const rowRoot = changedSection ? this.projectCards.get(changedSection) : root;
    const rows=new Map(Array.from(rowRoot?.querySelectorAll(".myworld-todo-item-row") || [],row=>[row.myworldTaskItem.id,row]));
    if(this instanceof TodoManagerModal && item?.isQuarterGoal)this.refreshSegmentTabs();
    if(project){
      const today = window.moment().startOf("day");
      const date = today.format("YYYY-MM-DD");
      for(const section of changedSection ? [changedSection] : this.projectSections) {
        this.refreshProjectState(section, today);
        const card = this.projectCards?.get(section);
        if (!this.targetFile && this.projectFilter !== "all" && Boolean(card) !== this.matchesProjectFilter(section, date)) {
          this.render();
          return;
        }
        const label=card?.querySelector(".myworld-project-progress-badge");
        if(label){label.textContent=`${section.pct}%`;label.setAttribute("aria-label",`진행률 ${section.pct}%`);}
        section.items.forEach((task,index)=>{const row=rows.get(task.id);if(row)row.style.borderLeftColor=this.getItemBorderColor(section,index);});
      }
    } else {
      if(!(this instanceof TodoManagerModal))this.refreshTaskProgress?.();
      this.items.forEach((task,index)=>{const row=rows.get(task.id);if(row)row.style.borderLeftColor=this.getItemBorderColor(index);});
    }
    for(const row of rows.values()){
      const dateInput = row.querySelector(".myworld-todo-item-date");
      const date = row.myworldTaskItem.date || "";
      if (dateInput && dateInput.value !== date) {
        dateInput.value = date;
        dateInput.refreshTaskDate();
      }
      const completed=!!row.myworldTaskItem.completed;
      row.classList.toggle("is-completed",completed);
      if(this instanceof ProjectPlanModal) {
        const checkbox=row.querySelector(".myworld-todo-checkbox");
        if(checkbox)checkbox.checked=completed;
      }
    }
    this.applyTaskFilters();this.updateTaskStatus?.();
    if(root.contains(active)){active.focus({preventScroll:true});if(selection)active.setSelectionRange(...selection);}
    list.scrollTop=scroll;
  };
  proto.tryIncrementalTaskRender=function(focusId, submittedBar) {
    if(!this.taskRenderedOrder || this.taskSelectionMode || this.taskQuery || this.taskOnlyImportant || this.taskOnlyOpen)return false;
    const all=lists(this).flat(),old=new Set(this.taskRenderedOrder),added=all.filter(item=>!old.has(item.id));
    if(!added.length || added.some(item=>item.isQuarterGoal) || all.filter(item=>old.has(item.id)).map(item=>item.id).join("|")!==this.taskRenderedOrder.join("|"))return false;
    const root=this.contentEl,list=root.querySelector(".myworld-todo-list-container-flex");if(!list || !this.renderTaskRow)return false;
    const targets=added.map(item=>{
      const section=project ? this.projectSections.find(section=>section.items.includes(item)) : null;
      const container=project ? this.projectCards?.get(section)?.querySelector(".myworld-project-items-container-flex")
        : this instanceof TodoManagerModal ? this.todoSectionContainers?.get(this.todoSections[item.todoChunk]?.key ?? -1) : list;
      return {item,section,container};
    });
    if(targets.some(target=>!target.container || target.container.querySelector(".myworld-project-context")))return false;
    for(const {item,section,container} of targets){
      this.projectTaskGroups?.set(item.id,0);
      if (this.taskIndentGroups) {
        const items=section?.items || this.items;
        const previous=items[items.indexOf(item)-1];
        this.taskIndentGroups.set(item.id,item.todoChunk ?? this.taskIndentGroups.get(previous?.id) ?? 0);
      }
      if(project)this.renderTaskRow(container,section,item,section.items.indexOf(item),this.language==="ko",this.projectSections.indexOf(section));else this.renderTaskRow(container,item,this.items.indexOf(item),this.language==="ko");
      const taskRows=[...container.querySelectorAll(".myworld-todo-item-row")];
      const row=taskRows.find(row=>row.myworldTaskItem===item);
      if (item.insertedInline || this instanceof TodoManagerModal) {
        const items=section?.items || this.items;
        const mounted=new Map(taskRows.map(row=>[row.myworldTaskItem,row]));
        const next=items.slice(items.indexOf(item)+1).find(candidate=>!candidate.isQuarterGoal && mounted.has(candidate));
        mounted.get(next)?.before(row);
      }
      this.taskKnownItems?.set(item.id,item);this.prepareTaskEditorRow(row);this.taskChangedItems.add(item.id);this.taskObservedMeta.set(item.id,itemMeta(item));
    }
    this.taskRenderedOrder=all.map(item=>item.id);this.taskSeenIds=new Set(this.taskRenderedOrder);this.taskStructureChanged=order(this)!==this.taskOriginalOrder;
    root.querySelectorAll(".myworld-todo-empty").forEach(node=>node.remove());
    this.refreshTaskLayout();
    const field=[...root.querySelectorAll("[data-item-id]")].find(field=>field.dataset.itemId===focusId);
    if(field){field.focus({preventScroll:true});sizeTaskTextEditor(field,true);field.scrollIntoView({block:"nearest"});}
    else if(focusId==="ADD_INPUT_FOCUS" || String(focusId || "").startsWith("add-input-proj-")) {
      const input=[...root.querySelectorAll(".myworld-todo-add-input")].find(input=>input.dataset.addInputId===focusId) || root.querySelector(".myworld-todo-add-input");
      if(input){
        if (submittedBar?.contains(input)) {
          input.value = "";
          input.rows = 1;
        }
        input.focus({preventScroll:true});
      }
    }
    return true;
  };
  proto.refreshTaskProgress=function() {
    const progress=this.utils.calculateTreeProgress(this.items);
    const label=this.contentEl.querySelector(".myworld-plan-progress-percent");
    if(label) label.textContent=`${progress.pct}% (${progress.doneCount}/${progress.totalCount} ${this.language === "ko" ? "완료" : "Done"})`;
    const fill=this.contentEl.querySelector(".myworld-plan-progress-fill");
    if(fill) fill.style.width=`${progress.pct}%`;
  };
  proto.refreshTaskDates=function(){this.refreshTaskLayout();};
  proto.prepareTaskEditorRow=function(row) {
    if(row.dataset.taskPrepared)return;row.dataset.taskPrepared="true";
    const root=this.contentEl;

      const item=row.myworldTaskItem;
      const handle=row.createEl("button",{text:"⠿",cls:"myworld-task-drag-handle",title:"드래그로 순서 이동 · 선택한 항목은 함께 이동"});
      handle.setAttribute("aria-label","드래그로 순서 이동");handle.draggable=true;row.children[0].before(handle);
      handle.addEventListener("dragstart",e=>{
        if(this.taskMoveBlocked()){e.preventDefault();new import_obsidian10.Notice("프로젝트 필터를 전체로 바꾼 뒤 이동해 주세요.");return;}
        this.taskDraggedIds=this.taskSelected.has(item.id) ? new Set(this.taskSelected) : new Set([item.id]);
        e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",item.id);
      });
      const clear=()=>{this.taskDropRow?.classList.remove("drop-before","drop-after");this.taskDropRow=null;};
      handle.addEventListener("dragend",()=>{this.taskDraggedIds=null;clear();});
      row.addEventListener("dragover",e=>{
        if(!this.taskDraggedIds)return;e.preventDefault();e.dataTransfer.dropEffect="move";clear();
        this.taskDropRow=row;
        const bounds=row.getBoundingClientRect();row.classList.add(e.clientY>bounds.top+bounds.height/2 ? "drop-after" : "drop-before");
      });
      row.addEventListener("dragleave",()=>row.classList.remove("drop-before","drop-after"));
      row.addEventListener("drop",e=>{
        if(!this.taskDraggedIds)return;e.preventDefault();e.stopPropagation();
        const ids=this.taskDraggedIds;this.taskDraggedIds=null;const bounds=row.getBoundingClientRect();clear();
        this.moveTaskSelection(ids,item.id,e.clientY>bounds.top+bounds.height/2);
      });

    const input=row.querySelector(".myworld-todo-text-input");
    if(input){
      sizeTaskTextEditor(input,false);
      input.addEventListener("focus",()=>sizeTaskTextEditor(input,true));
      input.addEventListener("input",()=>sizeTaskTextEditor(input,true));
      input.addEventListener("blur",()=>sizeTaskTextEditor(input,false));
      input.title=this.language === "ko" ? "Enter: 다음 할 일 · ↑↓: 항목 간 이동 · Tab/Shift+Tab: 들여쓰기/내어쓰기 · Alt+↑↓: 순서 변경 · 새 빈 줄에서 Enter: 저장 후 닫기" : "Enter: next task · ↑↓: focus task · Tab/Shift+Tab: indent/outdent · Alt+↑↓: reorder · Enter on a new empty row: save and close";

    }
  };
  const render=proto.render;
  proto.render=function(...args) {
    const [focusId, submittedBar] = args;
    if(this.tryIncrementalTaskRender?.(focusId,submittedBar))return;
    this.updateTaskSelection=null;
    this.taskContextComponent?.unload();
    this.taskContextComponent=null;
    this.projectTaskGroups?.clear();
    if (!(this instanceof TodoManagerModal)) this.taskIndentGroups?.clear();
    const root=this.contentEl;
    taskDayEditors.add(this);
    this.modalEl.classList.add("myworld-dense-task-editor");
    this.taskPointerCleanup?.();this.taskPointerCleanup=null;
    if(!this.taskKeyboardCleanup) {
      this.indentRangeCleanup=bindIndentRange(this,root,".myworld-todo-text-input");
      const keydown=e=>{
        const target=e.target;
        if (isTaskIndentKey(e)) {
          const selected=this.taskSelectionMode && this.taskSelected?.size;
          const field=target.classList?.contains("myworld-todo-text-input");
          if (field || (selected && (target.closest?.(".myworld-todo-item-row") || target.closest?.(".myworld-task-selectionbar")))) {
            const id=field ? target.dataset.itemId : this.taskSelected.values().next().value;
            const sections=lists(this),section=sections.findIndex(items=>items.some(item=>item.id===id));
            const index=sections[section]?.findIndex(item=>item.id===id);
            if (index>=0 && (selected || !sections[section][index].isQuarterGoal)) {
              e.preventDefault();e.stopImmediatePropagation();
              const direction=e.shiftKey ? -1 : 1, range=field && target.selectionStart!==target.selectionEnd;
              this.indentTaskSelection(sections[section][index],direction,range);
              return;
            }
          }
        }
        if(!target?.classList?.contains("myworld-todo-text-input") && !target?.classList?.contains("myworld-todo-add-input") && !target?.classList?.contains("myworld-quarter-add-input")) return;
        if(e.key==="Enter" && e.shiftKey && target.tagName==="TEXTAREA") {
          e.stopImmediatePropagation();
          return;
        }
        if(e.key==="Enter" && e.shiftKey) {
          e.preventDefault();e.stopImmediatePropagation();return;
        }
        if(e.key==="Enter"){
          e.preventDefault();e.stopImmediatePropagation();
          if(taskCalendarSessions.has(root.ownerDocument))return;
          this.acceptTaskInput(target);
          return;
        }
        if((e.key!=="ArrowUp" && e.key!=="ArrowDown") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if(!target.classList.contains("myworld-todo-text-input")) return;
        const inputs=[...root.querySelectorAll(".myworld-todo-text-input")].filter(input=>!input.disabled && input.getClientRects().length);
        if(target.tagName==="TEXTAREA" && parseFloat(target.style.height)>30 && (e.key==="ArrowUp" ? target.selectionStart>0 : target.selectionEnd<target.value.length))return;
        const index=inputs.indexOf(target);
        if(index<0) return;
        e.preventDefault();e.stopImmediatePropagation();
        const next=inputs[index+(e.key==="ArrowDown" ? 1 : -1)];
        if(!next) return;
        const position=Math.min(target.selectionStart ?? next.value.length,next.value.length);
        next.focus({preventScroll:true});next.setSelectionRange(position,position);
        next.scrollIntoView({block:"nearest",inline:"nearest"});
      };
      this.taskKeyboardCleanup=bindTaskEditorKeys(root,keydown,()=>this.taskSaving);
    }
    const active=root.ownerDocument.activeElement;
    const focused=root.contains(active) ? { id:active.dataset?.itemId, cls:active.className, start:active.selectionStart,end:active.selectionEnd } : null;
    const scroll=root.querySelector(".myworld-todo-list-container-flex")?.scrollTop || 0;
    const draftBars=[...root.querySelectorAll(".myworld-todo-add-section")];
    this.taskDraftBars ||= new Map();
    for(const bar of draftBars)this.taskDraftBars.set(bar.dataset.projectPath || "todo",bar);
    if (submittedBar) this.taskDraftBars.delete(submittedBar.dataset.projectPath || "todo");
    const currentIds=new Set(lists(this).flat().map(item=>item.id));
    const added=this.taskSeenIds ? [...currentIds].filter(id=>!this.taskSeenIds.has(id)) : [];
    this.taskSeenIds=currentIds;
    if(!this.taskOriginalItems) {
      this.taskOriginalItems=new Map(lists(this).flat().map(item=>[item.id,signature(item)]));
      this.taskOriginalOrder=order(this);
    }
    this.taskChangedItems=new Set(lists(this).flat().filter(item=>this.taskOriginalItems.get(item.id)!==signature(item)).map(item=>item.id));
    this.taskStructureChanged=order(this)!==this.taskOriginalOrder;
    render.apply(this,args);
    {
      for(const bar of root.querySelectorAll(".myworld-todo-add-section")) {
        const old=this.taskDraftBars.get(bar.dataset.projectPath || "todo");
        if(old) bar.replaceWith(old);
        else this.taskDraftBars.set(bar.dataset.projectPath || "todo",bar);
      }
    }
    const footer=root.querySelector(".myworld-todo-modal-footer-flex");
    const saveButton=footer?.querySelector(".myworld-todo-save-btn-flex");
    if(saveButton) {
      const isKo=this.language === "ko";
      const cancel=footer.createEl("button",{text:isKo ? "취소" : "Cancel",cls:"mod-muted myworld-task-footer-action",attr:{type:"button"}});
      saveButton.before(cancel);
      cancel.addEventListener("click",()=>{
        if(!this.taskSaving && !this.taskClosePrompt) nativeClose.call(this);
      });
      saveButton.classList.add("myworld-task-footer-action");
      saveButton.textContent=isKo ? "확인" : "Confirm";
      saveButton.title=isKo ? "변경 사항 저장 후 닫기" : "Save changes and close";
    }
    root.querySelector(".myworld-todo-help-box")?.createDiv({text:this.language === "ko" ? "↑/↓: 이전·다음 항목 입력칸 이동 · Shift+Enter: 할 일 안에서 줄바꿈" : "↑/↓: previous/next task field · Shift+Enter: line break within a task"});
    const status=footer?.createSpan({cls:"myworld-save-status"});
    const update=()=>{if(status) status.textContent=this.hasSegmentChanges?.() || this.taskStructureChanged || this.taskChangedItems.size || this.pendingExecutionCopies?.size || this.projectSections?.some(section=>section.periodDirty) ? "미저장 변경 있음" : "변경 없음";};
    this.updateTaskStatus=update;
    const track=e=>{const item=e.target?.closest?.(".myworld-todo-item-row")?.myworldTaskItem;if(item) this.taskItemChanged(item);};
    root.oninput=track;root.onchange=track;
    root.onfocusout=()=>{if(this.taskQuery || this.taskOnlyImportant || this.taskOnlyOpen)this.queueTaskSecondaryUpdate();};
    root.onclick=e=>{
      const row=e.target?.closest?.(".myworld-todo-item-row"),item=row?.myworldTaskItem;
      if(root.ownerDocument.defaultView.matchMedia("(pointer: coarse)").matches){
        root.querySelector(".task-actions-open")?.classList.remove("task-actions-open");
        row?.classList.add("task-actions-open");
      }
      if(item)queueMicrotask(()=>this.taskItemChanged(item));
    };
    update();
    const toolbar=root.createDiv({cls:"myworld-task-filterbar"});
    positionTaskHelp(this);
    const header=root.querySelector(".myworld-todo-modal-header-flex");
    header?.classList.add("myworld-task-compact-header");
    const headerActions=(header || toolbar).createDiv({cls:"myworld-task-header-actions"});
    if (this instanceof TodoManagerModal) {
      const sort=headerActions.createEl("button",{text:this.language==="ko" ? "할 일 정렬" : "Sort tasks",attr:{type:"button"}});
      sort.addEventListener("click",()=>this.sortTodoItems());
    }
    const listRoot=root.querySelector(".myworld-todo-list-container-flex");
    listRoot?.before(toolbar);
    this.taskCompletedButton=headerActions.createEl("button");
    this.taskCompletedButton.addEventListener("click",()=>{this.taskShowCompleted=!this.taskShowCompleted;this.applyTaskFilters();});
    this.taskFilterEmpty=toolbar.createSpan({text:"표시할 항목이 없습니다",cls:"myworld-task-filter-empty"});
    this.applyTaskFilters();
    this.taskSelected ||= new Set();
    const existingIds=new Set(lists(this).flat().map(item=>item.id));
    for(const id of this.taskSelected)if(!existingIds.has(id))this.taskSelected.delete(id);
    const selectMode=headerActions.createEl("button",{title:"여러 항목 선택"});
    const selectionBar=toolbar.createDiv({cls:"myworld-task-selectionbar"});
    const count=selectionBar.createSpan();
    let deleteSelected;
    const updateSelection=()=>{
      count.textContent=`${this.taskSelected.size}개 선택`;
      if(deleteSelected) deleteSelected.disabled=!this.taskSelected.size;
      for(const row of root.querySelectorAll(".myworld-todo-item-row")){
        const checked=this.taskSelected.has(row.myworldTaskItem.id) || (!this.taskSelectionMode && this.indentRange?.has(row.myworldTaskItem.id)) || false;
        row.classList.toggle("is-selected",checked);
        const selected=String(checked);
        if(row.getAttribute("data-selected")!==selected)row.setAttribute("data-selected",selected);
      }
    };
    selectionBar.createEl("button",{text:"보이는 항목 선택"}).addEventListener("click",()=>{
      this.taskSelected.clear();
      for(const row of root.querySelectorAll(".myworld-todo-item-row"))if(!row.hidden)this.taskSelected.add(row.myworldTaskItem.id);
      updateSelection();
    });
    selectionBar.createEl("button",{text:"선택 해제"}).addEventListener("click",()=>{this.taskSelected.clear();updateSelection();});
    const bulkDate=selectionBar.createEl("input",{type:"date"});
    setupTaskDate(bulkDate,date=>this.applyBulkTaskDate(date),this.language);
    selectionBar.createEl("button",{text:"내일"}).addEventListener("click",()=>this.applyBulkTaskDate(window.moment().add(1,"day").format("YYYY-MM-DD")));
    selectionBar.createEl("button",{text:"날짜 해제"}).addEventListener("click",()=>this.applyBulkTaskDate(null));
    const deleteRows = this.deleteTodoRows || this.deleteProjectRows;
    if (typeof deleteRows === "function") {
      deleteSelected=selectionBar.createEl("button",{text:this.language === "ko" ? "선택 삭제" : "Delete selected",attr:{type:"button"}});
      deleteSelected.addEventListener("click",()=>{
        const selectedIds=new Set([...root.querySelectorAll(".myworld-todo-item-row")]
          .filter(row=>!row.hidden && this.taskSelected.has(row.myworldTaskItem.id))
          .map(row=>row.myworldTaskItem.id));
        deleteRows.call(this, selectedIds);
      });
    }
    selectionBar.title="클릭·드래그로 선택 · Shift+클릭: 범위 · Ctrl+드래그: 추가 선택";
    for(const row of root.querySelectorAll(".myworld-todo-item-row"))this.prepareTaskEditorRow(row);
    this.updateTaskSelection=updateSelection;
    updateSelection();
    const updateSelectionMode=()=>{
      const active=Boolean(this.taskSelectionMode);
      selectMode.textContent=active ? "선택 끝" : "선택";
      selectMode.setAttribute("aria-pressed",String(active));
      selectionBar.hidden=!active;
      root.classList.toggle("myworld-selection-mode",active);
    };
    updateSelectionMode();
    {
      const win=root.ownerDocument.defaultView;
      let gesture=null,frame=null;
      const rows=()=>[...root.querySelectorAll(".myworld-todo-item-row")].filter(row=>!row.hidden);
      const stop=()=>{
        gesture=null;
        if(frame!==null)win.cancelAnimationFrame(frame);frame=null;
        root.classList.remove("myworld-selecting");
        win.removeEventListener("pointermove",move);
        win.removeEventListener("pointerup",up);
        win.removeEventListener("pointercancel",cancel);
        win.removeEventListener("blur",stop);
      };
      const selectTo=index=>{
        if(!gesture)return;
        const list=rows();
        this.taskSelected=new Set(gesture.base);
        list.slice(Math.min(gesture.anchor,index),Math.max(gesture.anchor,index)+1).forEach(row=>this.taskSelected.add(row.myworldTaskItem.id));
        updateSelection();
      };
      const atPointer=()=>{
        const list=rows();if(!list.length)return;
        let index=list.findIndex(row=>{const box=row.getBoundingClientRect();return gesture.y<=box.top+box.height;});
        if(index<0)index=list.length-1;
        selectTo(index);
      };
      const tick=()=>{
        frame=null;if(!gesture || !gesture.dragging)return;
        const scroller=root.querySelector(".myworld-todo-list-container-flex");
        if(scroller){
          const box=scroller.getBoundingClientRect(),edge=36;
          const speed=gesture.y<box.top+edge ? -Math.min(16,(box.top+edge-gesture.y)/3) : gesture.y>box.bottom-edge ? Math.min(16,(gesture.y-box.bottom+edge)/3) : 0;
          if(speed){scroller.scrollTop+=speed;atPointer();}
        }
        frame=win.requestAnimationFrame(tick);
      };
      const move=e=>{
        if(!gesture || e.pointerId!==gesture.id)return;
        gesture.y=e.clientY;
        if(!gesture.dragging && Math.hypot(e.clientX-gesture.x,e.clientY-gesture.startY)<4)return;
        gesture.dragging=true;root.classList.add("myworld-selecting");e.preventDefault();atPointer();
        if(frame===null)frame=win.requestAnimationFrame(tick);
      };
      const up=e=>{if(gesture && e.pointerId===gesture.id)stop();};
      const cancel=e=>{if(gesture && e.pointerId===gesture.id){this.taskSelected=new Set(gesture.original);updateSelection();stop();}};
      const down=e=>{
        if(!this.taskSelectionMode || e.button!==0 || this.taskSaving ||
            e.target.closest?.("input, button, a, select, textarea, label, [contenteditable='true']"))return;
        const row=e.target.closest?.(".myworld-todo-item-row");if(!row || !root.contains(row))return;
        stop();e.preventDefault();
        row.tabIndex=-1;row.focus({preventScroll:true});
        const list=rows(),index=list.indexOf(row),oldAnchor=list.findIndex(row=>row.myworldTaskItem.id===this.taskSelectionAnchor);
        if(index<0)return;
        const original=new Set(this.taskSelected),additive=e.ctrlKey || e.metaKey;
        gesture={id:e.pointerId,x:e.clientX,startY:e.clientY,y:e.clientY,dragging:false,original,base:additive ? original : new Set(),anchor:e.shiftKey && oldAnchor>=0 ? oldAnchor : index};
        if(!e.shiftKey || oldAnchor<0)this.taskSelectionAnchor=row.myworldTaskItem.id;
        selectTo(index);
        if(additive && !e.shiftKey && original.has(row.myworldTaskItem.id)){this.taskSelected.delete(row.myworldTaskItem.id);updateSelection();}
        win.addEventListener("pointermove",move,{passive:false});win.addEventListener("pointerup",up);win.addEventListener("pointercancel",cancel);win.addEventListener("blur",stop);
      };
      root.addEventListener("pointerdown",down);
      this.taskPointerCleanup=()=>{stop();root.removeEventListener("pointerdown",down);};
      selectMode.addEventListener("pointerdown",event=>{
        const focused=root.ownerDocument.activeElement;
        if(event.button===0 && root.contains(focused) && focused?.matches("input, textarea, [contenteditable='true']"))
          event.preventDefault();
      });
      selectMode.addEventListener("click",()=>{
        const scrollTop=listRoot?.scrollTop;
        this.taskSelectionMode=!this.taskSelectionMode;
        if(!this.taskSelectionMode) {
          stop();
          this.taskSelected.clear();
          this.taskSelectionAnchor=null;
          updateSelection();
        }
        updateSelectionMode();
        if(listRoot && listRoot.scrollTop!==scrollTop)listRoot.scrollTop=scrollTop;
      });
    }
    const hiddenAdded=added.filter(id=>![...root.querySelectorAll(".myworld-todo-item-row")].some(row=>row.myworldTaskItem?.id===id && !row.hidden));
    if(hiddenAdded.length){
      const notice=toolbar.createDiv({cls:"myworld-task-added-notice",attr:{role:"status"}});
      notice.createSpan({text:`${hiddenAdded.length}개 추가됨 · 현재 필터로 숨겨져 있습니다. `});
      notice.createEl("button",{text:"추가 항목 보기"}).addEventListener("click",()=>{this.taskQuery="";this.taskOnlyImportant=false;this.taskOnlyOpen=false;this.taskShowCompleted=true;this.projectFilter="all";this.render(hiddenAdded[0]);});
    }
    for(const input of root.querySelectorAll(".myworld-todo-add-input")) {
      if(input.taskPasteInstalled)continue;
      input.taskPasteInstalled=true;
      input.addEventListener("input",()=>{input.rows=Math.min(5,input.value.split("\n").length);});
      input.addEventListener("paste",e=>{
        const raw=e.clipboardData?.getData("text/plain") || "";
        if(!raw.includes("\n"))return;
        const before=input.value.slice(0,input.selectionStart ?? 0);
        const after=input.value.slice(input.selectionEnd ?? input.value.length);
        if(before.trim() || after.trim())return;
        const bar=input.closest(".myworld-todo-add-section");
        const section=project ? this.projectSections.find(section=>section.file.path===bar.dataset.projectPath) : null;
        const items=section ? section.items : this.items;
        const date=bar.querySelector(".myworld-todo-add-date")?.value || undefined;
        const repeatDaily=[...bar.querySelectorAll("input")].some(control=>control.type==="checkbox" && control.checked);
        const pasted=parsePastedTaskItems(raw,{date,repeatDaily,isImportant:!project && !!this.isNewImportant});
        if(pasted.length<2)return;
        e.preventDefault();
        const ordinary=[];
        for(const [index,item] of pasted.entries()) {
          item.id=`paste-${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`;
          if(this instanceof TodoManagerModal && /^[1-6]구간\s*[:：]/.test(item.content)) {
            Object.assign(item,{isQuarterGoal:true,indentLevel:0,rawIndent:""});
            prepareSegmentItem(item);
          }
          if (this instanceof TodoManagerModal && !item.isQuarterGoal && this.insertTodoBlock) ordinary.push(item);
          else items.push(item);
        }
        if (ordinary.length) for (const block of todoItemBlocks(ordinary)) this.insertTodoBlock(block.items);
        input.value="";
        input.rows=1;
        if (project) bar.resetExecutionOptions();
        else bar.resetTodoOptions?.();
        this.render();
      });
    }
    this.taskKnownItems=new Map(lists(this).flat().map(item=>[item.id,item]));
    this.taskRenderedOrder=lists(this).flat().map(item=>item.id);
    this.taskObservedMeta=new Map(lists(this).flat().map(item=>[item.id,itemMeta(item)]));
    if(this.taskRestoreTimer) window.clearTimeout(this.taskRestoreTimer);
    this.taskRestoreTimer=window.setTimeout(()=>{
      if(!root.isConnected) return;
      const list=root.querySelector(".myworld-todo-list-container-flex");if(list) list.scrollTop=scroll;
      if(focused?.id) {
        const target=[...root.querySelectorAll("[data-item-id]")].find(i=>i.dataset.itemId===focused.id);
        if(target){target.focus({preventScroll:true});if(focused.start!==null) target.setSelectionRange(focused.start,focused.end);}
      }
      const requested=args[0];
      if(requested==="QUARTER_INPUT_FOCUS") {
        const input=root.querySelector(".myworld-quarter-add-input");
        input?.focus({preventScroll:true});input?.scrollIntoView({block:"nearest"});return;
      }
      if(requested && requested!=="ADD_INPUT_FOCUS" && !String(requested).startsWith("add-input-proj-")) {
        const target=[...root.querySelectorAll("[data-item-id]")].find(input=>input.dataset.itemId===requested);
        if(target){target.focus({preventScroll:true});target.scrollIntoView({block:"nearest"});}
      }
      if(requested === "ADD_INPUT_FOCUS" || String(requested||"").startsWith("add-input-proj-")) {
        const inputs=[...root.querySelectorAll(".myworld-todo-add-input")];
        const target=inputs.find(i=>i.dataset.addInputId===requested) || inputs[0];
        target?.focus({preventScroll:true});
      } else if(!focused?.id && !focused?.cls) root.querySelector(".myworld-todo-add-input")?.focus({preventScroll:true});
    },0);
  };
  const close=proto.onClose;
  proto.onClose=function() {
    taskDayEditors.delete(this);
    if(this.taskSecondaryTimer)window.clearTimeout(this.taskSecondaryTimer);
    this.taskPointerCleanup?.();this.taskPointerCleanup=null;
    this.taskKeyboardCleanup?.();this.taskKeyboardCleanup=null;
    this.indentRangeCleanup?.();
    if(this.taskRestoreTimer!==undefined) window.clearTimeout(this.taskRestoreTimer);
    closeTaskCalendar(this.contentEl.ownerDocument);
    this.contentEl.oninput=this.contentEl.onchange=this.contentEl.onclick=this.contentEl.onfocusout=null;
    this.taskDraftBars?.clear();
    this.taskContextComponent?.unload();
    this.taskContextComponent=null;
    this.updateTaskStatus=null;
    this.updateTaskSelection=null;
    close.call(this);
  };
  const save=proto.submitAndClose;
  proto.submitAndClose=async function() {
    if(this.taskSaving) return;
    const draftBars=new Set([...this.contentEl.querySelectorAll(".myworld-todo-add-section"),...(this.taskDraftBars?.values() || [])]);
    for(const bar of draftBars)if(bar.querySelector(".myworld-todo-add-input")?.value.trim())bar.querySelector(".mod-cta")?.click();
    if(this.hasTaskDraft()) {
      new import_obsidian10.Notice("입력 중인 새 항목을 먼저 추가한 뒤 저장해 주세요. 프로젝트 필터에 가려진 입력은 ‘전체’에서 확인할 수 있습니다.");return;
    }
    for(const items of lists(this))discardEmptyInlineTaskDrafts(items,this.taskInlineDraftIds);
    this.taskSaving=true;
    closeTaskCalendar(this.contentEl.ownerDocument);
    const controls=[...this.modalEl.querySelectorAll("input"),...this.modalEl.querySelectorAll("button"),...this.modalEl.querySelectorAll("select"),...this.modalEl.querySelectorAll("textarea")];
    const disabled=controls.map(control=>control.disabled);
    controls.forEach(control=>control.disabled=true);
    this.contentEl.inert=true;
    this.contentEl.setAttribute("aria-busy","true");
    const status=this.contentEl.querySelector(".myworld-save-status");
    if(status)status.textContent="저장 중…";
    try { await save.call(this); }
    catch(e) { new import_obsidian10.Notice(e.message || String(e),10000); }
    finally {this.taskSaving=false;this.contentEl.inert=false;this.contentEl.setAttribute("aria-busy","false");controls.forEach((control,i)=>control.disabled=disabled[i]);this.updateTaskStatus?.();}
  };
}
installTaskEditor(TodoManagerModal);
installTaskEditor(ProjectTaskManagerModal,true);
installTaskEditor(ProjectPlanModal);

