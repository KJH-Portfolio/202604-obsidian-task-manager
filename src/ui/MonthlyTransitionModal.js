// src/ui/MonthlyTransitionModal.ts
var import_obsidian16 = require("obsidian");
var MonthlyTransitionModal = class extends import_obsidian16.Modal {
  constructor(app, language, prevMonthStr, currentMonthStr, onConfirm, onLater) {
    super(app);
    __publicField(this, "language");
    __publicField(this, "prevMonthStr");
    __publicField(this, "currentMonthStr");
    __publicField(this, "onConfirm");
    __publicField(this, "onLater");
    this.language = language;
    this.prevMonthStr = prevMonthStr;
    this.currentMonthStr = currentMonthStr;
    this.onConfirm = onConfirm;
    this.onLater = onLater;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("myworld-startup-modal");
    const container = contentEl.createDiv({ cls: "modal-content" });
    const header = container.createDiv({ cls: "myworld-startup-header" });
    const iconSpan = header.createSpan({ text: "\u{1F5D3}\uFE0F", cls: "myworld-startup-icon" });
    iconSpan.style.fontSize = "1.3em";
    const titleBox = header.createDiv();
    const isKo = this.language === "ko";
    const titleText = isKo ? `\uC0C8\uB85C\uC6B4 \uB2EC(${this.currentMonthStr})\uC774 \uC2DC\uC791\uB418\uC5C8\uC2B5\uB2C8\uB2E4!` : `New Month (${this.currentMonthStr}) Has Started!`;
    titleBox.createEl("h3", { text: titleText, cls: "myworld-startup-title" });
    const subTitle = isKo ? `\uC9C0\uB09C\uB2EC(${this.prevMonthStr}) \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uC544\uCE74\uC774\uBE59 \uC548\uB0B4` : `Archiving guide for previous month (${this.prevMonthStr})`;
    titleBox.createDiv({ text: subTitle, cls: "myworld-startup-subtitle" });
    const descCard = container.createDiv({ cls: "myworld-project-overview-card" });
    descCard.style.padding = "12px 14px";
    descCard.style.margin = "8px 0";
    descCard.createEl('p',{text:isKo ? '지난달 기록을 아카이브하고 이번 달 체크리스트를 초기화합니다.' : 'Archive last month and reset the checklist for this month.',cls:'myworld-margin-0'});
    const btnContainer = container.createDiv({ cls: "myworld-flex-between" });
    btnContainer.style.marginTop = "14px";
    btnContainer.style.display = "flex";
    btnContainer.style.justifyContent = "flex-end";
    btnContainer.style.gap = "10px";
    const btnLater = btnContainer.createEl("button", {
      text: t("modal_monthly_transition_btn_later", this.language)
    });
    btnLater.addClass("myworld-cal-foot-btn");
    btnLater.style.padding = "8px 16px";
    btnLater.addEventListener("click", () => {
      this.close();
      this.onLater();
    });
    const btnConfirm = btnContainer.createEl("button", {
      text: t("modal_monthly_transition_btn_confirm", this.language)
    });
    btnConfirm.addClass("mod-cta");
    btnConfirm.style.padding = "8px 20px";
    btnConfirm.style.fontWeight = "600";
    btnConfirm.addEventListener("click", async () => {
      this.close();
      await this.onConfirm();
    });
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};

