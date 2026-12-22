// src/TemplateHelper.ts
var TemplateHelper = class {
  constructor(app, settings, utils) {
    __publicField(this, "app");
    __publicField(this, "settings");
    __publicField(this, "utils");
    this.app = app;
    this.settings = settings;
    this.utils = utils;
  }
  get scRenderJsContent() {
    const {settings} = this;
    return managedTaskDashboard(`// 1. \uD504\uB85C\uC81D\uD2B8 \uD30C\uC77C \uAC00\uC838\uC624\uAE30 (\uC624\uC9C1 "1. Project/00.Tasks" \uD3F4\uB354 \uB0B4\uBD80 \uACC4\uD68D\uC11C\uB9CC \uC5C4\uACA9\uD558\uAC8C \uACA9\uB9AC)
const taskControlsEnabled = !dv.container.closest(".cm-editor, .markdown-source-view");
const pages = dv.pages(${JSON.stringify(JSON.stringify((settings.projectDirectory || "1. Project/00.Tasks").replace(/\\/g,"/").replace(/\/+$/, "")))}).where(p => {
    const normPath = (p.file.path || "").replace(/\\\\/g, "/");
    return normPath.startsWith(${JSON.stringify((settings.projectDirectory || "1. Project/00.Tasks").replace(/\\/g, "/").replace(/\/+$/, "") + "/")});
});
const todayObj = new Date();
todayObj.setHours(0, 0, 0, 0);
const todayMoment = moment().startOf('day');

const TASK_PLAN_LINK_SUFFIX = ${TASK_PLAN_LINK_SUFFIX.toString()};
${taskMetadataSuffix.toString()}
${projectPeriodField.toString()}
${calculateTaskTreeProgress.toString()}

const taskUtils = app.plugins?.plugins?.["myworld-task-manager"]?.utils;
return Promise.all(Array.from(pages, p => taskUtils && dv.io?.load
    ? dv.io.load(p.file.path).then(text=>({p,text}),()=>({p})) : {p})).then(documents => {
let projects = [];

// 2. \uB370\uC774\uD130 \uCD94\uCD9C \uBC0F \uACC4\uC0B0
for (const {p, text} of documents) {
    const cachedHeadings = app.metadataCache.getCache(p.file.path)?.headings;
    const headings = (cachedHeadings || []).filter(heading => heading.level === 1);
    const inSection = (item, title) => {
        const index = headings.findIndex(heading => title.test(heading.heading.trim()));
        if (!cachedHeadings) return title.test(item.header?.subpath || "");
        if (index < 0) return false;
        const start = headings[index].position.start.line;
        const end = headings[index+1]?.position.start.line ?? Infinity;
        return item.line > start && item.line < end;
    };
    // === \uAE30\uD55C \uD544\uD130\uB9C1 ===
    const overview = typeof text === "string" ? taskUtils.getSectionRange(text, "# 개요") : null;
    const fields = typeof text === "string" ? (overview ? text.slice(overview.start,overview.end) : "")
        : Array.from(p.file.lists).filter(item=>!item.task && inSection(item,/^(?:개요|Overview)$/i)).map(item=>item.text).join("\\n");
    const period=typeof text === "string" && taskUtils.projectPeriodField
        ? taskUtils.projectPeriodField(fields) : projectPeriodField(fields,lines=>lines);
    const {startDate,endDate}=period || {};
    const startOnly = Boolean(startDate && !endDate);
    const start = moment(startDate || "1900-01-01", "YYYY-MM-DD", true);
    const end = moment(endDate || "", "YYYY-MM-DD", true);
    const isWithinDate = start.isValid() && !todayMoment.isBefore(start,"day") && (startOnly || (end.isValid() && !todayMoment.isAfter(end,"day")));
    
    if (!isWithinDate) continue; // \uAE30\uD55C\uC5D0 \uD574\uB2F9\uD558\uC9C0 \uC54A\uB294 \uD504\uB85C\uC81D\uD2B8\uB294 \uBAA9\uB85D\uC5D0\uC11C \uC81C\uC678
    
    const isSupportedTask = task => task.task && !/^\\d+[.)]$/.test(task.symbol || "");
    const fileTasks = p.file.tasks.where(isSupportedTask);
    
    // [0] \uC0C1\uD0DC\uC778 \uCCB4\uD06C\uBC15\uC2A4\uB97C Dataview\uAC00 '\uBBF8\uC644\uB8CC'\uB85C \uC778\uC2DD\uD558\uB3C4\uB85D \uAC15\uC81C \uC218\uC815\uD558\uC5EC \uD074\uB9AD \uC624\uB958 \uD574\uACB0
    fileTasks.forEach(t => {
        if (t.status === "0") {
            t.completed = false;
            t.status = " ";
        }
    });
    
    // \uACC4\uD68D \uD0DC\uC2A4\uD06C \uCD94\uCD9C (\uC9C4\uD589\uB3C4 \uC0B0\uC815\uC6A9)
    const cachedItems = typeof text === "string" ? null : new Map(Array.from(p.file.lists,item=>[item.line,item]));
    const parentTask = task => {
        let parent=cachedItems?.get(task.parent);
        while (parent && parent.line<task.line && !isSupportedTask(parent)) {
            const next=cachedItems.get(parent.parent);
            if (!next || next.line>=parent.line) return undefined;
            parent=next;
        }
        return parent && parent.line<task.line ? parent.line : undefined;
    };
    const depth = new Map();
    const plan = typeof text === "string" ? taskUtils.parseProjectPlan(text).items
        : Array.from(fileTasks.where(task=>inSection(task,/^(?:📅[ \\t]*)?(?:계획|Plan)$/i))).sort((a,b)=>a.line-b.line).map(task=>{
            const indentLevel = (depth.get(parentTask(task)) ?? -1)+1;
            depth.set(task.line,indentLevel);
            return {indentLevel,completed:task.completed};
        });
    const {pct,doneCount:planTasksDone,totalCount:planTasksTotal} = calculateTaskTreeProgress(plan);
    const linkedIds = typeof text === "string" ? taskUtils.projectLinkedTaskIds?.(text,plan) : null;
    
    // \uC2E4\uD589 \uD0DC\uC2A4\uD06C \uCD94\uCD9C (\uC6B0\uC120\uC21C\uC704 \uC0B0\uC815 \uBC0F UI \uCD9C\uB825\uC6A9 - \uC644\uB8CC\uB41C \uD56D\uBAA9\uB3C4 \uB9AC\uC2A4\uD2B8\uC5D0 \uD45C\uC2DC)
    const execution = typeof text === "string" ? taskUtils.getSectionRange(text,"# 실행") : null;
    const sourceLines = typeof text === "string" ? text.split(/\\r?\\n/) : [];
    const startLine = execution ? text.slice(0,execution.start).split("\\n").length-1 : -1;
    const endLine = execution ? text.slice(0,execution.end).split("\\n").length : -1;
    const sourceTasks = typeof text === "string" ? taskUtils.taskPresentationByLine(sourceLines) : null;
    const execTasks = typeof text === "string"
        ? fileTasks.where(task=>task.line>startLine && task.line<endLine && sourceTasks.has(task.line))
        : fileTasks.where(task=>inSection(task,/^(?:🏃‍♂️[ \\t]*)?(?:실행|Execution)$/i));
    
    let pMinDiff = Infinity;
    let pSortPri = 99;
    
    // \uBBF8\uC644\uB8CC \uD56D\uBAA9 \uC6B0\uC120(false), \uC644\uB8CC \uD56D\uBAA9 \uD558\uB2E8(true) \uBC30\uCE58\uB97C \uD3EC\uD568\uD558\uC5EC \uC815\uB82C \uBC0F \uB9F5 \uC0AC\uC6A9
    const cachedTasks = new Map();
    if (!sourceTasks) for (const task of Array.from(execTasks).sort((a,b)=>a.line-b.line)) {
        const parent=cachedTasks.get(parentTask(task));
        cachedTasks.set(task.line,{
            date:taskMetadataSuffix(task.text).date ?? parent?.date,
            underCompletedParent:Boolean(parent?.done),
            done:task.completed || Boolean(parent?.done)
        });
    }
    const taskStates=sourceTasks || cachedTasks;
    const isDone=task=>task.completed || Boolean(taskStates.get(task.line)?.underCompletedParent);
    const sortedExecTasks=execTasks.sort(task=>[isDone(task),task.line]);
    
    sortedExecTasks.forEach(t => {
        const text = t.text;
        const {dateToken,importantToken,isImportant,planBlockId} = taskMetadataSuffix(text);
        let diff = Infinity;
        
        const state=taskStates.get(t.line), done=isDone(t);
        const dateStr=done ? undefined : state?.date;
        if (dateStr) {
            const pts = dateStr.split('-');
            const targetDate = new Date(parseInt(pts[0]), parseInt(pts[1]) - 1, parseInt(pts[2]));
            diff = Math.ceil((targetDate.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
            
            // \uBBF8\uC644\uB8CC \uD0DC\uC2A4\uD06C\uB9CC \uD504\uB85C\uC81D\uD2B8 \uC804\uCCB4 \uC6B0\uC120\uC21C\uC704 \uC0B0\uC815\uC5D0 \uBC18\uC601
            if (diff < pMinDiff) {
                pMinDiff = diff;
            }
        }
        
        // \uD14D\uC2A4\uD2B8 \uB9E8 \uC55E\uC5D0 D-Day \uBC43\uC9C0 \uCD94\uAC00 (\uB80C\uB354\uB9C1 \uC6A9\uB3C4)
        let badge = "";
        let color = "";
        if (diff !== Infinity) {
            if (diff < 0) { badge = "[!] "; color = "#8c0028"; }
            else if (diff === 0) { badge = "[D] "; color = "#e93147"; }
            else if (diff === 1) { badge = "[D] "; color = "#ffd200"; }
            else if (diff === 2) { badge = "[D] "; color = "#44cf6e"; }
            else if (diff === 3) { badge = "[D] "; color = "#086ddd"; }
            else { badge = "[D] "; color = "#969696"; }
        }

        const displayText = t.text.replace(/\\s*\\^[a-zA-Z0-9-]+\\s*$/, "").replace(TASK_PLAN_LINK_SUFFIX,"");
        const itemFilePath = (p.file && p.file.path) ? p.file.path : (p.filePath || (t.path || ""));
        const taskId = String(t.blockId || t.text.match(/\\^([a-zA-Z0-9-]+)\\s*$/)?.[1] || '').replace(/[^a-zA-Z0-9-]/g,'');
        const sourcePlanId=planBlockId || taskMetadataSuffix(sourceLines[t.line] || "").planBlockId;
        let formattedText = displayText;
        const styles = [];
        if (importantToken) styles.push([importantToken, '<span class="myworld-hidden-star">']);
        if (dateToken && done) styles.push([dateToken, '<span class="myworld-hidden-completed-item">']);
        else if (dateToken && taskControlsEnabled) styles.push([dateToken, \`<span class="myworld-date-clickable" data-project-path="\${itemFilePath}" data-task-line="\${t.line}" data-task-id="\${taskId}" data-task-plan-id="\${sourcePlanId?.slice(1) || ''}">\`]);
        for (const [token, open] of styles.sort((a,b)=>b[0].index-a[0].index)) {
            const start = token.index + token[0].search(/\\S/);
            const end = token.index + token[0].length;
            formattedText = formattedText.slice(0,start) + open + formattedText.slice(start,end) + "</span>" + formattedText.slice(end);
        }
        if (linkedIds?.has(sourcePlanId || (taskId && "^"+taskId))) {
            formattedText = '<span class="myworld-project-linked">' + formattedText + '</span>';
        }
        if (!t.completed && state?.underCompletedParent) {
            formattedText = '<span style="opacity:0.55">' + formattedText + '</span>';
        }
        if (badge !== "") {
            const badgeCls = "dday-virtual-badge" + (isImportant ? " is-important" : "");
            t.visual = \`<span><span class="\${badgeCls}" style="color: \${color};">\${badge}</span>\` + formattedText + \`</span>\`;
        } else {
            t.visual = formattedText;
        }
    });

    if (planTasksTotal > 0 && planTasksDone === planTasksTotal && sortedExecTasks.length > 0) pSortPri = 100;
    else if (pMinDiff < 0) pSortPri = 0;
    else if (pMinDiff === 0) pSortPri = 1;
    else if (pMinDiff === 1) pSortPri = 2;
    else if (pMinDiff === 2) pSortPri = 3;
    else if (pMinDiff === 3) pSortPri = 4;

    projects.push({
        noteName: p.file.name,
        link: p.file.link,
        filePath: p.file.path,
        planTasksTotal,
        planTasksDone,
        pct,
        execTasks: sortedExecTasks,
        sortPri: pSortPri,
        minDiff: pMinDiff
    });
}

// \uC6B0\uC120\uC21C\uC704\uC5D0 \uB530\uB77C \uC815\uB82C
projects.sort((a, b) => {
    if (a.sortPri !== b.sortPri) return a.sortPri - b.sortPri;
    if (a.pct !== b.pct) return b.pct - a.pct; // \uC9C4\uD589\uB3C4 \uB0B4\uB9BC\uCC28\uC21C
    return a.noteName.localeCompare(b.noteName);
});

// 3. \uB300\uC2DC\uBCF4\uB4DC UI \uC0DD\uC131
if (projects.length > 0) {
    const escapeSummaryText = value => String(value).replace(/[&"<>]/g, char => ({"&":"&amp;","\\"":"&quot;","<":"&lt;",">":"&gt;"})[char]);
    let html = \`<div style="padding: 16px; background: var(--background-secondary); border-radius: 12px; border: 1px solid var(--background-modifier-border); margin: 10px 0 25px 0; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">\\n\`;
    html += \`    <div style="font-weight: 800; font-size: 1.1em; margin-bottom: 15px; color: var(--text-accent); display: flex; align-items: center; gap: 8px;">\u{1F680} \uC804\uCCB4 \uD504\uB85C\uC81D\uD2B8 \uC694\uC57D</div>\\n\`;

    projects.forEach((p, idx) => {
        let isLast = idx === projects.length - 1;
        let marginStyle = isLast ? "" : "margin-bottom: 20px;";

        let color = "#969696";
        let icon = "\u{1F4DD}";

        if (p.sortPri === 0) { color = "#8c0028"; icon = "\u{1F525}"; }
        else if (p.sortPri === 1) { color = "#e93147"; icon = "\u{1F6A8}"; }
        else if (p.sortPri === 2) { color = "#ffd200"; icon = "\u26A0\uFE0F"; }
        else if (p.sortPri === 3) { color = "#44cf6e"; icon = "\u2705"; }
        else if (p.sortPri === 4) { color = "#086ddd"; icon = "\u2139\uFE0F"; }
        else if (p.sortPri === 100) { color = "#10b981"; icon = "\u{1F3C1}"; }
        else if (p.pct === 0) { color = "#969696"; icon = "\u{1F4AD}"; }

        html += \`    <div style="\${marginStyle}">\\n\`;
        html += \`        <div style="display: flex; justify-content: space-between; margin-bottom: 6px; font-weight: 600; font-size: 0.95em;">\\n\`;
        html += \`            <a class="internal-link" data-myworld-summary-path="\${escapeSummaryText(p.filePath)}" data-href="\${escapeSummaryText(p.filePath)}" href="\${escapeSummaryText(p.filePath)}">\${icon} \${escapeSummaryText(p.noteName)}</a>\\n\`;
        html += \`            <span style="color: \${p.pct > 0 ? color : 'var(--text-muted)'};">\${p.pct}% (\${p.planTasksDone}/\${p.planTasksTotal})</span>\\n\`;
        html += \`        </div>\\n\`;
        html += \`        <div style="position: relative; width: 100%; height: 10px; border-radius: 5px; background: var(--background-modifier-hover); overflow: hidden; box-shadow: inset 0 1px 2px rgba(0,0,0,0.1);">\\n\`;
        html += \`            <div style="width: \${p.pct}%; height: 100%; background: linear-gradient(90deg, \${color}, \${color}dd); border-radius: 5px;"></div>\\n\`;
        html += \`            <div style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; background: linear-gradient(to right, transparent calc(50% - 1px), rgba(0,0,0,0.7) calc(50% - 1px), rgba(0,0,0,0.7) calc(50% + 1px), transparent calc(50% + 1px));"></div>\\n\`;
        html += \`        </div>\\n\`;
        html += \`    </div>\\n\`;
    });
    html += \`</div>\`;
    dv.span(html);
    if (!dv.container.dataset.myworldSummaryLinks) {
        dv.container.dataset.myworldSummaryLinks = "true";
        dv.container.addEventListener("click", event => {
            const link = event.target.closest?.(".internal-link[data-myworld-summary-path]");
            if (!link) return;
            event.preventDefault();
            event.stopPropagation();
            void app.workspace.openLinkText(link.dataset.myworldSummaryPath, dv.current()?.file?.path || "", event.ctrlKey || event.metaKey);
        }, true);
    }

    // 4. \uC0C1\uD638\uC791\uC6A9 \uAC00\uB2A5\uD55C \uD0DC\uC2A4\uD06C \uB9AC\uC2A4\uD2B8 UI \uC0DD\uC131
    projects.forEach(p => {
        if (p.planTasksTotal === 0 && p.execTasks.length === 0) return;
        
        let calloutType = "note";
        let icon = "\u{1F4DD}";
        let color = "#969696";

        if (p.sortPri === 0) { calloutType = "error"; color = "#8c0028"; icon = "\u{1F525}"; }
        else if (p.sortPri === 1) { calloutType = "error"; color = "#e93147"; icon = "\u{1F6A8}"; }
        else if (p.sortPri === 2) { calloutType = "warning"; color = "#ffd200"; icon = "\u26A0\uFE0F"; }
        else if (p.sortPri === 3) { calloutType = "success"; color = "#44cf6e"; icon = "\u2705"; }
        else if (p.sortPri === 4) { calloutType = "info"; color = "#086ddd"; icon = "\u2139\uFE0F"; }
        else if (p.sortPri === 100) { calloutType = "done"; color = "#10b981"; icon = "\u{1F3C1}"; }
        
        let linkHtml = \`<a data-href="\${p.filePath}" href="\${p.filePath}" class="internal-link" target="_blank" rel="noopener" style="text-decoration: none; color: inherit;">\${p.noteName}</a>\`;
        let headerHtml = \`<div class="callout" data-callout="\${calloutType}" data-project-path="\${p.filePath}" style="--callout-color: \${color}; background-color: \${color}22; border: 1px solid \${color}66; border-left: 5px solid \${color}; margin-top: 20px; margin-bottom: 10px;">
  <div class="callout-title" dir="auto">
    <div class="callout-title-inner" style="color: \${color}; font-weight: 700;">\${icon} \${linkHtml} <span style="font-weight:normal; font-size:0.9em; opacity:0.8; color: var(--text-muted);">(\${p.pct}%)</span></div>
  </div>
</div>\`;
        dv.span(headerHtml);
        
        if (p.execTasks.length > 0) {
            dv.taskList(p.execTasks, false);
            if (dv.container.lastElementChild) {
                dv.container.lastElementChild.style.marginLeft = "25px";
                dv.container.lastElementChild.style.marginBottom = "15px";
                dv.container.lastElementChild.setAttribute("data-project-path", p.filePath);
                dv.container.lastElementChild.querySelectorAll(".task-list-item").forEach(item => {
                    if (item.querySelector(".myworld-hidden-star")) {
                        item.classList.add("myworld-task-important");
                    }
                });
            }
        } else {
            dv.span("<div style='margin-left: 25px; margin-bottom: 15px; font-size: 0.9em; color: var(--text-muted);'>\uB4F1\uB85D\uB41C \uC2E4\uD589 \uD56D\uBAA9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.</div>");
        }
    });

    setTimeout(() => {
        dv.container.querySelectorAll(".task-list-item").forEach(item => {
            if (item.querySelector(".myworld-hidden-star")) {
                item.classList.add("myworld-task-important");
            }
        });

        if (taskControlsEnabled && !dv.container.closest(".cm-editor, .markdown-source-view") && !dv.container.dataset.clickBound) {
            dv.container.dataset.clickBound = "true";

            // mousedown \uCEA1\uCC98 \uB2E8\uACC4\uC5D0\uC11C \uB9C1\uD06C \uD3EC\uCEE4\uC2A4 \uBC0F \uB124\uBE44\uAC8C\uC774\uC158 \uC6D0\uCC9C \uCC28\uB2E8
            dv.container.addEventListener('mousedown', (e) => {
                const targetEl = (e.target && e.target.closest) ? e.target : (e.target ? e.target.parentElement : null);
                const dateSpan = targetEl ? targetEl.closest('.myworld-date-clickable') : null;
                if (dateSpan) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                }
            }, true);

            // click \uCEA1\uCC98 \uB2E8\uACC4\uC5D0\uC11C \uB2EC\uB825 \uD31D\uC5C5 \uC624\uD508
            dv.container.addEventListener('click', (e) => {
                const targetEl = (e.target && e.target.closest) ? e.target : (e.target ? e.target.parentElement : null);
                const dateSpan = targetEl ? targetEl.closest('.myworld-date-clickable') : null;
                if (dateSpan) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    
                    const text = dateSpan.textContent || "";
                    const match = text.match(/\\d{4}-\\d{2}-\\d{2}/);
                    if (!match) return;
                    const dateStr = match[0];
                    
                    const li = dateSpan.closest('.task-list-item');
                    if (!li) return;
                    
                    const plugin = app.plugins.plugins["myworld-task-manager"];
                    if (plugin && plugin.openCalendarPopupForElement) {
                        plugin.openCalendarPopupForElement(dateSpan, dateStr, li);
                    }
                    return;
                }
            }, true);

            dv.container.classList.add("myworld-dv-container");
            const style = createEl("style");
            style.innerHTML = \`
                .myworld-dv-container .task-list-item { transition: background-color 0.2s ease; border-radius: 4px; padding-right: 5px; }
                .myworld-dv-container .task-list-item:hover { background-color: var(--background-modifier-hover); }
                .myworld-date-clickable { cursor: pointer !important; padding: 2px 4px; border-radius: 4px; transition: background-color 0.15s ease; }
                .myworld-date-clickable:hover { background-color: var(--background-modifier-hover); }
            \`;
            dv.container.appendChild(style);
        }
    }, 100);

} else {
    dv.paragraph("\uB4F1\uB85D\uB41C \uD504\uB85C\uC81D\uD2B8\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.");
}
});
`);
  }
  updateSettings(settings) {
    this.settings = settings;
  }
  async syncScRender({replaceExisting=false}={}) {
    const folder=this.settings.scriptsDirectory || "3. Resource/01.Tools/Obsidian tools/Scripts";
    await this.utils.ensureFolder(folder);
    const path=folder.replace(/\/+$/,"")+"/scRender.js";
    const script = this.scRenderJsContent;
    const desired="// myworld-sc-render-template:2026-10-27\n"+script;
    const manager=this.utils.fileManager;
    const file=manager.getFile(path);
    if(!file) {
      if(this.app.vault.getAbstractFileByPath(path))throw new Error("스크립트 경로가 파일이 아닙니다.");
      try {await this.app.vault.create(path,desired);return "created";}
      catch(error) {if(manager.getFile(path))return "preserved";throw error;}
    }
    const original=await manager.getActiveViewOrFileText(file);
    const normalized=original.replace(/\r/g,"");
    if(normalized===desired.replace(/\r/g,"") || normalized===script.replace(/\r/g,""))return "unchanged";
    if(!replaceExisting)return "preserved";
    await this.utils.documentBackups.save('script',{path,content:original,created:new Date().toISOString()});
    await manager.saveIfChanged(file,original,desired,{normalize:false});
    return "updated";
  }
  replacePlaceholder(template, replacements) {
    let result = template;
    for (const [key, value] of Object.entries(replacements)) {
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), value);
    }
    return result;
  }
  getScheduleTemplateContent(isKo) {
    let content = isKo ? defaultScheduleText_ko : defaultScheduleText_en;
    content = content.replace("{{YEAR}}", (/* @__PURE__ */ new Date()).getFullYear().toString());
    return content;
  }
  async createDefaultTemplatesFolderAndFiles(templatesDir) {
    await this.utils.ensureFolder(templatesDir);
    const projectPath_ko = `${templatesDir}/01.\uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D\uC11C \uD15C\uD50C\uB9BF.md`;
    const projectPath_en = `${templatesDir}/01.Project Plan Template.md`;
    const defaultProjectText_ko = `---
\uC791\uC131\uC77C: "2000-01-01T00:00"
\uC218\uC815\uC77C: "2000-01-01T00:00"
---
# \uC2E4\uD589
- [ ] \uBA54\uC778 \uC2A4\uCF00\uC904\uC758 \`# Project \u2699\uFE0F\` \uBC84\uD2BC \uD31D\uC5C5\uC744 \uC5F4\uAC70\uB098, \uD558\uB2E8\uC758 '\uACC4\uD68D' \uAD6C\uC5ED\uC5D0\uC11C \u2B06\uFE0F \uBC84\uD2BC\uC744 \uB20C\uB7EC \uC911\uC694\uD55C \uD575\uC2EC \uD0DC\uC2A4\uD06C\uB97C \uC774\uACF3\uC73C\uB85C \uC804\uB2EC\uD558\uC138\uC694. \u{1F4C5}

# \uAC1C\uC694
- \uAE30\uD55C : \u{1F4C5} 2099-12-31 ~ \u{1F4C5} 2099-12-31
- \uBAA9\uD45C : \uD504\uB85C\uC81D\uD2B8\uAC00 \uB2EC\uC131\uD558\uACE0\uC790 \uD558\uB294 \uAD81\uADF9\uC801\uC778 \uBAA9\uD45C\uB97C \uD55C \uC904\uB85C \uC120\uBA85\uD558\uAC8C \uC791\uC131\uD558\uC138\uC694.

# \uACC4\uD68D
> **${t("progress_label", this.settings.language)}**: **${t("progress_need_write", this.settings.language)}**
- [ ] \uC774\uACF3\uC740 \uD504\uB85C\uC81D\uD2B8\uC758 \uC138\uBD80 \uB85C\uB4DC\uB9F5, \uBD84\uC11D \uD56D\uBAA9, \uBC31\uC5D4\uB4DC/\uD504\uB860\uD2B8\uC5D4\uB4DC \uD0DC\uC2A4\uD06C\uB97C \uC790\uC720\uB86D\uAC8C \uC218\uB9BD\uD558\uACE0 \uC218\uC815\uD558\uB294 \uACF5\uAC04\uC785\uB2C8\uB2E4. \u{1F4C5} 2026-07-14 ^step1
- [ ] \uD56D\uBAA9 \uC6B0\uCE21\uC758 \u2B06\uFE0F(\uBCF5\uC0AC) \uBC84\uD2BC\uC744 \uD074\uB9AD\uD558\uBA74 \uC0C1\uB2E8 \`# \uC2E4\uD589\` \uC601\uC5ED\uC73C\uB85C \uBE60\uB974\uAC8C \uC62C\uB824\uBCF4\uB0B4 \uBA54\uC778 \uC2A4\uCF00\uC904 \uB178\uD2B8\uC5D0 \uC989\uC2DC \uB178\uCD9C\uB429\uB2C8\uB2E4. ^step2

# \uC138\uBD80 \uC0AC\uD56D
\uC774\uACF3\uC5D0\uB294 \uD504\uB85C\uC81D\uD2B8\uC758 \uC138\uBD80 \uBA54\uBAA8, \uD68C\uC758\uB85D, \uC544\uD0A4\uD14D\uCC98 \uBD84\uC11D \uC790\uB8CC, \uCC38\uACE0 \uB9C1\uD06C \uB4F1\uC744 \uC790\uC720\uB86D\uAC8C \uC11C\uC220\uD558\uC138\uC694.
`;
    const defaultProjectText_en = `---
Created: "2000-01-01T00:00"
Modified: "2000-01-01T00:00"
---
# Execution
- [ ] Open the \`# Project \u2699\uFE0F\` popup on your main schedule, or click the \u2B06\uFE0F button under 'Plan' below to send tasks here. \u{1F4C5}

# Overview
- Deadline : \u{1F4C5} 2099-12-31 ~ \u{1F4C5} 2099-12-31
- Goal : Write a clear, one-line objective that this project aims to achieve.

# Plan
> **Progress**: **\u{1F6A8} Needs writing!**
- [ ] Freely document and edit your roadmap, analysis tasks, and milestones here. \u{1F4C5} 2026-07-14 ^step1
- [ ] Click the \u2B06\uFE0F (Copy to Execution) button next to a task to send it to \`# Execution\` for main schedule visibility. ^step2

# Details
Freely write notes, reference materials, architecture docs, and meeting minutes here.
`;
    if (!this.app.vault.getAbstractFileByPath(projectPath_ko))
      await this.app.vault.create(projectPath_ko, defaultProjectText_ko);
    if (!this.app.vault.getAbstractFileByPath(projectPath_en))
      await this.app.vault.create(projectPath_en, defaultProjectText_en);
    const projectGuidePath_ko = `${templatesDir}/02.\uD504\uB85C\uC81D\uD2B8_\uB178\uD2B8_\uC791\uC131_\uAC00\uC774\uB4DC.md`;
    const projectGuidePath_en = `${templatesDir}/02.Project_Note_Guide.md`;
    const projectGuideText_ko = `# \u{1F4D8} \uD504\uB85C\uC81D\uD2B8 \uB178\uD2B8 \uC791\uC131 \uBC0F \uAD00\uB9AC \uAC00\uC774\uB4DC (v1.0.101)

\uC774 \uBB38\uC11C\uB294 \uD504\uB85C\uC81D\uD2B8 \uB178\uD2B8\uC5D0\uC11C **'\uC5B4\uB5BB\uAC8C \uC790\uC720\uB86D\uAC8C \uACC4\uD68D\uC744 \uC218\uB9BD\uD558\uACE0, \uBAA8\uB2EC \uD31D\uC5C5\uC73C\uB85C \uBA54\uC778 \uC2A4\uCF00\uC904\uACFC \uC190\uC27D\uAC8C \uC5F0\uB3D9\uD558\uB294\uC9C0'**\uB97C \uC54C\uB824\uC8FC\uB294 \uAC00\uC774\uB4DC\uC785\uB2C8\uB2E4.

---

## \u{1F3AF} \uD575\uC2EC \uC0AC\uC6A9 \uBC29\uBC95 (\uC6D0\uC2A4\uD1B1 \u2699\uFE0F \uBAA8\uB2EC & \u2B06\uFE0F \uACC4\uD68D \uBCF5\uC0AC)

1. **\uC2A4\uCF00\uC904 \uBB38\uC11C\uB294 \uD31D\uC5C5 \uBAA8\uB2EC\uB85C 100% \uC6D0\uC2A4\uD1B1 \uC218\uC815**:
   - \uC2A4\uCF00\uC904 \uBB38\uC11C\uC758 \uB9C8\uD06C\uB2E4\uC6B4\uC744 \uC9C1\uC811 \uACE0\uCE60 \uD544\uC694 \uC5C6\uC774, \uBA54\uC778 \uC2A4\uCF00\uC904\uC758 **\`# Project \u2699\uFE0F\` \uBC84\uD2BC**\uC744 \uB204\uB974\uBA74 \uBAA8\uB4E0 \uD65C\uC131 \uD504\uB85C\uC81D\uD2B8\uC758 \uC2E4\uD589 \uD56D\uBAA9\uC774 \uD55C\uB208\uC5D0 \uC138\uB85C\uB85C \uB098\uC5F4\uB429\uB2C8\uB2E4.
   - \uD31D\uC5C5\uC5D0\uC11C \uC2E4\uD589 \uD56D\uBAA9\uC744 \uC190\uC27D\uAC8C \uCD94\uAC00/\uC218\uC815/\uC0AD\uC81C/\uC21C\uC11C \uC774\uB3D9\uD558\uACE0 **\`[\u{1F4BE} \uD504\uB85C\uC81D\uD2B8 \uC800\uC7A5 \uBC0F \uB3D9\uAE30\uD654]\`** \uBC84\uD2BC \uD558\uB098\uB85C \uC77C\uAD04 \uBC18\uC601\uD569\uB2C8\uB2E4.

2. **\`# \uACC4\uD68D\` (Plan) \uAD6C\uC5ED \u2014 \uC790\uC720\uB85C\uC6B4 \uB85C\uB4DC\uB9F5 \uC218\uB9BD**:
   - \uD504\uB85C\uC81D\uD2B8 \uD558\uB2E8\uC758 **\`# \uACC4\uD68D\`** \uC601\uC5ED\uC740 \uC0AC\uC6A9\uC790\uAC00 \uC138\uBD80 \uBD84\uC11D \uD56D\uBAA9, \uAC1C\uBC1C \uB2E8\uACC4, \uBC31\uC5D4\uB4DC/\uD504\uB860\uD2B8\uC5D4\uB4DC \uC791\uC5C5 \uB4F1\uC744 **\uC790\uC720\uB86D\uAC8C \uC218\uB9BD\uD558\uACE0 \uACE0\uCE58\uB294 \uC804\uC6A9 \uACF5\uAC04**\uC785\uB2C8\uB2E4.
   - \uACC4\uD68D \uD56D\uBAA9 \uC6B0\uCE21\uC5D0 \uBD99\uC740 **\u2B06\uFE0F (\uC2E4\uD589 \uD0ED \uBCF5\uC0AC) \uBC84\uD2BC**\uC744 \uB204\uB974\uBA74 \uCD5C\uC0C1\uB2E8 **\`# \uC2E4\uD589\` \uD0ED\uC73C\uB85C \uC790\uB3D9 \uBCF5\uC0AC**\uB418\uC5B4 \uBA54\uC778 \uC2A4\uCF00\uC904 \uB178\uD2B8\uC5D0 \uC989\uC2DC \uB178\uCD9C\uB429\uB2C8\uB2E4.

3. **D-Day \uD14C\uB450\uB9AC \uC2DC\uAC01\uD654 & \uBD80\uBAA8 \uB9C8\uAC10\uC77C \uC0C1\uC18D**:
   - \uC9C0\uC800\uBD84\uD55C \uBB38\uAD6C \uC5C6\uC774 **\uD14D\uC2A4\uD2B8 \uBC15\uC2A4 \uD14C\uB450\uB9AC \uC0C9\uC0C1\uB9CC** exact D-Day \uC0C9\uC0C1(\u{1F534} \uC624\uB298/\uC9C0\uC5F0, \u{1F7E1} D-1, \u{1F7E2} D-2, \u{1F535} D-3 \uB4F1)\uC73C\uB85C \uAE54\uB054\uD558\uAC8C \uC5F0\uB3D9\uB429\uB2C8\uB2E4.
   - \uC790\uC2DD \uD0DC\uC2A4\uD06C\uB294 **\uC9C1\uACC4 \uBD80\uBAA8 \uD0DC\uC2A4\uD06C\uC758 \uB9C8\uAC10\uC77C\uC744 \uC790\uB3D9\uC73C\uB85C \uC5ED\uCD94\uC801 \uC0C1\uC18D**\uBC1B\uC544 \uB3D9\uC77C\uD55C \uAE34\uAE09\uB3C4 \uD14C\uB450\uB9AC\uAC00 \uC801\uC6A9\uB429\uB2C8\uB2E4.

---

## \u{1F4A1} \uC694\uC57D: \uC601\uC5ED\uBCC4 \uC5ED\uD560
- **# \uAC1C\uC694**: \uAE30\uD55C(\`- \uAE30\uD55C : \u{1F4C5} 2026-07-01 ~ \u{1F4C5} 2026-12-31\`) \uBC0F \uD575\uC2EC \uBAA9\uD45C\uB97C \uC801\uB294 \uACF3\uC785\uB2C8\uB2E4.
- **# \uACC4\uD68D**: \uB85C\uB4DC\uB9F5\uACFC \uC138\uBD80 \uC791\uC5C5\uC744 \uC790\uC720\uB86D\uAC8C \uB098\uC5F4\uD558\uACE0 \uC218\uC815\uD558\uB294 \uACF5\uAC04\uC785\uB2C8\uB2E4. (\u2B06\uFE0F \uBC84\uD2BC\uC73C\uB85C \uC2E4\uD589 \uD0ED \uBCF5\uC0AC)
- **# \uC2E4\uD589**: \uBA54\uC778 \uC2A4\uCF00\uC904\uC758 **\`# Project \u2699\uFE0F\` \uBAA8\uB2EC**\uC744 \uD1B5\uD574 \uC6D0\uC2A4\uD1B1\uC73C\uB85C \uAD00\uB9AC\uB418\uB294 \uC2E4\uCC9C \uC791\uC5C5 \uAD6C\uC5ED\uC785\uB2C8\uB2E4.
- **# \uC138\uBD80 \uC0AC\uD56D**: \uD68C\uC758\uB85D, \uC544\uD0A4\uD14D\uCC98 \uBD84\uC11D, \uCC38\uACE0 \uB9C1\uD06C \uB4F1\uC744 \uD3B8\uD558\uAC8C \uC801\uC5B4\uB450\uC2DC\uBA74 \uB429\uB2C8\uB2E4.
`;
    const projectGuideText_en = `# \u{1F4D8} Project Note & Task Management Guide (v1.0.101)

This document explains **how to freely plan roadmap tasks and manage execution via GUI popups**.

---

## \u{1F3AF} Core Principles (One-stop \u2699\uFE0F Modal & \u2B06\uFE0F Plan Copy)

1. **One-stop GUI Schedule Management**:
   - No need to edit raw markdown text manually. Click the **\`# Project \u2699\uFE0F\` button** on your schedule note to manage all active project execution tasks in a single popup window.
   - Easily add, edit, delete, or reorder tasks, and click **\`[Save & Sync]\`** to update all notes instantly.

2. **\`# Plan\` Section \u2014 Freely Editable Roadmap**:
   - The **\`# Plan\`** area is your personal space to freely outline milestones, technical analysis, and roadmap steps.
   - Click the **\u2B06\uFE0F (Copy to Execution) button** next to any planned task to copy it up to the **\`# Execution\`** section for main schedule visibility.

3. **D-Day Border Visualization & Date Inheritance**:
   - Clear urgency border colors (\u{1F534} Today/Overdue, \u{1F7E1} D-1, \u{1F7E2} D-2, \u{1F535} D-3) without clutter.
   - Indented child tasks automatically inherit their parent's deadline for consistent border colors.

---

## \u{1F4A1} Summary: Section Roles
- **# Overview**: Write target deadlines and main objectives here.
- **# Plan**: Freely outline and edit detailed roadmaps here (click \u2B06\uFE0F to copy to Execution).
- **# Execution**: Managed seamlessly via the **\`# Project \u2699\uFE0F\` modal** on your main schedule.
- **# Details**: Document meeting notes, links, and reference materials freely.
`;
    if (!this.app.vault.getAbstractFileByPath(projectGuidePath_ko))
      await this.app.vault.create(projectGuidePath_ko, projectGuideText_ko);
    if (!this.app.vault.getAbstractFileByPath(projectGuidePath_en))
      await this.app.vault.create(projectGuidePath_en, projectGuideText_en);
  }
  async setupParaStructure() {
    let createdCount = 0;
    const paraDirs = ["0. Inbox", "1. Project", "2. Area", "3. Resource", "4. Archive", "10.File"];
    for (const dir of paraDirs) {
      await this.utils.ensureFolder(dir);
    }
    const guidePath_ko = "0. Inbox/00.\uC9C0\uC2DD\uAD00\uB9AC_\uC2DC\uC2A4\uD15C_\uD1B5\uD569_\uAC00\uC774\uB4DC.md";
    const guidePath_en = "0. Inbox/00.Knowledge_Management_System_Guide.md";
    const guideContent_en = `# \u{1F9E0} Second Brain: Integrated Knowledge Management System Guide

This Obsidian environment is set up to systematically manage fragmented tasks and knowledge.
Our knowledge management ecosystem operates in 3 main stages: **[Collection (Inbox)] \u27A1\uFE0F [Classification & Action (PARA)] \u27A1\uFE0F [Permanent Knowledge (Zettelkasten)]**.

---

## \u{1F4E5} Stage 1: Collection (0. Inbox)
The \`0. Inbox\` folder where you are viewing this document is **the waiting area (station) where all raw thoughts and memos pass through first**.
- **\u{1F4A1} Usage Principles**
  - **Quick Collection**: Collect any memos or web clippings that come to mind here regardless of format.
  - **Periodic Emptying**: Review the notes in this folder once a day or once a week, move them to appropriate folders (Project, Area, Resource, Zettelkasten, etc.), and keep this folder empty.

---

## \u{1F3D7}\uFE0F Stage 2: Classification & Action (PARA System)
Among the filtered information from the Inbox, items that involve **'a certain purpose or action'** are classified into 4 categories according to Tiago Forte's PARA framework.

### 1\uFE0F\u20E3 1. Project
- **Definition**: Short-term tasks with clear goals and **deadlines**.
- **\u{1F4A1} Usage Principles**
  - **Short-term Focus**: Manage projects with specific completion schedules by making them independent nodes.
  - **Linked Management**: Actively track deadlines by linking task lists and D-Day markers.
  - **Archive Transfer**: When a project is completed or suspended, immediately move it to the \`4. Archive\` folder.

### 2\uFE0F\u20E3 2. Area
- **Definition**: Areas with no deadlines, but which require **continuous maintenance and management of standards** in life or work.

### 3\uFE0F\u20E3 3. Resource
- **Definition**: Interests or external knowledge databases that are not immediately needed for current tasks, but **may be useful in the future**.

### 4\uFE0F\u20E3 4. Archive
- **Definition**: A historical repository preserving items from the above three folders that are **no longer active or have been completed**.

---

## \u2699\uFE0F One-Stop \u2699\uFE0F Modal Controls
- **\u2699\uFE0F Todo Modal**: Click \u2699\uFE0F next to \`# Todo\` to manage tasks, order, dates, and indents without touching raw markdown.
- **\u2699\uFE0F Routine Modal**: Click \u2699\uFE0F next to \`# Routine\` to safely manage routine categories and items.
- **\u2699\uFE0F Project Modal**: Click \u2699\uFE0F next to \`# Project\` to view all active project tasks at a glance, edit them, and sync instantly.
`;
    const guideContent_ko = `# \u{1F9E0} \uC81C2\uC758 \uB450\uB1CC: \uD1B5\uD569 \uC9C0\uC2DD \uAD00\uB9AC \uC2DC\uC2A4\uD15C \uAC00\uC774\uB4DC

\uC774 \uC635\uC2DC\uB514\uC5B8 \uD658\uACBD\uC740 \uD30C\uD3B8\uD654\uB41C \uD560 \uC77C\uACFC \uC9C0\uC2DD\uB4E4\uC744 \uCCB4\uACC4\uC801\uC73C\uB85C \uAD00\uB9AC\uD558\uAE30 \uC704\uD574 \uC138\uD305\uB418\uC5C8\uC2B5\uB2C8\uB2E4.
\uC6B0\uB9AC\uC758 \uC9C0\uC2DD \uAD00\uB9AC \uC0DD\uD0DC\uACC4\uB294 \uD06C\uAC8C **[\uC218\uC9D1(Inbox)] \u27A1\uFE0F [\uBD84\uB958 \uBC0F \uD589\uB3D9(PARA)] \u27A1\uFE0F [\uC601\uAD6C \uC9C0\uC2DD\uD654(Zettelkasten)]** \uC758 3\uB2E8\uACC4 \uD750\uB984\uC73C\uB85C \uAD74\uB7EC\uAC11\uB2C8\uB2E4.

---

## \u{1F4E5} 1\uB2E8\uACC4: \uC218\uC9D1 (0. Inbox)
\uC9C0\uAE08 \uC774 \uBB38\uC11C\uB97C \uBCF4\uACE0 \uACC4\uC2E0 \`0. Inbox\` \uD3F4\uB354\uB294 **\uBAA8\uB4E0 \uB0A0\uAC83\uC758 \uC0DD\uAC01\uACFC \uBA54\uBAA8\uB4E4\uC774 \uAC00\uC7A5 \uBA3C\uC800 \uAC70\uCCD0\uAC00\uB294 \uB300\uAE30\uC18C(\uC815\uAC70\uC7A5)**\uC785\uB2C8\uB2E4.
- **\u{1F4A1} \uD65C\uC6A9 \uC6D0\uCE59**
  - **\uBE60\uB978 \uC218\uC9D1**: \uD615\uC2DD\uC744 \uB530\uC9C0\uC9C0 \uC54A\uACE0 \uC0DD\uAC01\uB098\uB294 \uBA54\uBAA8, \uC6F9 \uD074\uB9AC\uD551 \uC790\uB8CC \uB4F1\uC744 \uBB34\uC870\uAC74 \uC5EC\uAE30\uC5D0 \uC218\uC9D1\uD569\uB2C8\uB2E4.
  - **\uC8FC\uAE30\uC801 \uBE44\uC6B0\uAE30**: \uD558\uB8E8\uC5D0 \uD55C \uBC88 \uB610\uB294 \uC77C\uC8FC\uC77C\uC5D0 \uD55C \uBC88\uC529 \uC774 \uD3F4\uB354\uC758 \uB178\uD2B8\uB4E4\uC744 \uAC80\uD1A0\uD558\uC5EC \uC801\uC808\uD55C \uD3F4\uB354\uB85C \uC774\uB3D9\uC2DC\uD0B5\uB2C8\uB2E4.

---

## \u{1F3D7}\uFE0F 2\uB2E8\uACC4: \uBD84\uB958 \uBC0F \uD589\uB3D9 (PARA \uC2DC\uC2A4\uD15C)

### 1\uFE0F\u20E3 1. Project (\uD504\uB85C\uC81D\uD2B8)
- **\uC815\uC758**: \uBA85\uD655\uD55C \uBAA9\uD45C\uC640 **\uB370\uB4DC\uB77C\uC778(\uB9C8\uAC10\uC77C)**\uC774 \uC788\uB294 \uB2E8\uAE30\uC801\uC778 \uC791\uC5C5\uB4E4.
- **\u{1F4A1} \uD65C\uC6A9 \uC6D0\uCE59**
  - \uBA54\uC778 \uC2A4\uCF00\uC904\uC758 **\`# Project \u2699\uFE0F\` \uBC84\uD2BC \uD31D\uC5C5**\uC744 \uC774\uC6A9\uD558\uC5EC 100% \uC6D0\uC2A4\uD1B1\uC73C\uB85C \uC2E4\uD589 \uD56D\uBAA9\uC744 \uD30C\uC545\uD558\uACE0 \uC77C\uAD04 \uB3D9\uAE30\uD654\uD569\uB2C8\uB2E4.
  - \uD504\uB85C\uC81D\uD2B8 \uB178\uD2B8 \uD558\uB2E8\uC758 **\`# \uACC4\uD68D\`** \uAD6C\uC5ED\uC740 \uB85C\uB4DC\uB9F5\uACFC \uC138\uBD80 \uBD84\uC11D \uB0B4\uC6A9\uC744 **\uC790\uC720\uB86D\uAC8C \uC218\uB9BD\uD558\uACE0 \uC218\uC815**\uD558\uBA70, **\`\u2B06\uFE0F\` \uBCF5\uC0AC \uBC84\uD2BC**\uC73C\uB85C \uC2E4\uD589 \uD0ED\uC5D0 \uBE60\uB974\uAC8C \uC804\uC1A1\uD569\uB2C8\uB2E4.

---

## \u2699\uFE0F \uD5E4\uB354 \uBC84\uD2BC \uD31D\uC5C5 \uC870\uC791\uBC95 \uC694\uC57D
- **\u2699\uFE0F Todo \uAD00\uB9AC**: \`# Todo\` \uC606 \u2699\uFE0F \uBC84\uD2BC\uC744 \uD074\uB9AD\uD558\uC5EC \uD560 \uC77C, \uB9C8\uAC10\uC77C, \uC21C\uC11C(\`Alt+\u2191/\u2193\`), \uB4E4\uC5EC\uC4F0\uAE30\uB97C \uC6D0\uC2A4\uD1B1\uC73C\uB85C \uAD00\uB9AC\uD569\uB2C8\uB2E4.
- **\u2699\uFE0F \uB8E8\uD2F4 \uAD00\uB9AC**: \`# \uB8E8\uD2F4\` \uC606 \u2699\uFE0F \uBC84\uD2BC\uC744 \uD074\uB9AD\uD558\uC5EC \uB8E8\uD2F4 \uCE74\uD14C\uACE0\uB9AC/\uD56D\uBAA9\uC744 \uC548\uC804\uD558\uAC8C \uAD00\uB9AC\uD569\uB2C8\uB2E4.
- **\u2699\uFE0F \uD504\uB85C\uC81D\uD2B8 \uAD00\uB9AC**: \`# Project\` \uC606 \u2699\uFE0F \uBC84\uD2BC\uC744 \uD074\uB9AD\uD558\uC5EC \uBAA8\uB4E0 \uD65C\uC131 \uD504\uB85C\uC81D\uD2B8\uC758 \uC2E4\uD589 \uD56D\uBAA9\uC744 \uD55C\uB208\uC5D0 \uC77C\uAD04 \uD3B8\uC9D1\uD558\uACE0 \uC800\uC7A5\uD569\uB2C8\uB2E4.
- **\u2600\uFE0F \uC77C\uAC04 \uB9C8\uAC10 (Daily Reset)**: \uD558\uB8E8 \uAE30\uB85D\uC744 \uB9C8\uC2A4\uD130 \uD45C\uC5D0 \uC801\uC7AC\uD558\uACE0 \uB0B4\uC77C \uB8E8\uD2F4\uC744 \uB9AC\uC14B\uD569\uB2C8\uB2E4.
`;
    if (!this.app.vault.getAbstractFileByPath(guidePath_ko)) {
      await this.app.vault.create(guidePath_ko, guideContent_ko);
      createdCount++;
    }
    if (!this.app.vault.getAbstractFileByPath(guidePath_en)) {
      await this.app.vault.create(guidePath_en, guideContent_en);
      createdCount++;
    }
    return createdCount;
  }
  async setupZettelkastenStructure() {
    let createdCount = 0;
    const zettelDirs = [
      "5. Zettelkasten",
      "5. Zettelkasten/01.Fleeting",
      "5. Zettelkasten/02.Literature",
      "5. Zettelkasten/03.Permanent"
    ];
    for (const dir of zettelDirs) {
      const existed=!!this.app.vault.getAbstractFileByPath(dir);
      await this.utils.ensureFolder(dir);
      if(!existed && this.app.vault.getAbstractFileByPath(dir))createdCount++;
    }
    return createdCount;
  }
};
var defaultScheduleText_ko = `---
\uC791\uC131\uC77C: "{{YEAR}}-01-01T00:00"
\uC218\uC815\uC77C: "{{YEAR}}-01-01T00:00"
---
# Todo

# \uB8E8\uD2F4
> **[\uB8E8\uD2F4 \uCCB4\uD06C\uB9AC\uC2A4\uD2B8]**

# \uD504\uB85C\uC81D\uD2B8

# \uCCB4\uD06C\uB9AC\uC2A4\uD2B8
`;
var defaultScheduleText_en = `---
Created: "{{YEAR}}-01-01T00:00"
Modified: "{{YEAR}}-01-01T00:00"
---
# Todo

# Routine
> **[Routine Checklist]**

# Project

# Checklist
`;

