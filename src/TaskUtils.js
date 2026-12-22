// src/TaskUtils.ts
var TaskUtils = class {
  constructor(app, settings, dateManager, fileManager) {
    __publicField(this, "app");
    __publicField(this, "settings");
    __publicField(this, "dateManager");
    __publicField(this, "fileManager");
    __publicField(this, "overlayEl", null);
    __publicField(this, "boundWindow", null);
    __publicField(this, "keydownHandler", (e) => {
      e.stopPropagation();
      e.preventDefault();
    });
    __publicField(this, "issuedIds", /* @__PURE__ */ new Set());
    this.app = app;
    this.settings = settings;
    this.dateManager = dateManager;
    this.fileManager = fileManager;
  }
  showLoadingOverlay(message) {
    if (this.overlayEl)
      return;
    this.overlayEl = activeDocument.body.createDiv({ cls: "myworld-loading-overlay" });
    this.overlayEl.createDiv({ cls: "myworld-spinner" });
    this.overlayEl.createDiv({ text: message });
    this.boundWindow = activeDocument.defaultView || window;
    this.boundWindow.addEventListener("keydown", this.keydownHandler, { capture: true });
    this.boundWindow.addEventListener("keypress", this.keydownHandler, { capture: true });
    this.boundWindow.addEventListener("keyup", this.keydownHandler, { capture: true });
  }
  hideLoadingOverlay() {
    if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }
    if (this.boundWindow) {
      this.boundWindow.removeEventListener("keydown", this.keydownHandler, { capture: true });
      this.boundWindow.removeEventListener("keypress", this.keydownHandler, { capture: true });
      this.boundWindow.removeEventListener("keyup", this.keydownHandler, { capture: true });
      this.boundWindow = null;
    }
  }
  getRegex() {
    return REGEX;
  }
  getMarkerPri() {
    return MARKER_PRI;
  }
  getEmojiMap() {
    return EMOJI_MAP;
  }
  getAdjustedNow() {
    return this.dateManager.getAdjustedNow();
  }
  preprocessContent(content) {
    if (!content)
      return "";
    return content.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  }
  getCache(file) {
    return this.app.metadataCache.getFileCache(file);
  }
  hasSection(file, sectionName, level = 1) {
    const cache = this.getCache(file);
    if (!cache || !cache.headings)
      return true;
    return cache.headings.some((h) => h.heading === sectionName && h.level === level);
  }
  getSectionRange(fileOrContent, sectionName, level = 1, fallbackLines = null) {
    if (typeof fileOrContent === "string") {
      let escapedSectionName = sectionName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (sectionName === "# \uD1B5\uACC4" || sectionName === "# Stats")
        escapedSectionName = "# (\uD1B5\uACC4|Stats)";
      else if (sectionName === "# \uCCB4\uD06C\uB9AC\uC2A4\uD2B8" || sectionName === "# Checklist")
        escapedSectionName = "# (\uCCB4\uD06C\uB9AC\uC2A4\uD2B8|Checklist)";
      else if (sectionName === "# \uACC4\uD68D" || sectionName === "# Plan")
        escapedSectionName = "# (?:📅[ \\t]*)?(\uACC4\uD68D|Plan)";
      else if (sectionName === "# \uC2E4\uD589" || sectionName === "# Execution")
        escapedSectionName = "# (?:🏃‍♂️[ \\t]*)?(\uC2E4\uD589|Execution)";
      else if (sectionName === "# \uAC1C\uC694" || sectionName === "# Overview")
        escapedSectionName = "# (\uAC1C\uC694|Overview)";
      const hLevel = (sectionName.match(/^#+/) || ["#"])[0].length;
      const matches = new RegExp(`^${escapedSectionName}$`, "i");
      const bodyStart = frontmatterEnd(fileOrContent);
      const lines = fileOrContent.slice(bodyStart).split("\n");
      const visible = documentHeadingLines(lines);
      let start = -1, offset = bodyStart;
      for (let index=0;index<lines.length;index++) {
        const heading = markdownHeading(visible[index]);
        if (heading && heading.level <= hLevel) {
          if (start >= 0) return {start,end:offset-1-Number(lines[index-1]?.endsWith("\r"))};
          if (heading.level === hLevel && matches.test(`${"#".repeat(hLevel)} ${heading.title}`)) start=offset;
        }
        offset += lines[index].length + 1;
      }
      return start<0 ? null : {start,end:fileOrContent.length};
    }
    if (!(fileOrContent instanceof import_obsidian6.TFile))
      return null;
    const file = fileOrContent;
    let useFallback = false;
    const cache = this.getCache(file);
    if (cache && cache.headings) {
      const hIdx = cache.headings.findIndex((h) => h.heading === sectionName && h.level === level);
      if (hIdx !== -1) {
        const startLine = cache.headings[hIdx].position.start.line;
        if (fallbackLines) {
          const prefix = "#".repeat(level) + " " + sectionName;
          if (!fallbackLines[startLine] || !fallbackLines[startLine].startsWith(prefix)) {
            useFallback = true;
          }
        }
        if (!useFallback) {
          let endLine = -1;
          for (let i = hIdx + 1; i < cache.headings.length; i++) {
            if (cache.headings[i].level <= level) {
              endLine = cache.headings[i].position.start.line;
              break;
            }
          }
          return { startLine, endLine };
        }
      }
    }
    if ((fallbackLines || useFallback) && fallbackLines !== null) {
      const prefix = "#".repeat(level) + " " + sectionName;
      let startLine = fallbackLines.findIndex((l) => l.startsWith(prefix));
      if (startLine === -1)
        return null;
      let endLine = -1;
      const stopRegex = new RegExp(`^#{1,${level}}\\s`);
      for (let i = startLine + 1; i < fallbackLines.length; i++) {
        if (stopRegex.test(fallbackLines[i])) {
          endLine = i;
          break;
        }
      }
      return { startLine, endLine };
    }
    return null;
  }
  getMonthlyArchivePath(dateMoment) {
    const root = this.settings.archiveDirectory;
    const yyyy = dateMoment.format("YYYY");
    const quarter = `Q${dateMoment.quarter()}`;
    const mm = dateMoment.format("MM");
    const yyyy_mm = dateMoment.format("YYYY-MM");
    return {
      folder: `${root}/${yyyy}/${quarter}/${mm}`,
      path: `${root}/${yyyy}/${quarter}/${mm}/${yyyy_mm}.md`,
      fileName: `${yyyy_mm}.md`
    };
  }
  getWeeklyArchivePath(dateMoment) {
    const root = this.settings.archiveDirectory;
    const gggg = dateMoment.format("GGGG");
    const weekStr = dateMoment.format("GGGG-[W]WW");
    return {
      folder: `${root}/${gggg}/Weekly`,
      path: `${root}/${gggg}/Weekly/${weekStr}.md`,
      fileName: `${weekStr}.md`
    };
  }
  projectBlockIdSet(content, file) {
    const projectFiles = this.getProjectFiles();
    const usedIds = new Set();
    for (const project of projectFiles.length ? projectFiles : [file]) {
      for (const id of Object.keys(this.getCache(project)?.blocks || {})) usedIds.add(id);
    }
    // The note can have changed before Obsidian refreshes its metadata cache.
    for (const line of withoutFencedTasks(content.split("\n"))) {
      const match = line.match(/(?:^|\s)\^([a-zA-Z0-9-]+)\s*$/);
      if (match) usedIds.add(match[1]);
    }
    return usedIds;
  }
  generateBlockId(filesToCheck = [], usedIds) {
    let id;
    let isDuplicate;
    let maxAttempts = 100;
    do {
      id = Math.random().toString(36).substring(2, 8).padEnd(6, "0");
      isDuplicate = Boolean(usedIds?.has(id));
      for (const file of filesToCheck) {
        const cache = this.getCache(file);
        if (cache && cache.blocks && cache.blocks[id]) {
          isDuplicate = true;
          break;
        }
      }
      if (!isDuplicate && this.issuedIds.has(id)) {
        isDuplicate = true;
      }
      maxAttempts--;
    } while (isDuplicate && maxAttempts > 0);
    if (isDuplicate) {
      throw new Error("중복되지 않는 작업 식별자를 만들지 못했습니다. 다시 시도해 주세요.");
    }
    if (this.issuedIds.size >= 1e3) {
      const firstKey = this.issuedIds.values().next().value;
      if (firstKey !== void 0)
        this.issuedIds.delete(firstKey);
    }
    this.issuedIds.add(id);
    usedIds?.add(id);
    return id;
  }
  extractIdAndText(rawText) {
    if (!rawText)
      return { text: "", id: null };
    const m = rawText.match(REGEX.EXTRACT_ID);
    if (!m)
      return { text: rawText, id: null };
    const text = m[1].trim();
    return { text, id: m[2] || null };
  }
  replaceSection(content, headerName, newBody) {
    const range = this.getSectionRange(content, headerName);
    if (!range) {
      return content.trimEnd() + "\n\n" + headerName + "\n" + newBody.trimEnd() + "\n";
    }
    return content.substring(0, range.start) + headerName + "\n" + newBody.trimEnd() + "\n\n" + content.substring(range.end).trimStart();
  }
  getMarker(dateStr, today) {
    if (!dateStr)
      return "";
    const match = dateStr.match(REGEX.DATE_LABEL);
    if (!match)
      return "";
    const cleanDateStr = match[0].replace("\u{1F4C5}", "").trim();
    const momentFn = window.moment;
    if (momentFn) {
      const targetM = momentFn(cleanDateStr).startOf("day");
      const todayM = momentFn(today).startOf("day");
      const diffDays = targetM.diff(todayM, "days");
      if (diffDays < 0)
        return "[!] ";
      return "[D] ";
    }
    const parts = cleanDateStr.split("-");
    const targetDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const diff = Math.floor((targetDate.getTime() - todayDate.getTime()) / (1e3 * 60 * 60 * 24));
    if (diff < 0)
      return "[!] ";
    return "[D] ";
  }
  filterResetTasks(lines, isReset, {preserveTaskIds,linkedCompletedIds} = {}) {
    const {rows,byLine,comments}=markdownListOutline(lines);
    const preserved=new Set();
    if (preserveTaskIds?.size) {
      for (const row of rows) {
        if (!preserveTaskIds.has(executionPlanId(readTaskMetadata(row.text)))) continue;
        for (let parent=row;parent && !preserved.has(parent.lineIndex);parent=parent.parent) preserved.add(parent.lineIndex);
      }
    }
    const resetRepeatingLine = (line) => {
      const date = readTaskMetadata(line).date;
      const opened = changeTaskMarker(line," ");
      if (!date) return opened;
      const nextDate = window.moment(date,"YYYY-MM-DD",true).add(1,"day");
      return nextDate.isValid() ? replaceTaskDateToken(opened,nextDate.format("YYYY-MM-DD"),undefined,date) : opened;
    };
    const filtered=[];
    let repeatEnd=0, nextComment=0;
    for (let index=0;index<lines.length;index++) {
      const line=lines[index], row=byLine.get(index);
      if (!row) {filtered.push(line);continue;}
      const meta=readTaskMetadata(row.text);
      if (isReset && !preserved.has(index)) {
        const linked=linkedCompletedIds?.has(executionPlanId(meta));
        if (linked || (index>=repeatEnd && (row.completed || row.checkState==="-") && !(row.completed && meta.repeatDaily))) {
          while (comments[nextComment]?.start<row.endLineIndex) {
            const comment=comments[nextComment++];
            if (comment.start<=index) continue;
            const prefix=lines[comment.start].match(/^[ \t]*/)[0];
            filtered.push(...lines.slice(comment.start,comment.end)
              .map(line=>rebaseTaskLine(line,prefix,row.rawIndent)));
          }
          index=row.endLineIndex-1;
          continue;
        }
        if (row.completed && meta.repeatDaily) {
          filtered.push(resetRepeatingLine(line));
          repeatEnd=Math.max(repeatEnd,row.endLineIndex);
          continue;
        }
        if (index<repeatEnd) {filtered.push(changeTaskMarker(line," "));continue;}
      }
      filtered.push(/^[ xX/\-]$/.test(row.checkState) ? line : changeTaskMarker(line," "));
    }
    return filtered;
  }
  processSectionLogic(cContent, hName, todayObj, isReset = false, options = {}) {
    const range = this.getSectionRange(cContent, hName);
    if (!range) return cContent;
    const {start: sIdx, end: nIdx} = range;
    const newline = cContent.includes("\r\n") ? "\r\n" : "\n";
    let sectionLines = cContent.substring(sIdx, nIdx).split(/\r?\n/);
    const mainHeader = sectionLines.shift();
    const todo = /^#\s+Todo$/i.test(hName);
    if(isReset && todo){
      const comments=obsidianTaskCommentRanges(sectionLines);
      for (const {start,end,standalone} of comments.reverse()) {
        if (standalone) sectionLines.splice(start,end-start);
      }
    }
    let subSections = [], currentSub = { header: null, content: [] };
    const visibleSection = documentHeadingLines(sectionLines);
    for (const [index, l] of sectionLines.entries()) {
      const heading=markdownHeading(visibleSection[index]);
      if (heading?.level===2) {
        if (currentSub.header || currentSub.content.length > 0)
          subSections.push(currentSub);
        currentSub = { header: l, heading, content: [] };
      } else
        currentSub.content.push(l);
    }
    subSections.push(currentSub);
    const processed = subSections.map((sub) => {
      if (todo && isSegmentGoalHeading(sub.heading)) {
        if (isReset) return "";
        return [sub.header, ...sub.content].join(newline);
      }
      if (options.excludeSubSections && sub.header && options.excludeSubSections.some((ex) => sub.header.includes(ex))) {
        return (sub.header ? [sub.header, ...sub.content] : sub.content).join(newline);
      }
      const processedLines=this.filterResetTasks(sub.content,isReset,options);
      return (sub.header ? [sub.header, ...processedLines] : processedLines).filter((l) => l !== void 0).join(newline);
    });
    const processedLines = processed.join(newline).split(newline);
    while (processedLines.length && !processedLines.at(-1).trim()) processedLines.pop();
    const firstContent = processedLines.findIndex(line => line.trim());
    const cleanedProcessed = firstContent < 0 ? "" : processedLines.slice(firstContent).join(newline);
    const nextPart = cContent.substring(nIdx).replace(/^(?:\r?\n)+/, "");
    return cContent.substring(0, sIdx) + mainHeader + newline + (cleanedProcessed ? cleanedProcessed + newline : "") + nextPart;
  }
  parseTableStats(linesStrs, headers) {
    let sq = { "\u{1F7E6}": 0, "\u{1F7E9}": 0, "\u{1F7E8}": 0, "\u{1F7E5}": 0 };
    if (!headers || !linesStrs || linesStrs.length === 0)
      return { sq, cs: {}, tableHeaders: [] };
    const cleanHeaders = headers.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((s) => s.trim());
    let cs = {};
    linesStrs.forEach((l) => {
      const cleanCols = l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((s) => s.trim());
      if (cleanCols.length > 1) {
        for (let c = 1; c < cleanCols.length; c++) {
          const v = cleanCols[c];
          if (!v || v === "-")
            continue;
          const baseValue = v.replace(/[▲▽]/g, "").trim();
          const emoji = EMOJI_MAP[baseValue] || baseValue;
          const hw = cleanHeaders[c];
          if (hw && hw !== "" && hw !== "\uB0A0\uC9DC" && hw !== "Date") {
            if (!cs[hw])
              cs[hw] = { "\u{1F7E6}": 0, "\u{1F7E9}": 0, "\u{1F7E8}": 0, "\u{1F7E5}": 0 };
            if (Object.prototype.hasOwnProperty.call(cs[hw], emoji))
              cs[hw][emoji]++;
          }
          if (Object.prototype.hasOwnProperty.call(sq, emoji))
            sq[emoji]++;
        }
      }
    });
    return { sq, cs, tableHeaders: cleanHeaders };
  }
  renderStatsDashboard(sq, cs, title = "", type = "info") {
    title = title || t("stats_title", this.settings.language);
    const tSq = Object.values(sq).reduce((a, b) => a + b, 0);
    if (tSq === 0)
      return `> [!warning] ${title}: ${t("no_data", this.settings.language)}
`;
    const EC = { "\u{1F7E6}": "#3b82f6", "\u{1F7E9}": "#10b981", "\u{1F7E8}": "#f59e0b", "\u{1F7E5}": "#ef4444" };
    let res = `> [!${type}]+ \u{1F4C8} **${title}**
`;
    res += `> 
`;
    const GRID = '<div style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; background: linear-gradient(to right, transparent calc(50% - 1px), rgba(0,0,0,0.7) calc(50% - 1px), rgba(0,0,0,0.7) calc(50% + 1px), transparent calc(50% + 1px));"></div>';
    const colors = ["\u{1F7E6}", "\u{1F7E9}", "\u{1F7E8}", "\u{1F7E5}"];
    let bars = "", legends = [];
    colors.forEach((c) => {
      let count = sq[c] || 0;
      if (count > 0) {
        let pct = (count / tSq * 100).toFixed(1);
        bars += `<div style="width: ${pct}%; background-color: ${EC[c]};" title="${c} ${count}\uD68C (${pct}%)"></div>`;
        legends.push(`<span style="color: ${EC[c]}; margin-right: 8px;">${c} ${pct}% (${count})</span>`);
      }
    });
    const summaryBar = `<div style="position: relative; width: 100%; height: 14px; border-radius: 7px; overflow: hidden; margin-bottom: 10px; box-shadow: inset 0 1px 3px rgba(0,0,0,0.2); background-color: var(--background-modifier-hover);"><div style="display: flex; width: 100%; height: 100%;">${bars}</div>${GRID}</div>`;
    const legendRow = `<div style="font-size: 0.85em; font-weight: 600;">${legends.join("")}</div>`;
    res += `> <div style="padding: 12px; background: var(--background-secondary); border-radius: 8px; border: 1px solid var(--background-modifier-border); margin: 0 0 8px 0;">${summaryBar}${legendRow}</div>
`;
    res += `> 
`;
    const thItem = t("table_header_item", this.settings.language);
    const thChart = t("table_header_chart", this.settings.language);
    const TH = `<tr style="border-bottom: 2px solid var(--background-modifier-border);"><th style="padding: 6px 10px; text-align: left; width: 30%;">${thItem}</th><th style="padding: 6px 10px; width: 70%; text-align: left;">${thChart}</th></tr>`;
    let rows = "";
    for (let [name, counts] of Object.entries(cs)) {
      const dc = ["\u{1F7E6}", "\u{1F7E9}", "\u{1F7E8}", "\u{1F7E5}"];
      const total = dc.reduce((s, c) => s + (counts[c] || 0), 0);
      if (total > 0) {
        let innerBars = "";
        dc.forEach((c) => {
          let cnt = counts[c] || 0;
          if (cnt > 0) {
            let p = (cnt / total * 100).toFixed(1);
            innerBars += `<div style="width: ${p}%; background: ${EC[c]};" title="${c} ${cnt}\uD68C"></div>`;
          }
        });
        const goodCount = (counts["\u{1F7E6}"] || 0) + (counts["\u{1F7E9}"] || 0);
        const isBelowGoal = goodCount / total < 0.5;
        const displayName = isBelowGoal ? `${name} \u26A0\uFE0F` : name;
        const bar = `<div style="position: relative; width: 100%; background: var(--background-modifier-hover); height: 7px; border-radius: 4px; overflow: hidden; box-shadow: inset 0 1px 2px rgba(0,0,0,0.1);"><div style="display: flex; width: 100%; height: 100%;">${innerBars}</div>${GRID}</div>`;
        rows += `<tr style="border-bottom: 1px solid var(--background-modifier-border-hover);"><td style="padding: 6px 10px; text-align: left; font-weight: bold;">${displayName}</td><td style="padding: 6px 15px 6px 0; vertical-align: middle;">${bar}</td></tr>`;
      }
    }
    res += `> <table style="width: 100%; border-collapse: collapse; margin: 0; font-size: 0.9em;"><thead style="background-color: var(--background-secondary);">${TH}</thead><tbody>${rows}</tbody></table>
`;
    return res;
  }
  convertTableMarkers(tableContent) {
    if (!tableContent)
      return "";
    let lines = tableContent.trim().split("\n");
    let headers = [];
    return lines.map((line) => {
      if (!line.includes("|") || line.startsWith("#"))
        return line;
      let parts = line.split("|");
      if (line.includes("---")) {
        return line;
      }
      if (headers.length === 0) {
        headers = parts.map((h) => h.trim());
        return line;
      }
      if (parts.length <= 2)
        return line;
      const firstCol = parts[1].trim();
      if (firstCol === "\uC0C1\uD0DC" || firstCol === "Status" || Object.values(EMOJI_MAP).includes(firstCol))
        return line;
      for (let i = 2; i < parts.length; i++) {
        let colHeader = headers[i] || "";
        if (/(횟수|비율|점수|%|Count|Ratio)/i.test(colHeader))
          continue;
        let colText = parts[i];
        parts[i] = colText.replace(/^\s*([1-4])\s*$/, (match, p1) => {
          return EMOJI_MAP[p1] ? match.replace(p1, EMOJI_MAP[p1]) : match;
        });
      }
      return parts.join("|");
    }).join("\n");
  }
  generateStatsDashboard(tableStr, title, type = "info") {
    if (!tableStr)
      return "";
    let tLines = tableStr.trim().split("\n").filter((l) => l.includes("|"));
    if (tLines.length < 2)
      return "";
    let dataLines = tLines.filter((l) => {
      let cols = l.split("|");
      return cols.length > 2 && !isNaN(parseInt(cols[1]));
    });
    const { sq, cs } = this.parseTableStats(dataLines, tLines[0]);
    return this.renderStatsDashboard(sq, cs, title, type);
  }
  async ensureFolder(path) {
    if (!path)
      return;
    const parts = path.split("/");
    let current = "";
    for (const p of parts) {
      if (!p)
        continue;
      current = current === "" ? p : `${current}/${p}`;
      if (!this.app.vault.getAbstractFileByPath(current)) {
        try {
          await this.app.vault.createFolder(current);
        } catch (e) {
        }
      }
    }
  }
  filterTableByDayRange(tableLines, startDay, endDay) {
    if (!tableLines || tableLines.length === 0)
      return [];
    return tableLines.filter((l) => {
      let cols = l.split("|");
      if (cols.length > 2) {
        let d = Number(cols[1].trim().match(/^\d{4}-\d{2}-(\d{2})/)?.[1] || parseInt(cols[1]));
        return !isNaN(d) && d >= startDay && d <= endDay;
      }
      return false;
    });
  }
  generateSegmentedDashboards(tableHeader, dataRows) {
    const seg1Lines = this.filterTableByDayRange(dataRows, 1, 10);
    const dash1 = `## ${t("segment_1", this.settings.language)}
` + (seg1Lines.length > 0 ? this.generateStatsDashboard(tableHeader + "\n" + seg1Lines.join("\n"), t("segment_1", this.settings.language), "info") : t("msg_no_data", this.settings.language, { num: 1 }) + "\n");
    const seg2Lines = this.filterTableByDayRange(dataRows, 11, 20);
    const dash2 = `## ${t("segment_2", this.settings.language)}
` + (seg2Lines.length > 0 ? this.generateStatsDashboard(tableHeader + "\n" + seg2Lines.join("\n"), t("segment_2", this.settings.language), "info") : t("msg_no_data", this.settings.language, { num: 2 }) + "\n");
    const seg3Lines = this.filterTableByDayRange(dataRows, 21, 31);
    const dash3 = `## ${t("segment_3", this.settings.language)}
` + (seg3Lines.length > 0 ? this.generateStatsDashboard(tableHeader + "\n" + seg3Lines.join("\n"), t("segment_3", this.settings.language), "info") : t("msg_no_data", this.settings.language, { num: 3 }) + "\n");
    const dashTotal = `## ${t("monthly_total", this.settings.language)}
` + this.generateStatsDashboard(tableHeader + "\n" + dataRows.join("\n"), t("monthly_total", this.settings.language), "info");
    return `${dash1}

${dash2}

${dash3}

${dashTotal}`;
  }
  getDeficientItems(tableHeader, dataRows, now = this.getAdjustedNow()) {
    const deficientItems = new Set();
    deficientItems.warningItems = new Set();
    deficientItems.scores = new Map();
    deficientItems.grades = new Map();
    if (!tableHeader || !dataRows || !dataRows.length) return deficientItems;
    const cells = line => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(s => s.trim());
    const headers = cells(tableHeader), days = new Map();
    const today = now.clone().startOf("day");
    for (const row of dataRows) {
      const values = cells(row), label = values[0];
      let date;
      const fullDate = label.match(/^(\d{4}-\d{2}-\d{2})(?:$|\s)/);
      if (fullDate) {
        date = window.moment(fullDate[1], "YYYY-MM-DD", true);
      } else {
        const day = label.match(/^(\d{1,2})(?:$|\s|일|\()/);
        if (!day || +day[1] < 1 || +day[1] > today.daysInMonth()) continue;
        // Day-only rows belong to the current month's checklist.
        date = today.clone().date(+day[1]);
      }
      if (!date.isValid() || date.isAfter(today, "day")) continue;
      days.set(date.format("YYYY-MM-DD"), values);
    }
    const weights = {"🟦": 2, "🟩": 1, "🟨": -2, "🟥": -3, "1": 2, "2": 1, "3": -2, "4": -3};
    const chronological = [...days].sort((a, b) => a[0].localeCompare(b[0]));
    headers.forEach((name, col) => {
      if (!col || !name) return;
      let score = 2, count = 0, aStreak = 0;
      let nextDate = null;
      for (const [date, values] of chronological) {
        const value = (values[col] || "").replace(/[▲▽]/g, "").trim();
        const valid = Object.prototype.hasOwnProperty.call(weights, value);
        if (nextDate && date > nextDate && nextDate < today.format("YYYY-MM-DD")) {
          score = 0;
          aStreak = 0;
        }
        if (valid) {
          const weight = weights[value];
          score = weight === -2 ? Math.max(1, score - 2) : Math.max(0, Math.min(3, score + weight));
          count++;
          aStreak = weight === 2 ? aStreak + 1 : 0;
          nextDate = window.moment(date, "YYYY-MM-DD").add(1, "day").format("YYYY-MM-DD");
        } else if (count && date < today.format("YYYY-MM-DD")) {
          score = 0;
          aStreak = 0;
          nextDate = window.moment(date, "YYYY-MM-DD").add(1, "day").format("YYYY-MM-DD");
        }
      }
      if (nextDate && nextDate < today.format("YYYY-MM-DD")) {
        score = 0;
        aStreak = 0;
      }
      if(!count)return;
      deficientItems.scores.set(name,score);
      deficientItems.grades.set(name,score===3 && aStreak>=2 ? "A+" : ["D","C","B","A"][score]);
      if (score === 0) deficientItems.add(name);
      else if (score === 1) deficientItems.warningItems.add(name);
    });
    return deficientItems;
  }
  async getRecentRoutineScores(tableHeader, dataRows, now=this.getAdjustedNow(), pendingContents=new Map()) {
    if(!tableHeader)return this.getDeficientItems(tableHeader,dataRows,now);
    const cells=line=>line.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(value=>value.trim());
    const headers=cells(tableHeader),rows=[];
    // Replay dated records and account for missed days after the first result.
    const files=(this.app.vault.getFiles?.() || []).flatMap(file=>{
      const match=file.path.match(/(?:^|\/)(\d{4}-\d{2})\.md$/);
      if(!match)return [];
      const month=window.moment(match[1]+"-01","YYYY-MM-DD",true);
      return month.isValid() && !month.isAfter(now,"month") && file.path===this.getMonthlyArchivePath(month).path ? [{file,month}] : [];
    }).sort((a,b)=>a.month.valueOf()-b.month.valueOf());
    for(const {file,month} of files) {
      const archiveContent=pendingContents.has(file.path) ? pendingContents.get(file.path) : await (this.fileManager.getCachedArchiveText?.(file) ?? this.fileManager.getActiveViewOrFileText(file));
      this.routineArchiveRows ||= new Map();
      const cached = this.routineArchiveRows.get(file.path);
      const table = cached?.content === archiveContent ? cached.table : this.getChecklistTable(archiveContent).split("\n").filter(line=>line.trim().startsWith("|"));
      this.routineArchiveRows.set(file.path, {content: archiveContent, table});
      if (this.routineArchiveRows.size > 64) this.routineArchiveRows.delete(this.routineArchiveRows.keys().next().value);
      if(!table.length)continue;
      const archiveHeaders=cells(table[0]);
      for(const line of table.slice(2)) {
        const values=cells(line),day=Number(values[0]);
        if(!Number.isInteger(day) || day<1 || day>month.daysInMonth())continue;
        rows.push("| "+[month.clone().date(day).format("YYYY-MM-DD"),...headers.slice(1).map(name=>{const index=archiveHeaders.indexOf(name);return index<0 ? "-" : values[index] || "-";})].join(" | ")+" |");
      }
    }
    // Current checklist owns same-date values, including explicitly cleared cells.
    const byDate=new Map();
    for(const line of [...rows,...dataRows]) {
      const values=cells(line),day=Number(values[0]);
      const date=Number.isInteger(day) && day>0 && day<=now.daysInMonth() ? now.clone().date(day).format("YYYY-MM-DD") : values[0];
      values[0]=date;byDate.set(date,values);
    }
    return this.getDeficientItems(tableHeader,[...byDate.values()].map(values=>"| "+values.join(" | ")+" |"),now);
  }
  updateRoutineSectionBold(content, deficientItems) {
    if (!content)
      return content;
    let lines = content.split("\n");
    let inRoutine = false, routineType = "";
    for (let i = 0; i < lines.length; i++) {
      let l = lines[i];
      if (/^>\s*\[!routine\]/i.test(l)) {
        inRoutine = true;
        routineType = "callout";
      } else if (/^#+\s*(루틴|Routine)/i.test(l)) {
        inRoutine = true;
        routineType = "header";
      } else if (inRoutine) {
        if (routineType === "header" && l.startsWith("#") && !/^#+\s*(루틴|Routine)/i.test(l))
          inRoutine = false;
        else if (routineType === "callout" && !l.startsWith(">") && l.trim() !== "")
          inRoutine = false;
      }
      let m = l.match(/^((?:>\s*)*)##\s+(.*)$/);
      if (inRoutine && m) {
        let prefix = m[1] + "## ";
        let rawText = m[2].trim();
        // Preserve category metadata and badges when refreshing deficit emphasis.
        const pureCatName = rawText.replace(/<[^>]+>/g, "").replace(/[*=]+/g, "").replace(/\s*\(누적형\)/g, "").trim();
        const recordKey = RoutineSyncEngine.readRecordKey(rawText,pureCatName);
        const emphasisClass = ""; // Grade carries emphasis; routine names stay neutral.
        let heading = rawText.replace(/<span\b([^>]*)>/gi, (tag, attrs) => {
          const cleaned = attrs.replace(/\sclass=(['"])(.*?)\1/gi, (_, quote, classes) => {
            const keep = classes.split(/\s+/).filter(name => name && name !== "routine-deficient-name" && name !== "routine-warning-name");
            return keep.length ? ` class=${quote}${keep.join(" ")}${quote}` : "";
          });
          return `<span${cleaned}>`;
        });
        if (emphasisClass) {
          if (/^<span\b/i.test(heading)) {
            heading = heading.replace(/^<span\b([^>]*)>/i, (_, attrs) => {
              if (/\bclass=/.test(attrs)) return "<span" + attrs.replace(/class=(['"])(.*?)\1/, (_, q, classes) => `class=${q}${classes} ${emphasisClass}${q}`) + ">";
              return `<span${attrs} class="${emphasisClass}">`;
            });
          } else heading = `<span class="${emphasisClass}">${heading}</span>`;
        }
        heading=heading.replace(/\sdata-recent-score=(['"])[^'"]*\1/gi, "");
        const score=deficientItems.scores?.get(recordKey);
        if(score!==undefined) {
          const label=deficientItems.grades?.get(recordKey) || ["D","C","B","A"][score];
          if(/^<span\b/i.test(heading))heading=heading.replace(/^<span\b/,`<span data-recent-score="${label}"`);
          else heading=`<span data-recent-score="${label}">${heading}</span>`;
        }
        l = prefix + heading;
        lines[i] = l;
      }
    }
    return lines.join("\n");
  }
  getChecklistTable(content) {
    const chkRange = this.getSectionRange(content, t("header_checklist", this.settings.language));
    if (!chkRange)
      return "";
    const tableLines = [];
    const lines = content.substring(chkRange.start, chkRange.end).split("\n");
    for (let line of lines) {
      if (line.trim().startsWith("|"))
        tableLines.push(line);
      else if (tableLines.length > 0 && line.trim() !== "" && !line.trim().startsWith("#"))
        break;
    }
    return tableLines.join("\n");
  }
  formatChecklistTable(content) {
    const chkRange = this.getSectionRange(content, t("header_checklist", this.settings.language));
    if (!chkRange)
      return content;
    const chkSection = content.substring(chkRange.start, chkRange.end);
    let lines = chkSection.split("\n");
    let tableStartIndex = -1;
    let tableEndIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim().startsWith("|")) {
        if (tableStartIndex === -1)
          tableStartIndex = i;
        tableEndIndex = i;
      } else if (tableStartIndex !== -1 && lines[i].trim() !== "" && !lines[i].trim().startsWith("#")) {
        break;
      }
    }
    if (tableStartIndex === -1)
      return content;
    let tableLines = lines.slice(tableStartIndex, tableEndIndex + 1);
    if (tableLines.length < 3)
      return content;
    let header = tableLines[0];
    let separator = tableLines[1];
    let dataRows = tableLines.slice(2);
    const headerCols = header.split("|").map((s) => s.trim()).filter((s) => s !== "");
    const keepIndices = [];
    headerCols.forEach((_, i) => {
      if (i === 0) {
        keepIndices.push(i);
        return;
      }
      const hasData = dataRows.some((row) => {
        const rawCols = row.split("|");
        const val = (rawCols[i + 1] || "").trim();
        return val !== "" && val !== "-";
      });
      if (hasData || headerCols.length <= 2)
        keepIndices.push(i);
    });
    if (keepIndices.length === 1 && headerCols.length > 1) {
      headerCols.forEach((_, i) => {
        if (i !== 0)
          keepIndices.push(i);
      });
    }
    if (keepIndices.length < headerCols.length) {
      const keptCols = keepIndices.map((i) => headerCols[i]);
      header = `| ${keptCols.join(" | ")} |`;
      separator = `| :-: | ${keptCols.slice(1).map(() => ":--:").join(" | ")} |`;
      dataRows = dataRows.map((row) => {
        const rawCols = row.split("|");
        const keptVals = keepIndices.map((i) => (rawCols[i + 1] || "").trim());
        return `| ${keptVals.join(" | ")} |`;
      });
    }
    let newTableContent = [header, separator, ...dataRows].join("\n");
    newTableContent = this.convertTableMarkers(newTableContent);
    lines.splice(tableStartIndex, tableLines.length, newTableContent);
    return content.substring(0, chkRange.start) + lines.join("\n") + content.substring(chkRange.end);
  }
  parseProjectTimeline(content) {
    const timelineMatch = content.match(/^-\s*기한\s*:\s*(.*)$/m);
    if (!timelineMatch)
      return { startDate: null, endDate: null };
    const timelineText = timelineMatch[1].trim();
    const dates = timelineText.match(/\d{4}-\d{2}-\d{2}/g);
    if (!dates || dates.length === 0) {
      return { startDate: null, endDate: null };
    }
    return {
      startDate: dates.length > 1 || timelineText.endsWith("~") ? dates[0] : null,
      endDate: dates.length > 1 ? dates[1] : timelineText.endsWith("~") ? null : dates[0]
    };
  }
  extractDailyMetadata(content) {
    const unwritten="미작성";
    if (!content) return {step:unwritten,review:unwritten};
    const lines=content.slice(frontmatterEnd(content)).split(/\r?\n/);
    const visible=documentHeadingLines(lines);
    const stepField=/^ {0,3}(?:>[ \t]*)?(?:[-*+][ \t]+)?(?:Step|도전)[ \t]*:[ \t]*(\S.*)$/i;
    const step=stepField.exec(visible.find(line=>stepField.test(line)) || "")?.[1].trim() || unwritten;
    const label=/^ {0,3}(?:>[ \t]*)?(?:[-*+][ \t]+)?(?:\*\*(?:회고|Review)\*\*|회고|Review)[ \t]*:[ \t]*(.*)$/i;
    const section=this.getSectionRange(content,"# 회고") || this.getSectionRange(content,"# Review");
    if (section) {
      const body=content.slice(section.start,section.end).split(/\r?\n/).slice(1).join("\n").trim().split("\n");
      body[0]=body[0].replace(label,"$1");
      return {step,review:body.join("\n").trim() || unwritten};
    }

    // Older schedule notes can have a standalone review label before Todo.
    // Keep it separate from titles and prose in the managed task sections.
    let acceptsReview=true;
    for (const [index,line] of visible.entries()) {
      const heading=markdownHeading(line);
      if (heading?.level===1) acceptsReview=/^(?:루틴|Routine)$/i.test(heading.title);
      const field=acceptsReview && label.exec(line);
      if (!field) continue;
      const review=[field[1].trim()];
      for (let i=index+1;i<lines.length;i++) {
        const next=visible[i].trim();
        if (!next || /^(?:#|> ?\[!|[-*+][ \t]+\[|---|___)/.test(next)) break;
        review.push(next.replace(/^>[ \t]*/,""));
      }
      return {step,review:review.filter(Boolean).join("\n") || unwritten};
    }
    return {step,review:unwritten};
  }
  isScheduleFile(fileOrPath) {
    if (!fileOrPath)
      return false;
    const p = (typeof fileOrPath === "string" ? fileOrPath : fileOrPath.path).replace(/\\/g, "/");
    const schedulePath = (this.settings.mainSchedulePath || "").replace(/\\/g, "/");
    return p === schedulePath;
  }
  isProjectFile(fileOrPath) {
    if (!fileOrPath)
      return false;
    const p = (typeof fileOrPath === "string" ? fileOrPath : fileOrPath.path).replace(/\\/g, "/");
    const projectDir = (this.settings.projectDirectory || "").replace(/\\/g, "/");
    const dirPrefix = projectDir.endsWith("/") ? projectDir : projectDir + "/";
    return p.startsWith(dirPrefix) && !this.isScheduleFile(p);
  }
  getProjectFiles() {
    const dir = this.settings.projectDirectory;
    const folder = this.app.vault.getAbstractFileByPath(dir);
    const files = [];
    const schedulePath = (this.settings.mainSchedulePath || "").replace(/\\/g, "/");
    const traverse = (f) => {
      if (!f.children)
        return;
      for (const child of f.children) {
        if (child instanceof import_obsidian6.TFile && child.extension === "md") {
          const childPath = child.path.replace(/\\/g, "/");
          if (childPath !== schedulePath) {
            files.push(child);
          }
        } else if (child instanceof import_obsidian6.TFolder) {
          traverse(child);
        }
      }
    };
    if (folder instanceof import_obsidian6.TFolder) {
      traverse(folder);
    }
    return files;
  }
  // 2. [포팅] 주간 아카이브 요약 표 및 기록 갱신
  async updateWeeklyNoteStats(app, targetDate, tableHeader, weekRows, dailyRecord = "") {
    const weeklyInfo = this.getWeeklyArchivePath(targetDate);
    await this.ensureFolder(weeklyInfo.folder);
    let wFile = app.vault.getAbstractFileByPath(weeklyInfo.path);
    const start = targetDate.clone().startOf("isoWeek");
    const end = targetDate.clone().endOf("isoWeek");
    const weekDaysMap = {};
    let curr = start.clone();
    while (curr.isSameOrBefore(end, "day")) {
      weekDaysMap[curr.date().toString()] = curr.format("YYYY-MM-DD");
      curr.add(1, "day");
    }
    const legacyDaysMap={};
    for(let day=targetDate.clone().startOf("week"),endLegacy=targetDate.clone().endOf("week");day.isSameOrBefore(endLegacy,"day");day.add(1,"day"))legacyDaysMap[day.date()]=day.format("YYYY-MM-DD");
    let existingRowsMap = {};
    let wContent = "";
    let existingArchiveCols = [];
    if (wFile && wFile instanceof import_obsidian6.TFile) {
      wContent = await this.fileManager.getActiveViewOrFileText(wFile);
      const chkRange = this.getSectionRange(wContent, t("header_checklist", this.settings.language));
      if (chkRange) {
        const chkSection = wContent.substring(chkRange.start, chkRange.end);
        const lines = chkSection.split("\n");
        const archiveHeaderLine = lines.find(
          (l) => l.trim().startsWith("|") && !l.includes("---") && (l.includes("\uB0A0\uC9DC") || l.includes("Date"))
        );
        if (archiveHeaderLine) {
          existingArchiveCols = archiveHeaderLine.replace(/^\||\|$/g, "").split("|").map((s) => s.trim()).filter((s) => s !== "");
        }
        lines.forEach((l) => {
          if (l.trim().startsWith("|")) {
            const cols = l.split("|");
            if (cols.length > 2) {
              const rawDate = cols[1].trim();
              const d = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : weekDaysMap[String(parseInt(rawDate))] || legacyDaysMap[String(parseInt(rawDate))];
              if (d) {
                existingRowsMap[d] = { row: l, source: "archive" };
              }
            }
          }
        });
      }
    }
    if (weekRows && weekRows.length > 0) {
      weekRows.forEach((row) => {
        const cols = row.split("|");
        if (cols.length > 2) {
          const rawDate = cols[1].trim();
              const d = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : weekDaysMap[String(parseInt(rawDate))];
          if (d && Object.values(weekDaysMap).includes(d)) {
            const previous=existingRowsMap[d];
            existingRowsMap[d] = {row, source:"new", previous};
          }
        }
      });
    }
    const currentScheduleCols = tableHeader.split("|").map((c) => c.trim()).filter((c) => c !== "");
    const seenCols = /* @__PURE__ */ new Set();
    const mergedCols = [];
    const baseCols = existingArchiveCols.length > 0 ? existingArchiveCols : currentScheduleCols;
    for (const col of [...baseCols, ...currentScheduleCols]) {
      if (!seenCols.has(col)) {
        mergedCols.push(col);
        seenCols.add(col);
      }
    }
    const rawFinalWeekRows = [];
    for (const dStr of Object.keys(existingRowsMap).sort()) {
      const entry = existingRowsMap[dStr];
      if (entry) {
        const { row: origRowStr, source } = entry;
        const rawCols = origRowStr.split("|").map((c) => c.trim());
        if (rawCols.length >= 3) {
          const dateVal = dStr;
          const rowCatVals = rawCols.slice(2, rawCols.length - 1);
          const refCols = source === "archive" ? existingArchiveCols : currentScheduleCols;
          const rowValMap = {};
          if(entry.previous) {
            const oldValues=entry.previous.row.split("|").map(c=>c.trim()).slice(2,-1);
            existingArchiveCols.slice(1).forEach((key,index)=>{rowValMap[key]=oldValues[index] || "";});
          }
          refCols.slice(1).forEach((colName, idx) => {
            const value=rowCatVals[idx] || "";
            if(value.trim() && !["-","—"].includes(value.trim()) || !rowValMap[colName])rowValMap[colName]=value;
          });
          rawFinalWeekRows.push({ dateVal, rowValMap });
        }
      }
    }
    const activeCatCols = mergedCols.slice(1).filter((colName) => {
      return rawFinalWeekRows.some((item) => {
        const val = (item.rowValMap[colName] || "").trim();
        return val !== "" && val !== "-";
      });
    });
    const dateColLabel = this.settings.language === "ko" ? "\uB0A0\uC9DC" : "Date";
    const finalHeaderCols = [dateColLabel, ...activeCatCols.length > 0 ? activeCatCols : currentScheduleCols.slice(1)];
    const targetHeaderLine = `| ${finalHeaderCols.join(" | ")} |`;
    const targetSeparatorLine = `| :-: | ${finalHeaderCols.slice(1).map(() => ":--:").join(" | ")} |`;
    const finalWeekRows = rawFinalWeekRows.map((item) => {
      const alignedCatVals = finalHeaderCols.slice(1).map((colName) => {
        const val = item.rowValMap[colName];
        return val && val.trim() !== "" ? val : "-";
      });
      return `| ${item.dateVal} | ${alignedCatVals.join(" | ")} |`;
    });
    let weeklyTableStr = "";
    let weeklyStatsDashboard = "";
    if (finalWeekRows.length > 0) {
      weeklyTableStr = targetHeaderLine + "\n" + targetSeparatorLine + "\n" + finalWeekRows.join("\n");
      weeklyStatsDashboard = this.generateStatsDashboard(weeklyTableStr, t("stats_title", this.settings.language), "info");
    }
    if (wFile && wFile instanceof import_obsidian6.TFile) {
      let updatedWContent = wContent;
      if (dailyRecord) {
        const recRange = this.getSectionRange(updatedWContent, t("header_record", this.settings.language));
        const chkSectionRange = this.getSectionRange(updatedWContent, t("header_checklist", this.settings.language));
        const statsSectionRange = this.getSectionRange(updatedWContent, t("header_stats", this.settings.language));
        let insertPos = updatedWContent.length;
        if (chkSectionRange)
          insertPos = Math.min(insertPos, chkSectionRange.start);
        if (statsSectionRange)
          insertPos = Math.min(insertPos, statsSectionRange.start);
        const archiveDayId = targetDate.format("YYYY-MM-DD");
        const daySearchStr = `> [!quote]+ \u{1F4C5} **${archiveDayId}`;
        const existingIdx = updatedWContent.indexOf(daySearchStr, recRange ? recRange.start : 0);
        if (existingIdx !== -1 && existingIdx < insertPos) {
          let cStart = updatedWContent.lastIndexOf("> [!quote]", existingIdx);
          if (cStart === -1 || recRange && cStart < recRange.start)
            cStart = existingIdx;
          let cEnd = existingIdx;
          while (cEnd < insertPos) {
            const nextNewline = updatedWContent.indexOf("\n", cEnd);
            if (nextNewline === -1 || nextNewline >= insertPos) {
              cEnd = insertPos;
              break;
            }
            const nextLineStr = updatedWContent.substring(nextNewline + 1, nextNewline + 30);
            if (!nextLineStr.startsWith(">") || nextLineStr.includes("\u{1F4C5} **")) {
              cEnd = nextNewline;
              break;
            }
            cEnd = nextNewline + 1;
          }
          updatedWContent = updatedWContent.substring(0, cStart).trimEnd() + "\n\n" + dailyRecord + "\n" + updatedWContent.substring(cEnd).trimStart();
        } else {
          updatedWContent = updatedWContent.substring(0, insertPos).trimEnd() + "\n\n" + dailyRecord + "\n\n" + updatedWContent.substring(insertPos);
        }
      }
      if (weeklyTableStr) {
        const chkRange = this.getSectionRange(updatedWContent, t("header_checklist", this.settings.language));
        if (chkRange) {
          const beforeChk = updatedWContent.substring(0, chkRange.start);
          const afterChk = updatedWContent.substring(chkRange.end).trimStart();
          updatedWContent = beforeChk + t("header_checklist", this.settings.language) + "\n\n" + weeklyTableStr.trim() + "\n\n" + afterChk;
        }
      }
      if (weeklyStatsDashboard) {
        const statsRange = this.getSectionRange(updatedWContent, t("header_stats", this.settings.language));
        if (statsRange) {
          const beforeStats = updatedWContent.substring(0, statsRange.start);
          const afterStats = updatedWContent.substring(statsRange.end);
          updatedWContent = beforeStats + t("header_stats", this.settings.language) + "\n\n" + weeklyStatsDashboard.trim() + "\n\n" + afterStats.trimStart();
        }
      }
      await this.fileManager.saveIfChanged(wFile, wContent, updatedWContent);
    } else {
      const nowStr = this.dateManager.getAdjustedNow().format("YYYY-MM-DDTHH:mm");
      const chkSectionText = `${t("header_checklist", this.settings.language)}

${weeklyTableStr.trim()}

`;
      const initialContent = this.settings.language === "en" ? `---
Created: "${nowStr}"
Modified: "${nowStr}"
---
# ${weeklyInfo.fileName.replace(".md", "")}

${t("header_record", this.settings.language)}

${dailyRecord ? dailyRecord.trim() + "\n\n" : ""}${chkSectionText}${t("header_stats", this.settings.language)}
${weeklyStatsDashboard.trim()}
` : `---
\uC791\uC131\uC77C: "${nowStr}"
\uC218\uC815\uC77C: "${nowStr}"
---
# ${weeklyInfo.fileName.replace(".md", "")}

${t("header_record", this.settings.language)}

${dailyRecord ? dailyRecord.trim() + "\n\n" : ""}${chkSectionText}${t("header_stats", this.settings.language)}
${weeklyStatsDashboard.trim()}
`;
      try {
        await app.vault.create(weeklyInfo.path, initialContent);
      } catch (err) {
        const existing = app.vault.getAbstractFileByPath(weeklyInfo.path) || app.vault.getFiles().find((f) => f.path === weeklyInfo.path);
        if (existing instanceof import_obsidian6.TFile) {
          throw new Error("주간 아카이브가 다른 곳에서 생성되었습니다. 원본을 보존했습니다. 다시 실행해 주세요.");
        } else {
          throw err;
        }
      }
    }
  }
  // 3. [포팅] 월간 아카이브 통계 수치 및 HTML 갱신
  async updateMonthlyArchiveStats(app, targetMonthMoment, dashboardStr, checklistTable = "") {
    const monthlyInfo = this.getMonthlyArchivePath(targetMonthMoment);
    await this.ensureFolder(monthlyInfo.folder);
    let mFile = app.vault.getAbstractFileByPath(monthlyInfo.path);
    const mTitle = targetMonthMoment.format("YYYY-MM");
    let originalContent = null;
    if (mFile && mFile instanceof import_obsidian6.TFile) {
      let mContent = await this.fileManager.getActiveViewOrFileText(mFile);
      originalContent = mContent;
      const archivedMonth=mContent.match(/<!--mw-checklist-month:(\d{4}-\d{2})-->/)?.[1];
      if(archivedMonth && archivedMonth!==mTitle)throw new Error("월간 아카이브 경로와 기록의 소속 월이 다릅니다. 원본을 보존했습니다.");
      if(checklistTable) {
        const existingTable=this.getChecklistTable(mContent);
        if(existingTable)checklistTable=RoutineSyncEngine.mergeChecklistTables(existingTable,checklistTable);
        const rows=checklistTable.trim().split("\n");
        dashboardStr=this.generateSegmentedDashboards(rows[0],rows.slice(2));
      }
      const statsRange = this.getSectionRange(mContent, t("header_stats", this.settings.language));
      if (statsRange) {
        mContent = mContent.substring(0, statsRange.start) + `${t("header_stats", this.settings.language)}
${dashboardStr}
` + mContent.substring(statsRange.end);
      } else {
        mContent += `

${t("header_stats", this.settings.language)}
${dashboardStr}
`;
      }
      if (checklistTable) {
        const section=this.getSectionRange(mContent,t("header_checklist",this.settings.language));
        const block=t("header_checklist",this.settings.language)+"\n<!--mw-checklist-month:"+mTitle+"-->\n"+checklistTable.trim()+"\n\n";
        mContent=section ? mContent.slice(0,section.start)+block+mContent.slice(section.end) : mContent+"\n\n"+block;
      }
      await this.fileManager.saveIfChanged(mFile, originalContent, mContent.trim()+"\n");
    } else {
      const nowStr = this.dateManager.getAdjustedNow().format("YYYY-MM-DDTHH:mm");
      const initialMonthlyText = this.settings.language === "en" ? `---
Created: "${nowStr}"
Modified: "${nowStr}"
---
# ${mTitle}

${t("header_record", this.settings.language)}

${t("header_stats", this.settings.language)}
${dashboardStr}
` : `---
\uC791\uC131\uC77C: "${nowStr}"
\uC218\uC815\uC77C: "${nowStr}"
---
# ${mTitle}

${t("header_record", this.settings.language)}

${t("header_stats", this.settings.language)}
${dashboardStr}
`;
      try {
        await app.vault.create(monthlyInfo.path, initialMonthlyText + (checklistTable ? "\n"+t("header_checklist",this.settings.language)+"\n<!--mw-checklist-month:"+mTitle+"-->\n"+checklistTable.trim()+"\n" : ""));
      } catch (err) {
        const existing = app.vault.getAbstractFileByPath(monthlyInfo.path) || app.vault.getFiles().find((f) => f.path === monthlyInfo.path);
        if (existing instanceof import_obsidian6.TFile) {
          throw new Error("월간 아카이브가 다른 곳에서 생성되었습니다. 원본을 보존했습니다. 다시 실행해 주세요.");
        } else {
          throw err;
        }
      }
    }
    return originalContent;
  }
  // BUG-13: moment의 .date(n) setter는 체이닝으로 받아야 안전함
  getChecklistMonth(content, fallback) {
    const month=content.match(/<!--mw-checklist-month:(\d{4}-\d{2})-->/)?.[1] || fallback;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) throw new Error("체크리스트의 소속 월을 확인할 수 없습니다. 마지막 활성 월을 확인해 주세요.");
    return month;
  }
  ensurePreviousChecklist(content) {
    const range=this.getSectionRange(content,t("header_checklist",this.settings.language));
    if(!range)return content;
    const section=content.slice(range.start,range.end);
    if(section.includes("```myworld-previous-checklist"))return content;
    const lines=section.split("\n");let end=-1,started=false;
    for(let i=0;i<lines.length;i++) {
      if(lines[i].trim().startsWith("|")){started=true;end=i;}
      else if(started && lines[i].trim())break;
    }
    if(end<0)return content;
    lines.splice(end+1,0,"","```myworld-previous-checklist","```","");
    return content.slice(0,range.start)+lines.join("\n")+content.slice(range.end);
  }
  stampChecklistMonth(content, month) {
    const clean=content.replace(/<!--mw-checklist-month:[^>]*-->\s*\n?/g, "");
    const heading=t("header_checklist",this.settings.language);
    const range=this.getSectionRange(clean,heading);
    if(!range) return clean;
    const end=clean.indexOf("\n",range.start);
    const stamped=end<0 ? clean+"\n<!--mw-checklist-month:"+month+"-->\n" : clean.slice(0,end)+"\n<!--mw-checklist-month:"+month+"-->"+clean.slice(end);
    return this.ensurePreviousChecklist(stamped);
  }
  getActualDate(now, day) {
    if(!Number.isInteger(day) || day<1 || day>now.daysInMonth())throw new Error("체크리스트 날짜가 소속 월 범위를 벗어났습니다: "+day);
    return now.clone().date(day);
  }
  // =========================================================================
  // 4. 프로젝트 개요(Overview) 및 계획(Plan) 관리 모달 전용 헬퍼 엔진
  // =========================================================================
  /**
   * 프로젝트 파일 본문에서 기한(시작일, 마감일) 및 계층형 목표 목록 파싱
   */
  parseProjectOverview(content) {
    const range = this.getSectionRange(content,"# 개요");
    if (!range) return {startDate:undefined,endDate:undefined,goals:[]};
    const overview = content.slice(range.start,range.end);
    const [,startDate,endDate] = readProjectPeriod(overview);
    const goals = (projectGoalField(overview)?.goals || []).map((goal,index)=>({...goal,id:`goal-${index}-${Date.now()}`}));
    const smart = this.app?.vault?.getConfig?.("smartIndentList") !== false;
    return {startDate:startDate || undefined,endDate:endDate || undefined,goals:smart ? normalizeGoalHierarchy(goals) : goals};
  }

  updateProjectOverviewSection(content, data, lang) {
    const newline = content.match(/\r?\n/)?.[0] || "\n";
    const isKo = lang === "ko";
    content = ensureProjectOverview(content,this,lang);
    let range = this.getSectionRange(content,"# 개요");
    const [,oldStart,oldEnd] = readProjectPeriod(content,this);
    if (oldStart !== (data.startDate || "") || oldEnd !== (data.endDate || "")) {
      content = updateProjectPeriod(content,this,[data.startDate,data.endDate],lang);
      range = this.getSectionRange(content,"# 개요");
    }
    const overview = content.slice(range.start,range.end);
    const field = projectGoalField(overview);
    const edits=data.goals.map(goal=>({...goal,content:goal.content.trim()}));
    const smart = this.app?.vault?.getConfig?.("smartIndentList") !== false;
    const goals = smart ? normalizeGoalHierarchy(edits,goal=>!!goal.content) : edits.filter(goal=>goal.content);
    const sourceGoals=field?.goals || [];
    const rootIndent=sourceGoals.find(goal=>!goal.indentLevel && goal.listMarker);
    const baseIndent=rootIndent ? rootIndent.baseIndent+rootIndent.rawIndent : "    ";
    const indent=goal=>(goal.baseIndent ?? baseIndent)+(goal.rawIndent ?? "    ".repeat(goal.indentLevel));
    if (goals.length===sourceGoals.length && goals.every((goal,i)=>{
      const previous=sourceGoals[i];
      return goal.sourceGoalIndex===previous.sourceGoalIndex && goal.content===previous.content &&
        goal.indentLevel===previous.indentLevel && indent(goal)===indent(previous);
    })) return content;

    const label=(field?.prefix ?? "- ")+(field?.label ?? (isKo ? "목표" : "Goal"))+" :";
    const inline=goals.length===1 && !goals[0].indentLevel && !goals[0].listMarker;
    const prefixLines=[...(field?.prefixLines || [])];
    const remaining=new Map(goals.map(goal=>[goal.sourceGoalIndex,goal]));
    const trailing=new Map();
    let previous;
    for (const original of sourceGoals) {
      const current=remaining.get(original.sourceGoalIndex);
      if (current) previous=current;
      if (!original.trailingLines?.length) continue;
      if (!previous) prefixLines.push(...original.trailingLines);
      else {
        const notes=trailing.get(previous) || [];
        notes.push(...original.trailingLines.map(line=>current ? rebaseTaskLine(line,indent(original),indent(current)) : line));
        trailing.set(previous,notes);
      }
    }

    const goalLines=[label+(inline ? " "+goals[0].content : ""),...prefixLines];
    let rootCount=0;
    let rootMarker=rootIndent?.listMarker || "1.";
    for (const goal of goals) {
      if (!inline) {
        if (!goal.indentLevel) {
          rootCount++;
          if (goal.listMarker) rootMarker=goal.listMarker;
        }
        const defaultMarker=goal.indentLevel ? "-" : /^\d+[.)]$/.test(rootMarker) ? rootCount+rootMarker.at(-1) : rootMarker;
        goalLines.push(indent(goal)+(goal.listMarker || defaultMarker)+(goal.markerSpace || " ")+goal.content);
      }
      goalLines.push(...(trailing.get(goal) || []));
    }
    const goalText=goalLines.join(newline);
    if (field) return content.slice(0,range.start+field.start) + goalText + content.slice(range.start+field.end);
    const after = content.slice(range.end);
    const separator = overview.endsWith(newline) ? "" : newline;
    return content.slice(0,range.end) + separator + goalText + (after ? "" : newline) + after;
  }

  /**
   * 프로젝트 파일 본문에서 `# 계획` 섹션 태스크 및 진행도 라인 파싱
   */
  parseProjectPlan(content) {
    const items = [];
    const range = this.getSectionRange(content, "# \uACC4\uD68D") || this.getSectionRange(content, "# Plan");
    if (!range)
      return { items };
    const planText = content.substring(range.start, range.end);
    const lines = planText.split(/\r?\n/);
    const progressLines = withoutFencedTasks(lines).filter(isProjectProgressLine);
    const progressLine = progressLines.at(-1)?.trim();
    for (const task of projectTaskRows(lines)) {
      items.push({
        id: `plan-item-${task.lineIndex}-${Date.now()}`,
        sourceTaskIndex: items.length,
        ...readTaskMetadata(task.text),
        listMarker:task.listMarker, markerSpace:task.markerSpace,
        markdownDepth:task.markdownDepth, plainParent:task.plainParent,parentIndent:task.parentIndent,
        completed:task.completed,
        checkState:task.checkState,
        rawIndent:task.rawIndent,
        indentLevel:task.indentLevel
      });
    }
    return { progressLine, hasProgressPlaceholder:progressLines.some(line=>line.includes("🚨")), items };
  }
  /**
   * 계층형 지분 분배(Tree-based Weighted Progress) 방식으로 진행도(% 및 완료수/전체수)를 계산합니다.
   * - 최상위 항목들을 1/N로 균등 분배
   * - 각 항목의 하위 태스크들은 부모의 지분을 1/N로 균등 분배
   */
  calculateTreeProgress(items) {
    return calculateTaskTreeProgress(items);
  }
  projectProgressLine(file, lang, items) {
    const {pct,doneCount,totalCount} = this.calculateTreeProgress(items);
    const label = lang === "ko" ? "진행도" : "Progress";
    return `> **[[${file.path.replace(/\.md$/, "")}|${label}]]**: ${pct}% (${doneCount}/${totalCount})`;
  }
  refreshProjectProgress(content, file, lang) {
    const range = this.getSectionRange(content,"# 계획");
    if (!range) return content;
    const section = content.slice(range.start,range.end);
    const newline = section.includes("\r\n") || (!section.includes("\n") && content.includes("\r\n")) ? "\r\n" : "\n";
    const lines = section.split(/\r?\n/);
    const visible = withoutFencedTasks(lines);
    const existing = visible.findIndex(isProjectProgressLine);
    const progress = this.projectProgressLine(file,lang,this.parseProjectPlan(content).items);
    if (existing >= 0) {
      lines[existing] = progress;
      for (let i=lines.length-1;i>existing;i--) if (isProjectProgressLine(visible[i])) lines.splice(i,1);
    } else lines.splice(1,0,progress);
    return content.slice(0,range.start) + lines.join(newline) + content.slice(range.end);
  }
  updateProjectPlan(content, planItems, file, lang, deletedSources) {
    const original = this.parseProjectPlan(content);
    if (original.items.length === planItems.length &&
        original.items.every((item,index) => item.sourceTaskIndex === planItems[index].sourceTaskIndex &&
          taskLine(item) === taskLine(planItems[index]))) {
      return planItems.length && original.hasProgressPlaceholder ? this.refreshProjectProgress(content,file,lang) : content;
    }
    const planHeader = lang === "ko" ? "# 계획" : "# Plan";
    const progress = original.progressLine ? this.projectProgressLine(file,lang,planItems) + "\n" : "";
    const newline=content.match(/\r?\n/)?.[0] || "\n";
    const newSection = [planHeader,...planItems.map(taskLine)].join(newline) + newline;
    const planRange = this.getSectionRange(content, "# \uACC4\uD68D") || this.getSectionRange(content, "# Plan");
    if (!planRange) return content.trimEnd() + newline + newSection;
    const {start,end} = planRange;
    const [header,...body] = content.slice(start,end).split(/\r?\n/);
    const visible = withoutFencedTasks(body);
    const oldBody = body.filter((_,i)=>!isProjectProgressLine(visible[i])).join("\n");
    const updated = (header + "\n" + progress + rewriteTaskBlocks(oldBody,planItems,taskLine,deletedSources)).replace(/\n/g,newline);
    return content.slice(0,start) + (end < content.length ? updated.slice(0,-newline.length) : updated) + content.slice(end);
  }

  projectPlanCompletionChanges(content, selectsRoot) {
    const plan = this.getSectionRange(content,"# 계획");
    if (!plan) return [];
    const lines = content.slice(plan.start,plan.end).split("\n");
    const firstLine = content.slice(0,plan.start).split("\n").length - 1;
    let offset = plan.start;
    const offsets = lines.map(line => {const from = offset; offset += line.length + 1; return from;});
    let completeThrough = -1;
    const changes = [];
    for (const row of projectTaskRows(lines.map(line=>line.replace(/\r$/,"")))) {
      if (selectsRoot(row,firstLine + row.lineIndex)) completeThrough = Math.max(completeThrough,row.endLineIndex);
      if (row.lineIndex >= completeThrough || row.completed) continue;
      const marker = REGEX.TASK_MARKER_CAPTURE.exec(lines[row.lineIndex].replace(/\r$/,""));
      const from = offsets[row.lineIndex] + marker[1].length;
      changes.push({from,to:from + 1,insert:"x"});
    }
    return changes;
  }

  completeProjectPlan(content, selectsRoot) {
    const changes = this.projectPlanCompletionChanges(content,selectsRoot);
    if (!changes.length) return content;
    const output = [];
    let previous = 0;
    for (const {from,to,insert} of changes) {
      output.push(content.slice(previous,from),insert);
      previous = to;
    }
    return output.join("") + content.slice(previous);
  }

  migrateLegacyProjectLinks(content) {
    const execution=this.getSectionRange(content,"# 실행");
    if(!execution)return content;
    const plan=uniqueTaskItems(this.parseProjectPlan(content).items).byId;
    if(!plan.size)return content;
    const section=content.slice(execution.start,execution.end);
    const newline=section.match(/\r?\n/)?.[0] || "\n";
    const lines=section.split(/\r?\n/);
    const rows=projectTaskRows(lines).map(row=>({...row,...readTaskMetadata(row.text)}));
    const {byId}=uniqueTaskItems(rows,executionPlanId);
    const anchorCounts=new Map();
    for(const line of withoutFencedTasks(content.split(/\r?\n/))){
      const id=line.match(/(?:^|[ \t])\^([a-zA-Z0-9-]+)[ \t]*$/)?.[1];
      if(id)anchorCounts.set(id,(anchorCounts.get(id) || 0)+1);
    }
    let changed=false;
    for(const [id,row] of byId){
      if(row.planBlockId || !plan.has(id) || anchorCounts.get(id.slice(1))!==2)continue;
      lines[row.lineIndex]=lines[row.lineIndex].replace(/\^[a-zA-Z0-9-]+(?=[ \t]*$)/,taskPlanLink(id));
      changed=true;
    }
    return changed ? content.slice(0,execution.start)+lines.join(newline)+content.slice(execution.end) : content;
  }
  /**
   * 계획 태스크를 `# 실행` 구역으로 복제 삽입 (`⬆️` 버튼 전용)
   * - 최상위 레벨(들여쓰기 없는 - [ ] ...)로 삽입되어 하위로 종속되지 않습니다.
   */
  copyPlanTaskToExecution(content, targetPlanItem, file, lang, sourceLine) {
    const isKo = lang === "ko";
    const execHeader = isKo ? "# \uC2E4\uD589" : "# Execution";
    let usedIds;
    const newBlockId = () => "^" + this.generateBlockId([],usedIds ||= this.projectBlockIdSet(content,file));
    const newline = content.includes("\r\n") ? "\r\n" : "\n";
    const lines = content.split(/\r?\n/);
    const planRange = this.getSectionRange(content,"# 계획");
    if (!planRange) throw new Error("프로젝트 계획 구역을 찾을 수 없습니다.");
    const first = content.slice(0,planRange.start).split("\n").length;
    const endPlan = content.slice(0,planRange.end).split("\n").length;
    const planRows = projectTaskRows(lines.slice(first,endPlan)).map(row=>({...row,
      line:first+row.lineIndex,blockId:readTaskMetadata(row.text).blockId}));
    const {byId,duplicates} = uniqueTaskItems(planRows);
    const requestedId = targetPlanItem.blockId;
    if (duplicates.has(requestedId)) throw new Error(`계획 항목 ID가 중복됩니다: ${requestedId}`);
    sourceLine ??= requestedId ? byId.get(requestedId)?.line : planRows[targetPlanItem.sourceTaskIndex]?.line;
    const root = planRows.find(row=>row.line===sourceLine);
    const rootId = root && readTaskMetadata(root.text).blockId;
    if (!root || (requestedId && rootId !== requestedId)) throw new Error("복사할 계획 항목을 찾을 수 없습니다.");
    const originalExecution = this.getSectionRange(content,"# 실행");
    const existing = uniqueTaskItems(originalExecution
      ? projectTaskRows(content.slice(originalExecution.start,originalExecution.end).split(/\r?\n/))
        .map(row=>({...row,...readTaskMetadata(row.text)}))
      : [],executionPlanId);
    if (existing.duplicates.has(rootId)) throw new Error(`실행 항목 ID가 중복됩니다: ${rootId}`);
    if (existing.byId.has(rootId)) return {updatedContent:content,success:true,copied:false};
    const copyLinks=new Map();
    const ensureId = (index,id) => {
      if (duplicates.has(id)) throw new Error(`계획 항목 ID가 중복됩니다: ${id}`);
      if (!id) {
        id=newBlockId();
        const body=lines[index].trimEnd();
        lines[index]=`${body} ${id}${lines[index].slice(body.length)}`;
      }
      copyLinks.set(index,id);
    };
    ensureId(sourceLine,rootId);
    const indent = root.rawIndent, end=first+root.endLineIndex;
    for (const row of planRows) {
      if (row.line>sourceLine && row.line<end) ensureId(row.line,row.blockId);
    }
    const subtree = lines.slice(sourceLine,end).map((line,index)=>{
      const id=copyLinks.get(sourceLine+index);
      const linked=id ? line.replace(/\^[a-zA-Z0-9-]+(?=[ \t]*$)/,taskPlanLink(id)) : line;
      return rebaseTaskLine(linked,indent,"");
    });
    const copied = subtree.join(newline).trimEnd();
    content = lines.join(newline);
    const execRange = this.getSectionRange(content, "# \uC2E4\uD589") || this.getSectionRange(content, "# Execution");
    if (execRange) {
      const startIdx = execRange.start;
      const endIdx = execRange.end;
      const execSectionText = content.substring(startIdx, endIdx);
      const execLines = execSectionText.split(/\r?\n/);
      const after = content.slice(endIdx);
      const updatedLines = this.mergeCopiedExecutionTasks(execLines, copied.split(newline), existing);
      const updatedExecSection = updatedLines.join(newline) + (after || updatedLines.at(-1)==="" ? "" : newline);
      const updatedContent = content.slice(0,startIdx) + updatedExecSection + after;
      return {updatedContent:this.migrateLegacyProjectLinks(updatedContent),success:true,copied:true};
    } else {
      const newExecSection = execHeader + newline + copied + newline;
      const separator = !content || content.endsWith(newline+newline) ? "" : (content.endsWith(newline) ? newline : newline+newline);
      return {updatedContent:content+separator+newExecSection,success:true,copied:true};
    }
  }

  mergeCopiedExecutionTasks(execLines, copiedLines, existing) {
    const {items,rows:sourceRows}=markdownListOutline(copiedLines);
    sourceRows.forEach(row => {
      row.planBlockId = readTaskMetadata(row.text).planBlockId;
      if (existing.duplicates.has(row.planBlockId)) throw new Error(`실행 항목 ID가 중복됩니다: ${row.planBlockId}`);
    });
    if (sourceRows.every(row => !existing.byId.has(row.planBlockId))) {
      const end = execLines.findLastIndex(line => line.trim()) + 1;
      const prefix=execLines.slice(0,end);
      const combined=[...prefix,...copiedLines];
      if (markdownListOutline(combined).byLine.has(end)) return combined;
      const separated=[...prefix,"",...copiedLines];
      if (markdownListOutline(separated).byLine.has(end+1)) return separated;
      // An unclosed code fence or HTML block can own the entire tail of the section.
      return [execLines[0],...copiedLines,"",...execLines.slice(1)];
    }

    // Existing execution copies keep their own text. Bring the missing branches
    // to the existing copy, including plain list items enclosing those branches.
    const plainAncestors=new Set();
    for (const item of items) {
      if (!item.task || existing.byId.has(item.task.planBlockId)) continue;
      for (let p=item.parent;p && !p.task && !plainAncestors.has(p);p=p.parent) plainAncestors.add(p);
    }
    const newRoots={index:execLines.findLastIndex(line=>line.trim())+1,width:-1,shift:0,lines:[]};
    const destinations=[newRoots];
    const contentColumn=row=>{
      const markerEnd=row.width+row.listMarker.length;
      return markerEnd+taskIndentWidth(row.markerSpace,markerEnd);
    };
    for (const item of items) {
      const present=item.task && existing.byId.get(item.task.planBlockId);
      if (present) {
        item.destination={index:present.endLineIndex,width:present.width,
          shift:contentColumn(present)-contentColumn(item.task),lines:[]};
        destinations.push(item.destination);
        item.copy=false;
      } else {
        item.destination=item.parent?.destination ?? newRoots;
        item.copy=Boolean(item.task || item.parent?.copy || plainAncestors.has(item));
      }
    }
    const parents=[];
    let cursor=0;
    copiedLines.forEach((line,index)=>{
      while (parents.length && parents.at(-1).endLineIndex<=index) parents.pop();
      while (items[cursor]?.lineIndex===index) parents.push(items[cursor++]);
      const owner=parents.at(-1);
      if (!owner?.copy) return;
      const {lines,shift}=owner.destination;
      const indent=line.match(/^[ \t]*/)[0];
      lines.push(shift && line.trim() ? " ".repeat(Math.max(0,taskIndentWidth(indent)+shift))+line.slice(indent.length) : line);
    });
    const insertions=new Map();
    for (const dest of destinations) {
      if (!dest.lines.length) continue;
      const group=insertions.get(dest.index) || [];
      group.push(dest);
      insertions.set(dest.index,group);
    }
    return [...execLines, null].flatMap((line, index) => {
      const addedLines = insertions.get(index)?.sort((a,b) => b.width - a.width).flatMap(entry => entry.lines) || [];
      return line === null ? addedLines : [...addedLines, line];
    });
  }
  taskPresentationByLine(lines) { return markdownTaskPresentation(lines); }
  // Older dashboard scripts may still be installed because refresh is explicit.
  taskDatesByLine(lines) {
    return new Map(Array.from(this.taskPresentationByLine(lines),([line,{date}])=>[line,date]));
  }
  projectPeriodField(overview) { return projectPeriodField(overview); }

  projectLinkedTaskIds(content, planItems, executionItems) {
    const execution = this.getSectionRange(content, "# 실행");
    if (!execution) return new Set();
    const plan = uniqueTaskItems(planItems ?? this.parseProjectPlan(content).items).byId;
    const items = executionItems ?? projectTaskRows(content.slice(execution.start,execution.end).split(/\r?\n/))
      .map(row=>readTaskMetadata(row.text));
    const live = uniqueTaskItems(items,executionPlanId).byId;
    return new Set([...plan.keys()].filter(id=>live.has(id)));
  }

  projectIdConflicts(content) {
    const conflicts = [];
    for (const heading of ["# 계획","# 실행"]) {
      const range = this.getSectionRange(content,heading);
      if (!range) continue;
      const firstLine = content.slice(0,range.start).split("\n").length;
      const positions = new Map();
      projectTaskRows(content.slice(range.start,range.end).split(/\r?\n/)).forEach(task=>{
        const index=task.lineIndex;
        const metadata=task && readTaskMetadata(task.text);
        const id=metadata && (heading==="# 실행" ? executionPlanId(metadata) : metadata.blockId);
        if (!id) return;
        const rows = positions.get(id) || [];
        rows.push(firstLine+index);
        positions.set(id,rows);
      });
      for (const [id,lines] of positions) if (lines.length>1) conflicts.push({heading,id,lines});
    }
    return conflicts;
  }
};

