import { App, Modal } from "obsidian";
import { t } from "../i18n";

export class MonthlyTransitionModal extends Modal {
    private language: string;
    private prevMonthStr: string;
    private currentMonthStr: string;
    private onConfirm: () => Promise<void> | void;
    private onLater: () => void;

    constructor(
        app: App,
        language: string,
        prevMonthStr: string,
        currentMonthStr: string,
        onConfirm: () => Promise<void> | void,
        onLater: () => void
    ) {
        super(app);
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

        // Header
        const header = container.createDiv({ cls: "myworld-startup-header" });
        header.createSpan({ text: "🗓️", cls: "myworld-startup-icon myworld-monthly-icon" });

        const titleBox = header.createDiv();
        const isKo = this.language === "ko";
        const titleText = isKo 
            ? `새로운 달(${this.currentMonthStr})이 시작되었습니다!` 
            : `New Month (${this.currentMonthStr}) Has Started!`;
        titleBox.createEl("h3", { text: titleText, cls: "myworld-startup-title" });
        
        const subTitle = isKo 
            ? `지난달(${this.prevMonthStr}) 체크리스트 아카이빙 안내` 
            : `Archiving guide for previous month (${this.prevMonthStr})`;
        titleBox.createDiv({ text: subTitle, cls: "myworld-startup-subtitle" });

        // Description Card
        const descCard = container.createDiv({ cls: "myworld-project-overview-card myworld-monthly-desc-card" });

        descCard.createEl("p", { 
            text: t("modal_monthly_transition_desc", this.language),
            cls: "myworld-margin-0 myworld-monthly-desc-text" 
        });

        descCard.createEl("p", {
            text: isKo 
                ? "💡 [아카이브 후 비우기]를 누르면 지난달 통계가 월간 아카이브에 영구 저장되고, 스케줄 노트 표가 새 달(1일~말일)을 위해 깨끗하게 비워집니다."
                : "💡 Clicking [Archive & Reset] will permanently save previous stats to monthly archives and clear the schedule checklist for the new month.",
            cls: "myworld-text-muted-sm myworld-monthly-detail-note"
        });

        // Button Container
        const btnContainer = container.createDiv({ cls: "myworld-flex-between myworld-monthly-btn-container" });

        const btnLater = btnContainer.createEl("button", { 
            text: t("modal_monthly_transition_btn_later", this.language) 
        });
        btnLater.addClass("myworld-cal-foot-btn", "myworld-monthly-btn-later");
        btnLater.addEventListener("click", () => {
            this.close();
            this.onLater();
        });

        const btnConfirm = btnContainer.createEl("button", { 
            text: t("modal_monthly_transition_btn_confirm", this.language) 
        });
        btnConfirm.addClass("mod-cta", "myworld-monthly-btn-confirm");
        btnConfirm.addEventListener("click", async () => {
            this.close();
            await this.onConfirm();
        });
    }

    onClose() {
        const { contentEl } = this;
        contentEl.empty();
    }
}
