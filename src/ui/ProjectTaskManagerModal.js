// src/ui/ProjectTaskManagerModal.ts
var import_obsidian12 = require("obsidian");
var ProjectTaskManagerModal = class extends import_obsidian12.Modal {
  constructor(app, language, utils, targetFile) {
    super(app);
    __publicField(this, "utils");
    __publicField(this, "language");
    __publicField(this, "projectSections", []);
    __publicField(this, "showHelp", false);
    __publicField(this, "projectFilter", "active");
    __publicField(this, "targetFile");
    this.utils = utils;
    this.language = language;
    this.targetFile = targetFile;
    if (targetFile) this.projectFilter = "all";
  }
  createProjectDialog() {
    const dialog = new import_obsidian12.Modal(this.app);
    dialog.onOpen = () => {
      dialog.titleEl.setText("새 프로젝트");
      const form = dialog.contentEl.createEl("form");
      const label = form.createEl("label", {text:"프로젝트 이름"});
      const input = label.createEl("input", {type:"text", attr:{required:""}});
      const error = form.createEl("p", {attr:{role:"alert"}});
      const submit = form.createEl("button", {text:"만들기", cls:"mod-cta", attr:{type:"submit"}});
      form.addEventListener("keydown", e => {
        if(e.key==="Enter" && (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat))e.preventDefault();
      });
      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled) return;
        const name = input.value.trim().replace(/\.md$/i,"");
        if (!name || /[\\/:*?"<>|\x00-\x1f]/.test(name) || /[. ]$/.test(name)) {
          error.textContent = "파일 이름으로 사용할 수 있는 프로젝트 이름을 입력해 주세요.";
          return;
        }
        submit.disabled = true;
        try {
          const dir = this.utils.settings.projectDirectory.replace(/\/+$/, "");
          await this.utils.ensureFolder(dir);
          const stamp = window.moment().format("YYYY-MM-DD[T]HH:mm");
          const content = ['---','작성일: "'+stamp+'"','수정일: "'+stamp+'"','---','# 실행','- ','# 개요','- 기한 :','- 목표 :','# 계획','> **진행도**: **🚨 작성 필요!**','- ','# 세부 사항',''].join("\n");
          const file = await this.app.vault.create(dir+"/"+name+".md", content);
          const [section] = this.parseProjectSections([{file,content}]);
          this.projectSections.push(section);
          this.projectFilter = "all";
          dialog.close();
          if (this.contentEl.isConnected) this.render(`add-input-proj-${this.projectSections.indexOf(section)}`);
          await this.app.workspace.getLeaf("tab").openFile(file);
        } catch (cause) {
          error.textContent = cause.message;
          new import_obsidian12.Notice(cause.message);
        } finally { submit.disabled = false; }
      });
      input.focus();
    };
    dialog.open();
  }
  async loadAllProjectSections() {
    const load = this.projectLoad = {};
    const projectFiles = this.targetFile ? [this.targetFile] : this.utils.getProjectFiles();
    const readBatchSize = 4;
    const documents = [];
    for (let offset = 0; offset < projectFiles.length; offset += readBatchSize) {
      const batch = projectFiles.slice(offset, offset + readBatchSize);
      let contents;
      try {
        contents = await Promise.all(batch.map(file =>
          this.utils.fileManager.getActiveViewOrFileText(file)
        ));
      } catch (error) {
        if (this.projectLoad === load) throw error;
        return;
      }
      if (this.projectLoad !== load) return;
      batch.forEach((file, index) => documents.push({file, content: contents[index]}));
    }
    this.projectSections = this.parseProjectSections(documents);
    return load;
  }
  parseProjectSections(documents) {
    const todayMoment = window.moment ? window.moment().startOf("day") : null;
    const todayObj = new Date();
    todayObj.setHours(0, 0, 0, 0);
    const loadedSections = [];
    for (const {file,content} of documents) {
      const deadlineMatch = readProjectPeriod(content,this.utils);
      let isWithinDate = false;
      let isOverdue = false;
      if (todayMoment) {
        if (deadlineMatch && deadlineMatch[2]) {
          const startDate = window.moment(deadlineMatch[1] || "1900-01-01").startOf("day");
          const endDate = window.moment(deadlineMatch[2]).endOf("day");
          isWithinDate = startDate.isValid() && endDate.isValid() &&
            !todayMoment.isBefore(startDate) && !todayMoment.isAfter(endDate);
          isOverdue = todayMoment.isAfter(endDate);
        }
      }

      const parsedPlan = this.utils.parseProjectPlan(content);
      const { pct, doneCount: planDone, totalCount: planTotal } = this.utils.calculateTreeProgress(parsedPlan.items);
      const range = this.utils.getSectionRange(content, "# 실행");
      const execLines = range ? content.slice(range.start, range.end).split(/\r?\n/).slice(1) : [];
      const items = [];
      let pMinDiff = Infinity;
      for (const task of projectTaskRows(execLines)) {
        const {rawIndent,completed,checkState,listMarker,indentLevel,lineIndex} = task;
        const metadata = readTaskMetadata(task.text);
        items.push({
          ...metadata,
          id: `project-${encodeURIComponent(file.path)}-item-${lineIndex}`,
          sourceTaskIndex: items.length,
          completed,
          checkState,
          listMarker, markerSpace:task.markerSpace,
          markdownDepth:task.markdownDepth, plainParent:task.plainParent,parentIndent:task.parentIndent,
          rawIndent,
          indentLevel
        });
      }
      for (const {date} of openProjectExecutionItems(items)) {
        if (!date) continue;
        const [year,month,day] = date.split("-").map(Number);
        const targetDate = new Date(year,month-1,day);
        const diff = Math.ceil((targetDate.getTime() - todayObj.getTime()) / (1e3 * 60 * 60 * 24));
        if (diff < pMinDiff) pMinDiff = diff;
      }

      let pSortPri = 99;
      if (planTotal > 0 && planDone === planTotal && items.length > 0)
        pSortPri = 100;
      else if (pMinDiff < 0)
        pSortPri = 0;
      else if (pMinDiff === 0)
        pSortPri = 1;
      else if (pMinDiff === 1)
        pSortPri = 2;
      else if (pMinDiff === 2)
        pSortPri = 3;
      else if (pMinDiff === 3)
        pSortPri = 4;
      let icon = "\u{1F4DD}";
      if (pSortPri === 0)
        icon = "\u{1F525}";
      else if (pSortPri === 1)
        icon = "\u{1F6A8}";
      else if (pSortPri === 2)
        icon = "\u26A0\uFE0F";
      else if (pSortPri === 3)
        icon = "\u2705";
      else if (pSortPri === 4)
        icon = "\u2139\uFE0F";
      else if (pSortPri === 100)
        icon = "\u{1F3C1}";
      else if (pct === 0)
        icon = "\u{1F4AD}";
      loadedSections.push({
        file,
        originalContent: content,
        idConflicts:this.utils.projectIdConflicts(content),
        linkedIds:this.utils.projectLinkedTaskIds(content, parsedPlan.items, items),
        period: deadlineMatch?.slice(1,3) || ["", ""],
        isWithinDate,
        isOverdue,
        title: file.basename,
        items,
        sortPri: pSortPri,
        pct,
        icon,
        minDiff: pMinDiff
      });
    }
    loadedSections.sort((a, b) => {
      if (a.sortPri !== b.sortPri)
        return a.sortPri - b.sortPri;
      if (a.pct !== b.pct)
        return b.pct - a.pct;
      return a.title.localeCompare(b.title);
    });
    for (const section of loadedSections) {
      // Preserve the order saved in the note, including manual drag moves.
      section.initialItems=JSON.stringify(section.items);
    }
    return loadedSections;
  }
  getEffectiveDate(section, index) {
    return projectTaskDate(section.items, index, this.projectTaskGroups);
  }
  getItemBorderColor(section, index) {
    return taskDateBorderColor(this.getEffectiveDate(section, index));
  }
  deleteProjectRows(ids) {
    let focus;
    for (const [sectionIndex, section] of this.projectSections.entries()) {
      const index = removeTaskRows(section.items, ids, section.deletedTaskSources ??= new Set());
      if (index === undefined) continue;
      focus ??= section.items[Math.min(index, section.items.length - 1)]?.id || `add-input-proj-${sectionIndex}`;
    }
    if (focus !== undefined) this.render(focus);
  }
  moveItem(sectionIndex, itemIndex, direction) {
    const section = this.projectSections[sectionIndex];
    if (!section)
      return;
    const newIndex = itemIndex + direction;
    if (newIndex < 0 || newIndex >= section.items.length)
      return;
    const focusItem = section.items[itemIndex];
    const temp = section.items[itemIndex];
    section.items[itemIndex] = section.items[newIndex];
    section.items[newIndex] = temp;
    this.render(focusItem.id);
  }

  async submitAndClose() {
    await this.saveAllProjectSections();
    this.closeAfterTaskSave();
  }
  async onOpen() {
    this.modalEl.addClass("myworld-todo-modal-window");
    this.contentEl.addClass("myworld-todo-modal-content-flex");
    const load = await this.loadAllProjectSections();
    if (load && this.projectLoad === load) this.render();
  }
  onClose() {
    this.projectCards = null;
    this.projectLoad = null;
    const { contentEl } = this;
    contentEl.empty();
  }
  refreshProjectState(section, today) {
    section.minDiff=Math.min(Infinity,...openProjectExecutionItems(section.items).filter(item=>item.date).map(item=>window.moment(item.date).diff(today,"days")));
    const [start,end]=section.period || [];
    const startDate=start && window.moment(start), endDate=end && window.moment(end);
    section.isOverdue=!!endDate && today.isAfter(endDate);
    section.isWithinDate=!!endDate && endDate.isValid() && !section.isOverdue &&
      (!startDate || (startDate.isValid() && !today.isBefore(startDate)));
  }
  matchesProjectFilter(section, today) {
    if (this.targetFile) return true;
    if (this.projectFilter === "overdue") return section.isOverdue || section.minDiff < 0;
    if (this.projectFilter !== "active") return true;
    today ??= window.moment().format("YYYY-MM-DD");
    return openProjectExecutionItems(section.items).length > 0 && (!section.period?.[0] || section.period[0] <= today);
  }
  visibleProjectSections() {
    const today = window.moment().startOf("day");
    const date = today.format("YYYY-MM-DD");
    const visible = [];
    for (const [index, section] of this.projectSections.entries()) {
      this.refreshProjectState(section, today);
      if (this.matchesProjectFilter(section, date)) visible.push({section,index});
    }
    return visible;
  }
  render(focusedItemId) {
    const { contentEl } = this;
    contentEl.empty();
    const isKo = this.language === "ko";
    const headerEl = contentEl.createDiv({ cls: "myworld-todo-modal-header-flex" });
    headerEl.createEl("h2", {
      text: this.targetFile
        ? isKo ? `⚙️ 실행 항목 관리 - ${this.targetFile.basename}` : `⚙️ Execution Tasks - ${this.targetFile.basename}`
        : isKo ? "⚙️ 프로젝트 실행 항목 관리" : "⚙️ Manage Project Tasks",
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
      helpBox.createDiv({ text: t("todo_modal_help_move", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_indent", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_enter", this.language) });
      helpBox.createDiv({ text: t("todo_modal_help_date", this.language) });
    }
    if (!this.targetFile) {
      headerEl.createEl("button",{text:isKo ? "+ 새 프로젝트" : "+ New project"}).addEventListener("click",()=>this.createProjectDialog());
      const filter = contentEl.createEl("select", { cls: "myworld-project-filter", attr: { "aria-label": isKo ? "프로젝트 필터" : "Project filter" } });
      for(const [value,label] of [["all","전체"],["active","진행 중"],["overdue","기한 초과"]]) filter.createEl("option",{value,text:label});
      filter.value=this.projectFilter || "active";
      filter.addEventListener("change",()=>{this.projectFilter=filter.value;this.render();});
    }
    const listContainer = contentEl.createDiv({ cls: "myworld-todo-list-container-flex" });
    this.projectCards = new WeakMap();
    const visibleSections=this.visibleProjectSections();
    if (visibleSections.length === 0) {
      listContainer.createDiv({
        text: isKo ? "진행 중인 항목 없음" : "No active project execution tasks found.",
        cls: "myworld-todo-empty"
      });
    } else {
      visibleSections.forEach(({section,index:sIdx}) => {
        const projCard = listContainer.createDiv({ cls: "myworld-project-card-flex" });
        this.projectCards.set(section, projCard);
        projCard.dataset.projectPath=section.file.path;
        const projectHeading=projCard.createDiv({cls:"myworld-project-heading"});
        projectHeading.createEl("h3", {text:section.title,cls:"myworld-project-card-title-flex"});
        const periodButton=projectHeading.createEl("button",{cls:"myworld-project-period",text:section.period[0] && !section.period[1] ? section.period[0]+" ~" : section.period?.[1] ? section.period.filter(Boolean).join(" ~ ") : "기한 설정",title:"프로젝트 기한 수정"});
        periodButton.addEventListener("click",()=>{
          const dialog=new import_obsidian10.Modal(this.app);
          dialog.onOpen=()=>{
            dialog.modalEl.addClass("myworld-todo-modal-window");
            dialog.contentEl.createEl("h3",{text:"프로젝트 기한"});
            const fields=["시작일","마감일"].map((label,i)=>{
              const group=dialog.contentEl.createEl("label",{text:label});
              const input=group.createEl("input",{type:"date",value:section.period?.[i] || ""}); setupTaskDate(input,()=>apply.focus(),this.language); return input;
            });
            const error=dialog.contentEl.createEl("p",{attr:{role:"alert"}});
            dialog.contentEl.title="관리창 저장 시 반영";
            dialog.contentEl.createEl("button",{text:"기한 해제"}).addEventListener("click",()=>{fields.forEach(field=>{field.value="";field.dispatchEvent(new field.ownerDocument.defaultView.Event("change",{bubbles:true}));});});
            const apply=dialog.contentEl.createEl("button",{text:"적용",cls:"mod-cta"});
            apply.addEventListener("click",()=>{
              const values=fields.map(field=>field.value);
              if(values[0] && values[1] && values[0]>values[1]){error.textContent="시작일은 마감일 이후일 수 없습니다.";return;}
              section.period=values;section.periodDirty=JSON.stringify(values)!==JSON.stringify(readProjectPeriod(section.originalContent,this.utils).slice(1,3));
              periodButton.textContent=values[0] && !values[1] ? values[0]+" ~" : values[1] ? values.filter(Boolean).join(" ~ ") : "기한 설정";dialog.close();this.refreshTaskLayout();
            });
            dialog.contentEl.createEl("button",{text:"취소"}).addEventListener("click",()=>dialog.close());
          };if(typeof decorateTaskManagerActions==='function')decorateTaskManagerActions(dialog.contentEl);dialog.open();
        });
        projectHeading.createSpan({text:`${section.pct}%`,cls:"myworld-project-progress-badge",attr:{"aria-label":`${isKo ? "진행률" : "Progress"} ${section.pct}%`}});
        renderProjectIdConflicts(this,projCard,section.file,section.idConflicts);
        const addBar = projCard.createDiv({ cls: "myworld-todo-add-section" });
        addBar.dataset.projectPath=section.file.path;
        const inputEl = addBar.createEl("textarea", {
          attr: {rows: "1"},
          placeholder: isKo ? "새 실행 항목" : "New execution task · Enter adds",
          cls: "myworld-todo-add-input"
        });
        const dateInputEl = addBar.createEl("input", {
          type: "date",
          cls: "myworld-todo-add-date"
        });
        const repeatBtn = addBar.createEl("button", {
          text: "↻",
          title: isKo ? "매일 반복 토글" : "Toggle daily repeat",
          cls: "myworld-todo-star-btn"
        });
        const repeatInput = addBar.createEl("input", { type: "checkbox" });
        repeatInput.style.display = "none";
        const setRepeat = enabled => {
          repeatInput.checked = enabled;
          repeatBtn.textContent = enabled ? "🔁" : "↻";
          repeatBtn.classList.toggle("is-active", enabled);
        };
        repeatBtn.addEventListener("click", () => setRepeat(!repeatInput.checked));
        this.setupDatePickerClick(dateInputEl, () => {
        });
        addBar.resetExecutionOptions = () => {
          dateInputEl.value = "";
          dateInputEl.refreshTaskDate();
          setRepeat(false);
        };
        const submitNewTask = () => {
          const textVal = inputEl.value.trim();
          if (!textVal)
            return;
          section.items.push({
            id: `item-new-${Date.now()}-${this.taskNewItemSequence = (this.taskNewItemSequence || 0) + 1}`,
            content: textVal,
            completed: false,
            date: dateInputEl.value || void 0,
            repeatDaily: repeatInput.checked,
            rawIndent: "",
            indentLevel: 0
          });
          addBar.resetExecutionOptions();
          this.render(`add-input-proj-${sIdx}`, addBar);
        };
        const addBtn = addBar.createEl("button", {
          text: isKo ? "\uCD94\uAC00" : "Add",
          cls: "mod-cta"
        });
        addBtn.addEventListener("click", submitNewTask);
        inputEl.dataset.addInputId = `add-input-proj-${sIdx}`;

        const itemsContainer = projCard.createDiv({ cls: "myworld-project-items-container-flex" });
        renderProjectTaskRows(this,itemsContainer,section.file,section.originalContent,["# 실행","# Execution"],section.items,
          (item,idx)=>this.renderTaskRow(itemsContainer,section,item,idx,isKo,sIdx),section.deletedTaskSources);
        if (sIdx < this.projectSections.length - 1) {
          listContainer.createDiv({ cls: "myworld-todo-divider" });
        }
      });
    }
    const footerEl = contentEl.createDiv({ cls: "myworld-todo-modal-footer-flex" });
    const saveBtn = footerEl.createEl("button", {
      text: isKo ? "\u{1F4BE} \uD504\uB85C\uC81D\uD2B8 \uC800\uC7A5 \uBC0F \uB3D9\uAE30\uD654" : "\u{1F4BE} Save & Sync All Projects",
      cls: "mod-cta myworld-todo-save-btn-flex"
    });
    saveBtn.addEventListener("click", () => {
      void this.submitAndClose();
    });

  }
  setupDatePickerClick(input,onChange) { setupTaskDate(input,onChange,this.language); }
  renderTaskRow(container, section, item, itemIdx, isKo, sIdx) {
    const isChild = (item.markdownDepth ?? item.indentLevel) > 0;
    const row = container.createDiv({
      cls: `myworld-todo-item-row ${item.completed ? "is-completed" : ""} ${item.isImportant ? "is-important" : ""} ${isChild ? "is-child-task" : ""}`
    });
    row.myworldTaskItem=item;
    const borderColor = this.getItemBorderColor(section, itemIdx);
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
    const textInput = row.createEl("textarea", {
          attr: {rows:"1",wrap:"soft"},
      value: item.content,
      cls: "myworld-todo-text-input"
    });
    const linked=section.linkedIds?.has(executionPlanId(item));
    if (linked) textInput.classList.add("myworld-project-linked");
    textInput.value=item.content;
    textInput.dataset.itemId = item.id;
    textInput.addEventListener("input", () => {
      item.content = textInput.value;
    });
    textInput.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        this.moveItem(this.projectSections.indexOf(section), section.items.indexOf(item), e.key === "ArrowUp" ? -1 : 1);
      } else if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        this.changeIndent(this.projectSections.indexOf(section), section.items.indexOf(item), 1);
      } else if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        this.changeIndent(this.projectSections.indexOf(section), section.items.indexOf(item), -1);
      }
    });
    const dateInput = row.createEl("input", {
      type: "date",
      value: item.date || "",
      cls: "myworld-todo-item-date"
    });
    let repeatBtn;
    if (!linked) {
      repeatBtn = row.createEl("button", {
        text: item.repeatDaily ? "🔁" : "↻",
        title: isKo ? "매일 반복 토글" : "Toggle daily repeat",
        cls: `myworld-todo-star-btn ${item.repeatDaily ? "is-active" : ""}`
      });
      repeatBtn.addEventListener("click", () => {
        item.repeatDaily = !item.repeatDaily;
        repeatBtn.textContent = item.repeatDaily ? "🔁" : "↻";
        repeatBtn.classList.toggle("is-active", item.repeatDaily);
      });
    }
    this.setupDatePickerClick(dateInput, (val) => {
      item.date = val || void 0;
      this.taskItemChanged(item);

    });
    const starBtn = row.createEl("button", {
      title: t("todo_modal_star_tooltip", this.language),
      cls: `myworld-todo-star-btn ${item.isImportant ? "is-active" : ""}`
    });
    starBtn.addEventListener("click", () => {
      item.isImportant = !item.isImportant;
      starBtn.classList.toggle("is-active", item.isImportant);
      row.classList.toggle("is-important", item.isImportant);
    });
    textInput.addEventListener("keydown", e => {
      if (e.altKey && e.code === "KeyS") { e.preventDefault(); starBtn.click(); }
    });
    const deleteBtn = row.createEl("button", {
      text: "\u{1F5D1}\uFE0F",
      title: isKo ? "\uC0AD\uC81C" : "Delete",
      cls: "myworld-todo-del-btn"
    });
    deleteBtn.addEventListener("click", () => {
      this.deleteProjectRows(new Set([item.id]));
    });
    styleTaskActions(row, repeatBtn, starBtn, deleteBtn, item);
  }
  async saveAllProjectSections() {
    const writes = [];
    const saved=[];
    const pending=this.projectSections.filter(section=>section.periodDirty || section.initialItems!==JSON.stringify(section.items));
    const name=section=>section.file.basename || section.file.path;
    let active=null;
    try {
    for (const section of this.projectSections) {
      const itemsDirty=section.initialItems!==JSON.stringify(section.items);
      if (!section.periodDirty && !itemsDirty) continue;
      active=section;
      const latest = await this.utils.fileManager.getActiveViewOrFileText(section.file);
      let updated=latest;
      if(itemsDirty) {
        if(section.originalContent !== undefined) {
          assertSectionUnchanged(this.utils,section.originalContent,latest,"# 실행");
        }
        const range = this.utils.getSectionRange(latest,"# 실행");
        const oldSection = range ? latest.slice(range.start,range.end) : "# 실행\n";
        const [header,...lines] = oldSection.split(/\r?\n/);
        const newline=oldSection.match(/\r?\n/)?.[0] || latest.match(/\r?\n/)?.[0] || "\n";
        const updatedSection = (header + "\n" + rewriteTaskBlocks(lines.join("\n"),section.items,taskLine,section.deletedTaskSources)).replace(/\n/g,newline);
        updated = range
          ? latest.slice(0,range.start) + (range.end < latest.length ? updatedSection.slice(0,-newline.length) : updatedSection) + latest.slice(range.end)
          : latest.trimEnd() + newline + newline + updatedSection;
      }
      if(section.periodDirty) {
        const [,start,end]=readProjectPeriod(latest,this.utils);
        const [,oldStart,oldEnd]=readProjectPeriod(section.originalContent,this.utils);
        if(start!==oldStart || end!==oldEnd) throw new Error("프로젝트 기한이 다른 곳에서 변경되었습니다. 다시 열어 확인해 주세요.");
        updated=updateProjectPeriod(updated,this.utils,section.period,this.language);
      }
      writes.push({section,latest,updated,itemsDirty});
    }
    for(const {section,latest,updated,itemsDirty} of writes) {
      active=section;
      const current=await this.utils.fileManager.getActiveViewOrFileText(section.file);
      if(current!==latest) throw new Error("저장 중 파일이 변경되었습니다. 다시 시도해 주세요.");
      await this.utils.fileManager.saveIfChanged(section.file,latest,updated,{normalize:false});
      section.originalContent=updated;
      section.idConflicts=this.utils.projectIdConflicts(updated);
      const plan = this.utils.parseProjectPlan(updated).items;
      section.linkedIds=this.utils.projectLinkedTaskIds(updated,plan,section.items);
      section.pct=this.utils.calculateTreeProgress(plan).pct;
      if(itemsDirty)section.items.forEach((item,index)=>{item.sourceTaskIndex=index;});
      section.deletedTaskSources?.clear();
      section.initialItems=JSON.stringify(section.items);
      section.periodDirty=false;
      saved.push(section);
    }
    } catch(error) {
      throw new Error(`저장 완료: ${saved.map(name).join(", ") || "없음"}\n확인 필요: ${active ? name(active) : "알 수 없음"}\n저장 미완료: ${pending.filter(section=>!saved.includes(section)).map(name).join(", ")}\n${error.message || error}`);
    }
  }
};

