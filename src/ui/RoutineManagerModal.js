// src/ui/RoutineManagerModal.ts
var import_obsidian9 = require("obsidian");
var RoutineManagerModal = class extends import_obsidian9.Modal {
  constructor(app, language, initialStructure, onSave) {
    super(app);
    __publicField(this, "currentStructure");
    __publicField(this, "language");
    __publicField(this, "onSaveCallback");
    __publicField(this, "showHelp", false);
    this.language = language;
    RoutineSyncEngine.ensureIdentity(initialStructure);
    this.currentStructure = JSON.parse(JSON.stringify(initialStructure));
    this.currentStructure.categories=RoutineSyncEngine.orderedCategories(this.currentStructure);
    for(const section of this.currentStructure.sections) {
      if(!Object.prototype.hasOwnProperty.call(section,'startRoutineId'))section.startRoutineId=this.currentStructure.categories.find(cat=>cat.resetCycle!=='weekly' && cat.sectionId===section.id)?.id || '';
    }
    RoutineSyncEngine.ensureSections(this.currentStructure);
    this.onSaveCallback = onSave;
  }
  onOpen() {
    this.modalEl.addClass("myworld-routine-modal");
    this.render();
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
  getCurrentScrollTop() {
    const listContainer = this.contentEl.querySelector(".routine-cat-list-container");
    return this.contentEl.querySelector('.myworld-routine-editor-scroll')?.scrollTop || 0;
  }
  moveCategory(index, direction) {
    const category=this.currentStructure.categories[index];
    const peers=this.currentStructure.categories.map((cat,i)=>({cat,i})).filter(entry=>category.resetCycle==='weekly' ? entry.cat.resetCycle==='weekly' : entry.cat.resetCycle!=='weekly');
    const position=peers.findIndex(entry=>entry.i===index);
    const newIndex = peers[position+direction]?.i ?? -1;
    if (newIndex < 0 || newIndex >= this.currentStructure.categories.length)
      return;
    const scrollTop = this.getCurrentScrollTop();
    const targetCat = this.currentStructure.categories[index];
    this.currentStructure.categories[index] = this.currentStructure.categories[newIndex];
    this.currentStructure.categories[newIndex] = targetCat;
    this.render(`input-cat-name-${targetCat.id}`, scrollTop);
  }
  moveCategoryItem(catIndex, itemIndex, direction) {
    const cat = this.currentStructure.categories[catIndex];
    if (!cat)
      return;
    const newIndex = itemIndex + direction;
    if (newIndex < 0 || newIndex >= cat.items.length)
      return;
    const scrollTop = this.getCurrentScrollTop();
    const temp = cat.items[itemIndex];
    cat.items[itemIndex] = cat.items[newIndex];
    cat.items[newIndex] = temp;
    [cat.itemIds[itemIndex],cat.itemIds[newIndex]]=[cat.itemIds[newIndex],cat.itemIds[itemIndex]];
    this.render(`input-item-${cat.id}-${newIndex}`, scrollTop);
  }
  render(focusedTargetId, savedScrollTop) {
    RoutineSyncEngine.ensureSections(this.currentStructure);
    const currentScroll = savedScrollTop !== void 0 ? savedScrollTop : this.getCurrentScrollTop();
    const { contentEl } = this;
    contentEl.empty();
    const isKo = this.language === "ko";
    const headerEl = contentEl.createDiv({ cls: "myworld-todo-modal-header-flex" });
    headerEl.createEl("h2", {
      text: isKo ? "\u2699\uFE0F \uB8E8\uD2F4 \uC124\uC815 \uBC0F \uAD00\uB9AC" : "\u2699\uFE0F Routine Manager",
      cls: "myworld-todo-modal-title-flex"
    });
    const helpBtn = headerEl.createEl("button", {
      text: "?",
      title: isKo ? "\uB2E8\uCD95\uD0A4 \uC0AC\uC6A9 \uC124\uBA85\uC11C" : "Keyboard Shortcuts Help",
      cls: "myworld-todo-help-btn-flex"
    });
    helpBtn.addEventListener("click", () => {
      this.showHelp = !this.showHelp;
      this.render(focusedTargetId, currentScroll);
    });
    if (this.showHelp) {
      const helpBox = contentEl.createDiv({ cls: "myworld-todo-help-box" });
      helpBox.createDiv({
        text: isKo ? "\u{1F4A1} \uB8E8\uD2F4 \uB2E8\uCD95\uD0A4 \uC548\uB0B4" : "\u{1F4A1} Routine Shortcuts",
        cls: "myworld-todo-help-title"
      });
      helpBox.createDiv({text:isKo ? "세부 항목에서 Enter로 다음 항목 추가 · 빈 항목에서 Enter로 저장 후 닫기" : "Enter adds the next item. Enter on an empty item saves and closes."});
      helpBox.createDiv({
        text: isKo ? "\u2022 Alt + \u2191 / \u2193 : \uB8E8\uD2F4 \uCE74\uD14C\uACE0\uB9AC \uBC0F \uC138\uBD80 \uD56D\uBAA9 \uC21C\uC11C \uC774\uB3D9" : "\u2022 Alt + \u2191 / \u2193 : Move routine categories or items up/down"
      });
      helpBox.createDiv({
        text: isKo ? "\u2022 \u{1F4BE} [\uC800\uC7A5 \uBC0F \uC591\uC2DD \uB3D9\uAE30\uD654] : \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uD45C \uBC0F \uC544\uCE74\uC774\uBE0C \uC77C\uAD04 \uB3D9\uAE30\uD654" : "\u2022 \u{1F4BE} [Save & Sync Structure] : Sync all checklist tables and archives"
      });
    }
    if(this.showHelp) contentEl.createEl("p", {
      text: isKo ? "\uB8E8\uD2F4 \uCE74\uD14C\uACE0\uB9AC\uC640 \uC138\uBD80 \uC2E4\uD589 \uD56D\uBAA9\uC744 \uC218\uC815\uD569\uB2C8\uB2E4. \uC800\uC7A5 \uC2DC \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uBC0F \uD1B5\uACC4 \uC591\uC2DD\uC774 \uC790\uB3D9\uC73C\uB85C \uC548\uC804\uD558\uAC8C \uC7AC\uAD6C\uC131\uB429\uB2C8\uB2E4." : "Modify routine categories and checklist items. Saving will safely rebuild your schedule and stats structure.",
      cls: "setting-item-description"
    });
    const stepRow=contentEl.createEl("label",{cls:"myworld-routine-affirmation"});
    stepRow.createSpan({text:"Step"});
    const stepInput=stepRow.createEl("input",{type:"text",value:this.currentStructure.step || "",placeholder:isKo ? "예: 1시에 취침하기" : "Today's Step"});
    stepInput.addEventListener("input",()=>{this.currentStructure.step=stepInput.value;});
    const catSectionHeader = contentEl.createDiv({ cls: "routine-modal-section-header" });
    catSectionHeader.createEl("h3", { text: isKo ? "\u{1F4CB} \uB8E8\uD2F4 \uCE74\uD14C\uACE0\uB9AC \uBC0F \uC2E4\uD589 \uD56D\uBAA9" : "\u{1F4CB} Routine Categories & Items" });
    const addCatBtn = catSectionHeader.createEl("button", {
      text: isKo ? "+ \uC0C8 \uB8E8\uD2F4 \uCE74\uD14C\uACE0\uB9AC \uCD94\uAC00" : "+ Add Routine Category",
      cls: "mod-cta"
    });
    addCatBtn.addEventListener("click", () => {
      const scrollTop = this.getCurrentScrollTop();
      const newId = "cat_" + Date.now() + "_" + Math.random().toString(36).substring(2, 5);
      this.currentStructure.categories.push({
        id: newId,
        name: "",
        items: [""]
      });
      this.render(`input-cat-name-${newId}`, scrollTop);
    });
    const sectionSettings=contentEl.createDiv({cls:'myworld-routine-section-settings'});
    catSectionHeader.before(sectionSettings);
    const settingsHeading=sectionSettings.createDiv({cls:'myworld-routine-section-header'});
    settingsHeading.createEl('h3',{text:'섹션 설정'});
    const addSection=sectionSettings.createEl('button',{text:'+',cls:'myworld-section-add-tile',attr:{type:'button','aria-label':'섹션 경계 추가',title:'섹션 경계 추가'}});
    const daily=this.currentStructure.categories.filter(cat=>cat.resetCycle!=='weekly');
    addSection.disabled=!daily.some(cat=>!this.currentStructure.sections.some(section=>section.startRoutineId===cat.id));
    addSection.addEventListener('click',()=>{
      const start=daily.find(cat=>!this.currentStructure.sections.some(section=>section.startRoutineId===cat.id));
      if(!start)return;
      this.currentStructure.sections.push({id:'section-'+Date.now().toString(36),name:'',startRoutineId:start.id});
      this.render(undefined,this.getCurrentScrollTop());
    });
    const sectionGrid=sectionSettings.createDiv({cls:'myworld-routine-section-grid'});
    for(const section of this.currentStructure.sections) {
      const row=sectionGrid.createDiv({cls:'myworld-routine-boundary-row'});
      const select=row.createEl('select',{attr:{'aria-label':'섹션 시작 루틴'}});
      select.createEl('option',{value:'',text:'시작 루틴 선택'});
      for(const cat of daily) {
        const option=select.createEl('option',{value:cat.id,text:(cat.name || '이름 없는 루틴')+'부터'});
        option.disabled=this.currentStructure.sections.some(other=>other.id!==section.id && other.startRoutineId===cat.id);
      }
      select.value=section.startRoutineId || '';
      select.addEventListener('change',()=>{section.startRoutineId=select.value;this.render(undefined,this.getCurrentScrollTop());});
      const name=row.createEl('input',{type:'text',value:section.name,attr:{placeholder:'섹션 이름','aria-label':'섹션 이름'}});
      row.insertBefore(name,select);
      name.addEventListener('input',()=>{section.name=name.value;});
      const remove=row.createEl('button',{text:'×',attr:{type:'button','aria-label':'섹션 경계 삭제',title:'섹션 경계 삭제'}});
      remove.addEventListener('click',()=>{this.currentStructure.sections=this.currentStructure.sections.filter(other=>other.id!==section.id);this.currentStructure.categories.forEach(cat=>{cat.sectionId='';});this.render(undefined,this.getCurrentScrollTop());});
    }
    sectionGrid.appendChild(addSection);
    const catListContainer = contentEl.createDiv({ cls: "routine-cat-list-container" });
    this.currentStructure.categories.forEach((cat, index) => {
      const catCard = catListContainer.createDiv({ cls: "routine-cat-card" });
      const cardHeader = catCard.createDiv({ cls: "routine-cat-card-header" });
      const nameInput = cardHeader.createEl("input", {
        type: "text",
        value: cat.name,
        placeholder: isKo ? "\uCE74\uD14C\uACE0\uB9AC \uC774\uB984 (\uC608: \uB514\uD1A1\uC2A4, \uC6B4\uB3D9)" : "Category Name (e.g. Detox, Exercise)",
        cls: "routine-cat-name-input"
      });
      const catFocusId = `input-cat-name-${cat.id}`;
      nameInput.dataset.focusId = catFocusId;
      nameInput.addEventListener("input", (e) => {
        cat.name = e.target.value;
      });
      nameInput.addEventListener("keydown", (e) => {
        if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          this.moveCategory(index, e.key === "ArrowUp" ? -1 : 1);
        }
      });
      const delCatBtn = cardHeader.createEl("button", {
        text: isKo ? "\uC0AD\uC81C" : "Delete",
        cls: "mod-warning"
      });
      delCatBtn.addEventListener("click", () => {
        const scrollTop = this.getCurrentScrollTop();
        deleteEditorRow(this,this.currentStructure.categories,index);
        this.render(void 0, scrollTop);
      });
      const descRow = catCard.createDiv({ cls: "routine-cat-desc-row" });
      descRow.createSpan({ text: "\u{1F4A1}", cls: "routine-cat-desc-icon" });
      const descInput = descRow.createEl("input", {
        type: "text",
        value: cat.description || "",
        placeholder: isKo ? "\uC138\uBD80 \uACC4\uD68D / \uAC00\uC774\uB4DC (\uC608: 5\uBD84 \uD638\uD761 \uC9D1\uC911, 25\uBD84 \uD0C0\uC774\uBA38)" : "Detailed Plan / Guide (e.g. 5 min breathing, 25 min timer)",
        cls: "routine-cat-desc-input"
      });
      descInput.addEventListener("input", (e) => {
        cat.description = e.target.value;
      });
      const cumulativeToggle=descRow.createEl('button',{text:isKo ? '누적' : 'Step',cls:'myworld-routine-option-toggle',attr:{type:'button','aria-label':isKo ? '누적형' : 'Cumulative mode'}});
      cumulativeToggle.title=isKo ? '누르면 이전 단계까지 함께 체크' : 'Check preceding steps together';
      cumulativeToggle.setAttribute('aria-pressed',String(!!cat.isCumulative));
      cumulativeToggle.addEventListener('click',()=>{
        cat.isCumulative=!cat.isCumulative;
        cumulativeToggle.setAttribute('aria-pressed',String(cat.isCumulative));
      });
      const adjustmentControls = descRow.createDiv({cls:"routine-adjustment-controls"});
      adjustmentControls.setAttribute('role','group');
      adjustmentControls.setAttribute('aria-label',isKo ? '오늘 목표 조정' : 'Goal adjustment');
      const adjustmentButtons=[];
      const refreshAdjustment=()=>adjustmentButtons.forEach(([value,button])=>button.setAttribute('aria-pressed',String((cat.adjustment || '')===value)));
      for(const [direction,text,title] of [['up','▲','상향조정'],['','·','조정 없음'],['down','▽','하향조정']]) {
        const button=adjustmentControls.createEl('button',{text,attr:{type:'button','aria-label':title,title}});
        adjustmentButtons.push([direction,button]);
        button.addEventListener('click',()=>{
          cat.adjustment=direction || undefined;
          refreshAdjustment();
        });
      }
      refreshAdjustment();
      const itemsContainer = catCard.createDiv({ cls: "routine-items-container" });
      const targetRow=catCard.createDiv({cls:"myworld-routine-target"});
      itemsContainer.before(targetRow);
      const cycleLabel = targetRow.createEl("label", {cls:'myworld-routine-cycle-control'});
      cycleLabel.title='리셋 주기 · 주간은 일요일에 리셋';
      import_obsidian9.setIcon(cycleLabel.createSpan(), 'calendar-days');
      const cycleSelect = cycleLabel.createEl("select",{attr:{"aria-label":"리셋 주기"}});
      cycleSelect.createEl("option", {text:"매일", value:"daily"});
      cycleSelect.createEl("option", {text:"주간", value:"weekly"});
      cycleSelect.value = cat.resetCycle || "daily";
      cycleSelect.addEventListener("change", () => {
        cat.resetCycle = cycleSelect.value === "weekly" ? "weekly" : undefined;
        cat.weeklyResetOn = undefined;
        this.render(undefined,this.getCurrentScrollTop());
      });
      const targetLabel=targetRow.createEl("label",{cls:'myworld-routine-goal-control'});
      targetLabel.title='완료 목표 · 비우면 전체, 목표 이후는 보너스';
      import_obsidian9.setIcon(targetLabel.createSpan(),'target');
      const targetInput=targetLabel.createEl("input",{type:"number",value:cat.targetCount ? String(cat.targetCount) : "",attr:{min:"1",max:String(Math.max(1,cat.items.length)),step:"1",placeholder:String(cat.items.length),"aria-label":"완료 목표"}});
      targetInput.addEventListener("input",()=>{cat.targetCount=targetInput.value ? Number(targetInput.value) : undefined;});
      targetLabel.createSpan({text:`/ ${cat.items.length}`,cls:"myworld-routine-goal-total"});
      cat.items.forEach((itemText, itemIdx) => {
        const itemRow = itemsContainer.createDiv({ cls: "routine-item-row" });
        itemRow.createSpan({ text: "\u2022 ", cls: "routine-item-bullet" });
        const itemInput = itemRow.createEl("input", {
          type: "text",
          value: itemText,
          placeholder: isKo ? "\uC138\uBD80 \uC2E4\uD589 \uD56D\uBAA9 (\uC608: 1\uD68C, \uC2A4\uD2B8\uB808\uCE6D)" : "Item description",
          cls: "routine-item-input"
        });
        const itemFocusId = `input-item-${cat.id}-${itemIdx}`;
        itemInput.dataset.focusId = itemFocusId;
        itemInput.addEventListener("input", (e) => {
          cat.items[itemIdx] = e.target.value;
        });
        itemInput.addEventListener("keydown", (e) => {
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            this.moveCategoryItem(index, itemIdx, e.key === "ArrowUp" ? -1 : 1);
          }
        });
        const delItemBtn = itemRow.createEl("button", {
          text: "\u2715",
          title: isKo ? "\uD56D\uBAA9 \uC0AD\uC81C" : "Delete item",
          cls: "routine-item-del-btn"
        });
        delItemBtn.addEventListener("click", () => {
          const scrollTop = this.getCurrentScrollTop();
          deleteEditorRow(this,cat.items,itemIdx,cat.itemIds);
          this.render(void 0, scrollTop);
        });
      });
      const addItemBtn = itemsContainer.createEl("button", {
        text: isKo ? "+ \uC138\uBD80 \uD56D\uBAA9 \uCD94\uAC00" : "+ Add Item",
        cls: "routine-add-item-btn"
      });
      addItemBtn.addEventListener("click", () => {
        const scrollTop = this.getCurrentScrollTop();
        cat.items.push("");
        RoutineSyncEngine.ensureIdentity(this.currentStructure);
        const newItemIdx = cat.items.length - 1;
        this.render(`input-item-${cat.id}-${newItemIdx}`, scrollTop);
      });
    });
    const footerEl = contentEl.createDiv({ cls: "routine-modal-footer" });
    const saveBtn = footerEl.createEl("button", {
      text: isKo ? "\u{1F4BE} \uC800\uC7A5 \uBC0F \uC591\uC2DD \uB3D9\uAE30\uD654" : "\u{1F4BE} Save & Sync Structure",
      cls: "mod-cta"
    });
    saveBtn.addEventListener("click",()=>void this.submitAndClose());
    const editorScroll=contentEl.createDiv({cls:"myworld-routine-editor-scroll"});
    for(const child of [...contentEl.children]) {
      if(child!==footerEl && child!==editorScroll)editorScroll.appendChild(child);
    }
    contentEl.insertBefore(editorScroll,footerEl);
    window.setTimeout(() => {
      if (catListContainer) {
        editorScroll.scrollTop = currentScroll;
      }
      if (focusedTargetId) {
        const targetInput = contentEl.querySelector(`input[data-focus-id="${focusedTargetId}"]`);
        if (targetInput) {
          targetInput.focus();
          const valLen = targetInput.value.length;
          targetInput.setSelectionRange(valLen, valLen);
        }
      }
    }, 15);
  }
};

function styleTaskActions(row, repeatBtn, starBtn, deleteBtn, item) {
  const actions = row.createDiv({ cls: "myworld-task-actions myworld-hover-task-actions" });
  for (const [button, icon, kind] of [[repeatBtn, "repeat-2", "repeat"], [starBtn, "star", "star"], [deleteBtn, "trash-2", "delete"]]) {
    if (!button) continue;
    actions.appendChild(button);
    button.addClass("myworld-task-action", `myworld-task-action-${kind}`);
    button.setAttribute("aria-label", button.title);
    const refresh = () => {
      import_obsidian10.setIcon(button, icon);
      if (kind !== "delete") button.setAttribute("aria-pressed", String(!!(kind === "repeat" ? item.repeatDaily : item.isImportant)));
    };
    refresh();
    button.addEventListener("click", refresh);
  }
  const dates=row.querySelector(".myworld-task-date-controls");
  if(dates) row.appendChild(dates);
}

