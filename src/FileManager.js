// src/FileManager.ts
var import_obsidian8 = require("obsidian");
var FileManager = class {
  constructor(app, pluginWritingFiles) {
    __publicField(this, "app");
    // Exact normalized contents identify our own modify events without hiding external edits.
    __publicField(this, "pluginWritingFiles");
    this.app = app;
    this.pluginWritingFiles = pluginWritingFiles;
    this.writeQueues = new Map();
    this.writingTimers = new Map();
    this.disposed = false;
    this.archiveReads=new Map();
    this.archiveReadEpoch=0;
  }
  getFile(path) {
    if (!path)
      return null;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof import_obsidian8.TFile) {
      return file;
    }
    return null;
  }
  /**
   * 경로 상의 노트를 안전하게 가져오고, 없으면 상위 폴더와 기본 노트를 자동으로 뚝딱 생성.
   * 사용자가 노트를 삭제하더라도 에러 없이 자동 복구 생성됨.
   */
  async ensureFileExists(path, defaultContent = "") {
    if (!path)
      return null;
    let file = this.getFile(path);
    if (file)
      return file;
    const findInVault = this.app.vault.getFiles().find((f) => f.path === path);
    if (findInVault instanceof import_obsidian8.TFile)
      return findInVault;
    const lastSlash = path.lastIndexOf("/");
    if (lastSlash !== -1) {
      const folder = path.substring(0, lastSlash);
      const parts = folder.split("/");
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
    try {
      return await this.app.vault.create(path, defaultContent);
    } catch (e) {
      const existing=this.getFile(path) || this.app.vault.getFiles().find((f) => f.path === path);
      if(existing)return existing;
      throw e;
    }
  }
  assertActive() {
    if (this.disposed) throw new Error("플러그인이 종료되어 저장을 중단했습니다.");
  }
  enqueueWrite(path, task) {
    const previous=this.writeQueues.get(path) || Promise.resolve();
    const result=previous.then(()=>{this.assertActive();return task();});
    const tail=result.catch(()=>{}).finally(()=>{
      if(this.writeQueues.get(path)===tail)this.writeQueues.delete(path);
    });
    this.writeQueues.set(path,tail);
    return result;
  }
  sourceEditor(file) {
    const active=this.app.workspace.getActiveViewOfType?.(import_obsidian8.MarkdownView);
    const views=[active,...this.app.workspace.getLeavesOfType("markdown").map(leaf=>leaf.view)];
    return views.find(view=>view instanceof import_obsidian8.MarkdownView && view.file?.path===file.path &&
      (view.getState?.()?.mode || view.leaf?.getViewState?.().state?.mode)==="source")?.editor || null;
  }
  async getActiveViewOrFileText(file) {
    const editor=this.sourceEditor(file);
    return editor ? editor.getValue() : await this.app.vault.read(file);
  }
  invalidateRead(path) {this.archiveReadEpoch++;this.archiveReads.delete(path);}
  async getCachedArchiveText(file) {
    if(this.sourceEditor(file) || !Number.isFinite(file.stat?.mtime) || !Number.isFinite(file.stat?.size))return this.getActiveViewOrFileText(file);
    const key=file.stat.mtime+':'+file.stat.size,cached=this.archiveReads.get(file.path);
    if(cached?.key===key)return cached.text;
    const epoch=this.archiveReadEpoch;
    const text=await this.getActiveViewOrFileText(file);
    if(epoch!==this.archiveReadEpoch || key!==file.stat.mtime+':'+file.stat.size)return text;
    this.archiveReads.delete(file.path);this.archiveReads.set(file.path,{key,text});
    while(this.archiveReads.size>64)this.archiveReads.delete(this.archiveReads.keys().next().value);
    return text;
  }
  markOwnWrite(path, content, normalized = false) {
    this.invalidateRead(path);
    const record={content:content.replace(/\r/g,""),normalized};
    window.clearTimeout(this.writingTimers.get(path));
    this.pluginWritingFiles.set(path,record);
    this.writingTimers.set(path,window.setTimeout(()=>this.clearOwnWrite(path,record),3000));
    return record;
  }
  clearOwnWrite(path, record) {
    if(this.pluginWritingFiles.get(path)!==record)return;
    this.pluginWritingFiles.delete(path);
    window.clearTimeout(this.writingTimers.get(path));
    this.writingTimers.delete(path);
  }
  async isOwnWrite(file) {
    if(!this.pluginWritingFiles.has(file.path))return false;
    return Boolean(this.ownWriteRecord(file,await this.app.vault.read(file)));
  }
  ownWriteRecord(file, content) {
    const record=this.pluginWritingFiles.get(file.path);
    if(record && content.replace(/\r/g,"")===record.content)return record;
    if(record)this.clearOwnWrite(file.path,record);
    return null;
  }
  dispose() {
    this.archiveReads.clear();
    this.disposed=true;
    for(const timer of this.writingTimers.values())window.clearTimeout(timer);
    this.writingTimers.clear();this.pluginWritingFiles.clear();
  }
  async update(file, transform, options={}) {
    return this.enqueueWrite(file.path,async()=>{
      const original=await this.getActiveViewOrFileText(file);
      const updated=await transform(original);
      return this.writeChecked(file,original,updated,options);
    });
  }
  async pluginWrite(file, content) {
    return this.update(file,()=>content,{normalize:false});
  }
  async saveIfChanged(file, originalContent, newContent, options={}) {
    return this.enqueueWrite(file.path,()=>this.writeChecked(file,originalContent,newContent,options));
  }
  async writeChecked(file, originalContent, newContent, {normalize=true}={}) {
    this.assertActive();
    const normalized = normalize && file.path.endsWith('.md');
    if(normalized)newContent=normalizeSegmentGoals(newContent);
    if(originalContent===newContent)return false;
    const check=current=>{
      this.assertActive();
      const openEditor=this.sourceEditor(file);
      if(current!==originalContent || (openEditor && openEditor.getValue()!==originalContent)) {
        const error=new Error("저장 전에 파일이 변경되었습니다. 기존 내용을 덮어쓰지 않았습니다. 다시 시도해 주세요.");
        error.code="NOTE_CHANGED";
        throw error;
      }
    };
    let record;
    const mark=()=>{record=this.markOwnWrite(file.path,newContent,normalized);};
    try {
      const editor=this.sourceEditor(file);
      if(editor) {
        check(editor.getValue());
        const changes=this.diffLines(originalContent.split("\n"),newContent.split("\n"));
        mark();
        editor.transaction({changes});
      } else if(typeof this.app.vault.process==='function') {
        // Obsidian serializes the read/compare/write against other vault operations.
        await this.app.vault.process(file,current=>{check(current);mark();return newContent;});
      } else {
        // Older Obsidian: internal writers remain serialized; external writes are best-effort checked.
        check(await this.app.vault.read(file));
        mark();
        await this.app.vault.modify(file,newContent);
      }
      return true;
    } catch(error) {
      if(record)this.clearOwnWrite(file.path,record);
      throw error;
    }
  }
  /**
   * 두 줄 배열을 비교해 실제로 달라진 구간만 EditorChange 배열로 반환한다.
   * 줄 수가 같으면 변경된 줄만, 줄 수가 다르면 달라지기 시작한 지점부터
   * 달라지는 마지막 지점까지를 하나의 change로 묶어서 반환한다.
   * 이 방식은 CM6에게 "문서 전체"가 아닌 "좁은 구간"만 바뀌었음을 알려주므로
   * 뷰포트 스크롤 리셋이 발생하지 않는다.
   */
  diffLines(origLines, newLines) {
    let startIdx = 0;
    const minLen = Math.min(origLines.length, newLines.length);
    while (startIdx < minLen && origLines[startIdx] === newLines[startIdx]) {
      startIdx++;
    }
    if (startIdx === origLines.length && startIdx === newLines.length) {
      return [];
    }
    let origEnd = origLines.length - 1;
    let newEnd = newLines.length - 1;
    while (origEnd >= startIdx && newEnd >= startIdx && origLines[origEnd] === newLines[newEnd]) {
      origEnd--;
      newEnd--;
    }
    if (origLines.length === newLines.length) {
      const changes = [];
      for (let i = startIdx; i <= origEnd; i++) {
        const oLine = origLines[i];
        const nLine = newLines[i];
        if (oLine !== nLine) {
          if (nLine.startsWith(oLine)) {
            changes.push({
              from: { line: i, ch: oLine.length },
              to: { line: i, ch: oLine.length },
              text: nLine.substring(oLine.length)
            });
          } else if (oLine.startsWith(nLine)) {
            changes.push({
              from: { line: i, ch: nLine.length },
              to: { line: i, ch: oLine.length },
              text: ""
            });
          } else {
            changes.push({
              from: { line: i, ch: 0 },
              to: { line: i, ch: oLine.length },
              text: nLine
            });
          }
        }
      }
      return changes;
    }
    if (origEnd < startIdx) {
      if(startIdx===origLines.length) {
        const end={line:origLines.length-1,ch:origLines[origLines.length-1].length};
        return [{from:end,to:end,text:"\n"+newLines.slice(startIdx,newEnd+1).join("\n")}];
      }
      const insertText = newLines.slice(startIdx, newEnd + 1).join("\n") + "\n";
      return [{
        from: { line: startIdx, ch: 0 },
        to: { line: startIdx, ch: 0 },
        text: insertText
      }];
    }
    if (newEnd < startIdx) {
      if(origEnd===origLines.length-1 && startIdx>0) {
        return [{from:{line:startIdx-1,ch:origLines[startIdx-1].length},to:{line:origEnd,ch:origLines[origEnd].length},text:""}];
      }
      const endLineIndex = origEnd + 1 < origLines.length ? origEnd + 1 : origEnd;
      const endCh = origEnd + 1 < origLines.length ? 0 : origLines[origEnd].length;
      return [{
        from: { line: startIdx, ch: 0 },
        to: { line: endLineIndex, ch: endCh },
        text: ""
      }];
    }
    const replacementText = newLines.slice(startIdx, newEnd + 1).join("\n");
    return [{
      from: { line: startIdx, ch: 0 },
      to: { line: origEnd, ch: origLines[origEnd].length },
      text: replacementText
    }];
  }
};

