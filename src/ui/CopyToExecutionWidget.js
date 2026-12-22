var import_view3 = require("@codemirror/view");
var projectEditorState = require("@codemirror/state").EditorState;
var projectEditorInfo = require("obsidian").editorInfoField;

function buildProjectPlanCompletionExtension(getPlugin) {
  return projectEditorState.transactionFilter.of(transaction=>{
    if (!transaction.docChanged || !projectEditorInfo || transaction.isUserEvent("undo") || transaction.isUserEvent("redo"))
      return transaction;
    const file = transaction.startState.field(projectEditorInfo,false)?.file;
    const {utils} = getPlugin();
    if (!file || !utils.isProjectFile(file)) return transaction;
    const checked = new Set();
    const before = transaction.startState.doc;
    const after = transaction.newDoc;
    transaction.changes.iterChanges((fromA,toA,fromB,toB)=>{
      const oldLine = before.lineAt(fromA), newLine = after.lineAt(fromB);
      if (toA > oldLine.to || toB > newLine.to) return;
      const previous = parseTaskRow(oldLine.text);
      if (!previous || previous.completed || !REGEX.MATCH_TASK_COMPLETED.test(newLine.text)) return;
      if (changeTaskMarker(newLine.text,previous.checkState) === oldLine.text) checked.add(newLine.number-1);
    });
    if (!checked.size) return transaction;
    const changes = utils.projectPlanCompletionChanges(after.toString(),(_,line)=>checked.has(line));
    return changes.length ? [transaction,{changes,sequential:true}] : transaction;
  });
}

var CopyToExecutionWidget = class extends import_view3.WidgetType {
  constructor(plugin, file) {
    super();
    this.plugin = plugin;
    this.file = file;
  }
  eq(other) {
    return this.file.path === other.file.path;
  }
  toDOM(view) {
    const document = view.dom.ownerDocument;
    const widget = document.createElement("span");
    const button = widget.appendChild(document.createElement("span"));
    button.className = "myworld-copy-btn";
    button.textContent = "↑";
    button.title = "실행에 복사";
    button.setAttribute("aria-label","실행에 복사");
    button.addEventListener("mousedown",event=>event.preventDefault());
    bindReadingTaskAction(button,()=>{
      if (widget.isConnected === false) return;
      const position = view.posAtDOM(widget);
      if (!Number.isInteger(position) || position < 0) return;
      const line = view.state.doc.lineAt(position).number - 1;
      const displayed = view.state.doc.toString();
      this.plugin.enqueueUiFileWrite(this.file.path,async()=>{
        const latest = await this.plugin.fileManager.getActiveViewOrFileText(this.file);
        if (latest !== displayed) throw new Error("문서가 변경되었습니다. 실행에 다시 복사해 주세요.");
        await this.plugin.saveProjectExecutionCopy(this.file,latest,line);
      });
    });
    return widget;
  }
};

function buildCopyToExecutionButtonExtension(app, getPlugin) {
  return import_view3.ViewPlugin.fromClass(class {
    constructor(view) {
      this.decorations = this.buildDecorations(view);
    }
    update(update) {
      if (update.docChanged || update.viewportChanged || update.geometryChanged) {
        this.decorations = this.buildDecorations(update.view);
      }
    }
    buildDecorations(view) {
      const plugin = getPlugin();
      const leaf = app.workspace.getLeavesOfType("markdown")
        .find(candidate=>candidate.view.containerEl.contains(view.dom));
      const file = leaf?.view.file;
      if (!file || !plugin.utils.isProjectFile(file)) return import_view3.Decoration.none;

      const doc = view.state.doc;
      if (this.document !== doc || this.path !== file.path) {
        this.document = doc;
        this.path = file.path;
        const text = doc.toString();
        this.plan = plugin.utils.getSectionRange(text,"# 계획");
        this.execution = plugin.utils.getSectionRange(text,"# 실행");
        this.tasks = markdownListOutline(text.split("\n"),{document:true}).byLine;
        this.linkedIds = plugin.utils.projectLinkedTaskIds(text);
      }
      const inSection = (range,position)=> range && position >= range.start && position < range.end;
      const widgets = [], seen = new Set();
      for (const {from,to} of view.visibleRanges) {
        for (let position=from; position<=to; ) {
          const line = doc.lineAt(position);
          position = line.to + 1;
          if (seen.has(line.number)) continue;
          seen.add(line.number);
          const inPlan = inSection(this.plan,line.from);
          if (!inPlan && !inSection(this.execution,line.from)) continue;
          const task = this.tasks.get(line.number-1);
          if (!task) continue;
          const metadata = readTaskMetadata(task.text);
          const canCopy = inPlan;
          const linked = this.linkedIds.has(inPlan ? metadata.blockId : executionPlanId(metadata));
          if (!canCopy && !linked) continue;
          const idStart = line.text.match(/[ \t]+\^[a-zA-Z0-9-]+[ \t]*$/)?.index ?? line.text.length;
          const titleStart = line.text.length - task.text.length;
          if (linked && titleStart < idStart) {
            widgets.push(import_view3.Decoration.mark({class:"myworld-project-linked"}).range(line.from + titleStart,line.from + idStart));
          }
          if (canCopy) widgets.push(import_view3.Decoration.widget({
            widget:new CopyToExecutionWidget(plugin,file), side:-1
          }).range(line.from + idStart));
        }
      }
      return import_view3.Decoration.set(widgets,true);
    }
  }, {decorations: plugin=>plugin.decorations});
}
