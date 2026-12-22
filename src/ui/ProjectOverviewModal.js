// src/ui/ProjectOverviewModal.ts
var import_obsidian13 = require("obsidian");
var ProjectOverviewModal = class extends import_obsidian13.Modal {
  constructor(app, file, utils, language, onSave) {
    super(app);
    __publicField(this, "file");
    __publicField(this, "utils");
    __publicField(this, "language");
    __publicField(this, "onSaveCallback");
    __publicField(this, "data", {
      startDate: void 0,
      endDate: void 0,
      goals: []
    });
    __publicField(this, "showHelp", false);
    this.file = file;
    this.utils = utils;
    this.language = language;
    this.onSaveCallback = onSave;
  }
  async onOpen() {
    this.modalEl.addClass("myworld-todo-modal-window");
    this.contentEl.addClass("myworld-todo-modal-content-flex");
    const rawContent = await this.utils.fileManager.getActiveViewOrFileText(this.file);
    this.indentRangeCleanup=bindIndentRange(this,this.contentEl,".myworld-todo-input");
    this.protectedOverviewOriginal=rawContent;
    this.data = this.utils.parseProjectOverview(rawContent);
    this.render();
  }
  onClose() {
    const { contentEl } = this;
    this.indentRangeCleanup?.();
    contentEl.empty();
  }
  setupDatePickerClick(dateInput,onChange) { setupTaskDate(dateInput,value=>{onChange(value);this.render();},this.language); }
  changeIndent(index,direction,rangeSelection=false) {
    const goals=this.data.goals, item=goals[index];
    if (!item) return;
    const ids=this.indentRange || new Set([item.id]);
    if (!indentEditorRows(goals,ids,direction,{vault:this.app?.vault,rangeSelection:rangeSelection || !!this.indentRange,goals:true})) return;
    // Row order stays fixed, so keep the focused field and its text selection mounted.
    let rootNumber=0;
    const rows=this.contentEl?.querySelectorAll(".myworld-todo-item-row") || [];
    rows.forEach((row,i)=>{
      const depth=goals[i].indentLevel;
      row.classList.toggle("is-child-task",depth>0);
      row.style.marginLeft=`${depth*24}px`;
      const fallback=depth ? "↳ •" : `${++rootNumber}.`;
      row.querySelector(".myworld-overview-goal-badge").textContent=goals[i].listMarker || fallback;
    });
  }
  moveItem(index, direction) {
    const focusItem = this.data.goals[index];
    if (!focusItem) return;
    moveTaskSubtree(this.data.goals,index,direction);
    this.render(focusItem.id);
  }
  deleteGoal(index) {
    const goals = this.data.goals;
    const removed = goals[index];
    const remaining = normalizeGoalHierarchy(goals,goal=>goal !== removed);
    goals.splice(0,goals.length,...remaining);
    this.render();
  }
  overviewForSave() {
    const content = this.contentEl.querySelector(".myworld-todo-add-input")?.value.trim();
    return content ? {...this.data, goals: [...this.data.goals, {content, indentLevel: 0}]} : this.data;
  }
  async submitAndClose() {
    await this.onSaveCallback(this.overviewForSave(), this.protectedOverviewOriginal);
    new import_obsidian13.Notice(t("notice_overview_saved", this.language));
    this.close();
  }
  render(focusedItemId) {
    const { contentEl } = this;
    contentEl.empty();
    const isKo = this.language === "ko";
    const headerEl = contentEl.createDiv({ cls: "myworld-todo-modal-header-flex" });
    headerEl.createEl("h2", {
      text: `${t("overview_modal_title", this.language)} - ${this.file.basename}`,
      cls: "myworld-todo-modal-title-flex"
    });
    const helpBtn = headerEl.createEl("button", {
      text: "?",
      title: t("help_overview_title", this.language),
      cls: "myworld-todo-help-btn-flex"
    });
    helpBtn.addEventListener("click", () => {
      this.showHelp = !this.showHelp;
      this.render(focusedItemId);
    });
    if (this.showHelp) {
      const helpBox = contentEl.createDiv({ cls: "myworld-todo-help-box" });
      helpBox.createDiv({ text: t("help_overview_title", this.language), cls: "myworld-todo-help-title" });
      helpBox.createDiv({ text: t("help_overview_enter", this.language) });
      helpBox.createDiv({ text: t("help_overview_indent", this.language) });
      helpBox.createDiv({ text: t("help_overview_move", this.language) });
    }
    const periodCard = contentEl.createDiv({ cls: "myworld-project-overview-card" });
    periodCard.createEl("h3", { text: t("overview_period_title", this.language), cls: "myworld-overview-card-title" });
    const periodRow = periodCard.createDiv({ cls: "myworld-overview-period-row" });
    const startGroup = periodRow.createDiv({ cls: "myworld-overview-date-group" });
    startGroup.createSpan({ text: t("overview_start_date", this.language), cls: "myworld-overview-date-label" });
    const startInput = startGroup.createEl("input", {
      type: "date",
      value: this.data.startDate || "",
      cls: "myworld-overview-date-input"
    });
    this.setupDatePickerClick(startInput, (val) => {
      this.data.startDate = val;
    });
    periodRow.createSpan({ text: "~", cls: "myworld-overview-date-separator" });
    const endGroup = periodRow.createDiv({ cls: "myworld-overview-date-group" });
    endGroup.createSpan({ text: t("overview_end_date", this.language), cls: "myworld-overview-date-label" });
    const endInput = endGroup.createEl("input", {
      type: "date",
      value: this.data.endDate || "",
      cls: "myworld-overview-date-input"
    });
    this.setupDatePickerClick(endInput, (val) => {
      this.data.endDate = val;
    });
    const ddayBadge = periodCard.createDiv({ cls: "myworld-overview-dday-badge" });
    periodCard.createEl("button",{text:"기한 해제"}).addEventListener("click",()=>{this.data.startDate="";this.data.endDate="";this.render();});
    if (window.moment && this.data.endDate) {
      const today = window.moment().startOf("day");
      const end = window.moment(this.data.endDate, "YYYY-MM-DD", true);
      const start = this.data.startDate ? window.moment(this.data.startDate, "YYYY-MM-DD", true) : today;
      if (end.isValid()) {
        const diffDays = end.diff(today, "days");
        const totalDays = this.data.startDate && start.isValid() ? end.diff(start, "days") + 1 : 0;
        let statusEmoji = "\u{1F7E2}";
        let statusText = `D-${diffDays}`;
        if (diffDays < 0) {
          statusEmoji = "\u{1F534}";
          statusText = isKo ? `D+${Math.abs(diffDays)} (\uAE30\uD55C \uACBD\uACFC)` : `D+${Math.abs(diffDays)} (Overdue)`;
        } else if (diffDays === 0) {
          statusEmoji = "\u{1F6A8}";
          statusText = isKo ? "D-Day (\uC624\uB298 \uB9C8\uAC10)" : "D-Day (Today)";
        }
        const totalStr = totalDays > 0 ? isKo ? ` (\uCD1D ${totalDays}\uC77C\uAC04 \uC9C4\uD589)` : ` (${totalDays} days total)` : "";
        ddayBadge.innerHTML = `<span class="myworld-overview-dday-indicator">${statusEmoji} <b>${statusText}</b>${totalStr}</span>`;
      }
    }
    const goalsCard = contentEl.createDiv({ cls: "myworld-project-overview-card" });
    goalsCard.createEl("h3", { text: t("overview_goals_title", this.language), cls: "myworld-overview-card-title" });
    const addSection = goalsCard.createDiv({ cls: "myworld-todo-add-section" });
    const inputEl = addSection.createEl("input", {
      type: "text",
      placeholder: t("overview_goal_placeholder", this.language),
      cls: "myworld-todo-add-input"
    });
    const submitNewGoal = () => {
      const textVal = inputEl.value.trim();
      if (!textVal)
        return;
      const newGoal = {
        id: `goal-new-${Date.now()}-${this.taskNewItemSequence = (this.taskNewItemSequence || 0) + 1}`,
        content: textVal,
        indentLevel: 0
      };
      this.data.goals.push(newGoal);
      inputEl.value = "";
      this.render("ADD_INPUT_FOCUS");
    };
    const addBtn = addSection.createEl("button", {
      text: isKo ? "\uCD94\uAC00" : "Add",
      cls: "mod-cta"
    });
    addBtn.addEventListener("click", submitNewGoal);
    const listContainer = goalsCard.createDiv({ cls: "myworld-todo-list-container-flex" });
    if (this.data.goals.length === 0) {
      listContainer.createDiv({
        text: isKo ? "목표 없음" : "No goals added yet.",
        cls: "myworld-todo-empty"
      });
    } else {
      let rootCounter = 1;
      this.data.goals.forEach((goal, idx) => {
        const isChild = goal.indentLevel > 0;
        const row = listContainer.createDiv({
          cls: `myworld-todo-item-row ${isChild ? "is-child-task" : ""}`
        });
        row.classList.toggle("is-selected",!!this.indentRange?.has(goal.id));
        row.setCssStyles({
          marginLeft: `${goal.indentLevel * 24}px`
        });
        const badgeEl = row.createSpan({ cls: "myworld-overview-goal-badge" });
        if (!isChild) {
          badgeEl.textContent = `${rootCounter}.`;
          rootCounter++;
        } else {
          badgeEl.textContent = "\u21B3 \u2022";
        }
        if (goal.listMarker) badgeEl.textContent=goal.listMarker;
        const textInput = row.createEl("input", {
          type: "text",
          value: goal.content,
          cls: "myworld-todo-input"
        });
        textInput.dataset.itemId = goal.id;
        textInput.addEventListener("input", () => {
          goal.content = textInput.value;
        });
        textInput.addEventListener("keydown", (e) => {
          if (isTaskIndentKey(e)) {
            e.preventDefault();
            e.stopPropagation();
            this.changeIndent(idx, e.shiftKey ? -1 : 1, textInput.selectionStart!==textInput.selectionEnd);
          } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            this.moveItem(idx, e.key === "ArrowUp" ? -1 : 1);
          }
        });
        const delBtn = row.createEl("button", {
          text: "\u{1F5D1}\uFE0F",
          title: isKo ? "\uC0AD\uC81C" : "Delete",
          cls: "myworld-todo-del-btn"
        });
        delBtn.addEventListener("click", () => this.deleteGoal(idx));
      });
    }
    const footerEl = contentEl.createDiv({ cls: "myworld-todo-modal-footer-flex" });
    const cancelBtn = footerEl.createEl("button", {
      text: isKo ? "\uCDE8\uC18C" : "Cancel",
      cls: "mod-muted"
    });
    cancelBtn.addEventListener("click", () => this.close());
    const saveBtn = footerEl.createEl("button", {
      text: t("overview_save_btn", this.language),
      cls: "mod-cta myworld-todo-save-btn-flex"
    });
    saveBtn.addEventListener("click", () => {
      void this.submitAndClose();
    });
    if (focusedItemId && focusedItemId !== "ADD_INPUT_FOCUS") {
      window.setTimeout(() => {
        const targetInput = contentEl.querySelector(`input[data-item-id="${focusedItemId}"]`);
        if (targetInput) {
          targetInput.focus();
          const valLen = targetInput.value.length;
          targetInput.setSelectionRange(valLen, valLen);
        }
      }, 30);
    } else {
      inputEl.focus();
    }
  }
};

