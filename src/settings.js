// src/settings.ts
var DEFAULT_SETTINGS = {
  language: "ko",
  mainSchedulePath: "1. Project/01.\uC2A4\uCF00\uC904.md",
  archiveDirectory: "4. Archive/98.Schedule",
  templatesDirectory: "3. Resource/01.Tools/Obsidian tools/01.Templater",
  scriptsDirectory: "3. Resource/01.Tools/Obsidian tools/Scripts",
  statsDirectory: "4. Archive/99.Stats",
  midnightOffsetHour: 4,
  projectDirectory: "1. Project/00.Tasks",
  lastActiveMonth: "",
  customTemplates: {
    dailySchedule: ""
  }
};
function createTaskSettings(saved = {}) {
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    customTemplates: { ...DEFAULT_SETTINGS.customTemplates, ...saved.customTemplates }
  };
}
var MyWorldTaskManagerSettingTab = class extends import_obsidian5.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    __publicField(this, "plugin");
    this.plugin = plugin;
  }
  refresh() {
    this.renderSettings();
  }
  display() {
    this.renderSettings();
  }
  renderSettings() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_general", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_language_name", this.plugin.settings.language)).setDesc(t("settings_language_desc", this.plugin.settings.language)).addDropdown((dropdown) => {
      dropdown.addOption("en", "English");
      dropdown.addOption("ko", "\uD55C\uAD6D\uC5B4");
      dropdown.setValue(this.plugin.settings.language);
      dropdown.onChange(async (value) => {
        const oldLang = this.plugin.settings.language;
        this.plugin.settings.language = value;
        if (oldLang !== value) {
          if (this.plugin.settings.mainSchedulePath === t("default_main_schedule_path", oldLang)) {
            this.plugin.settings.mainSchedulePath = t("default_main_schedule_path", value);
          }
          if (this.plugin.settings.archiveDirectory === t("default_archive_folder", oldLang)) {
            this.plugin.settings.archiveDirectory = t("default_archive_folder", value);
          }
          if (this.plugin.settings.templatesDirectory === t("default_templates_folder", oldLang)) {
            this.plugin.settings.templatesDirectory = t("default_templates_folder", value);
          }
          if (this.plugin.settings.statsDirectory === t("default_stats_directory", oldLang)) {
            this.plugin.settings.statsDirectory = t("default_stats_directory", value);
          }
        }
        await this.plugin.saveSettings();
        this.refresh();
      });
    });
    new import_obsidian5.Setting(containerEl).setName(this.plugin.settings.language === "ko" ? "\u2699\uFE0F \uB8E8\uD2F4 \uAD00\uB9AC \uBC0F \uC124\uC815" : "\u2699\uFE0F Routine Manager & Structure").setDesc(this.plugin.settings.language === "ko" ? "\uB8E8\uD2F4 \uCE74\uD14C\uACE0\uB9AC(\uB8E8\uD2F4 \uC774\uB984)\uC640 \uC138\uBD80 \uC2E4\uD589 \uD56D\uBAA9\uC744 GUI \uCC3D\uC5D0\uC11C \uC190\uC27D\uAC8C \uCD94\uAC00, \uC218\uC815, \uC0AD\uC81C\uD569\uB2C8\uB2E4." : "Add, edit, or remove routine categories and items via user-friendly GUI modal.").addButton((btn) => {
      btn.setButtonText(this.plugin.settings.language === "ko" ? "\uB8E8\uD2F4 \uD3B8\uC9D1 \uBAA8\uB2EC \uC5F4\uAE30" : "Open Routine Manager").setCta().onClick(async () => {
        await this.plugin.openRoutineManagerModal();
      });
    });
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_paths", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_main_schedule_name", this.plugin.settings.language)).setDesc(t("settings_main_schedule_desc", this.plugin.settings.language)).addText((text) => {
      text.setPlaceholder(t("default_main_schedule_path", this.plugin.settings.language)).setValue(this.plugin.settings.mainSchedulePath).onChange(async (value) => {
        this.plugin.settings.mainSchedulePath = value.trim();
        await this.plugin.saveSettings();
      });
      new FileSuggest(this.app, text.inputEl);
    });
    new import_obsidian5.Setting(containerEl).setName(t("settings_archive_folder_name", this.plugin.settings.language)).setDesc(t("settings_archive_folder_desc", this.plugin.settings.language)).addText((text) => {
      text.setPlaceholder(t("default_archive_folder", this.plugin.settings.language)).setValue(this.plugin.settings.archiveDirectory).onChange(async (value) => {
        this.plugin.settings.archiveDirectory = value.trim();
        await this.plugin.saveSettings();
      });
      new FolderSuggest(this.app, text.inputEl);
    });
    new import_obsidian5.Setting(containerEl).setName(this.plugin.settings.language === "ko" ? "\uD0DC\uC2A4\uD06C \uACC4\uD68D\uC11C \uD3F4\uB354 \uACBD\uB85C" : "Task Plan Directory").setDesc(this.plugin.settings.language === "ko" ? "\uC2A4\uCF00\uC904 \uB178\uD2B8\uC640 \uC5F0\uB3D9\uB418\uC5B4 \uD0DC\uC2A4\uD06C \uC2DD\uBCC4\uC790(^p-1) \uBC0F D-Day\uB97C \uAD00\uB9AC\uD560 \uC804\uC6A9 \uD3F4\uB354\uB97C \uC9C0\uC815\uD569\uB2C8\uB2E4." : "Folder path where task plan notes are stored for identifier sync and D-Day tracking.").addText((text) => {
      text.setPlaceholder("1. Project/00.Tasks").setValue(this.plugin.settings.projectDirectory || "1. Project/00.Tasks").onChange(async (value) => {
        this.plugin.settings.projectDirectory = value.trim() || "1. Project/00.Tasks";
        await this.plugin.saveSettings();
      });
      new FolderSuggest(this.app, text.inputEl);
    });
    new import_obsidian5.Setting(containerEl).setName(t("settings_templates_folder_name", this.plugin.settings.language)).setDesc(t("settings_templates_folder_desc", this.plugin.settings.language)).addText((text) => {
      const defaultDir = t("default_templates_folder", this.plugin.settings.language);
      text.setPlaceholder(defaultDir).setValue(this.plugin.settings.templatesDirectory || defaultDir).onChange(async (value) => {
        this.plugin.settings.templatesDirectory = value.trim();
        await this.plugin.saveSettings();
      });
      new FolderSuggest(this.app, text.inputEl);
    });
    new import_obsidian5.Setting(containerEl).setName(t("settings_midnight_offset_name", this.plugin.settings.language)).setDesc(t("settings_midnight_offset_desc", this.plugin.settings.language)).addText((text) => {
      var _a;
      text.setPlaceholder("4").setValue(((_a = this.plugin.settings.midnightOffsetHour) != null ? _a : 4).toString()).onChange(async (value) => {
        const digits = value.trim();
        const hour = Number(digits);
        if (/^[0-9]+$/.test(digits) && hour <= 12) {
          this.plugin.settings.midnightOffsetHour = hour;
          await this.plugin.saveSettings();
        }
      });
      text.inputEl.addEventListener("blur", () => text.setValue(String(this.plugin.settings.midnightOffsetHour)));
      text.inputEl.type = "number";
      text.inputEl.min = "0";
      text.inputEl.max = "12";
    });
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_helper_para", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_para_create_name", this.plugin.settings.language)).setDesc(t("settings_para_create_desc", this.plugin.settings.language)).addButton((btn) => btn.setButtonText(t("settings_para_create_btn", this.plugin.settings.language)).setCta().onClick(async () => {
      new ConfirmModal(this.app, t("confirm_para_create", this.plugin.settings.language).replace(/\\n/g, "\n"), this.plugin.settings.language, async () => {
        try {
          const count = await this.plugin.templateHelper.setupParaStructure();
          if (count > 0) {
            new import_obsidian5.Notice(t("notice_para_created", this.plugin.settings.language, { count }));
          } else {
            new import_obsidian5.Notice(t("notice_para_exists", this.plugin.settings.language));
          }
        } catch (err) {
          console.error(err);
          new import_obsidian5.Notice(t("notice_para_error", this.plugin.settings.language));
        }
      }).open();
    }));
    new import_obsidian5.Setting(containerEl).setName(t("settings_zettel_create_name", this.plugin.settings.language)).setDesc(t("settings_zettel_create_desc", this.plugin.settings.language)).addButton((btn) => btn.setButtonText(t("settings_zettel_create_btn", this.plugin.settings.language)).setCta().onClick(async () => {
      new ConfirmModal(this.app, t("confirm_zettel_create", this.plugin.settings.language).replace(/\\n/g, "\n"), this.plugin.settings.language, async () => {
        try {
          const count = await this.plugin.templateHelper.setupZettelkastenStructure();
          if (count > 0) {
            new import_obsidian5.Notice(t("notice_zettel_created", this.plugin.settings.language, { count }));
          } else {
            new import_obsidian5.Notice(t("notice_zettel_exists", this.plugin.settings.language));
          }
        } catch (err) {
          console.error(err);
          new import_obsidian5.Notice(t("notice_zettel_error", this.plugin.settings.language));
        }
      }).open();
    }));
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_helper_file", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_template_create_name", this.plugin.settings.language)).setDesc(t("settings_template_create_desc", this.plugin.settings.language)).addButton((btn) => btn.setButtonText(t("settings_template_create_btn", this.plugin.settings.language)).setCta().onClick(() => {
      const defaultDir = this.plugin.settings.templatesDirectory || "3. Resource/01.Templates";
      new TemplatePathModal(this.app, defaultDir, this.plugin.settings.language, async (resultPath) => {
        try {
          await this.plugin.templateHelper.createDefaultTemplatesFolderAndFiles(resultPath);
          this.plugin.settings.templatesDirectory = resultPath;
          await this.plugin.saveSettings();
          this.refresh();
          new import_obsidian5.Notice(t("notice_template_created", this.plugin.settings.language, { resultPath }));
        } catch (err) {
          console.error(err);
          new import_obsidian5.Notice(t("notice_template_error", this.plugin.settings.language));
        }
      }).open();
    }));
    new import_obsidian5.Setting(containerEl).setName(t("settings_schedule_create_name", this.plugin.settings.language)).setDesc(t("settings_schedule_create_desc", this.plugin.settings.language)).addButton((btn) => btn.setButtonText(t("settings_schedule_create_btn", this.plugin.settings.language)).setCta().onClick(async () => {
      const file = await this.plugin.createTodayScheduleFile();
      if (file) {
      }
    }));
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_custom_templates", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_custom_daily_name", this.plugin.settings.language)).setDesc(t("settings_custom_daily_desc", this.plugin.settings.language)).addTextArea((text) => text.setValue(this.plugin.settings.customTemplates.dailySchedule).setPlaceholder(t("settings_custom_daily_placeholder", this.plugin.settings.language)).onChange(async (value) => {
      this.plugin.settings.customTemplates.dailySchedule = value;
      await this.plugin.saveSettings();
    }));
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_danger_zone", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_reset_name", this.plugin.settings.language)).setDesc(t("settings_reset_desc", this.plugin.settings.language)).addButton((btn) => {
      btn.setButtonText(t("settings_reset_btn", this.plugin.settings.language));
      btn.buttonEl.addClass("mod-warning");
      btn.onClick(async () => {
        new ConfirmModal(this.app, t("confirm_reset", this.plugin.settings.language), this.plugin.settings.language, async () => {
          this.plugin.settings = createTaskSettings();
          await this.plugin.saveSettings();
          this.refresh();
          new import_obsidian5.Notice(t("notice_reset_complete", this.plugin.settings.language));
        }).open();
      });
    });
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_support", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_support_name", this.plugin.settings.language)).setDesc(t("settings_support_desc", this.plugin.settings.language)).addButton((btn) => {
      btn.setButtonText(t("settings_support_btn", this.plugin.settings.language));
      btn.onClick(() => {
        window.open("https://github.com/KJH-Portfolio/202604-obsidian-task-manager/issues");
      });
    });
    new import_obsidian5.Setting(containerEl).setName(t("settings_header_plugins", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(containerEl).setName(t("settings_plugins_name", this.plugin.settings.language)).setDesc(t("settings_plugins_desc", this.plugin.settings.language)).addButton((btn) => {
      btn.setButtonText(t("settings_plugins_btn", this.plugin.settings.language));
      btn.onClick(() => {
        new EssentialPluginsModal(this.app, this.plugin.settings.language).open();
      });
    });
    let isNoticeVisible = false;
    const toggleBtnSetting = new import_obsidian5.Setting(containerEl).setName(t("settings_notice_toggle_name", this.plugin.settings.language)).setDesc(t("settings_notice_toggle_desc", this.plugin.settings.language));
    const noticeEl = containerEl.createDiv();
    noticeEl.hide();
    new import_obsidian5.Setting(noticeEl).setName(t("settings_notice_update_title", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(noticeEl).setDesc(t("settings_notice_update_content", this.plugin.settings.language));
    new import_obsidian5.Setting(noticeEl).setName(t("settings_notice_dev_title", this.plugin.settings.language)).setHeading();
    new import_obsidian5.Setting(noticeEl).setDesc(t("settings_notice_dev_content", this.plugin.settings.language));
    toggleBtnSetting.addButton((btn) => {
      btn.setButtonText(t("btn_show_content", this.plugin.settings.language));
      btn.onClick(() => {
        isNoticeVisible = !isNoticeVisible;
        if (isNoticeVisible) {
          noticeEl.show();
          btn.setButtonText(t("btn_hide_content", this.plugin.settings.language));
        } else {
          noticeEl.hide();
          btn.setButtonText(t("btn_show_content", this.plugin.settings.language));
        }
      });
    });
  }
};
var EssentialPluginsModal = class extends import_obsidian5.Modal {
  constructor(app, language) {
    super(app);
    __publicField(this, "language");
    this.language = language;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: t("modal_plugins_title", this.language) });
    const descDiv = contentEl.createDiv();
    const descText = t("modal_plugins_desc", this.language);
    descText.split("\n").forEach((line) => {
      if (line.trim() === "") {
        descDiv.createEl("br");
      } else {
        descDiv.createEl("p", { text: line, cls: "myworld-plugin-desc-line" });
      }
    });
    new import_obsidian5.Setting(contentEl).addButton(
      (btn) => btn.setButtonText("Close").onClick(() => {
        this.close();
      })
    );
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
var TemplatePathModal = class extends import_obsidian5.Modal {
  constructor(app, defaultPath, language, onSubmit) {
    super(app);
    __publicField(this, "language");
    __publicField(this, "resultPath");
    __publicField(this, "onSubmit");
    this.language = language;
    this.resultPath = defaultPath;
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: t("modal_template_path_title", this.language) });
    contentEl.createEl("p", { text: t("modal_template_path_desc", this.language).replace(/\\n/g, "\n") });
    new import_obsidian5.Setting(contentEl).setName(t("modal_template_path_label", this.language)).addText((text) => {
      text.setPlaceholder(t("default_templates_folder", this.language)).setValue(this.resultPath).onChange((value) => {
        this.resultPath = value.trim();
      });
      const suggest = new FolderSuggest(this.app, text.inputEl);
      const createButton = () => contentEl.querySelector("button.mod-cta");
      suggest.onSelected = () => createButton()?.focus();
      text.inputEl.addEventListener("keydown", e => {
        if (e.key !== "Enter" || e.defaultPrevented || e.isComposing || e.keyCode === 229 ||
            e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
        if (text.inputEl.ownerDocument.querySelector(".suggestion-item.is-active")) return;
        e.preventDefault();
        createButton()?.click();
      });
    });
    new import_obsidian5.Setting(contentEl).addButton(
      (btn) => btn.setButtonText(t("btn_create", this.language)).setCta().onClick(async () => {
        if (!this.resultPath) {
          new import_obsidian5.Notice(t("notice_empty_path", this.language));
          return;
        }
        this.close();
        await this.onSubmit(this.resultPath);
      })
    ).addButton(
      (btn) => btn.setButtonText(t("btn_cancel", this.language)).onClick(() => {
        this.close();
      })
    );
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
var ConfirmModal = class extends import_obsidian5.Modal {
  constructor(app, message, language, onConfirm) {
    super(app);
    __publicField(this, "language");
    __publicField(this, "message");
    __publicField(this, "onConfirm");
    this.language = language;
    this.message = message;
    this.onConfirm = onConfirm;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("p", { text: this.message });
    new import_obsidian5.Setting(contentEl).addButton(
      (btn) => btn.setButtonText(t("btn_confirm", this.language)).setCta().onClick(async () => {
        this.close();
        await this.onConfirm();
      })
    ).addButton(
      (btn) => btn.setButtonText(t("btn_cancel", this.language)).onClick(() => {
        this.close();
      })
    );
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};

