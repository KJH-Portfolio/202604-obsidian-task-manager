// src/ui/DDayBadgePlugin.ts
var import_view2 = require("@codemirror/view");
var import_state2 = require("@codemirror/state");
var DDayBadgeWidget = class extends import_view2.WidgetType {
  constructor(badge, color, isImportant = false) {
    super();
    this.badge = badge;
    this.color = color;
    this.isImportant = isImportant;
  }
  eq(other) {
    return other.badge === this.badge && other.color === this.color && other.isImportant === this.isImportant;
  }
  toDOM() {
    const cls = "dday-virtual-badge" + (this.isImportant ? " is-important" : "");
    const span = createSpan({ cls });
    span.textContent = this.badge;
    span.style.color = this.color;
    return span;
  }
};
class SchedulePlanStatusWidget extends import_view2.WidgetType {
  constructor(number,language) {
    super();
    this.number=number;
    this.language=language;
  }
  eq(other) {
    return this.number===other.number && this.language===other.language;
  }
  toDOM(view) {
    const badge=createSchedulePlanBadge(view.dom.ownerDocument,this.language);
    badge.title=`${this.number}구역`;
    return badge;
  }
}
var RebuildDecorations2 = import_state2.StateEffect.define();
const taskDeadlinesByDocument = new WeakMap();
function editorTaskDeadlines(doc) {
  let deadlines = taskDeadlinesByDocument.get(doc);
  if (!deadlines) {
    deadlines = new Map();
    for (const [index,{date}] of markdownTaskPresentation(doc.toString().split("\n"))) {
      if (date) deadlines.set(index+1,date);
    }
    taskDeadlinesByDocument.set(doc, deadlines);
  }
  return deadlines;
}
var buildDDayBadgePlugin = (app, getPlugin) => import_view2.ViewPlugin.fromClass(class {
  constructor(view) {
    this.view=view;taskDayViews.add(view);
    __publicField(this, "decorations");
    this.decorations=this.buildDeco(view);
    this.refresh=taskEditorDecorationRefresh(view,RebuildDecorations2,current=>this.buildDeco(current));
  }
  update(update) {
    this.decorations=this.refresh.update(update,this.decorations);
  }
  destroy() {
    taskDayViews.delete(this.view);
    this.refresh.destroy();
  }
  buildDeco(view) {
    const builder = new import_state2.RangeSetBuilder();
    const leaf = app.workspace.getLeavesOfType("markdown").find((l) => l.view.containerEl.contains(view.dom));
    const activeFile = leaf ? leaf.view.file : null;
    if (!activeFile)
      return builder.finish();
    const plugin = getPlugin();
    const activePath = activeFile.path.replace(/\\/g, "/");
    const schedulePath = (plugin.settings.mainSchedulePath || "").replace(/\\/g, "/");
    const projectDir = (plugin.settings.projectDirectory || "").replace(/\\/g, "/");
    const dirPrefix = projectDir.endsWith("/") ? projectDir : projectDir + "/";
    const isSchedule = activePath === schedulePath;
    const isProject = activePath.startsWith(dirPrefix);
    if (!isSchedule && !isProject)
      return builder.finish();
    const todayStr = window.moment().format("YYYY-MM-DD");
    const doc = view.state.doc;
    const segment=isSchedule ? currentTodoSegment() : null;
    let deadlines;
    for (const { from, to } of view.visibleRanges) {
      let pos = from;
      while (pos <= to) {
        const line = doc.lineAt(pos);
        pos = line.to + 1;
        if(segment && /^ {0,3}#[ \t]+Todo(?:[ \t]+#+)?[ \t]*$/i.test(line.text) &&
           editorScheduleSections(doc).some(section=>section.kind==="todo" && section.start===line.number-1)) {
          if(this.segmentPlanDoc!==doc) {
            this.segmentPlanDoc=doc;
            this.plannedSegments=todoPlannedSegments(doc.toString());
          }
          if(this.plannedSegments && !this.plannedSegments.has(segment)) {
            builder.add(line.to,line.to,import_view2.Decoration.widget({
              widget:new SchedulePlanStatusWidget(segment,plugin.settings.language),side:1
            }));
          }
        }
        const taskMatch = line.text.match(REGEX.STATUS_MATCH);
        if (taskMatch && taskMatch[1] === " ") {
          const metadata = readTaskMetadata(line.text);
          const dateStr = metadata.date || (/^[ \t]/.test(line.text) ? (deadlines ??= editorTaskDeadlines(doc)).get(line.number) : undefined);
          if (dateStr) {
            const msPerDay = 864e5;
            const todayMs = new Date(todayStr).getTime();
            const targetMs = new Date(dateStr).getTime();
            if (!isNaN(targetMs)) {
              const diff = Math.round((targetMs - todayMs) / msPerDay);
              let badge = "";
              let color = "";
              if (diff < 0) {
                badge = "[!]";
                color = "#8c0028";
              } else if (diff === 0) {
                badge = "[D]";
                color = "#e93147";
              } else if (diff === 1) {
                badge = "[D]";
                color = "#ffd200";
              } else if (diff === 2) {
                badge = "[D]";
                color = "#44cf6e";
              } else if (diff === 3) {
                badge = "[D]";
                color = "#086ddd";
              } else {
                badge = "[D]";
                color = "#969696";
              }
              const deco = import_view2.Decoration.widget({
                widget: new DDayBadgeWidget(badge, color, metadata.isImportant),
                side: 1
              });
              const insertPos = line.from + taskMatch[0].length;
              builder.add(insertPos, insertPos, deco);
            }
          }
        }
      }
    }
    return builder.finish();
  }
}, {
  decorations: (v) => v.decorations
});

