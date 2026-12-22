// src/DateManager.ts
var DateManager = class {
  constructor(settings) {
    // public으로 변경하여 saveSettings 시 main.ts에서 즉시 갱신 가능하도록 함
    __publicField(this, "settings");
    this.settings = settings;
  }
  /**
   * midnightOffsetHour를 반영한 현재 시간(moment 객체) 반환
   */
  getAdjustedNow() {
    var _a;
    const now = window.moment();
    const offset = (_a = this.settings.midnightOffsetHour) != null ? _a : 4;
    if (now.hour() < offset) {
      return now.clone().subtract(1, "days");
    }
    return now;
  }
  getTodayStart() {
    return this.getAdjustedNow().clone().startOf("day").toDate();
  }
  formatDate(dateMoment) {
    return dateMoment.format(DATE_FORMATS.DATE_ONLY);
  }
  formatTime(dateMoment) {
    return dateMoment.format(DATE_FORMATS.TIME_ONLY);
  }
  formatDateTime(dateMoment) {
    return dateMoment.format(DATE_FORMATS.DATE_TIME);
  }
  // Archive Date Formats
  getYear(dateMoment) {
    return dateMoment.format(DATE_FORMATS.ARCHIVE_YEAR);
  }
  getQuarter(dateMoment) {
    return `Q${dateMoment.quarter()}`;
  }
  getMonth(dateMoment) {
    return dateMoment.format("MM");
  }
  getYearMonth(dateMoment) {
    return dateMoment.format(DATE_FORMATS.ARCHIVE_MONTH);
  }
  getWeek(dateMoment) {
    return dateMoment.format(DATE_FORMATS.ARCHIVE_WEEK);
  }
};

