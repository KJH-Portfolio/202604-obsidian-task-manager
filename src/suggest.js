// src/suggest.ts
var import_obsidian4 = require("obsidian");
var FolderSuggest = class extends import_obsidian4.AbstractInputSuggest {
  constructor(app, inputEl) {
    super(app, inputEl);
    __publicField(this, "inputEl");
    // 명시적 속성 선언으로 부모 클래스 속성명 불일치 회피
    // 리스너를 인스턴스 변수로 저장하여 중복 등록 방지 및 정리 가능하도록 함
    __publicField(this, "keydownHandler");
    this.inputEl = inputEl;
    this.keydownHandler = (e) => {
      if (e.key === "Enter" && !e.defaultPrevented && !e.repeat && !e.isComposing && e.keyCode !== 229 &&
          !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
        const activeItem = this.inputEl.ownerDocument.querySelector(".suggestion-item.is-active");
        if (activeItem)
          return;
        const suggestions = this.getSuggestions(this.inputEl.value);
        if (suggestions.length > 0) {
          this.selectSuggestion(suggestions[0]);
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    this.inputEl.addEventListener("keydown", this.keydownHandler);
  }
  getSuggestions(inputStr) {
    const abstractFiles = this.app.vault.getAllLoadedFiles();
    const folders = [];
    const lowerInputStr = inputStr.toLowerCase();
    for (const file of abstractFiles) {
      if (file instanceof import_obsidian4.TFolder) {
        if (file.path !== "/" && file.path.toLowerCase().contains(lowerInputStr)) {
          folders.push(file);
        }
      }
    }
    return folders.sort((a, b) => a.path.localeCompare(b.path));
  }
  renderSuggestion(folder, el) {
    el.setText(folder.path);
  }
  selectSuggestion(folder) {
    this.inputEl.value = folder.path;
    this.inputEl.dispatchEvent(new Event("input"));
    this.close();
    this.onSelected?.();
  }
  // Bug N: close() 시 removeEventListener를 하지 않음
  // 설정 탭이 닫힐 면 DOM 자체가 파괴되므로 메모리 누수 없음
  // close() 때 제거하면 두 번째 사용부터 Enter 키가 먹통이 되는 버그 발생
  close() {
    super.close();
  }
};
var FileSuggest = class extends import_obsidian4.AbstractInputSuggest {
  constructor(app, inputEl) {
    super(app, inputEl);
    __publicField(this, "inputEl");
    // 명시적 속성 선언으로 부모 클래스 속성명 불일치 회피
    // 리스너를 인스턴스 변수로 저장하여 중복 등록 방지 및 정리 가능하도록 함
    __publicField(this, "keydownHandler");
    this.inputEl = inputEl;
    this.keydownHandler = (e) => {
      if (e.key === "Enter" && !e.defaultPrevented && !e.repeat && !e.isComposing && e.keyCode !== 229 &&
          !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
        const activeItem = this.inputEl.ownerDocument.querySelector(".suggestion-item.is-active");
        if (activeItem)
          return;
        const suggestions = this.getSuggestions(this.inputEl.value);
        if (suggestions.length > 0) {
          this.selectSuggestion(suggestions[0]);
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    this.inputEl.addEventListener("keydown", this.keydownHandler);
  }
  getSuggestions(inputStr) {
    const abstractFiles = this.app.vault.getAllLoadedFiles();
    const files = [];
    const lowerInputStr = inputStr.toLowerCase();
    for (const file of abstractFiles) {
      if (file instanceof import_obsidian4.TFile && file.extension === "md") {
        if (file.path.toLowerCase().contains(lowerInputStr)) {
          files.push(file);
        }
      }
    }
    return files.sort((a, b) => a.path.localeCompare(b.path));
  }
  renderSuggestion(file, el) {
    el.setText(file.path);
  }
  selectSuggestion(file) {
    this.inputEl.value = file.path;
    this.inputEl.dispatchEvent(new Event("input"));
    this.close();
  }
  // Bug N: close() 시 removeEventListener를 하지 않음
  // 설정 탭이 닫힐 면 DOM 자체가 파괴되므로 메모리 누수 없음
  // close() 때 제거하면 두 번째 사용부터 Enter 키가 먹통이 되는 버그 발생
  close() {
    super.close();
  }
};

