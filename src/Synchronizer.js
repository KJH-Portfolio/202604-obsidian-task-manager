// src/Synchronizer.ts
var Synchronizer = class {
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
  // 명령 팔레트에서 요청한 경우에만 기존 프로젝트에 식별자를 일괄 추가한다.
  async syncProjectNoteIdentifiers(projectFile) {
    let originalContent = "";
    try {
      return await this.fileManager.update(projectFile, originalContent => {
      const lines = originalContent.split("\n");
      const visible = withoutFencedTasks(lines);
      let isModified = false;
      let usedIds;
      let inTargetSection = false;
      for (let i = 0; i < lines.length; i++) {
        const line = visible[i];
        const heading = markdownHeading(line);
        if (heading?.level === 1) {
          inTargetSection = /^(?:🏃‍♂️\s*)?(?:실행|Execution)$/i.test(heading.title) || REGEX.PLAN_HEADER.test(`# ${heading.title}`);
          continue;
        }
        if (inTargetSection && REGEX.MATCH_TASK.test(line)) {
          const match = line.match(REGEX.EXTRACT_ID);
          if (!match || !match[2]) {
            usedIds ??= this.utils.projectBlockIdSet(originalContent,projectFile);
            const newId = this.utils.generateBlockId([],usedIds);
            lines[i] = `${line.trimEnd()} ^${newId}`;
            isModified = true;
          }
        }
      }
      if (isModified) {
        const newContent = lines.join("\n");
        return newContent;
      }
      return originalContent;
      });
    } catch (e) {
      console.error("Project Identifier Sync Error:", e);
      throw e;
    }
  }
};

