// src/main.ts
async function renderPreviousChecklist(plugin, element, context) {
  const details=element.createEl("details",{cls:"myworld-previous-checklist"});
  details.open=false;
  const summary=details.createEl("summary",{text:"지난달 기록"});
  const body=details.createDiv({cls:"myworld-previous-checklist-body"});
  let previous;
  try {
    const sourceFile=plugin.app.vault.getAbstractFileByPath(context.sourcePath);
    const content=sourceFile ? await plugin.fileManager.getActiveViewOrFileText(sourceFile) : "";
    const month=plugin.utils.getChecklistMonth(content,plugin.settings.lastActiveMonth || plugin.utils.getAdjustedNow().format("YYYY-MM"));
    previous=window.moment(month+"-01","YYYY-MM-DD",true).subtract(1,"month");
    summary.textContent="지난달 기록 · "+previous.format("YYYY년 M월");
  } catch (_) {body.createEl("p",{text:"지난달 기록의 기준 월을 확인할 수 없습니다."});return;}
  let loading=false;
  details.addEventListener("toggle",async()=>{
    if(!details.open || loading)return;
    loading=true;body.empty();body.createEl("p",{text:"기록을 불러오는 중…"});
    try {
      const info=plugin.utils.getMonthlyArchivePath(previous);
      const file=plugin.app.vault.getAbstractFileByPath(info.path);
      const content=file ? await plugin.fileManager.getActiveViewOrFileText(file) : "";
      const table=plugin.utils.getChecklistTable(content);
      body.empty();
      if(!table)body.createEl("p",{text:file ? "지난달 체크리스트 원본이 없습니다. 아카이브에서 기존 통계를 확인할 수 있습니다." : "지난달 기록 없음"});
      else {
        const rows=table.trim().split("\n").filter(line=>line.trim().startsWith("|")).map(line=>line.trim().slice(1,-1).split("|").map(value=>value.trim()));
        const scroll=body.createDiv({cls:"myworld-previous-checklist-scroll"}),view=scroll.createEl("table");
        const header=view.createEl("thead").createEl("tr");
        rows[0]?.forEach(value=>header.createEl("th",{text:value}));
        const tbody=view.createEl("tbody");
        rows.slice(2).forEach(values=>{const row=tbody.createEl("tr");values.forEach(value=>row.createEl("td",{text:value}));});
      }
      if(file) {
        const link=body.createEl("a",{text:"지난달 아카이브 열기",href:info.path});
        link.addEventListener("click",event=>{event.preventDefault();void plugin.app.workspace.openLinkText(info.path,context.sourcePath);});
      }
    } catch (_) {body.empty();body.createEl("p",{text:"기록을 불러오지 못했습니다. 접었다가 다시 펼쳐 주세요."});}
    finally {loading=false;}
  });
}
function installProtectedEditor(Class,kind) {
  const proto=Class.prototype, originalOpen=proto.onOpen, originalClose=proto.close, originalOnClose=proto.onClose, originalRender=proto.render;
  const value=m=>kind==="routine" ? {...m.currentStructure,affirmation:m.currentStructure.affirmation || ""} : {...m.data,startDate:m.data.startDate || "",endDate:m.data.endDate || ""};
  const draft=m=>kind==="overview" && [...m.contentEl.querySelectorAll(".myworld-todo-add-input")].some(input=>input.value.trim());
  proto.runProtectedSave=async function(action){
    if(this.protectedSaving || this.protectedConfirming)return;
    this.protectedSaving=true;closeTaskCalendar(this.contentEl.ownerDocument);
    this.contentEl.inert=true;this.contentEl.setAttribute("aria-busy","true");
    const savingNotice=new import_obsidian17.Notice("저장 중…",0);
    try{await action();this.protectedAllowClose=true;originalClose.call(this);}
    catch(error){new import_obsidian17.Notice(`저장하지 못했습니다. 입력은 유지됩니다. ${error.message || error}`,10000);}
    finally{this.protectedSaving=false;this.contentEl.inert=false;this.contentEl.setAttribute("aria-busy","false");savingNotice.hide?.();}
  };
  proto.submitAndClose=function(){return this.runProtectedSave(async()=>{
    if(kind==="routine") {
      const data=JSON.parse(JSON.stringify(this.currentStructure));
      data.categories.forEach((cat,i)=>{cat.name=cat.name.trim() || `새 루틴 ${i+1}`;if(/[|\r\n<>]/.test(cat.name))throw new Error("루틴 이름에는 |, 줄바꿈, <, >를 사용할 수 없습니다.");const entries=cat.items.map((text,index)=>({text:text.trim(),id:cat.itemIds?.[index]})).filter(entry=>entry.text);cat.items=entries.map(entry=>entry.text);cat.itemIds=entries.map(entry=>entry.id);if(!cat.items.length)cat.items=["실행"];});
      RoutineSyncEngine.validateStructure(data,this.language);
      await this.onSaveCallback(data);
    } else {
      await this.onSaveCallback(this.overviewForSave(), this.protectedOverviewOriginal);
    }
  });};
  proto.close=function(){
    if(this.protectedSaving || this.protectedConfirming || this.protectedPrompt)return;
    if(!this.protectedAllowClose && this.protectedInitial!==undefined && (draft(this) || JSON.stringify(value(this))!==this.protectedInitial)){
      const prompt=new import_obsidian17.Modal(this.app);this.protectedPrompt=prompt;
      prompt.onOpen=()=>{
        prompt.modalEl.addClass("myworld-unsaved-modal");
        prompt.contentEl.createEl("h3",{text:"변경 사항을 저장할까요?"});
        prompt.contentEl.createEl("p",{text:draft(this) ? "입력 중인 새 목표도 함께 저장할까요?" : "저장하지 않고 닫으면 이번 수정 내용이 사라집니다."});
        const actions=prompt.contentEl.createDiv({cls:"myworld-unsaved-actions"});
        actions.createEl("button",{text:"계속 편집"}).addEventListener("click",()=>prompt.close());
        actions.createEl("button",{text:"저장 안 함",cls:"myworld-unsaved-discard"}).addEventListener("click",()=>{prompt.close();this.protectedAllowClose=true;originalClose.call(this);});
        const save=actions.createEl("button",{text:"저장 후 닫기",cls:"mod-cta"});
        actions.querySelector("button")?.focus();
        save.addEventListener("click",()=>{prompt.close();void this.submitAndClose();});
      };
      prompt.onClose=()=>{this.protectedPrompt=null;};prompt.open();return;
    }
    originalClose.call(this);
  };
  if(originalRender)proto.render=function(...args){
    const oldDraft=this.contentEl.querySelector(".myworld-todo-add-input")?.value;
    originalRender.apply(this,args);
    this.protectedInitial ??= JSON.stringify(value(this));
    positionTaskHelp(this);
    const input=this.contentEl.querySelector(".myworld-todo-add-input");if(input && oldDraft)input.value=oldDraft;
    if(kind==="routine" && this.protectedUndo?.length)this.contentEl.createEl("button",{text:"삭제 취소"}).addEventListener("click",()=>{this.protectedUndo.pop()();this.render();});
  };
  proto.onOpen=async function(){
    const keys=e=>{
      if(e.key!=="Enter" || e.shiftKey)return;
      const input=e.target;
      if(input.tagName!=="INPUT" || !["text","number"].includes(input.type))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(taskCalendarSessions.has(this.contentEl.ownerDocument))return;
      if(input.classList.contains("myworld-todo-add-input") && input.value.trim()){
        input.closest(".myworld-todo-add-section")?.querySelector(".mod-cta")?.click();
      } else if(input.classList.contains("routine-item-input") && input.value.trim()){
        input.closest(".routine-items-container")?.querySelector(".routine-add-item-btn")?.click();
      } else {
        void this.submitAndClose();
      }
    };
    this.protectedCleanup=bindTaskEditorKeys(this.contentEl,keys,()=>this.protectedSaving);
    await originalOpen.call(this);this.protectedInitial ??= JSON.stringify(value(this));
  };
  proto.onClose=function(){this.protectedCleanup?.();closeTaskCalendar(this.contentEl.ownerDocument);originalOnClose.call(this);};
}
installProtectedEditor(ProjectOverviewModal,"overview");
installProtectedEditor(RoutineManagerModal,"routine");

// Icon-only actions, scoped to this plugin's editors and their lifecycle.
function decorateTaskManagerActions(root) {
  root.closest('.modal')?.classList.add('myworld-compact-modal');
  for(const button of root.querySelectorAll('button')) {
    if(button.classList.contains('myworld-task-footer-action') || button.closest('.myworld-project-context'))continue;
    if(button.querySelector('svg') && !button.textContent.trim())continue;
    const text=button.textContent.trim();
    const label=button.getAttribute('aria-label') || button.title || text;
    const isDelete=/삭제|delete|remove|🗑/i.test(text) || (/^[×x✕]$/.test(text) && (/삭제|delete|remove/i.test(label) || button.closest('.routine-item-row')));
    const isSave=/저장|save/i.test(text) && !/안 함|취소|하지|discard|don't|cancel|without/i.test(text);
    const isAdd=(/추가|\badd\b/i.test(text) || text==='+') && !/보기|view|show|\d+\s*개/i.test(text);
    const extras={'취소':'x','Cancel':'x','기한 해제':'calendar-x','날짜 해제':'calendar-x','적용':'check','Apply':'check','선택 해제':'square','보이는 항목 선택':'list-checks','⬆️':'copy-plus'};
    const extra=extras[text];
    if(!isDelete && !isSave && !isAdd && !extra)continue;
    if(root.classList.contains('myworld-unsaved-modal') || root.closest('.myworld-unsaved-modal'))continue;
    const description=/^[🗑️⬆️]+$/u.test(label) ? (isDelete?'삭제':'실행으로 복사') : label || (isDelete?'삭제':'저장');
    button.setAttribute('aria-label',description);
    button.title=description;
    button.classList.add('myworld-icon-action');
    import_obsidian17.setIcon(button,extra || (isDelete?'trash-2':isSave?'save':'plus'));
  }
}
for(const Class of [RoutineManagerModal,TodoManagerModal,ProjectTaskManagerModal,ProjectPlanModal,ProjectOverviewModal,DailyResetModal,MonthlyTransitionModal,TemplatePathModal,EssentialPluginsModal,ConfirmModal]) {
  const open=Class.prototype.onOpen,close=Class.prototype.onClose;
  Class.prototype.onOpen=function(...args) {
    this.modalEl.classList.add("myworld-compact-modal");
    const result=open?.apply(this,args);
    decorateTaskManagerActions(this.contentEl);
    const win=this.contentEl.ownerDocument.defaultView;
    this.taskActionIconObserver?.disconnect();
    this.taskActionIconObserver=new win.MutationObserver(()=>decorateTaskManagerActions(this.contentEl));
    this.taskActionIconObserver.observe(this.contentEl,{childList:true,subtree:true,characterData:true});
    return result;
  };
  Class.prototype.onClose=function(...args) {
    this.taskActionIconObserver?.disconnect();
    return close?.apply(this,args);
  };
}

