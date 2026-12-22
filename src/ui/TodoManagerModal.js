// src/ui/TodoManagerModal.ts
var import_obsidian10 = require("obsidian");
var TodoManagerModal = class extends import_obsidian10.Modal {
  constructor(app, language, file, initialContent, onSaveCallback) {
    super(app);
    __publicField(this, "file");
    __publicField(this, "language");
    __publicField(this, "items", []);
    __publicField(this, "showHelp", false);
    __publicField(this, "isNewImportant", false);
    __publicField(this, "onSaveCallback");
    this.language = language;
    this.file = file;
    this.onSaveCallback = onSaveCallback;
    this.parseContent(initialContent);
  }
  parseContent(content) {
    content = content.replace(/\r\n/g, "\n");
    this.deletedTodoSources = new Set();
    this.closedSegments = readClosedSegments(content);
    this.originalClosedSegments = JSON.stringify([...this.closedSegments].sort());
    this.todoSections=[];
    content=expandSegmentGoals(content);
    const range = segmentTodoRange(content);
    if (!range) {
      this.newTodoChunk=0;
      return;
    }
    const todoLines = content.slice(range.start, range.end).split("\n");
    const chunks=todoTaskChunks(splitTodoBody(todoLines.join("\n")).ordinary);
    this.todoChunks=chunks;
    this.newTodoChunk=todoNewTaskChunk(chunks);
    let section;
    this.todoSections=chunks.map((chunk,index)=>{
      const heading=markdownHeading(chunk.lines[0] || "");
      if (heading) section={key:index,title:heading.title};
      return section;
    });
    const parsedItems = [];
    let inQuarterGoals = false, quarterGroup = null, ordinaryIndex = 0;
    const visible=documentHeadingLines(todoLines);
    const {byLine}=markdownListOutline(todoLines);
    this.taskIndentGroups=new Map();
    visible.forEach((line, idx) => {
      const heading=markdownHeading(line);
      if (heading?.level===2) {inQuarterGoals = isSegmentGoalHeading(heading);quarterGroup=null;}
      const groupMatch=inQuarterGoals && line.match(/^- \*\*([1-6])구간\*\*\s*$/);
      if(groupMatch){quarterGroup=Number(groupMatch[1]);return;}
      const task = byLine.get(idx);
      if (!task) return;
      const rawIndent = inQuarterGoals && quarterGroup ? "" : task.rawIndent;
      const prefixed = inQuarterGoals && quarterGroup && !/^[1-6]구간\s*[:：]/.test(task.text)
        ? `${quarterGroup}구간 : ${task.text}` : task.text;
      const metadata = readTaskMetadata(prefixed);
      parsedItems.push({
        ...metadata,
        id: `item-${idx}-${Date.now()}`,
        sourceTaskIndex: inQuarterGoals ? undefined : ordinaryIndex++,
        isQuarterGoal: inQuarterGoals || /^[1-6]구간\s*[:：]/.test(metadata.content),
        completed: task.completed,
        checkState: task.checkState,
        listMarker: task.listMarker, markerSpace:task.markerSpace,
        markdownDepth:inQuarterGoals ? 0 : task.markdownDepth, plainParent:task.plainParent,parentIndent:task.parentIndent,
        rawIndent,
        indentLevel: inQuarterGoals ? 0 : task.indentLevel
      });
      const item=parsedItems.at(-1);
      if (!item.isQuarterGoal) {
        item.todoChunk=chunks.findIndex(chunk=>item.sourceTaskIndex>=chunk.firstTask && item.sourceTaskIndex<chunk.firstTask+chunk.taskCount);
        this.taskIndentGroups.set(item.id,item.todoChunk);
      }
    });
    this.items = parsedItems.map(prepareSegmentItem);
    this.selectedQuarter=firstUnfinishedSegment(this.items,this.closedSegments);

  }
  onOpen() {
    this.modalEl.addClass("myworld-todo-modal-window");
    this.contentEl.addClass("myworld-todo-modal-content-flex");
    this.render();
  }
  onClose() {
    this.clearSegmentInteractions();
    const { contentEl } = this;
    contentEl.empty();
  }
  getEffectiveDate(index) {
    return projectTaskDate(this.items,index,this.taskIndentGroups);
  }
  insertTodoBlock(items) {
    const chunk=this.newTodoChunk;
    const today=todoLocalDay();
    const blocks=todoItemBlocks(this.items.filter(item=>!item.isQuarterGoal && item.todoChunk===chunk));
    const comparable=blocks.filter(block=>block.width===0);
    const equal=comparable.findLast(block=>compareTodoPriority(block.item,items[0],today)===0);
    const later=comparable.find(block=>compareTodoPriority(block.item,items[0],today)>0);
    let index;
    if (equal) index=this.items.indexOf(equal.items.at(-1))+1;
    else if (later) index=this.items.indexOf(later.item);
    else if (blocks.length) index=this.items.indexOf(blocks.at(-1).items.at(-1))+1;
    else {
      index=this.items.findIndex(item=>!item.isQuarterGoal && item.todoChunk>chunk);
      if (index<0) index=this.items.length;
    }
    for (const item of items) {
      item.todoChunk=chunk;
      this.taskIndentGroups?.set(item.id,chunk);
    }
    this.items.splice(index,0,...items);
  }
  sortTodoItems() {
    const blocks=todoItemBlocks(this.items.filter(item=>!item.isQuarterGoal));
    const today=todoLocalDay();
    const sorted=sortTodoBlocks(blocks,(a,b)=>compareTodoPriority(a,b,today));
    if (blocks.every((block,index)=>block===sorted[index])) return;
    const rows=sorted.flatMap(block=>block.items);
    let index=0;
    this.items.splice(0,this.items.length,...this.items.map(item=>item.isQuarterGoal ? item : rows[index++]));
    this.render();
  }
  getItemBorderColor(index) {
    return taskDateBorderColor(this.getEffectiveDate(index));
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
    this.refreshSegmentTabs();
    await this.onSaveCallback(this.items, this.closedSegments);
    this.closeAfterTaskSave();
  }
  deleteTodoRows(ids) {
    const firstRemoved = removeTaskRows(this.items, ids, this.deletedTodoSources);
    if (firstRemoved !== undefined) {
      this.render(this.items[Math.min(firstRemoved,this.items.length-1)]?.id || "ADD_INPUT_FOCUS");
    }
  }
  render(focusedItemId) {
    this.clearSegmentInteractions();
    if (this.todoChunks && this.taskRenderedOrder) refreshDraftOutline(todoDraftEntries(this.todoChunks,this.items.filter(item=>!item.isQuarterGoal),this.deletedTodoSources,item=>item));
    const { contentEl } = this;
    contentEl.empty();
    const isKo = this.language === "ko";
    const headerEl = contentEl.createDiv({ cls: "myworld-todo-modal-header-flex" });
    headerEl.createEl("h2", { text: t("todo_modal_title", this.language), cls: "myworld-todo-modal-title-flex" });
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
      helpBox.createDiv({ text: t("todo_modal_help_move", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_indent", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_enter", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_date", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_star", this.language) });
    }
    const addSection = contentEl.createDiv({ cls: "myworld-todo-add-section" });
    const inputEl = addSection.createEl("textarea", {
      attr: {rows: "1"},
      placeholder: isKo ? "새 할 일" : "New task · Enter adds, Enter again saves",
      cls: "myworld-todo-add-input"
    });
    const dateInputEl = addSection.createEl("input", {
      type: "date",
      cls: "myworld-todo-add-date"
    });
    this.setupDatePickerClick(dateInputEl, () => {
    });
    const starBtn = addSection.createEl("button", {
      text: this.isNewImportant ? "\u2B50" : "\u2606",
      title: t("todo_modal_star_tooltip", this.language),
      cls: `myworld-todo-star-btn ${this.isNewImportant ? "is-active" : ""}`
    });
    const setNewImportant = important => {
      this.isNewImportant = important;
      starBtn.textContent = this.isNewImportant ? "\u2B50" : "\u2606";
      starBtn.classList.toggle("is-active", this.isNewImportant);
    };
    starBtn.addEventListener("click", () => setNewImportant(!this.isNewImportant));
    const repeatBtn = addSection.createEl("button", {
      text: "↻",
      title: isKo ? "매일 반복 토글" : "Toggle daily repeat",
      cls: "myworld-todo-star-btn"
    });
    const repeatInput = addSection.createEl("input", { type: "checkbox" });
    repeatInput.style.display = "none";
    const setRepeat=enabled=>{
      repeatInput.checked=enabled;
      repeatBtn.textContent=enabled ? "🔁" : "↻";
      repeatBtn.classList.toggle("is-active",enabled);
    };
    repeatBtn.addEventListener("click",()=>setRepeat(!repeatInput.checked));
    addSection.resetTodoOptions=()=>{
      dateInputEl.value="";
      dateInputEl.refreshTaskDate();
      setNewImportant(false);
      setRepeat(false);
    };
    const submitNewTask = () => {
      const textVal = inputEl.value.trim();
      if (!textVal)
        return;
      const newItem = {
        id: `item-new-${Date.now()}-${this.taskNewItemSequence = (this.taskNewItemSequence || 0) + 1}`,
        content: textVal,
        isQuarterGoal: /^[1-6]구간\s*[:：]/.test(textVal),
        completed: false,
        isImportant: this.isNewImportant,
        date: dateInputEl.value || void 0,
        repeatDaily: repeatInput.checked,
        rawIndent: "",
        indentLevel: 0
      };
      if (newItem.isQuarterGoal) this.items.push(newItem);
      else this.insertTodoBlock([newItem]);
      addSection.resetTodoOptions();
      this.render("ADD_INPUT_FOCUS", addSection);
    };
    const addBtn = addSection.createEl("button", {
      text: isKo ? "\uCD94\uAC00" : "Add",
      cls: "mod-cta"
    });
    addBtn.addEventListener("click", submitNewTask);
    inputEl.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "s" || e.key === "S" || e.code === "KeyS")) {
        e.preventDefault();
        starBtn.click();
      }
    });
    const listContainer = contentEl.createDiv({ cls: "myworld-todo-list-container-flex" });
    const goalSection = listContainer.createDiv({ cls: "myworld-todo-group myworld-quarter-goals" });
    this.selectedQuarter ||= firstUnfinishedSegment(this.items,this.closedSegments);
    this.quarterDraftIds ||= new Map();
    const quarterOf = item => Number(item.content.match(/^([1-6])구간\s*[:：]/)?.[1]);
    const bodyOf = item => item.content.replace(/^[1-6]구간\s*[:：]\s*/, "");
    const tabs = goalSection.createDiv({cls:"myworld-quarter-tabs",attr:{"aria-label":"구간 선택"}});
    for(let q=1;q<=6;q++) {
      const tab=tabs.createEl("button",{text:`${q}구역`,cls:`myworld-quarter-tab${this.selectedQuarter===q ? " is-active" : ""}`});
      tab.dataset.segment=String(q);
      tab.setAttribute("aria-pressed",String(this.selectedQuarter===q));
      tab.addEventListener("click",()=>{if(Date.now()<(this.segmentSuppressClickUntil || 0))return;this.selectedQuarter=q;this.render("QUARTER_INPUT_FOCUS");});
      this.bindSegmentClosing(tab,q);
    }
    if(this.selectedQuarter) {
    const draftId=this.quarterDraftIds.get(this.selectedQuarter);
    this.items.forEach((item,idx)=>{
      if(item.isQuarterGoal && quarterOf(item)===this.selectedQuarter && item.id!==draftId && bodyOf(item).trim())this.renderTaskRow(goalSection,item,idx,isKo);
    });
    const draft=this.items.find(item=>item.id===draftId);
    const input=goalSection.createEl("textarea",{attr:{rows:"1"},cls:"myworld-quarter-add-input",value:draft ? bodyOf(draft) : "",placeholder:`${this.selectedQuarter}구간 새 할 일 · Enter로 연속 추가`});
    input.rows=Math.min(5,input.value.split("\n").length);
    input.setAttribute("aria-label",`${this.selectedQuarter}구간 새 할 일`);
    input.addEventListener("input",()=>{
      input.rows=Math.min(5,input.value.split("\n").length);
      let item=this.items.find(item=>item.id===this.quarterDraftIds.get(this.selectedQuarter));
      if(!item && input.value.trim()) {
        item={id:`quarter-task-${Date.now()}-${Math.random().toString(36).slice(2)}`,content:"",isQuarterGoal:true,completed:false,rawIndent:"",indentLevel:0};
        this.items.push(item);this.quarterDraftIds.set(this.selectedQuarter,item.id);
      }
      if(item){item.content=`${this.selectedQuarter}구간 : ${input.value}`;this.taskItemChanged?.(item);}
    });
    } else {
      goalSection.createDiv({text:isKo ? "진행할 구간 없음" : "No open segments. Select a tab to review or add tasks.",cls:"myworld-goal-hint"});
    }
    this.refreshSegmentTabs();
    this.todoSectionContainers=new Map();
    this.items.forEach((item,index)=>{
      if (item.isQuarterGoal) return;
      const section=this.todoSections[item.todoChunk];
      const key=section?.key ?? -1;
      let container=this.todoSectionContainers.get(key);
      if (!container) {
        container=listContainer.createDiv({cls:"myworld-todo-source-group"});
        if (section?.title) container.createEl("h3",{text:section.title,cls:"myworld-todo-group-title"});
        this.todoSectionContainers.set(key,container);
      }
      this.renderTaskRow(container,item,index,isKo);
    });
    const footerEl = contentEl.createDiv({ cls: "myworld-todo-modal-footer-flex" });
    const saveBtn = footerEl.createEl("button", {
      text: isKo ? "\u{1F4BE} \uC800\uC7A5 \uBC0F \uB3D9\uAE30\uD654" : "\u{1F4BE} Save & Sync",
      cls: "mod-cta myworld-todo-save-btn-flex"
    });
    saveBtn.addEventListener("click", () => {
      void this.submitAndClose();
    });

  }
  hasSegmentChanges() {
    return this.originalClosedSegments !== JSON.stringify([...this.closedSegments].sort());
  }
  refreshSegmentTabs() {
    for (const number of this.closedSegments) {
      if (segmentStatus(this.items, number) !== "open") this.closedSegments.delete(number);
    }
    const isKo = this.language === "ko";
    const labels = isKo ? {empty:"할 일 없음",open:"진행 중",complete:"전부 완료",closed:"실패 마감"} : {empty:"No tasks",open:"In progress",complete:"Complete",closed:"Closed incomplete"};
    for (const tab of this.contentEl?.querySelectorAll?.(".myworld-quarter-tab") || []) {
      const number = Number(tab.dataset.segment), status = segmentStatus(this.items, number, this.closedSegments);
      for (const value of ["empty","open","complete","closed"]) tab.classList.toggle(`is-${value}`,status === value);
      tab.setAttribute("aria-label",`${number}구간 · ${labels[status]}`);
      tab.setAttribute("title",isKo ? "우클릭 또는 길게 눌러 마감 전환" : "Right-click or long-press to toggle closure");
    }
    this.updateTaskStatus?.();
  }
  toggleSegmentClosing(number) {
    const status = segmentStatus(this.items,number,this.closedSegments);
    if (status === "empty" || status === "complete") return false;
    if (this.closedSegments.has(number)) { this.closedSegments.delete(number); this.selectedQuarter=number; }
    else {
      this.closedSegments.add(number);
      if (this.selectedQuarter === number) this.selectedQuarter=firstUnfinishedSegment(this.items,this.closedSegments);
    }
    this.render();
    return true;
  }
  clearSegmentInteractions() {
    for (const timer of this.segmentPressTimers || []) window.clearTimeout(timer);
    this.segmentPressTimers = new Set();
  }
  bindSegmentClosing(tab,number) {
    let timer, origin;
    const cancel = () => { if (timer !== undefined) { window.clearTimeout(timer); this.segmentPressTimers.delete(timer); timer=undefined; } };
    tab.addEventListener("contextmenu",event=>{
      event.preventDefault();
      event.stopPropagation();
      cancel();
      if (Date.now() < (this.segmentSuppressClickUntil || 0)) return;
      this.toggleSegmentClosing(number);
    });
    tab.addEventListener("keydown",event=>{
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault();this.toggleSegmentClosing(number);
      }
    });
    tab.addEventListener("pointerdown",event=>{
      if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
      cancel();origin={x:event.clientX,y:event.clientY};
      timer=window.setTimeout(()=>{
        this.segmentPressTimers.delete(timer);timer=undefined;
        this.segmentSuppressClickUntil=Date.now()+800;
        this.toggleSegmentClosing(number);
      },550);
      this.segmentPressTimers.add(timer);
    });
    tab.addEventListener("pointermove",event=>{if(origin && Math.hypot(event.clientX-origin.x,event.clientY-origin.y)>10)cancel();});
    for (const name of ["pointerup","pointercancel","pointerleave"]) tab.addEventListener(name,cancel);
  }
  renderSegmentRow(container,item,isKo) {
    prepareSegmentItem(item);
    const row=container.createDiv({cls:`myworld-todo-item-row myworld-segment-item-row ${item.completed ? "is-completed" : ""}`});
    row.myworldTaskItem=item;
    const check=row.createEl("input",{type:"checkbox",cls:"myworld-todo-checkbox"});
    check.checked=item.completed;
    check.setAttribute("aria-label",isKo ? "구간 할 일 완료" : "Complete segment task");
    check.addEventListener("change",()=>{
      item.completed=check.checked;item.checkState=check.checked ? "x" : " ";
      row.classList.toggle("is-completed",item.completed);this.taskItemChanged(item);
    });
    const input=row.createEl("textarea",{attr:{rows:"1",wrap:"soft"},cls:"myworld-todo-text-input",value:segmentTitle(item)});
    input.value=segmentTitle(item);
    input.dataset.itemId=item.id;
    input.addEventListener("input",()=>{item.content=`${segmentNumber(item)}구간 : ${input.value}`;this.taskItemChanged(item);});
    const actions=row.createDiv({cls:"myworld-task-actions"});
    for(const [direction,label] of [[-1,"<"],[1,">"]]) {
      const title=isKo ? (direction<0 ? "이 할 일을 이전 구간으로" : "이 할 일을 다음 구간으로") : (direction<0 ? "Move task to previous segment" : "Move task to next segment");
      const button=actions.createEl("button",{text:label,cls:"myworld-segment-move",title});
      button.setAttribute("aria-label",title);
      const number=segmentNumber(item);
      button.disabled=!number || number+direction<1 || number+direction>6;
      button.addEventListener("click",()=>{
        if(!moveSegmentItem(this.items,item,direction))return;
        this.taskStructureChanged=true;
        this.taskItemChanged(item);
        // Keep the selected tab; only this task leaves the visible list.
        this.render("QUARTER_INPUT_FOCUS");
      });
    }
    const remove=actions.createEl("button",{cls:"myworld-todo-del-btn myworld-task-action",title:isKo ? "삭제" : "Delete"});
    remove.setAttribute("aria-label",remove.title);
    import_obsidian10.setIcon(remove,"trash-2");
    remove.addEventListener("click",()=>this.deleteTodoRows(new Set([item.id])));
  }
  setupDatePickerClick(input,onChange) { setupTaskDate(input,onChange,this.language); }
  renderTaskRow(container, item, idx, isKo) {
    if(item.isQuarterGoal){this.renderSegmentRow(container,item,isKo);return;}
    const isChild = (item.markdownDepth ?? item.indentLevel) > 0;
    const row = container.createDiv({
      cls: `myworld-todo-item-row ${item.completed ? "is-completed" : ""} ${item.isImportant ? "is-important" : ""} ${isChild ? "is-child-task" : ""}`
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
      item.completed = checkbox.checked;
      item.checkState = checkbox.checked ? "x" : " ";
      row.classList.toggle("is-completed",item.completed);
      this.taskItemChanged(item);
    });
    const quarter = item.isQuarterGoal ? item.content.match(/^([1-6])구간\s*[:：]\s*/) : null;
    if(quarter) row.createSpan({text:`${quarter[1]}구간 :`,cls:"myworld-quarter-label"});
    const textInput = row.createEl("textarea", {
          attr: {rows:"1",wrap:"soft"},
      value: quarter ? item.content.slice(quarter[0].length) : item.content,
      cls: "myworld-todo-text-input"
    });
    textInput.value=item.content;
    textInput.dataset.itemId = item.id;
    textInput.addEventListener("input", () => {
      item.content = quarter ? `${quarter[1]}구간 : ${textInput.value}` : textInput.value;
    });
    const dateInput = row.createEl("input", {
      type: "date",
      value: item.date || "",
      cls: "myworld-todo-item-date"
    });
    const repeatBtn = row.createEl("button", {
      text: item.repeatDaily ? "🔁" : "↻",
      title: isKo ? "매일 반복 토글" : "Toggle daily repeat",
      cls: `myworld-todo-star-btn ${item.repeatDaily ? "is-active" : ""}`
    });
    const repeatInput = row.createEl("input", { type: "checkbox" });
    repeatInput.style.display = "none";
    repeatInput.checked = !!item.repeatDaily;
    repeatBtn.addEventListener("click", () => {
      repeatInput.checked = !repeatInput.checked;
      item.repeatDaily = repeatInput.checked;
      repeatBtn.textContent = repeatInput.checked ? "🔁" : "↻";
      repeatBtn.classList.toggle("is-active", repeatInput.checked);
    });
    this.setupDatePickerClick(dateInput, (val) => {
      item.date = val || void 0;
      this.taskItemChanged(item);
    });
    const starBtn = row.createEl("button", {
      text: item.isImportant ? "\u2B50" : "\u2606",
      title: t("todo_modal_star_tooltip", this.language),
      cls: `myworld-todo-star-btn ${item.isImportant ? "is-active" : ""}`
    });
    starBtn.addEventListener("click", () => {
      item.isImportant = !item.isImportant;
      starBtn.textContent = item.isImportant ? "\u2B50" : "\u2606";
      starBtn.classList.toggle("is-active", !!item.isImportant);
      row.classList.toggle("is-important", !!item.isImportant);
      this.taskItemChanged(item);
    });
    textInput.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "s" || e.key === "S" || e.code === "KeyS")) {
        e.preventDefault();
        starBtn.click();
      } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        this.moveItem(this.items.indexOf(item), e.key === "ArrowUp" ? -1 : 1);
      } else if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        this.changeIndent(this.items.indexOf(item), 1);
      } else if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        this.changeIndent(this.items.indexOf(item), -1);
      }
    });
    const deleteBtn = row.createEl("button", {
      text: "\u{1F5D1}\uFE0F",
      title: isKo ? "\uC0AD\uC81C" : "Delete",
      cls: "myworld-todo-del-btn"
    });
    deleteBtn.addEventListener("click", () => this.deleteTodoRows(new Set([item.id])));
    styleTaskActions(row, repeatBtn, starBtn, deleteBtn, item);
  }
};

