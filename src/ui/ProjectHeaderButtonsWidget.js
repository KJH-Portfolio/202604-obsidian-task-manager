// src/ui/ProjectHeaderButtonsWidget.ts
var import_obsidian15 = require("obsidian");
var import_view6 = require("@codemirror/view");
var import_state6 = require("@codemirror/state");
var ProjectHeaderBtnWidget = class extends import_view6.WidgetType {
  constructor(actionType, iconName, tooltip, onClick) {
    super();
    this.actionType = actionType;
    this.iconName = iconName;
    this.tooltip = tooltip;
    this.onClick = onClick;
  }
  eq(other) {
    return other.actionType === this.actionType && other.tooltip === this.tooltip;
  }
  ignoreEvent() {
    return true;
  }
  toDOM() {
    const span = createSpan();
    span.className = `myworld-header-action-btn myworld-btn-project-${this.actionType}`;
    span.title = this.tooltip;
    span.contentEditable = "false";
    (0, import_obsidian15.setIcon)(span, this.iconName);
    span.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onClick();
    });
    return span;
  }
};
var RebuildDecorations6 = import_state6.StateEffect.define();
function buildProjectHeaderButtonsExtension(app, getPlugin, onAction) {
  return import_view6.ViewPlugin.fromClass(class {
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
      const forceRebuild = update.transactions.some((tr) => tr.effects.some((e) => e.is(RebuildDecorations6)));
      if (forceRebuild || !isTyping && !update.view.composing && (update.viewportChanged || update.geometryChanged)) {
        this.decorations = this.buildDecorations(update.view);
      } else if (!isTyping && !update.view.composing && (update.docChanged || update.focusChanged || update.selectionSet)) {
        if (this.timer)
          window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
          this.currentView.dispatch({ effects: RebuildDecorations6.of(null) });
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
      const builder = new import_state6.RangeSetBuilder();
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
      const isKo = lang === "ko";
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = view.state.doc.lineAt(pos);
          const text = line.text.trim();
          if (/^#\s+(개요|Overview)$/i.test(text)) {
            builder.add(
              line.to,
              line.to,
              import_view6.Decoration.widget({
                widget: new ProjectHeaderBtnWidget(
                  "overview",
                  "settings",
                  isKo ? "\uD504\uB85C\uC81D\uD2B8 \uAC1C\uC694 \uAD00\uB9AC" : "Manage Project Overview",
                  () => onAction(activeFile, "overview")
                ),
                side: 1
              })
            );
          } else if (/^#\s+(계획|Plan)$/i.test(text)) {
            builder.add(
              line.to,
              line.to,
              import_view6.Decoration.widget({
                widget: new ProjectHeaderBtnWidget(
                  "plan",
                  "settings",
                  isKo ? "\uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D \uAD00\uB9AC" : "Manage Project Plan",
                  () => onAction(activeFile, "plan")
                ),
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