var MyWorldTaskManagerPlugin = class extends import_obsidian17.Plugin {
  constructor() {
    super(...arguments);
    __publicField(this, "dateManager");
    __publicField(this, "fileManager");
    __publicField(this, "utils");
    __publicField(this, "synchronizer");
    __publicField(this, "resetManager");
    __publicField(this, "templateHelper");
    // 플러그인이 직접 수정한 파일 경로와 콘텐츠 해시를 기록하여 vault.on('modify') 이중 동기화 방지
    __publicField(this, "pluginWritingFiles", /* @__PURE__ */ new Map());
    // BUG-02: Race Condition 방지를 위한 파일별 직렬화 쓰기 큐
    __publicField(this, "fileWriteQueue", /* @__PURE__ */ new Map());
  }
  /**
   * BUG-02: 동일 파일에 대한 read→modify 작업을 직렬화하여 Race Condition 방지.
   * 연속 클릭 시 이전 작업이 완료된 후 다음 작업이 실행됨을 보장한다.
   * 작업 완료 후 자신이 마지막 Promise이면 Map에서 해당 키를 삭제하여 메모리 누수 방지.
   */
  enqueueFileWrite(filePath, task) {
    var _a;
    const current = (_a = this.fileWriteQueue.get(filePath)) != null ? _a : Promise.resolve();
    const result = current.then(task);
    const next = result.catch((e) => {
      console.error("enqueueFileWrite error:", e);
      new import_obsidian17.Notice("저장하지 못했습니다: " + (e.message || e));
    }).finally(() => {
      if (this.fileWriteQueue.get(filePath) === next) {
        this.fileWriteQueue.delete(filePath);
      }
    });
    this.fileWriteQueue.set(filePath, next);
    return result;
  }
  enqueueUiFileWrite(path,task) {
    // enqueueFileWrite owns the user notice; consume rejection at the DOM boundary.
    void this.enqueueFileWrite(path,task).catch(()=>{});
  }
  async handleVaultModify(file) {
    if(this.fileManager.disposed)return;
    if (!(file instanceof import_obsidian17.TFile) || file.extension !== "md") return;
    if (this.utils.isScheduleFile(file.path)) await this.archiveCompletedQuarters(file);
  }
  async saveProjectExecutionCopy(file, content, line) {
    const task = parseTaskRow(content.split(/\r?\n/)[line] || "");
    if (!task) throw new Error("복사할 계획 항목을 찾을 수 없습니다.");
    const item = readTaskMetadata(task.text);
    const {updatedContent,copied} = this.utils.copyPlanTaskToExecution(content,item,file,this.settings.language,line);
    await this.fileManager.saveIfChanged(file,content,updatedContent,{normalize:false});
    new import_obsidian17.Notice(this.settings.language === "ko"
      ? copied ? "실행에 복사했어요." : "이미 실행에 있어요."
      : copied ? "Copied to Execution." : "Already in Execution.");
  }
  async archiveCompletedQuarters(file) {
    if(!this.utils.isScheduleFile(file.path))return;
    return this.enqueueFileWrite(file.path,async()=>{
      const todoBody=text=>{
        const range=segmentTodoRange(text);
        return range ? text.slice(range.start,range.end) : null;
      };
      for(let attempt=0;attempt<3;attempt++) {
        const before=await this.fileManager.getActiveViewOrFileText(file);
        if(this.fileManager.disposed)return;
        const own=this.fileManager.ownWriteRecord?.(file,before);
        const body=todoBody(before);
        const previous=this.lastCheckedScheduleTodo;
        if(own?.normalized || (previous?.path===file.path && previous.body===body)) {
          this.lastCheckedScheduleTodo={path:file.path,body};
          break;
        }
        const normalized=normalizeSegmentGoals(before);
        try {
          if(normalized!==before) {
            await this.fileManager.saveIfChanged(file,before,normalized,{normalize:false});
            this.lastCheckedScheduleTodo={path:file.path,body:todoBody(normalized)};
          } else {
            this.lastCheckedScheduleTodo={path:file.path,body};
          }
          break;
        } catch(error) {
          if(error.code!=="NOTE_CHANGED" || attempt===2)throw error;
        }
      }
    });
  }

  async onload() {
    await this.loadSettings();
    this.sharedData.watch(this, {
      snapshot:()=>this.settings,
      apply:value=>{reconcileMyWorldData(this.settings,createTaskSettings(value));this.templateHelper?.updateSettings(this.settings);},
      canApply:()=>!this.routineSaveInProgress && !document.querySelector('.modal-container') && !this.resetManager?.dailyResetInProgress,
      notice:message=>new import_obsidian17.Notice(message,12000)
    });
    this.dateManager = new DateManager(this.settings);
    this.fileManager = new FileManager(this.app, this.pluginWritingFiles);
    for(const event of ['modify','delete','create'])this.registerEvent(this.app.vault.on(event,file=>this.fileManager.invalidateRead(file.path)));
    this.registerEvent(this.app.vault.on('rename',(file,old)=>{this.fileManager.invalidateRead(old);this.fileManager.invalidateRead(file.path);}));
    this.utils = new TaskUtils(this.app, this.settings, this.dateManager, this.fileManager);
    this.utils.documentBackups = new DocumentBackups(this.app);
    try { await this.utils.documentBackups.initialize(); }
    catch (error) { console.warn('Document backup migration/cleanup failed', error); }
    this.registerMarkdownCodeBlockProcessor("myworld-previous-checklist",(source,element,context)=>renderPreviousChecklist(this,element,context));
    this.synchronizer = new Synchronizer(this.app, this.settings, this.utils, this.dateManager, this.fileManager);
    this.resetManager = new ResetManager(this.app, this.settings, this.utils, this.dateManager, this.fileManager);
    this.resetManager.persistSettings=()=>this.saveSettings();
    this.addCommand({id:'recover-daily-reset',name:'미완료 마감 복구',callback:async()=>{
      try {if(!await this.resetManager.getRecovery().pending()){new import_obsidian17.Notice('복구할 마감이 없습니다.');return;}
        await this.resetManager.recoverDailyReset();new import_obsidian17.Notice('마감 복구를 완료했습니다.');
      } catch(error){new import_obsidian17.Notice('마감 복구 보류: '+error.message,10000);}
    }});
    this.templateHelper = new TemplateHelper(this.app, this.settings, this.utils);
    installTaskDayRefresh(this);
    this.app.workspace.onLayoutReady(async () => {
      try {if(await this.resetManager.getRecovery().pending()) {
        new import_obsidian17.Notice('미완료 마감이 있습니다. 미완료 마감 복구 명령을 실행해 주세요.',10000);return;
      }} catch(error){new import_obsidian17.Notice('마감 복구 기록을 확인하지 못해 자동 갱신을 보류했습니다. '+error.message,10000);return;}
      try {
        const schedule=this.app.vault.getAbstractFileByPath(this.settings.mainSchedulePath);
        if(schedule instanceof import_obsidian17.TFile) {
          const before=await this.fileManager.getActiveViewOrFileText(schedule);
          let after=this.utils.ensurePreviousChecklist(before);
          const now=this.utils.getAdjustedNow();
          if(this.utils.getChecklistMonth(after,this.settings.lastActiveMonth || now.format("YYYY-MM"))===now.format("YYYY-MM")) {
            const table=this.utils.getChecklistTable(after).split("\n").filter(line=>line.trim().startsWith("|"));
            after=this.utils.updateRoutineSectionBold(after,await this.utils.getRecentRoutineScores(table[0],table.slice(2),now));
          }
          if(before!==after)await this.fileManager.saveIfChanged(schedule,before,after);
          await this.archiveCompletedQuarters(schedule);
        }
      } catch(error) {new import_obsidian17.Notice("지난달 보기 추가를 완료하지 못했습니다. 현재 편집 내용은 보존했습니다.");}
      try {
        await this.templateHelper.syncScRender();
      } catch (e) {
        console.error("Failed to update scRender.js on load:", e);
      }
      void this.checkMonthlyTransition();
    });
    this.registerMarkdownPostProcessor((element,context)=>{
      if(context.sourcePath===this.settings.mainSchedulePath?.replace(/\\/g,"/")) {
        if(!element.closest?.('.cm-editor, .markdown-source-view')) {
          prepareScheduleBlockLayout(element,context,this);
          applyRoutineBonusClasses(element);
        }
        return captureRoutineSource(element,context,this);
      }
    });
    const handleRoutineClick = (event, file, editor, routine) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!routine) return;
      const update = text => RoutineSyncEngine.applyRoutineClick(text, routine.category, routine.index,
        event.type === "contextmenu", routine.id, routine.rendered, value=>this.normalizeTaskTextForMatch(value));
      if (editor) {
        const doc = editor.state.doc;
        const original = doc.toString(), updated = update(original);
        if (updated === original) return;
        const changes = [];
        updated.split("\n").forEach((text, index) => {
          const line = doc.line(index + 1);
          if (line.text !== text) changes.push({from:line.from, to:line.to, insert:text});
        });
        editor.dispatch({changes});
      } else {
        this.enqueueUiFileWrite(file.path, async () => {
          const original = await this.fileManager.getActiveViewOrFileText(file);
          const updated = update(original);
          if (updated !== original) await this.fileManager.saveIfChanged(file, original, updated);
        });
      }
    };
    const checkboxCaptureHandler = event => {
      const target = event.target;
      const cm = target.closest?.(".cm-editor");
      if (!cm || target.closest(".markdown-embed")) return;
      const callout = target.closest('.callout[data-callout="routine"]');
      const checkbox = target.matches("input[type=checkbox]");
      if (!checkbox && !(callout && target.closest("li.task-list-item"))) return;
      const file = this.app.workspace.getLeavesOfType("markdown").find(leaf => leaf.view.containerEl.contains(cm))?.view.file;
      if (!file || file.path !== this.settings.mainSchedulePath?.replace(/\\/g,"/")) return;
      const editor = import_view7.EditorView.findFromDOM(cm);
      if (!editor) return;
      if (callout) {
        handleRoutineClick(event, file, editor, renderedRoutineTarget(callout, target));
        return;
      }
      const pos = editor.posAtCoords({x:event.clientX, y:event.clientY}, false) ?? editor.posAtDOM(target);
      if (pos == null || pos < 0) return;
      const line = editor.state.doc.lineAt(pos);
      const match = line.text.match(REGEX.TASK_MARKER_CAPTURE);
      if (!match) return;
      if (line.text.trimStart().startsWith(">")) {
        const routine = RoutineSyncEngine.sourceClickTarget(editor.state.doc, line.number);
        if (routine) {
          handleRoutineClick(event, file, editor, routine);
          return;
        }
      }
      if (event.type !== "click") return;
      event.stopImmediatePropagation();
      const next = /^[xX]$/.test(match[2]) ? " " : "x";
      const from = line.from + match[1].length;
      // Keep native checkbox activation and update the matching source marker
      // in the same turn. Canceling activation restores the old checked state.
      target.checked = next !== " ";
      editor.dispatch({changes:{from, to:from+1, insert:next}});
    };
    this.registerDomEvent(window, "click", checkboxCaptureHandler, { capture: true });
    this.registerDomEvent(window, "contextmenu", checkboxCaptureHandler, { capture: true });
    this.registerEvent(this.app.workspace.on("window-open", (win) => {
      this.registerDomEvent(win.win, "click", checkboxCaptureHandler, { capture: true });
      this.registerDomEvent(win.win, "contextmenu", checkboxCaptureHandler, { capture: true });
    }));
    this.registerEvent(this.app.workspace.on("window-close", (closedWin) => {
      closedWin.win.removeEventListener("click", checkboxCaptureHandler, { capture: true });
      closedWin.win.removeEventListener("contextmenu", checkboxCaptureHandler, { capture: true });
    }));
    const weeklyExpanded = new Map();
    registerReadingTaskProcessor(this, (element, context) => {
      const root=element.closest?.('.callout[data-callout="routine"]') || element;
      const callouts=[...(root.matches?.('.callout[data-callout="routine"]') ? [root] : []),...root.querySelectorAll('.callout[data-callout="routine"]')];
      for(const callout of callouts){
        for(const paragraph of callout.querySelectorAll('.callout-content > p')) {
          if(/^(?:확언|Affirmation)\s*:/.test(paragraph.textContent.trim()))paragraph.remove();
        }
        // Post-render folding and container layout can change block height after
        // Obsidian's initial viewport estimate. Notify layout without scrolling.
        if(!callout.hasAttribute('data-myworld-layout-observer')) {
          const win=callout.ownerDocument.defaultView;
          if(win?.ResizeObserver && context.addChild) {
            callout.setAttribute('data-myworld-layout-observer','');
            const plugin=this;
            context.addChild(new class extends import_obsidian17.MarkdownRenderChild {
              onload() {
                let lastHeight=-1;
                this.frame=0;
                this.observer=new win.ResizeObserver(entries=>{
                  const height=Math.round(entries[0]?.contentRect.height || 0);
                  if(!callout.isConnected || height===lastHeight)return;
                  lastHeight=height;
                  if(this.frame)win.clearTimeout(this.frame);
                  this.frame=win.setTimeout(()=>{
                    this.frame=0;
                    if(!callout.isConnected)return;
                    const editor=callout.closest('.cm-editor');
                    if(editor)import_view7.EditorView.findFromDOM(editor)?.requestMeasure();
                    else plugin.app.workspace.trigger('resize');
                  },100);
                });
                this.observer.observe(callout);
              }
              onunload() {
                this.observer?.disconnect();
                if(this.frame)win.clearTimeout(this.frame);
                callout.removeAttribute('data-myworld-layout-observer');
              }
            }(callout));
          }
        }
        const retainedGroupTitles=new Set();
        let previousSection=null;
        for(const heading of callout.querySelectorAll('h2')) {
          const meta=heading.querySelector('[data-section-id]');
          if(!meta || meta.hasAttribute('data-reset-cycle') || heading.closest('.callout[data-callout="routine"]')!==callout)continue;
          const section=meta.getAttribute('data-section-id');
          if(section===previousSection)continue;
          previousSection=section;
          const name=decodeURIComponent(meta.getAttribute('data-section-name') || '');
          if(name) {
            let title=heading.previousElementSibling;
            if(!title?.classList.contains('myworld-routine-group-title')) {
              title=heading.ownerDocument.createElement('h3');
              title.className='myworld-routine-group-title';
              heading.before(title);
            }
            if(title.textContent!==name)title.textContent=name;
            retainedGroupTitles.add(title);
          }
        }
        callout.querySelectorAll('.myworld-routine-group-title').forEach(label=>{if(!retainedGroupTitles.has(label))label.remove();});
        let sectionLabel=callout.querySelector('.myworld-weekly-section-label');
        const firstWeekly=[...callout.querySelectorAll('h2')].find(heading=>heading.closest('.callout[data-callout="routine"]')===callout && heading.querySelector('[data-reset-cycle="weekly"]'));
        if(firstWeekly) {
          const label=sectionLabel || firstWeekly.ownerDocument.createElement('h3');
          label.classList.add('myworld-weekly-section-label');
          label.textContent=this.settings.language==='en' ? 'Weekly' : '주간';
          if(firstWeekly.previousElementSibling!==label)firstWeekly.before(label);
        } else sectionLabel?.remove();
        for (const heading of callout.querySelectorAll('h2')) {
          const meta = heading.querySelector('[data-reset-cycle="weekly"]');
          if (!meta || heading.closest('.callout[data-callout="routine"]') !== callout) continue;
          const tasks = [];
          for (let sibling = heading.nextElementSibling; sibling && !/^H[1-3]$/.test(sibling.tagName) && !sibling.classList.contains('myworld-routine-affirmation-footer'); sibling = sibling.nextElementSibling) {
            tasks.push(...sibling.querySelectorAll('li.task-list-item'));
          }
          const completed = tasks.reduce((sum, task) => {
            const marker = (task.getAttribute('data-task') || '').toLowerCase();
            return sum + (marker === '/' ? 0.5 : marker === 'x' || task.querySelector('input[type="checkbox"]')?.checked ? 1 : 0);
          }, 0);
          const goal = Number(meta.getAttribute('data-target')) || tasks.length;
          const ratio = goal > 0 ? completed / goal : 0;
          meta.setAttribute('data-weekly-progress', `(${completed}/${goal})`);
          meta.setAttribute('data-weekly-complete', String(goal>0 && completed>=goal));
          meta.setAttribute('data-weekly-grade', goal <= 0 ? 'empty' : ratio >= 1 ? 'blue' : ratio >= 0.75 ? 'green' : ratio >= 0.5 ? 'yellow' : 'red');
          meta.setAttribute('title', `주간 목표 ${goal}개 · 완료 ${completed}개`);
        }
        sectionLabel=callout.querySelector('.myworld-weekly-section-label');
        if(sectionLabel) {
          const key=context.sourcePath+':weekly';
          const update=()=>{
            const expanded=weeklyExpanded.get(key)===true;
            sectionLabel.setAttribute('aria-expanded',String(expanded));
            for(const heading of callout.querySelectorAll('h2')) {
              if(!heading.querySelector('[data-reset-cycle="weekly"]'))continue;
              for(let sibling=heading.nextElementSibling;sibling && !/^H[1-3]$/.test(sibling.tagName);sibling=sibling.nextElementSibling) {
                if(sibling.tagName==='UL')sibling.classList.toggle('myworld-weekly-collapsed',!expanded);
              }
            }
          };
          if(!sectionLabel.classList.contains('myworld-weekly-toggle')) {
            sectionLabel.classList.add('myworld-weekly-toggle');
            sectionLabel.setAttribute('role','button');sectionLabel.setAttribute('tabindex','0');
            const toggle=event=>{event.preventDefault();event.stopPropagation();weeklyExpanded.set(key,weeklyExpanded.get(key)!==true);update();};
            sectionLabel.addEventListener('click',toggle);
            sectionLabel.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')toggle(event);});
          }
          update();
        }
      }
      applyRoutineBonusClasses(element);
    },{beforePaint:containsRoutineCallout});
    const boundScheduleCheckboxes=new WeakMap();
    registerReadingTaskProcessor(this, (element, context) => {
      const currentPath = context.sourcePath.replace(/\\/g, "/");
      const schedulePath = (this.settings.mainSchedulePath || "").replace(/\\/g, "/");
      const isSchedule = currentPath === schedulePath;
      if (!isSchedule)
        return;
      const file = this.app.vault.getAbstractFileByPath(context.sourcePath);
      if (!(file instanceof import_obsidian17.TFile)) return;
      const presentation = applySchedulePresentation(element, context, this);
      for (const row of element.querySelectorAll("li.task-list-item")) {
        if (isNumberedReadingTask(row) || row.closest(".markdown-embed") !== element.closest(".markdown-embed")) continue;
        const alreadyBound = boundScheduleCheckboxes.has(row);
        delete row.myworldTodoSource;
        boundScheduleCheckboxes.set(row, presentation);
        if (alreadyBound) continue;
        const handler = event => {
          const target = event.target;
          if (isNumberedReadingTask(row) || target.closest("li.task-list-item") !== row || target.closest(".markdown-embed") !== row.closest(".markdown-embed")) return;
          const callout = row.closest('.callout[data-callout="routine"]');
          if (callout) {
            handleRoutineClick(event, file, null, renderedRoutineTarget(callout, target));
            return;
          }
          if (event.type !== "click" || !target.matches("input[type=checkbox]")) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          const clickedSource = row.myworldTodoSource;
          const ready = boundScheduleCheckboxes.get(row);
          const displayed = row.getAttribute("data-task");
          this.enqueueUiFileWrite(file.path, async () => {
            await ready;
            const source = clickedSource || (row.isConnected && boundScheduleCheckboxes.get(row) === ready && row.myworldTodoSource);
            if (!source) throw new Error("할 일의 원문 위치를 확인할 수 없습니다. 노트를 다시 열어 주세요.");
            const before = await this.fileManager.getActiveViewOrFileText(file);
            const lines = before.split("\n");
            const index = resolvePresentedTodoLine(before, lines, source);
            if (index < 0) throw new Error("클릭한 할 일이 변경되었습니다. 노트를 다시 열어 주세요.");
            const marker = displayed ?? source.raw.match(REGEX.STATUS_MATCH)?.[1];
            lines[index] = changeTaskMarker(lines[index], /^[xX]$/.test(marker) ? " " : "x");
            await this.fileManager.saveIfChanged(file, before, lines.join("\n"));
          });
        };
        row.addEventListener("click", handler, {capture:true});
        row.addEventListener("contextmenu", handler, {capture:true});
      }
      return presentation;
    },{beforePaint:containsRoutineCallout});
    this.registerEditorExtension(buildDDayBadgePlugin(this.app, () => this));
    this.registerEditorExtension(buildCopyToExecutionButtonExtension(this.app, () => this));
    this.registerEditorExtension(buildProjectPlanCompletionExtension(() => this));
    const projectLinksByFile = new WeakMap();
    const projectPlanCheckboxes = new WeakMap();
    registerReadingTaskProcessor(this, async (element, context) => {
      const currentPath = context.sourcePath.replace(/\\/g, "/");
      const schedulePath = (this.settings.mainSchedulePath || "").replace(/\\/g, "/");
      const isSchedule = currentPath === schedulePath;
      if (!isSchedule)
        return;
      const headings = Array.from(element.querySelectorAll("h1, h2, h3, h4, h5, h6"));
      headings.forEach((h) => {
        if (!h.closest('.callout') && /^(H1|H2)$/.test(h.tagName)) h.classList.add('myworld-schedule-heading');
        var _a;
        const text = ((_a = h.textContent) == null ? void 0 : _a.trim().toLowerCase()) || "";
        const isKo = this.settings.language === "ko";
        const addBtn = (actionType, iconName, tooltip) => {
          const btn = createSpan();
          btn.className = `myworld-header-action-btn myworld-btn-${actionType}`;
          (0, import_obsidian17.setIcon)(btn, iconName);
          btn.title = tooltip;
          btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const file = this.app.vault.getAbstractFileByPath(context.sourcePath);
            if (file && file instanceof import_obsidian17.TFile) {
              this.handleScheduleHeaderAction(file, actionType);
            }
          });
          h.appendChild(btn);
          h.addClass("myworld-header-with-btn");
        };
        if (text === "\uB8E8\uD2F4" || text === "routine") {
          if (!h.querySelector(".myworld-btn-routine-manager")) {
            addBtn("routine-manager", "settings", isKo ? "\uB8E8\uD2F4 \uD3B8\uC9D1 \uBC0F \uC124\uC815" : "Edit Routine Manager");
          }
          if (!h.querySelector(".myworld-btn-daily-reset")) {
            addBtn("daily-reset", "sun", isKo ? "\uC77C\uAC04 \uB9C8\uAC10 \uC2E4\uD589" : "Run Daily Reset");
          }
        } else if (text === "todo" || h.querySelector(".myworld-segment-plan-status")) {
          if (!h.querySelector(".myworld-btn-todo-manager")) {
            addBtn("todo-manager", "settings", isKo ? "Todo \uD56D\uBAA9 \uAD00\uB9AC" : "Manage Todo Items");
          }
        } else if (text === "\uCCB4\uD06C\uB9AC\uC2A4\uD2B8" || text === "checklist") {
          if (!h.querySelector(".myworld-btn-monthly-archive")) {
            addBtn("monthly-archive", "archive", isKo ? "\uC6D4\uAC04 \uC544\uCE74\uC774\uBE0C \uC0DD\uC131" : "Create Monthly Archive");
          }
        } else if (text === "project" || text === "\uD504\uB85C\uC81D\uD2B8") {
          if (!h.querySelector(".myworld-btn-project-manager")) {
            addBtn("project-manager", "settings", isKo ? "\uD504\uB85C\uC81D\uD2B8 \uC2E4\uD589 \uD56D\uBAA9 \uAD00\uB9AC" : "Manage Project Tasks");
          }
        }
      });
    });
    registerReadingTaskProcessor(this, (element, context) => {
      const isProject = this.utils.isProjectFile(context.sourcePath);
      if (!isProject)
        return;
      const headings = Array.from(element.querySelectorAll("h1"));
      headings.forEach((h) => {
        var _a;
        const text = ((_a = h.textContent) == null ? void 0 : _a.trim().toLowerCase()) || "";
        const isKo = this.settings.language === "ko";
        if (/^(?:🏃‍♂️\s*)?(?:실행|execution)$/.test(text)) {
          if (!h.querySelector(".myworld-add-execution-btn")) {
            const btn = createSpan();
            btn.className = "myworld-add-execution-btn";
            (0, import_obsidian17.setIcon)(btn, "pencil");
            btn.title = isKo ? "\uC2E4\uD589 \uD560 \uC77C \uCD94\uAC00" : "Add Task to Execution";
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = this.app.vault.getAbstractFileByPath(context.sourcePath);
              if (file && file instanceof import_obsidian17.TFile) {
                this.openProjectTaskManagerModal(file);
              }
            });
            h.appendChild(btn);
          }
        } else if (text === "\uAC1C\uC694" || text === "overview") {
          if (!h.querySelector(".myworld-btn-project-overview")) {
            const btn = createSpan();
            btn.className = "myworld-header-action-btn myworld-btn-project-overview";
            (0, import_obsidian17.setIcon)(btn, "settings");
            btn.title = isKo ? "\uD504\uB85C\uC81D\uD2B8 \uAC1C\uC694 \uAD00\uB9AC" : "Manage Project Overview";
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = this.app.vault.getAbstractFileByPath(context.sourcePath);
              if (file && file instanceof import_obsidian17.TFile) {
                this.handleProjectHeaderAction(file, "overview");
              }
            });
            h.appendChild(btn);
            h.addClass("myworld-header-with-btn");
          }
        } else if (REGEX.PLAN_HEADER.test(`# ${text}`)) {
          if (!h.querySelector(".myworld-btn-project-plan")) {
            const btn = createSpan();
            btn.className = "myworld-header-action-btn myworld-btn-project-plan";
            (0, import_obsidian17.setIcon)(btn, "settings");
            btn.title = isKo ? "\uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D \uAD00\uB9AC" : "Manage Project Plan";
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = this.app.vault.getAbstractFileByPath(context.sourcePath);
              if (file && file instanceof import_obsidian17.TFile) {
                this.handleProjectHeaderAction(file, "plan");
              }
            });
            h.appendChild(btn);
            h.addClass("myworld-header-with-btn");
          }
        }
      });
    });
    registerReadingTaskProcessor(this, async (element, context) => {
      const currentPath = context.sourcePath.replace(/\\/g, "/");
      const isSchedule = this.utils.isScheduleFile(currentPath);
      const isProject = this.utils.isProjectFile(currentPath);
      if (!isSchedule && !isProject)
        return;
      const listItems = Array.from(element.querySelectorAll("li"));
      if (!listItems.length)
        return;
      const clickFile = this.app.vault.getAbstractFileByPath(context.sourcePath);
      if (!clickFile || !(clickFile instanceof import_obsidian17.TFile))
        return;
      const sectionInfo = isSchedule ? context.getSectionInfo?.(element) : null;
      const source = sectionInfo ? await this.app.vault.cachedRead(clickFile) : '';
      const isGoalBlock = sectionInfo && isTodoGoalLine(schedulePresentationIndex(source), sectionInfo.lineStart);
      const projectSection = isProject && context.getSectionInfo?.(element);
      let projectRows, display;
      if (isProject) {
        const text = projectSection?.text ?? await this.app.vault.cachedRead(clickFile);
        display = projectLinksByFile.get(clickFile);
        if (display?.text !== text) {
          const lines = text.split(/\r?\n/);
          display = {text, lines, tasks:markdownListOutline(lines,{document:true}).byLine, headings:readingTaskHeadings(lines), ids:this.utils.projectLinkedTaskIds(text)};
          projectLinksByFile.set(clickFile,display);
        }
        if (projectSection || display.ids.size) {
          const range = projectSection ?? {lineStart:0, lineEnd:display.lines.length-1, positional:false};
          projectRows = readingTaskRows(element,range,display.lines,value=>this.normalizeTaskTextForMatch(value),display.tasks);
        }
      }
      listItems.forEach((taskEl) => {
        var _a, _b, _c, _d, _e, _f, _g, _i, _k;
        try {
          const isTaskItem = taskEl.classList.contains("task-list-item");
          const projectRow = projectRows?.get(taskEl);
          if (isTaskItem && isNumberedReadingTask(taskEl)) return;
          if (isTaskItem && display) {
            taskEl.classList.add("myworld-reading-project-task");
            const heading = projectRow && display.headings.findLast(({line})=>line<projectRow.line)?.title;
            const inPlan = heading && REGEX.PLAN_HEADER.test(`# ${heading}`);
            const task = projectRow && parseTaskRow(projectRow.raw);
            const metadata=task && readTaskMetadata(task.text);
            const linked = metadata && (inPlan || /^(?:🏃‍♂️\s*)?(?:실행|Execution)$/i.test(heading)) &&
              display.ids.has(inPlan ? metadata.blockId : executionPlanId(metadata));
            if (linked || taskEl.querySelector(".myworld-reading-task-inline")) {
              readingTaskInline(taskEl).firstElementChild.classList.toggle("myworld-project-linked", Boolean(linked));
            }

            const checkbox = [...taskEl.querySelectorAll('input.task-list-item-checkbox')]
              .find(input=>input.closest("li.task-list-item")===taskEl);
            if (checkbox && projectSection && inPlan && task) {
              if (!projectPlanCheckboxes.has(checkbox)) checkbox.addEventListener("click",event=>{
                const selected = projectPlanCheckboxes.get(checkbox);
                if (!selected || selected.completed) return;
                event.preventDefault();
                event.stopImmediatePropagation();
                this.enqueueUiFileWrite(clickFile.path,async()=>{
                  const before = await this.fileManager.getActiveViewOrFileText(clickFile);
                  if (before.replace(/\r\n/g,"\n") !== selected.text.replace(/\r\n/g,"\n"))
                    throw new Error("계획이 변경되었습니다. 문서를 다시 열고 체크해 주세요.");
                  const after = this.utils.completeProjectPlan(before,(_,line)=>line===selected.line);
                  await this.fileManager.saveIfChanged(clickFile,before,after,{normalize:false});
                });
              },{capture:true});
              projectPlanCheckboxes.set(checkbox,{text:display.text,line:projectRow.line,completed:task.completed});
            } else if (checkbox && projectPlanCheckboxes.has(checkbox)) {
              projectPlanCheckboxes.set(checkbox,null);
            }

            if (projectSection && inPlan && task && !readingTaskInline(taskEl).querySelector(".myworld-copy-btn")) {
              const button = createSpan();
              button.className = "myworld-copy-btn";
              button.textContent = "↑";
              button.title = this.settings.language === "ko" ? "실행에 복사" : "Copy to Execution";
              bindReadingTaskAction(button,()=>{
                const normalize = text=>this.normalizeTaskTextForMatch(text);
                const renderedText = normalize(readingTaskText(taskEl));
                const source = readingTaskSource(element,context,taskEl,renderedText,normalize);
                this.enqueueUiFileWrite(clickFile.path,async()=>{
                  const before = await this.fileManager.getActiveViewOrFileText(clickFile);
                  if (!source || (!source.id && before.replace(/\r\n/g,"\n") !== projectSection.text.replace(/\r\n/g,"\n")))
                    throw new Error("클릭한 계획 항목을 확인할 수 없습니다. 문서를 다시 열어 주세요.");
                  const lines = before.split(/\r?\n/);
                  const range = readingTaskSectionRange(lines,source);
                  const line = resolveReadingTaskLine(lines,range,source,renderedText,normalize);
                  await this.saveProjectExecutionCopy(clickFile,before,line);
                });
              });
              readingTaskInline(taskEl).appendChild(button);
            }
          }
          const dataTask = (_a = taskEl.getAttribute("data-task")) != null ? _a : "";
          const isCompleted = isTaskItem && /^[xX]$/.test(dataTask);
          if (isCompleted) {
            const plain = readingTaskText(taskEl);
            const metadata=readTaskMetadata(plain);
            const dateOrdinal=metadata.date ? [...plain.matchAll(/📅\s*\d{4}-\d{2}-\d{2}/g)].length-1 : -1;
            const starOrdinal=metadata.isImportant ? [...plain.matchAll(/⭐|\[중요\]/g)].length-1 : -1;
            let dateIndex=0,starIndex=0;
            const doc2 = element.ownerDocument;
            const walker = doc2.createTreeWalker(taskEl, NodeFilter.SHOW_TEXT, {
              acceptNode: (node) => {
                let p = node.parentElement;
                while (p && p !== taskEl) {
                  if (p.classList.contains("task-list-item") || p.tagName === "LI") {
                    if (p !== taskEl)
                      return NodeFilter.FILTER_REJECT;
                  }
                  p = p.parentElement;
                }
                return NodeFilter.FILTER_ACCEPT;
              }
            });
            const nodesToProcess = [];
            let tn;
            while (tn = walker.nextNode()) {
              if (/⭐|\[중요\]|📅\s*\d{4}-\d{2}-\d{2}|📅/.test(tn.textContent || "")) {
                nodesToProcess.push(tn);
              }
            }
            for (const node of nodesToProcess) {
              const txt = node.textContent || "";
              const regex = /(?:((?:⭐|\[중요\]))|(📅\s*\d{4}-\d{2}-\d{2}))/g;
              if (regex.test(txt) && node.parentNode) {
                const frag = createFragment();
                let lastIdx = 0;
                regex.lastIndex = 0;
                let m;
                while ((m = regex.exec(txt)) !== null) {
                  if (m[1] ? starIndex++!==starOrdinal : dateIndex++!==dateOrdinal) continue;
                  if (m.index > lastIdx) {
                    frag.appendChild(doc2.createTextNode(txt.slice(lastIdx, m.index)));
                  }
                  const hiddenSpan = createSpan({ cls: "myworld-hidden-completed-item" });
                  hiddenSpan.textContent = m[0];
                  frag.appendChild(hiddenSpan);
                  lastIdx = m.index + m[0].length;
                }
                if (lastIdx < txt.length) {
                  frag.appendChild(doc2.createTextNode(txt.slice(lastIdx)));
                }
                node.parentNode.replaceChild(frag, node);
              }
            }
            return;
          }
          const cloned = taskEl.cloneNode(true);
          cloned.querySelectorAll("ul, ol, .myworld-today-btn, .myworld-copy-btn").forEach((e) => e.remove());
          const rawText = ((_b = cloned.textContent) == null ? void 0 : _b.trim()) || "";
          const rawHtml = cloned.innerHTML;
          const metadata = readTaskMetadata(rawText);
          const hasDateText = isTaskItem ? !!metadata.date : /\d{4}-\d{2}-\d{2}/.test(rawText) || /\d{4}-\d{2}-\d{2}/.test(rawHtml);
          const hasDateAttr = isTaskItem ? Array.from(taskEl.attributes).some((attr) => attr.name.startsWith("data-task-") && /\d{4}-\d{2}-\d{2}/.test(attr.value)) : false;
          const hasButton = [...taskEl.querySelectorAll(".myworld-today-btn")].some(button=>button.closest("li")===taskEl);
          const doc = element.ownerDocument;
          const isImportantTask = metadata.isImportant;
          if (isImportantTask) {
            taskEl.classList.add("myworld-task-important");
            const starWalker = doc.createTreeWalker(taskEl, NodeFilter.SHOW_TEXT, {
              acceptNode: (node) => {
                let p = node.parentElement;
                while (p && p !== taskEl) {
                  if (p.classList.contains("task-list-item") || p.tagName === "LI") {
                    if (p !== taskEl)
                      return NodeFilter.FILTER_REJECT;
                  }
                  p = p.parentElement;
                }
                return NodeFilter.FILTER_ACCEPT;
              }
            });
            const starNodes = [];
            let sn;
            while (sn = starWalker.nextNode()) {
              if (/⭐|\[중요\]/.test(sn.textContent || "")) {
                starNodes.push(sn);
              }
            }
            for (const node of starNodes.slice(-1)) {
              const txt = node.textContent || "";
              const m = [...txt.matchAll(/⭐|\[중요\]/g)].at(-1);
              if (m && m.index !== void 0 && node.parentNode) {
                const before = txt.slice(0, m.index);
                const after = txt.slice(m.index + m[0].length);
                const frag = createFragment();
                if (before)
                  frag.appendChild(doc.createTextNode(before));
                const hiddenSpan = createSpan({ cls: "myworld-hidden-star" });
                hiddenSpan.textContent = m[0];
                frag.appendChild(hiddenSpan);
                if (after)
                  frag.appendChild(doc.createTextNode(after));
                node.parentNode.replaceChild(frag, node);
              }
            }
          }
          if (isTaskItem && !taskEl.querySelector(".dday-virtual-badge-rm")) {
            const clonedForDate = taskEl.cloneNode(true);
            clonedForDate.querySelectorAll("ul, ol, .myworld-today-btn, .myworld-copy-btn").forEach((e) => e.remove());
            const rawTextForBadge = ((_c = clonedForDate.textContent) == null ? void 0 : _c.trim()) || "";
            let dateStr = readTaskMetadata(rawTextForBadge).date;
            if (!dateStr) {
              let parentEl = (_d = taskEl.parentElement) == null ? void 0 : _d.closest("li.task-list-item");
              while (parentEl) {
                const pCloned = parentEl.cloneNode(true);
                pCloned.querySelectorAll("ul, ol, .myworld-today-btn, .myworld-copy-btn").forEach((e) => e.remove());
                const parentDate = readTaskMetadata(pCloned.textContent || "").date;
                if (parentDate) {
                  dateStr = parentDate;
                  break;
                }
                parentEl = (_f = parentEl.parentElement) == null ? void 0 : _f.closest("li.task-list-item");
              }
            }
            const dataTask2 = (_g = taskEl.getAttribute("data-task")) != null ? _g : "";
            if (dateStr && !/^[xX]$/.test(dataTask2)) {
              const targetDate = window.moment(dateStr, "YYYY-MM-DD", true);
              const today = window.moment().startOf("day");
              if (targetDate.isValid()) {
                const diff = targetDate.diff(today, "days");
                let badge = "";
                let color = "";
                if (diff < 0) {
                  badge = "[!]";
                  color = "#8c0028";
                } else if (diff === 0) {
                  badge = "[D]";
                  color = "#e93147";
                } else if (diff === 1) {
                  badge = "[D]";
                  color = "#ffd200";
                } else if (diff === 2) {
                  badge = "[D]";
                  color = "#44cf6e";
                } else if (diff === 3) {
                  badge = "[D]";
                  color = "#086ddd";
                } else {
                  badge = "[D]";
                  color = "#969696";
                }
                const badgeCls = "dday-virtual-badge dday-virtual-badge-rm" + (isImportantTask ? " is-important" : "");
                const badgeSpan = createSpan({ cls: badgeCls });
                badgeSpan.textContent = badge;
                badgeSpan.style.color = color;
                const checkbox = taskEl.querySelector("input[type='checkbox']");
                if (checkbox && checkbox.nextSibling && checkbox.parentNode) {
                  checkbox.parentNode.insertBefore(badgeSpan, checkbox.nextSibling);
                } else if (checkbox && checkbox.parentNode) {
                  checkbox.parentNode.appendChild(badgeSpan);
                } else {
                  taskEl.appendChild(badgeSpan);
                }
              }
            }
          }
          if (!isGoalBlock && hasDateText && !taskEl.querySelector(".myworld-date-clickable")) {
            const walker = doc.createTreeWalker(taskEl, NodeFilter.SHOW_TEXT, {
              acceptNode: (node) => {
                let p = node.parentElement;
                while (p && p !== taskEl) {
                  if (p.classList.contains("task-list-item") || p.tagName === "LI") {
                    if (p !== taskEl)
                      return NodeFilter.FILTER_REJECT;
                  }
                  p = p.parentElement;
                }
                return NodeFilter.FILTER_ACCEPT;
              }
            });
            const nodesToProcess = [];
            let n;
            while (n = walker.nextNode()) {
              if (/📅\s*\d{4}-\d{2}-\d{2}/.test(n.textContent || "")) {
                nodesToProcess.push(n);
              }
            }
            let globalDateIndex = 0;
            const realDateIndex = isTaskItem ? [...rawText.matchAll(/📅\s*\d{4}-\d{2}-\d{2}/g)].length-1 : -1;
            const processTextNode = (textNode, offset=0) => {
              const text = textNode.textContent || "";
              const match = text.slice(offset).match(/(\uD83D\uDCC5\s*)(\d{4}-\d{2}-\d{2})/);
              if (!match || match.index === void 0)
                return;
              const currentTargetIndex = globalDateIndex++;
              const at = offset + match.index;
              if (isTaskItem && currentTargetIndex !== realDateIndex) {
                processTextNode(textNode,at+match[0].length);
                return;
              }
              const dateStr = match[2];
              const before = text.slice(0, at);
              const after = text.slice(at + match[0].length);
              const frag = createFragment();
              if (before)
                frag.appendChild(doc.createTextNode(before));
              const dateSpan = createSpan();
              dateSpan.className = "myworld-date-clickable";
              dateSpan.dataset.myworldDateIndex=String(currentTargetIndex);
              dateSpan.textContent = "\u{1F4C5} " + dateStr;
              const todayStr = todoLocalDay();
              if (dateStr < todayStr)
                dateSpan.classList.add("myworld-overdue");
              dateSpan.dataset.myworldSourcePath=context.sourcePath;
              const planBlockId=projectRow && readTaskMetadata(projectRow.raw).planBlockId;
              if(planBlockId)dateSpan.dataset.taskPlanId=planBlockId.slice(1);
              bindReadingTaskAction(dateSpan,()=>{
                const normalize=text=>this.normalizeTaskTextForMatch(text);
                const source=readingTaskSource(element,context,taskEl,normalize(readingTaskText(taskEl)),normalize);
                if(source) {
                  dateSpan.dataset.taskLine=String(source.line);
                  if(source.id) dateSpan.dataset.taskId=source.id.slice(1);
                }
                const section = isProject ? source || readingTaskSectionSource(context.getSectionInfo?.(element)) : null;
                if (isProject && !section) {
                  new import_obsidian17.Notice("클릭한 날짜의 구역을 확인할 수 없습니다. 문서를 다시 열어 주세요.");
                  return;
                }
                this.openCalendarPopupForElement(dateSpan,dateStr,taskEl,clickFile,section);
              });
              frag.appendChild(dateSpan);
              const afterNode = doc.createTextNode(after);
              frag.appendChild(afterNode);
              if (textNode.parentNode) {
                textNode.parentNode.replaceChild(frag, textNode);
              }
              processTextNode(afterNode);
            };
            nodesToProcess.forEach(processTextNode);
          }
          if (!isGoalBlock && isTaskItem && !hasDateText && !hasDateAttr && !hasButton) {
            let shouldShow = false;
            let foundHeader = "";
            if (isSchedule || isProject) {
              const cache = this.app.metadataCache.getCache(context.sourcePath);
              const sectionInfo = context.getSectionInfo(element);
              const lineNum = sectionInfo ? sectionInfo.lineStart : -1;
              if (lineNum !== -1 && cache && cache.headings) {
                let nearestHeading = null;
                for (const h of cache.headings) {
                  if (h.position.start.line <= lineNum) {
                    if (h.level === 1) {
                      nearestHeading = h;
                    }
                  } else {
                    break;
                  }
                }
                if (nearestHeading)
                  foundHeader = nearestHeading.heading.trim().toLowerCase();
              } else if (sectionInfo) {
                const sourceLines = sectionInfo.text.split("\n");
                for (let i = sectionInfo.lineStart; i >= 0; i--) {
                  const heading = markdownHeading(sourceLines[i] || "");
                  if (heading?.level === 1) {
                    foundHeader = heading.title.toLowerCase();
                    break;
                  }
                }
              }
            }
            if (isSchedule) {
              if (foundHeader === "todo" || foundHeader === "project")
                shouldShow = true;
            } else if (isProject) {
              shouldShow = true;
            }
            if (shouldShow) {
              const btn = createSpan();
              btn.className = "myworld-today-btn";
              btn.textContent = "\u{1F4C5}";
              btn.title = t("cal_tooltip", this.settings.language);
              bindReadingTaskAction(btn, () => {
                const normalize = text => this.normalizeTaskTextForMatch(text);
                const renderedText = normalize(readingTaskText(taskEl));
                const source = readingTaskSource(element,context,taskEl,renderedText,normalize);
                const todoSource = taskEl.myworldTodoSource;
                const today = todoLocalDay();
                this.enqueueUiFileWrite(clickFile.path, async () => {
                  const before = await this.fileManager.getActiveViewOrFileText(clickFile);
                  const lines = before.split(/\r?\n/);
                  const line = todoSource
                    ? resolvePresentedTodoLine(before, lines, todoSource)
                    : resolveReadingTaskLine(lines, readingTaskSectionRange(lines, isProject ? source : null), source, renderedText, normalize);
                  if (line < 0) throw new Error("할 일을 찾을 수 없습니다. 문서를 다시 열어 주세요.");
                  if (readTaskMetadata(lines[line]).date) throw new Error("할 일 날짜가 변경되었습니다. 문서를 다시 열어 주세요.");
                  lines[line] = this.updateTaskLineDate(lines[line], today);
                  await this.fileManager.saveIfChanged(clickFile, before, lines.join(before.includes("\r\n") ? "\r\n" : "\n"));
                  btn.remove();
                });
              });
              readingTaskInline(taskEl).appendChild(btn);
            }
          }
        } catch (e) {
          console.warn("MyWorld \uD50C\uB7EC\uADF8\uC778: \uD2B9\uC815 Task \uB80C\uB354\uB9C1 \uC2E4\uD328 (\uC2A4\uD0B5\uD568)", e, taskEl);
        }
      });
    });
    this.addSettingTab(new MyWorldTaskManagerSettingTab(this.app, this));
    this.registerEvent(this.app.vault.on("modify",file=>{
      void this.handleVaultModify(file).catch(error=>console.error("Task modify handling failed",error));
    }));
    this.addCommand({
      id: "refresh-schedule-renderer",
      name: "스케줄 렌더링 양식 갱신 (원본 백업)",
      callback: async()=>{
        try {
          const status=await this.templateHelper.syncScRender({replaceExisting:true});
          new import_obsidian17.Notice(status==="unchanged" ? "이미 최신 양식입니다." : status==="preserved" ? "다른 작업에서 생성한 스크립트를 보존했습니다. 다시 실행해 주세요." : "스케줄 렌더링 양식을 갱신했습니다.");
        } catch(error) {new import_obsidian17.Notice("양식을 갱신하지 못했습니다: "+(error.message || error));}
      }
    });
    this.addCommand({
      id: "task-manage",
      name: this.settings.language === "ko" ? "\uD504\uB85C\uC81D\uD2B8 \uC2DD\uBCC4\uC790 \uB3D9\uAE30\uD654" : "Sync Project Identifiers",
      callback: async () => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && this.utils.isProjectFile(activeFile)) {
          try {
            await this.synchronizer.syncProjectNoteIdentifiers(activeFile);
            new import_obsidian17.Notice(t("notice_sync_project_complete", this.settings.language));
          } catch(error) {
            new import_obsidian17.Notice("프로젝트 동기화에 실패했습니다: "+(error.message || error));
          }
        } else {
          new import_obsidian17.Notice(this.settings.language === "ko" ? "\uD0DC\uC2A4\uD06C \uACC4\uD68D\uC11C \uB178\uD2B8(00.Tasks)\uAC00 \uC544\uB2D9\uB2C8\uB2E4." : "Not a task plan note.");
        }
      }
    });
    this.addCommand({
      id: "daily-task-reset",
      name: t("cmd_daily_reset", this.settings.language),
      callback: async () => {
        const scheduleFile = this.app.vault.getAbstractFileByPath(this.settings.mainSchedulePath);
        if (scheduleFile && scheduleFile instanceof import_obsidian17.TFile) {
          await this.resetManager.runDailyReset(scheduleFile);
        } else {
          new import_obsidian17.Notice(t("notice_no_schedule_path", this.settings.language, { path: this.settings.mainSchedulePath }));
        }
      }
    });
    this.addCommand({
      id: "monthly-stats-archive",
      name: t("cmd_monthly_stats", this.settings.language),
      callback: async () => {
        const scheduleFile = this.app.vault.getAbstractFileByPath(this.settings.mainSchedulePath);
        if (scheduleFile && scheduleFile instanceof import_obsidian17.TFile) {
          await this.resetManager.runManualArchive(scheduleFile);
        } else {
          new import_obsidian17.Notice(t("notice_no_schedule_path", this.settings.language, { path: this.settings.mainSchedulePath }));
        }
      }
    });
    this.addCommand({
      id: "quick-capture",
      name: t("cmd_quick_capture", this.settings.language),
      callback: () => {
        void this.openTodoManagerModal();
      }
    });
    this.addCommand({
      id: "edit-project-overview",
      name: t("cmd_edit_project_overview", this.settings.language),
      callback: () => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && this.utils.isProjectFile(activeFile)) {
          this.openProjectOverviewModal(activeFile);
        } else {
          new import_obsidian17.Notice(this.settings.language === "ko" ? "\uD0DC\uC2A4\uD06C \uACC4\uD68D\uC11C \uB178\uD2B8(00.Tasks)\uAC00 \uC544\uB2D9\uB2C8\uB2E4." : "Not a task plan note.");
        }
      }
    });
    this.addCommand({
      id: "edit-project-plan",
      name: t("cmd_edit_project_plan", this.settings.language),
      callback: () => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && this.utils.isProjectFile(activeFile)) {
          this.openProjectPlanModal(activeFile);
        } else {
          new import_obsidian17.Notice(this.settings.language === "ko" ? "\uD0DC\uC2A4\uD06C \uACC4\uD68D\uC11C \uB178\uD2B8(00.Tasks)\uAC00 \uC544\uB2D9\uB2C8\uB2E4." : "Not a task plan note.");
        }
      }
    });
    this.addCommand({
      id: "refresh-active-view",
      name: this.settings.language === "ko" ? "\uC2A4\uB9C8\uD2B8 \uCF54\uB4DC & \uBB38\uC11C \uC790\uB3D9 \uC815\uB3C8 (\uD3EC\uB9F7\uD130)" : "Smart Code & Document Formatter",
      editorCallback: (editor, view) => {
        DocFormatter.execute(editor, view);
      }
    });
    this.addCommand({
      id: "create-today-schedule",
      name: t("cmd_create_schedule", this.settings.language),
      callback: async () => {
        const file = await this.createTodayScheduleFile();
        if (file) {
          const leaf = this.app.workspace.getLeaf(false);
          await leaf.openFile(file);
        }
      }
    });
    this.addCommand({
      id: "myworld-setup-para",
      name: t("cmd_setup_para", this.settings.language),
      callback: async () => {
        try {
          await this.templateHelper.setupParaStructure();
          new import_obsidian17.Notice(t("notice_para_created2", this.settings.language));
        } catch (err) {
          console.error(err instanceof Error ? err.message : String(err));
          new import_obsidian17.Notice(t("notice_para_error2", this.settings.language));
        }
      }
    });
    this.addCommand({
      id: "myworld-setup-zettelkasten",
      name: t("cmd_setup_zettel", this.settings.language),
      callback: async () => {
        try {
          await this.templateHelper.setupZettelkastenStructure();
          new import_obsidian17.Notice(t("notice_zettel_created2", this.settings.language));
        } catch (err) {
          console.error(err instanceof Error ? err.message : String(err));
          new import_obsidian17.Notice(t("notice_zettel_error2", this.settings.language));
        }
      }
    });
    this.addCommand({
      id: "myworld-monthly-reset-archive",
      name: t("cmd_monthly_reset_archive", this.settings.language),
      callback: async () => {
        const schedulePath = (this.settings.mainSchedulePath || "1. Project/01.\uC2A4\uCF00\uC904.md").replace(/\\/g, "/");
        const scheduleFile = this.app.vault.getAbstractFileByPath(schedulePath);
        if (!(scheduleFile instanceof import_obsidian17.TFile)) {
          new import_obsidian17.Notice("\u274C \uC2A4\uCF00\uC904 \uD30C\uC77C\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
          return;
        }
        const now = this.utils.getAdjustedNow();
        const sourceContent=await this.fileManager.getActiveViewOrFileText(scheduleFile);
        const sourceMonth=sourceContent.match(/<!--mw-checklist-month:(\d{4}-\d{2})-->/)?.[1] || this.settings.lastActiveMonth || now.format("YYYY-MM");
        const prevMonthMoment = window.moment(sourceMonth,"YYYY-MM");
        const prevMonthLabel = this.settings.language === "ko" ? prevMonthMoment.format("YYYY\uB144 M\uC6D4") : prevMonthMoment.format("MMMM YYYY");
        const currentMonthLabel = this.settings.language === "ko" ? now.format("YYYY\uB144 M\uC6D4") : now.format("MMMM YYYY");
        new MonthlyTransitionModal(
          this.app,
          this.settings.language,
          prevMonthLabel,
          currentMonthLabel,
          async () => {
            await this.resetManager.runMonthlyResetAndArchive(scheduleFile, async () => {
              await this.saveSettings();
            });
          },
          () => {
          }
        ).open();
      }
    });
  }
  /**
   * 월 전환(Month Transition) 자동 감지
   * - 앱 시작 시 1회 초경량 O(1) 비교 수행
   * - 마지막 활성 월(lastActiveMonth)과 현재 월이 다르면 사용자 확인 모달 팝업
   */
  async checkMonthlyTransition() {
    try {
      if(this.resetManager.dailyResetInProgress || await this.resetManager.getRecovery().pending())return;
      const schedulePath = (this.settings.mainSchedulePath || "1. Project/01.\uC2A4\uCF00\uC904.md").replace(/\\/g, "/");
      const scheduleFile = this.app.vault.getAbstractFileByPath(schedulePath);
      if (!(scheduleFile instanceof import_obsidian17.TFile))
        return;
      const now = this.utils.getAdjustedNow();
      const currentMonthStr = now.format("YYYY-MM");
      const scheduleContent=await this.fileManager.getActiveViewOrFileText(scheduleFile);
      const lastMonth = scheduleContent.match(/<!--mw-checklist-month:(\d{4}-\d{2})-->/)?.[1] || this.settings.lastActiveMonth || "";
      if (!lastMonth) {
        this.settings.lastActiveMonth = currentMonthStr;
        await this.saveSettings();
        return;
      }
      if (lastMonth !== currentMonthStr) {
        const prevMonthMoment = window.moment(lastMonth,"YYYY-MM");
        const prevMonthLabel = this.settings.language === "ko" ? prevMonthMoment.format("YYYY\uB144 M\uC6D4") : prevMonthMoment.format("MMMM YYYY");
        const currentMonthLabel = this.settings.language === "ko" ? now.format("YYYY\uB144 M\uC6D4") : now.format("MMMM YYYY");
        new MonthlyTransitionModal(
          this.app,
          this.settings.language,
          prevMonthLabel,
          currentMonthLabel,
          async () => {
            await this.resetManager.runMonthlyResetAndArchive(scheduleFile, async () => {
              await this.saveSettings();
            });
          },
          () => {
          }
        ).open();
      }
    } catch (e) {
      console.error("[MyWorldTaskManager] Error checking monthly transition:", e);
    }
  }
  onunload() {
    for(const session of [...taskCalendarSessions.values()]) session.close();
    this.fileManager?.dispose();
  }
  /**
   * 프로젝트 파일 경로 또는 위키링크 문자열로부터 대상 TFile을 안전하게 확인합니다.
   */
  resolveProjectFile(pathOrLink, sourcePath = "") {
    var _a;
    if (!pathOrLink)
      return null;
    const normalized = pathOrLink.replace(/\\/g, "/").trim();
    let file = this.app.vault.getAbstractFileByPath(normalized);
    if (file instanceof import_obsidian17.TFile)
      return file;
    if (!normalized.endsWith(".md")) {
      file = this.app.vault.getAbstractFileByPath(`${normalized}.md`);
      if (file instanceof import_obsidian17.TFile)
        return file;
    }
    const resolved = this.app.metadataCache.getFirstLinkpathDest(normalized, sourcePath);
    if (resolved instanceof import_obsidian17.TFile)
      return resolved;
    const baseName = (_a = normalized.split("/").pop()) == null ? void 0 : _a.replace(/\.md$/, "");
    if (baseName) {
      const projectFiles = this.utils.getProjectFiles();
      const found = projectFiles.find((f) => f.basename === baseName || f.name === baseName || f.path === normalized);
      if (found)
        return found;
    }
    return null;
  }
  /**
   * DOM 텍스트와 마크다운 파일 원본 줄을 비교하기 위한 태스크 텍스트 정규화
   */
  normalizeTaskTextForMatch(text) {
    const withoutMarker = text.replace(REGEX.STATUS_MATCH, "").replace(/^[ \t]*[-*+][ \t]+/, "");
    const body = readTaskMetadata(withoutMarker).content;
    return body.replace(/<br\b[^>]*>/gi, " ").replace(/<[^>]+>/g, "").replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[`*_~=]+/g, "").replace(/\s+/g, " ").trim();
  }
  /**
   * 특정 태스크 라인의 날짜(📅 YYYY-MM-DD) 및 중요 식별자(⭐)를 교체/추가/삭제합니다. 블록 ID(^blockid)를 보존합니다.
   */
  updateTaskLineDate(line, newDate, isImportant, dateIndex = 0, expectedDate) {
    const period=projectPeriodField(line);
    if (period) {
      const updated=replaceTaskDateToken(line,newDate,dateIndex,expectedDate);
      const {startDate,endDate}=projectPeriodField(updated);
      if (startDate!==period.startDate || endDate!==period.endDate) assertProjectPeriodOrder(startDate,endDate);
      return updated;
    }
    const blockIdMatch = line.match(/\s+(\^[a-zA-Z0-9-]+)$/);
    const blockId = blockIdMatch ? blockIdMatch[1] : "";
    let lineWithoutBlock = blockIdMatch ? line.slice(0, blockIdMatch.index) : line;
    if (REGEX.MATCH_TASK.test(line)) {
      let updated = replaceTaskDateToken(lineWithoutBlock,newDate,dateIndex,expectedDate);
      const {importantToken,dateToken,planToken} = taskMetadataSuffix(updated);
      if (isImportant === true && !importantToken) {
        const at = dateToken?.index ?? planToken?.index ?? updated.trimEnd().length;
        updated = updated.slice(0,at) + " ⭐" + updated.slice(at);
      } else if (isImportant === false && importantToken) {
        updated = updated.slice(0,importantToken.index) + updated.slice(importantToken.index+importantToken[0].length);
      }
      return blockId ? `${updated.trimEnd()} ${blockId}` : updated;
    }
    if (isImportant === true) {
      if (!/⭐|\[중요\]/.test(lineWithoutBlock)) {
        if (/📅/.test(lineWithoutBlock)) {
          lineWithoutBlock = lineWithoutBlock.replace(/\s*📅/, " \u2B50 \u{1F4C5}");
        } else {
          lineWithoutBlock = `${lineWithoutBlock.trimEnd()} \u2B50`;
        }
      }
    } else if (isImportant === false) {
      lineWithoutBlock = lineWithoutBlock.replace(/\s*(⭐|\[중요\])/g, "");
    }
    const updatedWithoutBlock=replaceTaskDateToken(lineWithoutBlock,newDate,dateIndex,expectedDate);
    return blockId ? `${updatedWithoutBlock.trimEnd()} ${blockId}` : updatedWithoutBlock;
  }
  openCalendarPopupForElement(dateSpan, initialDate, taskEl, fallbackFile, sourceSection) {
    const projectPath=dateSpan.getAttribute("data-project-path") || taskEl.closest("[data-project-path]")?.getAttribute("data-project-path");
    const sourcePath=dateSpan.dataset.myworldSourcePath;
    const targetFile=projectPath ? this.resolveProjectFile(projectPath) : fallbackFile || (sourcePath && this.app.vault.getAbstractFileByPath(sourcePath));
    if(!(targetFile instanceof import_obsidian17.TFile)){new import_obsidian17.Notice("날짜를 수정할 파일을 확인할 수 없습니다.");return;}
    const dates=[...taskEl.querySelectorAll(".myworld-date-clickable")].filter(span=>span.closest("li")===taskEl);
    const dateIndex=dateSpan.dataset.myworldDateIndex!==undefined ? Number(dateSpan.dataset.myworldDateIndex) : dates.indexOf(dateSpan);
    if(dateIndex<0)return;
    const raw=readingTaskText(taskEl);
    const sourcePlanId=sourceSection?.raw && readTaskMetadata(sourceSection.raw).planBlockId;
    const locator={
      planId:dateSpan.dataset.taskPlanId || sourcePlanId?.slice(1),
      id:dateSpan.dataset.taskId || raw.match(/\^([a-zA-Z0-9-]+)\s*$/)?.[1],
      line:Number(dateSpan.dataset.taskLine ?? taskEl.dataset.line),
      text:this.normalizeTaskTextForMatch(raw),dateIndex,date:initialDate,mtime:targetFile.stat?.mtime
    };
    const todoSource=projectPath ? null : taskEl.myworldTodoSource;
    const allowImportant=!projectPeriodField(raw);
    const important=allowImportant && (readTaskMetadata(raw).isImportant || taskEl.classList.contains("myworld-task-important"));
    const rect=dateSpan.getBoundingClientRect();
    let lastWrite,currentImportant=important;
    buildCalendarPopup(initialDate,rect.left,rect.bottom+5,(newDate,isImportant)=>{
      this.enqueueUiFileWrite(targetFile.path,async()=>{
        const before=await this.fileManager.getActiveViewOrFileText(targetFile),lines=before.split(/\r?\n/);
        let range;
        if (projectPath) {
          const execution = this.utils.getSectionRange(before, "# 실행");
          if (!execution) throw new Error("실행 구역을 찾을 수 없습니다. 프로젝트를 다시 열어 주세요.");
          range = {first: before.slice(0,execution.start).split("\n").length, end: before.slice(0,execution.end).split("\n").length};
        } else if (sourceSection) range = readingTaskSectionRange(lines, sourceSection);
        const index=lastWrite?.text===before ? lastWrite.index
          : todoSource ? resolvePresentedTodoLine(before,lines,todoSource)
          : resolveTaskDateLine(lines,locator,line=>this.normalizeTaskTextForMatch(line),targetFile.stat?.mtime,range);
        if(index<0)throw new Error("클릭한 항목이 변경되었습니다. 달력을 다시 열어 주세요.");
        const importanceChange=allowImportant && isImportant!==currentImportant ? isImportant : undefined;
        lines[index]=this.updateTaskLineDate(lines[index],newDate,importanceChange,dateIndex,locator.date);
        const updated=lines.join(before.includes("\r\n") ? "\r\n" : "\n");
        await this.fileManager.saveIfChanged(targetFile,before,updated,{normalize:false});
        lastWrite={text:updated,index};
        locator.date=newDate;
        currentImportant=isImportant;
      });
    },dateSpan.ownerDocument || activeDocument,this.settings.language,important,false,allowImportant);
  }
  // 2. 공용 오늘의 스케줄 노트 생성 메서드
  async createTodayScheduleFile() {
    try {
      const schedulePath = this.settings.mainSchedulePath;
      const parts = schedulePath.split("/");
      parts.pop();
      const folderPath = parts.join("/");
      await this.utils.ensureFolder(folderPath);
      const existingFile = this.app.vault.getAbstractFileByPath(schedulePath);
      if (existingFile && existingFile instanceof import_obsidian17.TFile) {
        new import_obsidian17.Notice(t("notice_schedule_exists", this.settings.language));
        return existingFile;
      }
      let templateText = this.settings.customTemplates.dailySchedule;
      if (!templateText) {
        const defaultPath = this.settings.language === "en" ? `${this.settings.templatesDirectory}/01.Daily Schedule Template.md` : `${this.settings.templatesDirectory}/01.\uB370\uC77C\uB9AC \uC2A4\uCF00\uC904 \uD15C\uD50C\uB9BF.md`;
        const defaultFile = this.app.vault.getAbstractFileByPath(defaultPath);
        if (defaultFile && defaultFile instanceof import_obsidian17.TFile) {
          templateText = await this.app.vault.read(defaultFile);
        } else {
          let checklistTable = "";
          for (let i = 1; i <= 31; i++) {
            checklistTable += `|  ${i.toString().padEnd(2, " ")}  |  -   |   -   |  -  |  -  |  -  |  -  |  -  |
`;
          }
          if (this.settings.language === "en") {
            templateText = `---
Created: "2000-01-01T00:00"
Modified: "2000-01-01T00:00"
---

# Routine
>Step : Follow the plan. Sleep at 1:30.

> [!routine]
> Affirmation : Well begun is half done.
> ## ==Step==
> - [ ] Write
> - [ ] Execute
> ## ==Block==
> - [ ] 1
> - [ ] 2
> - [ ] 3
> - [ ] 4
> - [ ] 5
> - [ ] 6
> ## ==Mental==
> - [ ] Read affirmation
> - [ ] 10 min meditation
> ## ==Diet==
> - [ ] Breakfast
> - [ ] Lunch
> - [ ] Dinner
> ## ==Exercise==
> - [ ] Squat 60, Pushup 20
> ## ==Sleep==
> - [ ] Quiet time from 11
> ## ==Detox==
> - [ ] 1 time
> - [ ] 3 times
> - [ ] 5 times+
---
# Todo
#### Todo
- [ ] Task due today \u{1F4C5} {{date}}
# Project
\`\`\`dataviewjs
dv.view("\${this.settings.scriptsDirectory || '3. Resource/01.Tools/Obsidian tools/Scripts'}/scRender");
\`\`\`

# Checklist

| Date  | Step | Block | Mental  | Diet  | Exercise  | Sleep  | Detox |
| :-: | :--: | :---: | :-: | :-: | :-: | :-: | :-: |
${checklistTable}
# Stats
> \u{1F4C8} Routine aggregation and archive statistics are rendered per 10-day intervals.
`;
          } else {
            templateText = `---
\uC791\uC131\uC77C: "2000-01-01T00:00"
\uC218\uC815\uC77C: "2000-01-01T00:00"
---

# \uB8E8\uD2F4
Step : \uACC4\uD68D \uB530\uB77C \uC6C0\uC9C1\uC774\uAE30. 1:30 \uCDE8\uCE68\uD558\uAE30.

> [!routine]
> \uD655\uC5B8 : \uC2DC\uC791\uC774 \uBC18 \uC774\uB2E4.
> ## <span aria-label="\uD575\uC2EC 1\uC21C\uC704 \uD589\uB3D9 \uC644\uB8CC">==Step==</span>
> - [ ] \uC791\uC131
> - [ ] \uC2E4\uD589
> ## <span aria-label="1\uC2DC\uAC04 \uC9D1\uC911 \uBE14\uB85D">==Block==</span>
> - [ ] 1
> - [ ] 2
> - [ ] 3
> - [ ] 4
> - [ ] 5
> - [ ] 6
> ## <span aria-label="5\uBD84 \uD655\uC5B8 \uBC0F \uBA85\uC0C1">==\uBA58\uD0C8==</span>
> - [ ] \uD655\uC5B8 \uC77D\uAE30
> - [ ] 10\uBD84 \uBA85\uC0C1
> ## <span aria-label="\uAC74\uAC15\uD55C 3\uB07C \uC2DD\uB2E8">==\uC2DD\uB2E8==</span>
> - [ ] \uC544\uCE68
> - [ ] \uC810\uC2EC
> - [ ] \uC800\uB141
> ## <span aria-label="\uC2A4\uD2B8\uB808\uCE6D + \uC720\uC0B0\uC18C">==\uC6B4\uB3D9==</span>
> - [ ] \uC2A4\uCFFC\uD2B8 60, \uD314\uAD7D 20
> ## <span aria-label="12\uC2DC \uC774\uC804 \uCDE8\uCE68 \uC900\uBE44">==\uCDE8\uCE68==</span>
> - [ ] 11\uC2DC\uBD80\uD130 \uC815\uC801 \uD65C\uB3D9
> ## <span aria-label="25\uBD84 \uD0C0\uC774\uBA38 \uC9D1\uC911">==\uB514\uD1A1\uC2A4==</span>
> - [ ] 1\uD68C
> - [ ] 3\uD68C
> - [ ] 5\uD68C+
---
# Todo
#### \uD560 \uC77C
- [ ] \uC624\uB298 \uB9C8\uAC10\uC778 \uC791\uC5C5 \u{1F4C5} {{date}}
# Project
\`\`\`dataviewjs
dv.view("\${this.settings.scriptsDirectory || '3. Resource/01.Tools/Obsidian tools/Scripts'}/scRender");
\`\`\`

# \uCCB4\uD06C\uB9AC\uC2A4\uD2B8

| \uB0A0\uC9DC  | Step | Block | \uBA58\uD0C8  | \uC2DD\uB2E8  | \uC6B4\uB3D9  | \uCDE8\uCE68  | \uB514\uD1A1\uC2A4 |
| :-: | :--: | :---: | :-: | :-: | :-: | :-: | :-: |
${checklistTable}
# \uD1B5\uACC4
> \u{1F4C8} \uB8E8\uD2F4 \uC9D1\uACC4 \uBC0F \uC544\uCE74\uC774\uBE0C \uD1B5\uACC4\uAC00 10\uC77C \uAD6C\uAC04\uBCC4\uB85C \uB80C\uB354\uB9C1\uB429\uB2C8\uB2E4.
`;
          }
        }
      }
      const now = this.dateManager.getAdjustedNow();
      const replacements = {
        date: now.format("YYYY-MM-DD"),
        time: now.format("HH:mm"),
        currentDay: now.date().toString(),
        defaultStep: "\uACC4\uD68D \uB530\uB77C \uC6C0\uC9C1\uC774\uAE30. 1:30 \uCDE8\uCE68\uD558\uAE30.",
        defaultAffirmation: "\uC2DC\uC791\uC774 \uBC18 \uC774\uB2E4."
      };
      let content = this.templateHelper.replacePlaceholder(templateText, replacements);
      const scriptsFolder = this.settings.scriptsDirectory || "3. Resource/01.Tools/Obsidian tools/Scripts";
      content = content.replace(/dv\.view\(['"](?:1\.\s*Project\/01\.List\/스케줄렌더링|[^'"]*\/scRender)['"]\)/g, `dv.view("${scriptsFolder}/scRender")`);
      const newFile = await this.app.vault.create(schedulePath, content);
      await this.utils.ensureFolder(scriptsFolder);
      await this.templateHelper.syncScRender();
      new import_obsidian17.Notice(t("notice_schedule_created", this.settings.language));
      return newFile;
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      new import_obsidian17.Notice(t("notice_schedule_error", this.settings.language));
      return null;
    }
  }
  // 3. Todo 항목 UI 관리 모달 호출 메서드
  async openTodoManagerModal(file) {
    const scheduleFile = file || this.app.vault.getAbstractFileByPath(this.settings.mainSchedulePath);
    if (!scheduleFile || !(scheduleFile instanceof import_obsidian17.TFile)) {
      new import_obsidian17.Notice(t("notice_no_schedule_path", this.settings.language, { path: this.settings.mainSchedulePath }));
      return;
    }
    const original = await this.fileManager.getActiveViewOrFileText(scheduleFile);
    const modal=new TodoManagerModal(this.app, this.settings.language, scheduleFile, original, async (updatedItems, closedSegments = modal.closedSegments) => {
      const latest=await this.fileManager.getActiveViewOrFileText(scheduleFile);
      assertSectionUnchanged(this.utils,original,latest,"# Todo");
      const goalLines = updatedItems.filter(item=>item.isQuarterGoal && segmentTitle(item).trim()).map(taskLine);
      const ordinaryItems = updatedItems.filter(item=>!item.isQuarterGoal);
      let newTodoBlock = (goalLines.length ? "## 구간 목표\n" + groupQuarterTaskLines(goalLines).join("\n") + "\n\n## 할 일\n" : "") + ordinaryItems.map(taskLine).join("\n");
      const todoHeader = "# Todo";
      const todoRange = this.utils.getSectionRange(latest, todoHeader, 1);
      let beforeHeader, afterHeader;
      const section = todoRange ? latest.slice(todoRange.start, todoRange.end) : "";
      const newline = (section.match(/\r?\n/) || latest.match(/\r?\n/))?.[0] || "\n";
      if (todoRange) {
        const oldBody = section.split(/\r?\n/).slice(1).join("\n");
        newTodoBlock=rebuildTodoBody(oldBody,goalLines,ordinaryItems,modal.deletedTodoSources);
        beforeHeader = latest.slice(0, todoRange.start);
        afterHeader = latest.slice(todoRange.end).replace(/^\r?\n/, "");
      } else {
        beforeHeader = latest + (latest.endsWith("\n") ? newline : newline + newline);
        afterHeader = "";
      }
      let text = (section.split(/\r?\n/,1)[0] || "# Todo") + "\n" + (newTodoBlock ? newTodoBlock + "\n" : "");
      const todayObj = this.dateManager.getTodayStart();
      text = writeClosedSegments(text,new Set([...closedSegments].filter(number => segmentStatus(updatedItems,number) === "open")));
      text = this.utils.processSectionLogic(text, "# Todo", todayObj);
      text = beforeHeader + text.replace(/\n/g, newline) + afterHeader;
      await this.fileManager.saveIfChanged(scheduleFile, latest, text);

      new import_obsidian17.Notice(t("notice_task_added", this.settings.language));
    });
    modal.selectedQuarter=currentTodoSegment() ?? modal.selectedQuarter;
    modal.open();
  }
  // 4. 공용 프로젝트 노트 # 실행 섹션 태스크 빠른 추가 모달 메서드
  // 5. 스케줄 노트 헤더 전용 액션 처리 핸들러 (루틴->일간마감, Todo->UI 관리 모달, 통계->월간아카이브)
  handleScheduleHeaderAction(file, action) {
    switch (action) {
      case "todo-manager":
        void this.openTodoManagerModal(file);
        break;
      case "daily-reset":
        void this.resetManager.runDailyReset(file);
        break;
      case "monthly-archive":
        void this.resetManager.runManualArchive(file);
        break;
      case "routine-manager":
        void this.openRoutineManagerModal();
        break;
      case "project-manager":
        this.openProjectTaskManagerModal();
        break;
    }
  }
  // 6. 프로젝트 실행 항목 ⚙️ 관리 모달 메서드
  openProjectTaskManagerModal(targetFile) {
    new ProjectTaskManagerModal(
      this.app,
      this.settings.language,
      this.utils,
      targetFile
    ).open();
  }
  // 7. 프로젝트 헤더 액션 핸들러 (# 개요 ⚙️, # 계획 ⚙️)
  handleProjectHeaderAction(file, action) {
    if (action === "overview") {
      this.openProjectOverviewModal(file);
    } else if (action === "plan") {
      this.openProjectPlanModal(file);
    }
  }
  // 8. 프로젝트 개요 관리 모달
  openProjectOverviewModal(file) {
    new ProjectOverviewModal(
      this.app,
      file,
      this.utils,
      this.settings.language,
      async (data, openedContent) => {
        const original = await this.fileManager.getActiveViewOrFileText(file);
        assertSectionUnchanged(this.utils, openedContent, original, "# 개요");
        const updated = this.utils.updateProjectOverviewSection(original, data, this.settings.language);
        await this.fileManager.saveIfChanged(file, original, updated);
      }
    ).open();
  }
  // 9. 프로젝트 계획 관리 모달
  openProjectPlanModal(file) {
    new ProjectPlanModal(
      this.app,
      file,
      this.utils,
      this.settings.language,
      async (items, copies, original, deletedSources) => {
        let updated = this.utils.updateProjectPlan(original,items,file,this.settings.language,deletedSources);
        const indexes = new Map(items.map((item,index)=>[item,index]));
        for (const item of copies) {
          const source = {...item, sourceTaskIndex:indexes.get(item)};
          updated = this.utils.copyPlanTaskToExecution(updated,source,file,this.settings.language).updatedContent;
        }
        await this.fileManager.saveIfChanged(file, original, updated,{normalize:false});
      }
    ).open();
  }
  async openRoutineManagerModal() {
    const schedulePath = this.settings.mainSchedulePath;
    const scheduleFile = this.app.vault.getAbstractFileByPath(schedulePath);
    let scheduleContent = "";
    if (scheduleFile && scheduleFile instanceof import_obsidian17.TFile) {
      scheduleContent = await this.fileManager.getActiveViewOrFileText(scheduleFile);
    }
    const currentStructure = scheduleContent ? RoutineSyncEngine.parseRoutineStructureFromMarkdown(scheduleContent, this.settings.language) : this.settings.routineStructure || RoutineSyncEngine.getDefaultRoutineStructure(this.settings.language);
    const sourceStructureSnapshot=JSON.stringify({categories:currentStructure.categories,sections:currentStructure.sections});
    new RoutineManagerModal(
      this.app,
      this.settings.language,
      currentStructure,
      async (newStructure) => {
        if(this.routineSaveInProgress)throw new Error("다른 루틴 저장이 진행 중입니다. 잠시 후 다시 시도해 주세요.");
        this.routineSaveInProgress=true;
        const hadStructure=Object.prototype.hasOwnProperty.call(this.settings,"routineStructure");
        const oldStructure=this.settings.routineStructure;
        const writes=[],attempted=[];
        let settingsAttempted=false;
        try {
          const adjustedNow=this.utils.getAdjustedNow();
          const adjustedNowDay=adjustedNow.date();
          for (const cat of newStructure.categories || []) {
            if (cat.resetCycle === "weekly" && !cat.weeklyResetOn) cat.weeklyResetOn=adjustedNow.clone().isoWeekday(7).format("YYYY-MM-DD");
          }
          const archiveSources=[];
          const renames=await RoutineSyncEngine.planRecordKeys(currentStructure,newStructure,async()=>{
            const archiveRoot=(this.settings.archiveDirectory || "").replace(/\\/g,"/").replace(/\/+$/,"");
            if(archiveRoot) for(const file of this.app.vault.getMarkdownFiles()) {
              if(file.path!==scheduleFile?.path && file.path.startsWith(archiveRoot+"/")) archiveSources.push({file,before:await this.fileManager.getActiveViewOrFileText(file)});
            }
            return [scheduleContent,...archiveSources.map(entry=>entry.before)];
          });
          if(scheduleFile && scheduleFile instanceof import_obsidian17.TFile) {
            const before=await this.fileManager.getActiveViewOrFileText(scheduleFile);
            const current=RoutineSyncEngine.parseRoutineStructureFromMarkdown(before,this.settings.language);
            if(JSON.stringify({categories:current.categories,sections:current.sections})!==sourceStructureSnapshot)throw new Error("다른 창에서 루틴 설정이 변경되었습니다. 입력은 유지되며, 최신 설정을 확인한 뒤 다시 저장해 주세요.");
            const after=RoutineSyncEngine.syncRoutineToMarkdown(before,newStructure,renames,this.settings.language,adjustedNowDay);
            if(before!==after)writes.push({file:scheduleFile,before,after});
          }
          for(const {file,before} of renames.size ? archiveSources : []) {
            let after=RoutineSyncEngine.syncChecklistTableColumns(before,newStructure,renames,Infinity);
            const table=this.utils.getChecklistTable(after);
            const statsRange=this.utils.getSectionRange(after,t("header_stats",this.settings.language));
            if(table && statsRange && after!==before) {
              const rows=table.trim().split("\n");
              const dashboard=/<!--mw-checklist-month:/.test(after) ? this.utils.generateSegmentedDashboards(rows[0],rows.slice(2)) : this.utils.generateStatsDashboard(table);
              after=after.slice(0,statsRange.start)+t("header_stats",this.settings.language)+"\n"+dashboard+"\n"+after.slice(statsRange.end);
            }
            if(before!==after)writes.push({file,before,after});
          }
          // Regeneration removes presentation attributes. Restore grades using
          // the planned archive headers, including renames, before any writes.
          const scheduleChange=writes.find(change=>change.file.path===scheduleFile?.path);
          if(scheduleChange) {
            const table=this.utils.getChecklistTable(scheduleChange.after).split("\n").filter(line=>line.trim().startsWith("|"));
            const month=this.utils.getChecklistMonth(scheduleChange.after,this.settings.lastActiveMonth || adjustedNow.format("YYYY-MM"));
            const scoreDate=month===adjustedNow.format("YYYY-MM") ? adjustedNow : window.moment(month+"-01","YYYY-MM-DD",true).endOf("month");
            const scores=await this.utils.getRecentRoutineScores(table[0],table.slice(2),scoreDate,new Map(writes.map(change=>[change.file.path,change.after])));
            scheduleChange.after=this.utils.updateRoutineSectionBold(scheduleChange.after,scores);
          }
          if(writes.length) {
            await this.utils.documentBackups.save('routine', {created:new Date().toISOString(),files:writes.map(({file,before})=>({path:file.path,content:before}))});
          }
          // Prepare every note first; settings are committed only after all note writes succeed.
          for(const change of writes) {
            attempted.push(change);
            await this.fileManager.saveIfChanged(change.file,change.before,change.after);
          }
          settingsAttempted=true;
          this.settings.routineStructure=newStructure;
          await this.saveSettings();
        } catch(error) {
          const unrestored=[];
          if(hadStructure)this.settings.routineStructure=oldStructure;
          else delete this.settings.routineStructure;
          if(settingsAttempted) {
            try {await this.saveSettings();}
            catch(restoreError){unrestored.push("플러그인 설정 파일");}
          }
          for(const change of attempted.reverse()) {
            try {
              const current=await this.fileManager.getActiveViewOrFileText(change.file);
              if(current===change.before)continue;
              if(current!==change.after){unrestored.push(change.file.path+" (다른 곳에서 변경됨)");continue;}
              await this.fileManager.saveIfChanged(change.file,change.after,change.before);
            } catch(restoreError){unrestored.push(change.file.path);}
          }
          const details=unrestored.length ? " 자동 복구하지 못한 대상: "+unrestored.join(", ")+". 최신 내용을 보존했습니다. 확인 후 다시 저장해 주세요." : " 이번 저장의 변경 사항을 복구했습니다.";
          throw new Error((error.message || String(error))+details);
        } finally {this.routineSaveInProgress=false;}
        new import_obsidian17.Notice(this.settings.language === "ko" ? "\u2705 \uB8E8\uD2F4 \uC591\uC2DD \uBC0F \uC544\uCE74\uC774\uBE0C \uBB38\uC11C\uAC00 \uB3D9\uAE30\uD654\uB418\uC5C8\uC2B5\uB2C8\uB2E4." : "\u2705 Routine structure and archive notes safely synced.");
      }
    ).open();
  }
  async loadSettings() {
    this.sharedData ||= new MyWorldSharedData(this.app, "task");
    this.settings = createTaskSettings(await this.sharedData.load());
  }
  async saveSettings() {
    try {
      await this.sharedData.save(this.settings);
    } catch (error) {
      const backup = error.recoveryPath ? ' 복구 사본: ' + error.recoveryPath : '';
      new import_obsidian17.Notice('Task 설정 저장 확인 실패: ' + error.message + backup, 12000);
      throw error;
    }
    if (this.utils)
      this.utils.settings = this.settings;
    if (this.synchronizer)
      this.synchronizer.settings = this.settings;
    if (this.resetManager)
      this.resetManager.settings = this.settings;
    if (this.templateHelper)
      this.templateHelper.updateSettings(this.settings);
    if (this.dateManager)
      this.dateManager.settings = this.settings;
  }
};
