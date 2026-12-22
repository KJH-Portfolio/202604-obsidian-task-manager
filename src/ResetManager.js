// src/ResetManager.ts
var DailyResetModal = class extends import_obsidian7.Modal {
  constructor(app, language, defaultReview, onSubmit, draftKey, defaultClosingDate) {
    super(app);
    __publicField(this, "review");
    __publicField(this, "step");
    __publicField(this, "language");
    __publicField(this, "onSubmit");
    this.language = language;
    this.review = defaultReview;
    this.step = "";
    this.gratitude = ["", "", ""];
    this.onSubmit = onSubmit;
    this.draftKey = draftKey;
    this.closingDate = defaultClosingDate || window.moment().format("YYYY-MM-DD");
    try {
      const draft = draftKey && app.loadLocalStorage?.(draftKey);
      if (draft && typeof draft.review === "string" && typeof draft.step === "string") {
        this.review = draft.review;
        this.step = draft.step;
        this.gratitude = Array.from({length:3}, (_, i) => typeof draft.gratitude?.[i] === "string" ? draft.gratitude[i] : "");
        this.restoredDraft = true;
        if (draft.closingDate) {
          try { this.closingDate = parseDailyClosingDate(draft.closingDate).format("YYYY-MM-DD"); } catch (_) {}
        }
      }
    } catch (_) {}
  }
  saveDraft() {
    if (!this.draftKey) return;
    try {
      this.app.saveLocalStorage(this.draftKey, {review:this.review, step:this.step, gratitude:[...this.gratitude], closingDate:this.closingDate});
    } catch (_) {
      if (!this.draftWarningShown) new import_obsidian7.Notice("임시 저장에 실패했습니다. 입력 내용을 복사해 보관해 주세요.");
      this.draftWarningShown = true;
    }
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("myworld-padding-20-10");
    const isKo = this.language === "ko";
    const heading = contentEl.createEl("h2", {cls:"myworld-daily-closing-heading"});
    heading.createSpan({text:"🌤️"});
    const dateButton = heading.createEl("button", {cls:"myworld-daily-closing-date", title:isKo ? "마감 날짜 변경" : "Change closing date"});
    dateButton.setAttribute("aria-label", dateButton.title);
    heading.createSpan({text:isKo ? " 마감" : " closeout"});
    const picker = contentEl.createEl("input", {type:"date", cls:"myworld-daily-closing-picker"});
    picker.setAttribute("aria-label", isKo ? "마감 기준 날짜" : "Closing date");
    picker.max = window.moment().format("YYYY-MM-DD");
    picker.hidden = true;
    const refreshDate = () => {
      const date = window.moment(this.closingDate, "YYYY-MM-DD", true);
      dateButton.textContent = isKo ? date.format("DD") + "일" : date.format("MMM D");
      picker.max = window.moment().format("YYYY-MM-DD");
      picker.value = this.closingDate;
    };
    const selectDate = value => {
      try { this.closingDate = parseDailyClosingDate(value).format("YYYY-MM-DD"); }
      catch (error) { new import_obsidian7.Notice(error.message); refreshDate(); return; }
      refreshDate();this.saveDraft();picker.hidden = true;
    };
    dateButton.addEventListener("click", () => {
      picker.max = window.moment().format("YYYY-MM-DD");
      picker.hidden = false;
      picker.focus();
      try { picker.showPicker?.(); } catch (_) {}
    });
    picker.addEventListener("change", () => selectDate(picker.value));
    refreshDate();
    const reviewContainer = contentEl.createDiv({ cls: "myworld-mb-25" });
    const reviewHeader = reviewContainer.createDiv({ cls: "myworld-flex-baseline-gap10-mb10" });
    const reviewLabel = reviewHeader.createEl("h4", { text: t("modal_review_label", this.language) });
    reviewLabel.addClass("myworld-margin-0");
    reviewLabel.title=t("modal_review_desc",this.language);
    const reviewInputEl = reviewContainer.createEl("textarea", { attr: { placeholder: t("modal_review_placeholder", this.language) } });
    reviewInputEl.value = this.review;
    reviewInputEl.addClass("myworld-w-100");
    reviewInputEl.addClass("myworld-h-100px");
    reviewInputEl.addClass("myworld-p-12-15");
    reviewInputEl.addClass("myworld-text-1em");
    reviewInputEl.addClass("myworld-rounded-6");
    reviewInputEl.addClass("myworld-border-std");
    reviewInputEl.addClass("myworld-resize-v");
    reviewInputEl.addEventListener("input", (e) => {
      this.review = e.target.value;
      this.saveDraft();
    });
    const gratitudeContainer = reviewContainer.createDiv({cls:"myworld-daily-gratitude"});
    gratitudeContainer.createEl("h4", {text:"성취와 감사"});
    this.gratitude.forEach((value, index) => {
      const input = gratitudeContainer.createEl("textarea", {cls:"myworld-daily-gratitude-input", attr:{placeholder:`${index + 1}. 오늘의 성취 또는 감사한 일`, "aria-label":`성취와 감사 ${index + 1}`, rows:"2"}});
      input.value = value;
      input.addEventListener("input", () => {this.gratitude[index] = input.value; this.saveDraft();});
    });
    const stepContainer = contentEl.createDiv({ cls: "myworld-mb-35" });
    const stepHeader = stepContainer.createDiv({ cls: "myworld-flex-baseline-gap10-mb10" });
    const stepLabel = stepHeader.createEl("h4", { text: t("modal_step_label", this.language) });
    stepLabel.addClass("myworld-margin-0");
    stepLabel.title=t("modal_step_desc",this.language);
    const stepInputEl = stepContainer.createEl("input", { type: "text", attr: { placeholder: t("modal_step_placeholder", this.language) } });
    stepInputEl.value = this.step;
    stepInputEl.addClass("myworld-w-100");
    stepInputEl.addClass("myworld-p-12-15");
    stepInputEl.addClass("myworld-text-1em");
    stepInputEl.addClass("myworld-rounded-6");
    stepInputEl.addClass("myworld-border-std");
    stepInputEl.addEventListener("input", (e) => {
      this.step = e.target.value;
      this.saveDraft();
    });
    const submitAction = async () => {
      if (this.submitted) return;
      try { parseDailyClosingDate(this.closingDate); }
      catch (error) { new import_obsidian7.Notice(error.message); return; }
      this.submitted = true;
      this.saveDraft();
      const controls = [...contentEl.querySelectorAll("button,input,textarea")];
      const disabled = controls.map(control => control.disabled);
      controls.forEach(control => control.disabled = true);
      try {
        const success = await this.onSubmit(this.review, this.step, [...this.gratitude], this.closingDate);
        if (success !== false) { this.completed = true; this.close(); }
      } catch (error) { new import_obsidian7.Notice(error.message || String(error)); }
      finally { this.submitted = false; controls.forEach((control,i) => control.disabled = disabled[i]); }
    };
    const writingFields=[reviewInputEl, ...gratitudeContainer.querySelectorAll("textarea"), stepInputEl];
    this.clearEditorKeys=bindTaskEditorKeys(contentEl,e=>{
      const index=writingFields.indexOf(e.target);
      if(index<0 || e.key!=="Enter" || e.shiftKey)return;
      e.preventDefault();e.stopImmediatePropagation();
      const next=writingFields[index+1];
      if(next)next.focus();
      else void submitAction();
    },()=>this.submitted);
    const btnContainer = contentEl.createDiv({ cls: "myworld-flex-end" });
    const btn = btnContainer.createEl("button", { text: t("modal_submit_btn", this.language) });
    btn.addClass("mod-cta");
    btn.addClass("myworld-p-10-30");
    btn.addClass("myworld-text-1em");
    btn.addEventListener("click", submitAction);
    window.setTimeout(() => reviewInputEl.focus(), 50);
  }
  onClose() {
    this.clearEditorKeys?.();
    if (!this.completed) this.saveDraft();
    const { contentEl } = this;
    contentEl.empty();
  }
};
var ResetManager = class {
  constructor(app, settings, utils, dateManager, fileManager) {
    __publicField(this, "app");
    __publicField(this, "settings");
    __publicField(this, "utils");
    __publicField(this, "dateManager");
    __publicField(this, "fileManager");
    this.app = app;
    this.settings = settings;
    this.utils = utils;
    this.dateManager = dateManager;
    this.fileManager = fileManager;
  }
  getRecovery() {return this.recovery ||= new DailyResetRecovery(this.app,this.fileManager);}
  async finishRecovery(record) {
    if(record.month)this.settings.lastActiveMonth=record.month;
    if(this.persistSettings)await this.persistSettings();
    const draft=this.app.loadLocalStorage?.(record.draftKey);
    if(JSON.stringify(draft)===record.draftText)this.app.saveLocalStorage?.(record.draftKey,null);
  }
  async recoverDailyReset() {
    return this.getRecovery().resume(record=>this.finishRecovery(record));
  }
  async runDailyReset(dailyFile) {
    try {
      if(await this.getRecovery().pending()) {
        await this.recoverDailyReset();
        new import_obsidian7.Notice("미완료 마감을 복구했습니다. 새 마감은 다시 열어 주세요.");return;
      }
      new import_obsidian7.Notice(t("reset_prep_daily", this.settings.language));
      const originalContent = await this.fileManager.getActiveViewOrFileText(dailyFile);
      let content = this.utils.preprocessContent(originalContent);
      const defaultClosingDate = this.utils.getAdjustedNow().format("YYYY-MM-DD");
      const dailyMeta = this.utils.extractDailyMetadata(content);
      const defaultReview = dailyMeta.review === "\uBBF8\uC791\uC131" ? "" : dailyMeta.review;
      const draftKey = "myworld-task-manager:daily-reset:" + dailyFile.path;
      new DailyResetModal(this.app, this.settings.language, defaultReview, async (reviewInput, stepInput, gratitudeInput = [], closingDate = defaultClosingDate) => {
        if (this.dailyResetInProgress) { new import_obsidian7.Notice("다른 일간 마감을 처리 중입니다. 완료 후 다시 시도해 주세요."); return false; }
        this.dailyResetInProgress = true;
        const staged=this.getRecovery().stage();
        const utils=Object.assign(Object.create(Object.getPrototypeOf(this.utils)),this.utils,{app:staged.app,fileManager:staged.fileManager});
        const context=Object.assign(Object.create(Object.getPrototypeOf(this)),this,{app:staged.app,utils,fileManager:staged.fileManager});
        let latestOriginalContent = "";
        try {
          const now = parseDailyClosingDate(closingDate);
          const todayObj = now.clone().add(1, "days").startOf("day").toDate();
          utils.showLoadingOverlay("\u23F3 \uC77C\uAC04 \uB9C8\uAC10 \uCC98\uB9AC \uC911...");
          new import_obsidian7.Notice(t("reset_start_daily", this.settings.language));
          latestOriginalContent = await staged.fileManager.getActiveViewOrFileText(dailyFile);
          let resetContent = utils.preprocessContent(latestOriginalContent);
          assertSectionUnchanged(utils, originalContent, latestOriginalContent, t("header_checklist", this.settings.language));
          const closingMonth = await prepareDailyClosingMonth(context, resetContent, now);
          resetContent = closingMonth.content;
          resetContent=utils.stampChecklistMonth(resetContent,now.format("YYYY-MM"));
          const routineEmojiMap = RoutineSyncEngine.calculateRoutineEmojiMap(resetContent, now);
          const cleanDateStr = now.date().toString();
          const chkRange = utils.getSectionRange(resetContent, t("header_checklist", this.settings.language));
          if(!chkRange)throw new Error("체크리스트 구간이 없어 마감을 중단했습니다. 체크 상태는 초기화하지 않았습니다.");
          if (chkRange) {
            let beforeChk = resetContent.substring(0, chkRange.start);
            let chkSection = resetContent.substring(chkRange.start, chkRange.end);
            const afterChk = resetContent.substring(chkRange.end);
            const chkLines = chkSection.split("\n");
            let tableStart = -1;
            let tableEnd = -1;
            let existingBotHeaders = [];
            const dataRowMap = {};
            for (let i = 0; i < chkLines.length; i++) {
              const lineTrim = chkLines[i].trim();
              if (lineTrim.startsWith("|")) {
                if (tableStart === -1) {
                  tableStart = i;
                  existingBotHeaders = lineTrim.replace(/^\||\|$/g, "").split("|").map((s) => s.trim());
                }
                tableEnd = i;
                const cols = lineTrim.split("|").map((s) => s.trim());
                if (cols.length > 2 && !isNaN(parseInt(cols[1]))) {
                  const d = parseInt(cols[1]).toString();
                  const rowValMap = {};
                  existingBotHeaders.slice(1).forEach((h, idx) => {
                    if (h)
                      rowValMap[h] = cols[idx + 2] || "      ";
                  });
                  dataRowMap[d] = rowValMap;
                }
              } else if (tableStart !== -1 && lineTrim !== "" && !lineTrim.startsWith("#")) {
                break;
              }
            }
            const firstColName = existingBotHeaders.length > 0 && (existingBotHeaders[0] === "\uB0A0\uC9DC" || existingBotHeaders[0] === "Date") ? existingBotHeaders[0] : this.settings.language === "ko" ? "\uB0A0\uC9DC" : "Date";
            const targetBotHeaders = [firstColName];
            routineEmojiMap.forEach((_, catName) => {
              if (!targetBotHeaders.includes(catName)) {
                targetBotHeaders.push(catName);
              }
            });
            existingBotHeaders.forEach((h, idx) => {
              if (idx > 0 && h && !targetBotHeaders.includes(h)) {
                targetBotHeaders.push(h);
              }
            });
            if (!dataRowMap[cleanDateStr])
              dataRowMap[cleanDateStr] = {};
            routineEmojiMap.forEach((emoji, catName) => {
              if (emoji === "—" && dataRowMap[cleanDateStr][catName]?.trim()) return;
              const marker = (dataRowMap[cleanDateStr][catName] || "").match(/[▲▽]/g)?.at(-1);
              dataRowMap[cleanDateStr][catName] = emoji + (!/[▲▽]/.test(emoji) && marker ? " " + marker : "");
            });
            const newHeaderLine = `| ${targetBotHeaders.join(" | ")} |`;
            const newSepLine = `| :-: | ${targetBotHeaders.slice(1).map(() => ":--:").join(" | ")} |`;
            const newRows = [];
            const maxDays = now.daysInMonth();
            for (let d = 1; d <= maxDays; d++) {
              const dStr = d.toString();
              const rowData = dataRowMap[dStr] || {};
              const rowVals = targetBotHeaders.slice(1).map((h) => rowData[h] || "      ");
              newRows.push(`| ${d.toString().padStart(2, " ")} | ${rowVals.join(" | ")} |`);
            }
            const newTableStr = [newHeaderLine, newSepLine, ...newRows].join("\n");
            if (tableStart !== -1) {
              chkSection = chkLines.slice(0, tableStart).join("\n") + "\n" + newTableStr + "\n" + chkLines.slice(tableEnd + 1).join("\n");
            } else {
              chkSection = chkSection.trim() + "\n\n" + newTableStr + "\n";
            }
            resetContent = beforeChk + chkSection + afterChk;
          }
          resetContent = RoutineSyncEngine.resetRoutineCalloutCheckboxes(resetContent, now);
          const allFiles = utils.getProjectFiles();
          for (const projFile of allFiles) {
            const projContent = await staged.fileManager.getActiveViewOrFileText(projFile);
            const execRange = utils.getSectionRange(projContent, "# 실행");
            if (!execRange) continue;
            const executionLines = projContent.slice(execRange.start,execRange.end).split(/\r?\n/);
            const executionItems = uniqueTaskItems(projectTaskRows(executionLines).map(row=>({
              ...readTaskMetadata(row.text),completed:row.completed || row.underCompletedParent
            })),executionPlanId);
            const completedIds = new Set([...executionItems.byId].filter(([,item])=>item.completed).map(([id])=>id));
            const parsedPlan = completedIds.size ? utils.parseProjectPlan(projContent) : {items:[]};
            const planItems = uniqueTaskItems(parsedPlan.items);
            const linkedCompletedIds = new Set([...completedIds].filter(id=>planItems.byId.has(id)));
            let newProjContent = projContent;
            if (linkedCompletedIds.size) {
              newProjContent = utils.completeProjectPlan(projContent,row=>linkedCompletedIds.has(readTaskMetadata(row.text).blockId));
              if (newProjContent !== projContent && parsedPlan.progressLine)
                newProjContent = utils.refreshProjectProgress(newProjContent,projFile,this.settings.language);
            }
            const preserveTaskIds = new Set([...executionItems.duplicates,...planItems.duplicates]);
            newProjContent = utils.processSectionLogic(newProjContent, "# 실행", todayObj, true, {preserveTaskIds,linkedCompletedIds});
            newProjContent = utils.migrateLegacyProjectLinks(newProjContent);
            if (projContent !== newProjContent) {
              await staged.fileManager.saveIfChanged(projFile, projContent, newProjContent);
            }
          }
          resetContent = utils.processSectionLogic(resetContent, "# Todo", todayObj, true);
          resetContent = sortTodoMarkdown(resetContent,todoLocalDay(todayObj));
          resetContent = utils.formatChecklistTable(resetContent);
          let mainContent = RoutineSyncEngine.placeRoutineStep(resetContent, stepInput.trim() || undefined);
          const dailyStatsHeader = t("header_stats", this.settings.language);
          let tailContent = "";
          const fullStatsRange = utils.getSectionRange(mainContent, dailyStatsHeader);
          if (fullStatsRange) {
            tailContent = mainContent.substring(fullStatsRange.end);
            mainContent = mainContent.substring(0, fullStatsRange.start).trimEnd();
          }
          const tableStr = utils.getChecklistTable(mainContent);
          let archiveStatsDashboard = "";
          const archiveDayLabel = now.format("YYYY-MM-DD (ddd)");
          const isKo = this.settings.language === "ko";
          const reviewLabel = isKo ? "\uD68C\uACE0" : "Review";
          const noReviewText = isKo ? "\uBBF8\uC791\uC131" : "Not written";
          const gratitudeItems = gratitudeInput.map(value => String(value).trim()).filter(Boolean);
          const gratitudeRecord = gratitudeItems.length ? ">\n> **성취와 감사**\n>\n" + gratitudeItems.map((value, index) => `> ${index + 1}. ${value.replace(/\r?\n/g, "\n>    ")}`).join("\n") + "\n" : "";
          const dailyRecord = reviewInput.trim() || stepInput.trim() || gratitudeItems.length ? `> [!quote]+ \u{1F4C5} **${archiveDayLabel}**
> **Step**: ${stepInput.trim() || dailyMeta.step}
> **${reviewLabel}**: ${(reviewInput || noReviewText).replace(/\r?\n/g, "\n> ")}
${gratitudeRecord}` : "";
          if (tableStr) {
            const tableLines = tableStr.trim().split("\n").filter((l) => l.includes("|"));
            const tableHeader = tableLines[0];
            const dataRows = tableLines.filter((l) => {
              let cols = l.split("|");
              return cols.length > 2 && !isNaN(parseInt(cols[1]));
            });
            archiveStatsDashboard = utils.generateSegmentedDashboards(tableHeader, dataRows);
            mainContent = utils.updateRoutineSectionBold(mainContent, await utils.getRecentRoutineScores(tableHeader, dataRows, now));
          }
          let statsSection = archiveStatsDashboard ? "\n\n" + dailyStatsHeader + "\n\n" + archiveStatsDashboard : "\n\n" + dailyStatsHeader + "\n\n> (\uAE30\uB85D \uC5C6\uC74C)";
          if (closingMonth.previousMonth) {
            const previous = closingMonth.previousMonth;
            const rows = previous.table.trim().split("\n");
            const dashboard = utils.generateSegmentedDashboards(rows[0], rows.slice(2));
            await utils.updateMonthlyArchiveStats(staged.app, previous.date, dashboard, previous.table);
          }
          if (tableStr || dailyRecord) {
            new import_obsidian7.Notice(t("notice_archive_updating", this.settings.language));
            const tableLines = tableStr ? tableStr.split("\n").filter((l) => l.trim().startsWith("|")) : [];
            const tableHeader = tableLines[0] || "| \uB0A0\uC9DC | Step | Block | \uBA58\uD0C8 | \uC2DD\uB2E8 | \uC6B4\uB3D9 | \uCDE8\uCE68 | \uB514\uD1A1\uC2A4 |";
            const dataRows = tableLines.filter((l) => {
              const cols = l.split("|");
              return cols.length > 2 && !isNaN(parseInt(cols[1]));
            });
            const weekGroups = {};
            dataRows.forEach((row) => {
              const day = parseInt(row.split("|")[1]);
              const rowDate = utils.getActualDate(now, day);
              const weekKey = rowDate.format("GGGG-[W]WW");
              if (!weekGroups[weekKey])
                weekGroups[weekKey] = [];
              weekGroups[weekKey].push(row);
            });
            const todayWeekKey = now.format("GGGG-[W]WW");
            if (Object.keys(weekGroups).length === 0) {
              weekGroups[todayWeekKey] = [];
            }
            for (const [weekKey, rows] of Object.entries(weekGroups)) {
              const isTodayWeek = weekKey === todayWeekKey;
              const targetDate = isTodayWeek ? now : utils.getActualDate(now, parseInt(rows[0].split("|")[1]));
              await utils.updateWeeklyNoteStats(staged.app, targetDate, tableHeader, rows, isTodayWeek ? dailyRecord : "");
            }
          }
          if (archiveStatsDashboard) {
            await utils.updateMonthlyArchiveStats(staged.app, now, archiveStatsDashboard, tableStr);
          }
          mainContent = utils.formatChecklistTable(mainContent);
          const newContent = closingMonth.restore(mainContent + statsSection + tailContent);
          await staged.fileManager.saveIfChanged(dailyFile, latestOriginalContent, newContent);
          await this.getRecovery().commit({id:Date.now().toString(36),schedule:dailyFile.path,closingDate,
            month:closingMonth.historical ? null : closingMonth.targetMonth,
            draftKey,draftText:JSON.stringify(this.app.loadLocalStorage?.(draftKey)),writes:[...staged.entries.values()]},record=>this.finishRecovery(record));
          new import_obsidian7.Notice(t("reset_complete", this.settings.language));
          return true;
        } catch (innerErr) {
          console.error("Daily Reset Execution Error:", innerErr);
          new import_obsidian7.Notice("마감을 완료하지 못했습니다. 복구 기록이 있으면 다시 마감하거나 '미완료 마감 복구'를 실행해 주세요. 외부 수정은 덮어쓰지 않습니다. " + (innerErr.message || innerErr),10000);
          return false;
        } finally {
          this.dailyResetInProgress = false;
          utils.hideLoadingOverlay();
        }
      }, draftKey, defaultClosingDate).open();
    } catch (e) {
      console.error("Daily Task Reset Initialization Error:", e);
      new import_obsidian7.Notice(t("reset_fail_error", this.settings.language));
    }
  }
  async runManualArchive(dailyFile) {
    if(this.dailyResetInProgress || await this.getRecovery().pending()){new import_obsidian7.Notice('미완료 마감을 먼저 복구해 주세요.');return false;}
    let originalContent = "";
    try {
      this.utils.showLoadingOverlay("\u23F3 \uC6D4\uAC04 \uD1B5\uACC4 \uC544\uCE74\uC774\uBE59 \uC911...");
      new import_obsidian7.Notice(t("reset_archive_start", this.settings.language));
      originalContent = await this.fileManager.getActiveViewOrFileText(dailyFile);
      const content = this.utils.preprocessContent(originalContent);
      const actualNow=this.utils.getAdjustedNow();
      const month=this.utils.getChecklistMonth(content,this.settings.lastActiveMonth || actualNow.format("YYYY-MM"));
      const now=window.moment(month+"-01","YYYY-MM-DD",true);
      const tableStr = this.utils.getChecklistTable(content);
      if (!tableStr) {
        new import_obsidian7.Notice(t("reset_archive_no_table", this.settings.language));
        return;
      }
      const tLines = tableStr.trim().split("\n").filter((l) => l.includes("|"));
      if (tLines.length < 2) {
        new import_obsidian7.Notice(t("reset_archive_no_data", this.settings.language));
        return;
      }
      const tableHeader = tLines[0];
      const dataRows = tLines.filter((l) => {
        const cols = l.split("|");
        return cols.length > 2 && !isNaN(parseInt(cols[1]));
      });
      const archiveStatsDashboard = this.utils.generateSegmentedDashboards(tableHeader, dataRows);
      if (archiveStatsDashboard) {
        await this.utils.updateMonthlyArchiveStats(this.app, now, archiveStatsDashboard, tableStr);
        const dailyStatsHeader = t("header_stats", this.settings.language);
        let mainContent = content;
        const fullStatsRange = this.utils.getSectionRange(mainContent, dailyStatsHeader);
        let tailContent = "";
        if (fullStatsRange) {
          tailContent = mainContent.substring(fullStatsRange.end);
          mainContent = mainContent.substring(0, fullStatsRange.start).trimEnd();
        }
        const statsSection = "\n\n" + dailyStatsHeader + "\n\n" + archiveStatsDashboard;
        const newContent = mainContent + statsSection + tailContent;
        let updatedContent = month===actualNow.format("YYYY-MM") ? this.utils.updateRoutineSectionBold(newContent, await this.utils.getRecentRoutineScores(tableHeader, dataRows, actualNow)) : newContent;
        updatedContent = this.utils.formatChecklistTable(updatedContent);
        await this.fileManager.saveIfChanged(dailyFile, originalContent, updatedContent);
        new import_obsidian7.Notice(t("reset_archive_complete", this.settings.language));
      } else {
        new import_obsidian7.Notice(t("reset_archive_no_dashboard", this.settings.language));
      }
    } catch (e) {
      console.error("Manual Archive Error:", e);
      new import_obsidian7.Notice("통계 보관을 완료하지 못했습니다. 다른 곳에서 수정된 내용은 덮어쓰지 않았습니다. " + (e.message || e),10000);
    } finally {
      this.utils.hideLoadingOverlay();
    }
  }
  /**
   * 월 전환 시 지난 달 체크리스트 및 통계를 아카이브하고,
   * 스케줄 노트의 체크리스트 표(1일~말일)를 깨끗하게 '-'로 초기화합니다.
   */
  async runMonthlyResetAndArchive(dailyFile, onSettingsSave) {
    if(this.dailyResetInProgress || await this.getRecovery().pending()){new import_obsidian7.Notice('미완료 마감을 먼저 복구해 주세요.');return false;}
    let originalContent = "";
    try {
      this.utils.showLoadingOverlay("\u23F3 \uC0C8 \uB2EC \uB9DE\uC774 \uC544\uCE74\uC774\uBE59 \uBC0F \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uCD08\uAE30\uD654 \uC911...");
      originalContent = await this.fileManager.getActiveViewOrFileText(dailyFile);
      const content = this.utils.preprocessContent(originalContent);
      const now = this.utils.getAdjustedNow();
      const currentMonthStr = now.format("YYYY-MM");
      const sourceMonth = this.utils.getChecklistMonth(content, this.settings.lastActiveMonth);
      if(sourceMonth===currentMonthStr) {this.settings.lastActiveMonth=currentMonthStr;if(onSettingsSave)await onSettingsSave();return true;}
      if(sourceMonth>currentMonthStr)throw new Error("현재 날짜보다 미래인 체크리스트입니다. 초기화하지 않았습니다.");
      const prevMonthMoment = window.moment(sourceMonth+"-01", "YYYY-MM-DD", true);
      const tableStr = this.utils.getChecklistTable(content);
      if (tableStr) {
        const tLines = tableStr.trim().split("\n").filter((l) => l.includes("|"));
        if (tLines.length >= 2) {
          const tableHeader = tLines[0];
          const dataRows = tLines.filter((l) => {
            const cols = l.split("|");
            return cols.length > 2 && !isNaN(parseInt(cols[1]));
          });
          const archiveStatsDashboard = this.utils.generateSegmentedDashboards(tableHeader, dataRows);
          if (archiveStatsDashboard) {
            await this.utils.updateMonthlyArchiveStats(this.app, prevMonthMoment, archiveStatsDashboard, tableStr);
          }
        }
      }
      if(!tableStr)throw new Error("보관할 체크리스트 표가 없습니다. 초기화하지 않았습니다.");
      await this.utils.documentBackups.save('month', {path:dailyFile.path,month:sourceMonth,content:originalContent});
      const chkRange = this.utils.getSectionRange(content, t("header_checklist", this.settings.language));
      let updatedContent = content;
      if (chkRange) {
        const beforeChk = content.substring(0, chkRange.start);
        const chkSection = content.substring(chkRange.start, chkRange.end);
        const afterChk = content.substring(chkRange.end);
        const chkLines = chkSection.split("\n");
        let existingHeaders = [];
        for (const line of chkLines) {
          const trim = line.trim();
          if (trim.startsWith("|")) {
            existingHeaders = trim.replace(/^\||\|$/g, "").split("|").map((s) => s.trim());
            break;
          }
        }
        if (existingHeaders.length === 0) {
          existingHeaders = [
            this.settings.language === "ko" ? "\uB0A0\uC9DC" : "Date",
            "Step",
            "\uBA85\uC0C1",
            "\uBAB0\uC785",
            "\uC2DD\uB2E8",
            "\uC6B4\uB3D9",
            "\uC218\uBA74"
          ];
        }
        const newHeaderLine = `| ${existingHeaders.join(" | ")} |`;
        const newSepLine = `| :-: | ${existingHeaders.slice(1).map(() => ":--:").join(" | ")} |`;
        const maxDays = now.daysInMonth();
        const newRows = [];
        for (let d = 1; d <= maxDays; d++) {
          const blankCols = existingHeaders.slice(1).map(() => " - ");
          newRows.push(`| ${d.toString().padStart(2, " ")} | ${blankCols.join(" | ")} |`);
        }
        const newTableStr = [newHeaderLine, newSepLine, ...newRows].join("\n");
        const newChkSection = `${t("header_checklist", this.settings.language)}
${newTableStr}
`;
        updatedContent = beforeChk + newChkSection + afterChk;
      }
      const dailyStatsHeader = t("header_stats", this.settings.language);
      const fullStatsRange = this.utils.getSectionRange(updatedContent, dailyStatsHeader);
      if (fullStatsRange) {
        const beforeStats = updatedContent.substring(0, fullStatsRange.start);
        const afterStats = updatedContent.substring(fullStatsRange.end);
        const newStatsSection = `${dailyStatsHeader}

> (\uC774\uB2EC\uC758 \uAE30\uB85D \uB300\uAE30 \uC911)
`;
        updatedContent = beforeStats + newStatsSection + afterStats;
      }
      updatedContent=this.utils.stampChecklistMonth(updatedContent,currentMonthStr);
      const nextTable=this.utils.getChecklistTable(updatedContent).split("\n").filter(line=>line.trim().startsWith("|"));
      const carriedScores=await this.utils.getRecentRoutineScores(nextTable[0],nextTable.slice(2),now);
      updatedContent=this.utils.updateRoutineSectionBold(updatedContent,carriedScores);
      await this.fileManager.saveIfChanged(dailyFile, originalContent, updatedContent);
      this.settings.lastActiveMonth = currentMonthStr;
      if (onSettingsSave) {
        await onSettingsSave();
      }
      new import_obsidian7.Notice(t("notice_monthly_reset_success", this.settings.language));
      return true;
    } catch (e) {
      console.error("Monthly Reset Error:", e);
      new import_obsidian7.Notice(t("reset_archive_fail_error", this.settings.language));
      return false;
    } finally {
      this.utils.hideLoadingOverlay();
    }
  }
};

