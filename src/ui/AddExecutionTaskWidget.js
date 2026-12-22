// src/ui/AddExecutionTaskWidget.ts
var import_obsidian2 = require("obsidian");
var import_view4 = require("@codemirror/view");
var import_state4 = require("@codemirror/state");
var AddExecutionTaskWidget = class extends import_view4.WidgetType {
  constructor(onAddClick, lang) {
    super();
    this.onAddClick = onAddClick;
    this.lang = lang;
  }
  eq() {
    return true;
  }
  ignoreEvent() {
    return true;
  }
  toDOM() {
    const span = createSpan();
    span.className = "myworld-add-execution-btn";
    span.title = this.lang === "ko" ? "\uC2E4\uD589 \uD560 \uC77C \uCD94\uAC00" : "Add Task to Execution";
    span.contentEditable = "false";
    (0, import_obsidian2.setIcon)(span, "pencil");
    span.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onAddClick();
    });
    return span;
  }
};
var RebuildDecorations4 = import_state4.StateEffect.define();
function buildAddExecutionTaskButtonExtension(app, getPlugin, onOpenAddModal) {
  return import_view4.ViewPlugin.fromClass(class {
    constructor(view) {
      __publicField(this, "decorations");
      __publicField(this, "currentView");
      __publicField(this, "timer", null);
      this.currentView = view;
      this.decorations = this.buildDecorations(view);
    }
    update(update) {
      this.currentView = update.view;
      if (update.docChanged) {
        this.decorations = this.decorations.map(update.changes);
      }
      const isTyping = update.transactions.some((tr) => tr.isUserEvent("input") || tr.isUserEvent("delete"));
      const forceRebuild = update.transactions.some((tr) => tr.effects.some((e) => e.is(RebuildDecorations4)));
      if (forceRebuild || !isTyping && !update.view.composing && (update.viewportChanged || update.geometryChanged)) {
        this.decorations = this.buildDecorations(update.view);
      } else if (!isTyping && !update.view.composing && (update.docChanged || update.focusChanged || update.selectionSet)) {
        if (this.timer)
          window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
          this.currentView.dispatch({ effects: RebuildDecorations4.of(null) });
        }, 150);
      }
    }
    destroy() {
      if (this.timer) {
        window.clearTimeout(this.timer);
        this.timer = null;
      }
    }
    buildDecorations(view) {
      const builder = new import_state4.RangeSetBuilder();
      const leaf = app.workspace.getLeavesOfType("markdown").find((l) => l.view.containerEl.contains(view.dom));
      const activeFile = leaf ? leaf.view.file : null;
      if (!activeFile)
        return builder.finish();
      const plugin = getPlugin();
      const activePath = activeFile.path.replace(/\\/g, "/");
      const schedulePath = (plugin.settings.mainSchedulePath || "").replace(/\\/g, "/");
      const projectDir = (plugin.settings.projectDirectory || "").replace(/\\/g, "/");
      const dirPrefix = projectDir.endsWith("/") ? projectDir : projectDir + "/";
      const isProject = activePath.startsWith(dirPrefix) && activePath !== schedulePath;
      if (!isProject)
        return builder.finish();
      const lang = plugin.settings.language || "en";
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = view.state.doc.lineAt(pos);
          const text = line.text.trim();
          const isExecHeader = /^#\s+(실행|Execution)$/i.test(text);
          if (isExecHeader) {
            builder.add(
              line.to,
              line.to,
              import_view4.Decoration.widget({
                widget: new AddExecutionTaskWidget(() => onOpenAddModal(activeFile), lang),
                side: 1
              })
            );
          }
          pos = line.to + 1;
        }
      }
      return builder.finish();
    }
  }, {
    decorations: (v) => v.decorations
  });
}

