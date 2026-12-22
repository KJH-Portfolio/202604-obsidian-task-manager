// A chosen closing date is already a calendar date: never apply midnightOffset
// to it a second time. Only the default date uses getAdjustedNow().
function parseDailyClosingDate(value, calendarToday = window.moment()) {
  const date = window.moment(value, "YYYY-MM-DD", true);
  if (!date.isValid() || !/^\d{4}-\d{2}-\d{2}$/.test(value || "")) throw new Error("올바른 마감 날짜를 선택해 주세요.");
  if (date.isAfter(calendarToday, "day")) throw new Error("미래 날짜로는 마감할 수 없습니다.");
  return date.startOf("day");
}

function replaceDailyClosingSection(utils, content, header, replacement) {
  const range = utils.getSectionRange(content, header);
  if (range) return content.slice(0, range.start) + replacement + content.slice(range.end);
  return replacement ? content.trimEnd() + "\n\n" + replacement : content;
}

async function prepareDailyClosingMonth(manager, content, closingDate) {
  const { utils, settings, app, fileManager } = manager;
  const sourceMonth = utils.getChecklistMonth(content, settings.lastActiveMonth || utils.getAdjustedNow().format("YYYY-MM"));
  const targetMonth = closingDate.format("YYYY-MM");
  const checklistHeader = t("header_checklist", settings.language);
  const statsHeader = t("header_stats", settings.language);
  const checklistRange = utils.getSectionRange(content, checklistHeader);
  if (!checklistRange) throw new Error("체크리스트 구간이 없어 마감을 중단했습니다. 체크 상태는 초기화하지 않았습니다.");
  const liveChecklist = content.slice(checklistRange.start, checklistRange.end);
  const statsRange = utils.getSectionRange(content, statsHeader);
  const liveStats = statsRange ? content.slice(statsRange.start, statsRange.end) : "";
  const liveTable = utils.getChecklistTable(content);
  if (!liveTable) throw new Error("체크리스트 표가 없어 마감을 중단했습니다.");
  if (sourceMonth === targetMonth) return { content, sourceMonth, targetMonth, restore: value => value };

  // Read the chosen month's own table; never re-label the current month's rows.
  const archivePath = utils.getMonthlyArchivePath(closingDate).path;
  const archiveFile = app.vault.getAbstractFileByPath(archivePath);
  let targetTable = "";
  if (archiveFile) {
    const archive = await fileManager.getActiveViewOrFileText(archiveFile);
    if (utils.getChecklistMonth(archive, targetMonth) !== targetMonth) throw new Error("선택한 날짜와 월간 아카이브의 소속 월이 다릅니다.");
    targetTable = utils.getChecklistTable(archive);
  }
  if (!targetTable) {
    const header = liveTable.trim().split("\n")[0];
    const columns = header.trim().replace(/^\||\|$/g, "").split("|");
    const rows = Array.from({ length: closingDate.daysInMonth() }, (_, i) => `| ${i + 1} | ${columns.slice(1).map(() => "-").join(" | ")} |`);
    targetTable = [header, "| " + columns.map(() => ":--:").join(" | ") + " |", ...rows].join("\n");
  }
  const block = `${checklistHeader}\n<!--mw-checklist-month:${targetMonth}-->\n${targetTable.trim()}\n\n`;
  const working = replaceDailyClosingSection(utils, content, checklistHeader, block);
  const historical = targetMonth < sourceMonth;
  return {
    content: working, sourceMonth, targetMonth, historical,
    // Advancing a month requires archiving the existing month's own data first.
    previousMonth: historical ? null : { date: window.moment(sourceMonth + "-01", "YYYY-MM-DD", true), table: liveTable },
    restore(value) {
      if (!historical) return value;
      value = replaceDailyClosingSection(utils, value, checklistHeader, liveChecklist);
      value = replaceDailyClosingSection(utils, value, statsHeader, liveStats);
      const rows = liveTable.trim().split("\n");
      return utils.updateRoutineSectionBold(value, utils.getDeficientItems(rows[0], rows.slice(2), utils.getAdjustedNow()));
    }
  };
}
