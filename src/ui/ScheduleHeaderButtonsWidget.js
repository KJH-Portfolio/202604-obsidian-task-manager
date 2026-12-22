// src/ui/ScheduleHeaderButtonsWidget.ts
var import_obsidian3 = require("obsidian");
var import_view5 = require("@codemirror/view");
var import_state5 = require("@codemirror/state");
var ScheduleHeaderBtnWidget = class extends import_view5.WidgetType {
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
    span.className = `myworld-header-action-btn myworld-btn-${this.actionType}`;
    span.title = this.tooltip;
    span.contentEditable = "false";
    if (this.actionType === "daily-reset") {
      span.setCssStyles({
        position: "absolute",
        right: "8px",
        top: "50%",
        transform: "translateY(-50%)",
        marginLeft: "0"
      });
    }
    (0, import_obsidian3.setIcon)(span, this.iconName);
    span.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onClick();
    });
    span.addEventListener("mouseenter", () => {
      if (this.actionType === "daily-reset") {
        span.setCssStyles({ transform: "translateY(-50%) scale(1.18)" });
      }
    });
    span.addEventListener("mouseleave", () => {
      if (this.actionType === "daily-reset") {
        span.setCssStyles({ transform: "translateY(-50%)" });
      }
    });
    return span;
  }
};
var RebuildDecorations5 = import_state5.StateEffect.define();
function buildScheduleHeaderButtonsExtension(app, getPlugin, onAction) {
  return import_view5.ViewPlugin.fromClass(class {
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
      const forceRebuild = update.transactions.some((tr) => tr.effects.some((e) => e.is(RebuildDecorations5)));
      if (forceRebuild || !isTyping && !update.view.composing && (update.viewportChanged || update.geometryChanged)) {
        this.decorations = this.buildDecorations(update.view);
      } else if (!isTyping && !update.view.composing && (update.docChanged || update.focusChanged || update.selectionSet)) {
        if (this.timer)
          window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
          this.currentView.dispatch({ effects: RebuildDecorations5.of(null) });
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
      const builder = new import_state5.RangeSetBuilder();
      const leaf = app.workspace.getLeavesOfType("markdown").find((l) => l.view.containerEl.contains(view.dom));
      const activeFile = leaf ? leaf.view.file : null;
      if (!activeFile)
        return builder.finish();
      const plugin = getPlugin();
      const activePath = activeFile.path.replace(/\\/g, "/");
      const schedulePath = (plugin.settings.mainSchedulePath || "").replace(/\\/g, "/");
      const isSchedule = activePath === schedulePath;
      if (!isSchedule)
        return builder.finish();
      const lang = plugin.settings.language || "en";
      const isKo = lang === "ko";
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = view.state.doc.lineAt(pos);
          const text = line.text.trim();
          if (/^#\s+(루틴|Routine)$/i.test(text)) {
            builder.add(
              line.from,
              line.from,
              import_view5.Decoration.line({ class: "myworld-header-with-btn" })
            );
            builder.add(
              line.to,
              line.to,
              import_view5.Decoration.widget({
                widget: new ScheduleHeaderBtnWidget(
                  "routine-manager",
                  "settings",
                  isKo ? "\uB8E8\uD2F4 \uD3B8\uC9D1 \uBC0F \uC124\uC815" : "Edit Routine Manager",
                  () => onAction(activeFile, "routine-manager")
                ),
                side: 1
              })
            );
            builder.add(
              line.to,
              line.to,
              import_view5.Decoration.widget({
                widget: new ScheduleHeaderBtnWidget(
                  "daily-reset",
                  "sun",
                  isKo ? "\uC77C\uAC04 \uB9C8\uAC10 \uC2E4\uD589" : "Run Daily Reset",
                  () => onAction(activeFile, "daily-reset")
                ),
                side: 2
              })
            );
          } else if (/^#\s+Todo$/i.test(text)) {
            builder.add(
              line.to,
              line.to,
              import_view5.Decoration.widget({
                widget: new ScheduleHeaderBtnWidget(
                  "todo-manager",
                  "settings",
                  isKo ? "Todo \uD56D\uBAA9 \uAD00\uB9AC" : "Manage Todo Items",
                  () => onAction(activeFile, "todo-manager")
                ),
                side: 1
              })
            );
          } else if (/^#\s+(체크리스트|Checklist)$/i.test(text)) {
            builder.add(
              line.to,
              line.to,
              import_view5.Decoration.widget({
                widget: new ScheduleHeaderBtnWidget(
                  "monthly-archive",
                  "archive",
                  isKo ? "\uC6D4\uAC04 \uC544\uCE74\uC774\uBE0C \uC0DD\uC131" : "Create Monthly Archive",
                  () => onAction(activeFile, "monthly-archive")
                ),
                side: 1
              })
            );
          } else if (/^#\s+(Project|프로젝트)$/i.test(text)) {
            builder.add(
              line.to,
              line.to,
              import_view5.Decoration.widget({
                widget: new ScheduleHeaderBtnWidget(
                  "project-manager",
                  "settings",
                  isKo ? "\uD504\uB85C\uC81D\uD2B8 \uC2E4\uD589 \uD56D\uBAA9 \uAD00\uB9AC" : "Manage Project Tasks",
                  () => onAction(activeFile, "project-manager")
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

