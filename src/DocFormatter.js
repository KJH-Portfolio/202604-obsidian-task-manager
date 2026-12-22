// src/DocFormatter.ts
var import_obsidian11 = require("obsidian");
var DocFormatter = class {
  /**
   * 언어별 기본 보일러플레이트(실행 필수 뼈대 문법) 템플릿 생성
   */
  static getDefaultBoilerplate(lang) {
    const l = lang.toLowerCase().trim();
    switch (l) {
      case "java":
        return [
          "public class Main {",
          "    public static void main(String[] args) {",
          "        ",
          "    }",
          "}"
        ].join("\n");
      case "c":
        return [
          "#include <stdio.h>",
          "",
          "int main() {",
          "    ",
          "    return 0;",
          "}"
        ].join("\n");
      case "cpp":
      case "c++":
        return [
          "#include <iostream>",
          "using namespace std;",
          "",
          "int main() {",
          "    ",
          "    return 0;",
          "}"
        ].join("\n");
      case "python":
      case "py":
        return [
          "def main():",
          "    ",
          "",
          'if __name__ == "__main__":',
          "    main()"
        ].join("\n");
      case "html":
        return [
          "<!DOCTYPE html>",
          "<html>",
          "<head>",
          '    <meta charset="UTF-8">',
          "    <title>Title</title>",
          "</head>",
          "<body>",
          "    ",
          "</body>",
          "</html>"
        ].join("\n");
      default:
        return "";
    }
  }
  /**
   * 문자열 리터럴 및 주석을 제거한 순수 코드 반환 (중괄호/콜론 안전 검사용)
   */
  static stripStringsAndComments(line) {
    return line.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/g, "").replace(/#.*$/g, "").replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/'(?:[^'\\]|\\.)*'/g, "''");
  }
  /**
   * Java / C / C++ / JS / TS C-스타일 포매터
   * - 중괄호 { } 계층 구조 기반 4칸 들여쓰기 자동 정렬
   * - 키워드 및 중괄호 주변 공백 표준화 (if (...) {, } else {, } else if (...) {)
   * - 문자열/주석 내부의 중괄호는 오작동 없이 안전하게 무시
   */
  static formatCStyleCode(lines) {
    const formatted = [];
    let indentLevel = 0;
    const indentStr = "    ";
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (line.length === 0) {
        formatted.push("");
        continue;
      }
      line = line.replace(/^(\s*)\}else\s+if\s*\(/g, "} else if (").replace(/^(\s*)\}else\s*\{/g, "} else {").replace(/^(\s*)\}else\b/g, "} else").replace(/^(\s*)if\s*\(/g, "if (").replace(/^(\s*)else\s+if\s*\(/g, "else if (").replace(/^(\s*)for\s*\(/g, "for (").replace(/^(\s*)while\s*\(/g, "while (").replace(/^(\s*)switch\s*\(/g, "switch (").replace(/\)\s*\{/g, ") {").trim();
      const cleanCode = this.stripStringsAndComments(line);
      let closingBracesAtStart = 0;
      const closeMatch = cleanCode.match(/^(\}+)/);
      if (closeMatch) {
        closingBracesAtStart = closeMatch[1].length;
      }
      const currentIndent = Math.max(0, indentLevel - closingBracesAtStart);
      formatted.push(indentStr.repeat(currentIndent) + line);
      const openCount = (cleanCode.match(/\{/g) || []).length;
      const closeCount = (cleanCode.match(/\}/g) || []).length;
      indentLevel = Math.max(0, indentLevel + openCount - closeCount);
    }
    return formatted.join("\n");
  }
  /**
   * Python PEP 8 표준 포매터
   * - match-case, if-elif-else, for, while, def, class 콜론(:) 기반 스택 들여쓰기
   * - match 내부 case와 실행문(8칸) 계단식 정렬 완벽 보정
   * - 문자열 내부의 콜론은 오작동 없이 안전하게 무시
   */
  static formatPythonCode(lines) {
    const formatted = [];
    let indentLevel = 0;
    const indentStr = "    ";
    const blockStack = [];
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (line.length === 0) {
        formatted.push("");
        continue;
      }
      line = line.trim();
      const cleanCode = this.stripStringsAndComments(line);
      if (/^(?:elif|else|except|finally)\b/.test(cleanCode)) {
        if (blockStack.length > 0) {
          const top = blockStack[blockStack.length - 1];
          indentLevel = top.baseIndent;
        } else {
          indentLevel = Math.max(0, indentLevel - 1);
        }
      } else if (/^case\b/.test(cleanCode)) {
        const matchBlock = [...blockStack].reverse().find((b) => b.type === "match");
        if (matchBlock) {
          indentLevel = matchBlock.baseIndent + 1;
        } else {
          indentLevel = 1;
        }
      }
      formatted.push(indentStr.repeat(indentLevel) + line);
      if (/:\s*$/.test(cleanCode)) {
        const isMatch = /^match\b/.test(cleanCode);
        blockStack.push({ type: isMatch ? "match" : "block", baseIndent: indentLevel });
        indentLevel++;
      }
    }
    return formatted.join("\n");
  }
  /**
   * 종합 코드 블록 포맷팅
   */
  static formatCodeBlock(code, lang) {
    const rawLines = code.split("\n");
    const lines = [];
    let wasPrevEmpty = false;
    for (const line of rawLines) {
      const trimmed = line.trim();
      if (trimmed.length === 0) {
        if (!wasPrevEmpty && lines.length > 0) {
          lines.push("");
          wasPrevEmpty = true;
        }
      } else {
        lines.push(trimmed);
        wasPrevEmpty = false;
      }
    }
    while (lines.length > 0 && lines[lines.length - 1] === "") {
      lines.pop();
    }
    if (lines.length === 0) {
      return this.getDefaultBoilerplate(lang);
    }
    const normalizedLang = lang.toLowerCase().trim();
    const isCStyle = ["java", "c", "cpp", "javascript", "js", "typescript", "ts", "cs", "css"].includes(normalizedLang);
    if (isCStyle) {
      return this.formatCStyleCode(lines);
    }
    if (normalizedLang === "python" || normalizedLang === "py") {
      return this.formatPythonCode(lines);
    }
    return lines.join("\n");
  }
  /**
   * 문서 전체 또는 선택 영역 종합 스마트 포맷팅
   * 1. 프론트매터(YAML) 영역 안전 보호
   * 2. * 리스트 ➔ - 리스트 자동 변환
   * 3. 구분선(---) 앞뒤로 1줄 공백 보장 (가독성 & 마크다운 문법 보호)
   * 4. 리스트 사이 / 헤더 아래 / 연속된 빈 줄 완전 제거 (콤팩트 정돈)
   * 5. 모든 코드 블록(Java, C, Python 등) 표준 IDE 포맷팅 적용
   */
  static formatText(text) {
    const lines = text.split("\n");
    const result = [];
    let inCodeBlock = false;
    let codeBlockLang = "";
    let codeBuffer = [];
    let inFrontmatter = false;
    let frontmatterCount = 0;
    let prevLineType = "empty";
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed === "---" && (i === 0 || inFrontmatter || frontmatterCount < 2)) {
        frontmatterCount++;
        if (frontmatterCount === 1 && i === 0) {
          inFrontmatter = true;
          result.push(line);
          prevLineType = "frontmatter";
          continue;
        } else if (frontmatterCount === 2 && inFrontmatter) {
          inFrontmatter = false;
          result.push(line);
          prevLineType = "frontmatter";
          continue;
        }
      }
      if (inFrontmatter) {
        result.push(line);
        continue;
      }
      if (trimmed.startsWith("```")) {
        if (!inCodeBlock) {
          if (result.length > 0 && result[result.length - 1] !== "" && prevLineType !== "empty" && prevLineType !== "frontmatter" && prevLineType !== "header") {
            result.push("");
          }
          inCodeBlock = true;
          codeBlockLang = trimmed.replace(/^```/, "").trim();
          codeBuffer = [];
          result.push(line);
          prevLineType = "code";
        } else {
          inCodeBlock = false;
          const formattedCode = this.formatCodeBlock(codeBuffer.join("\n"), codeBlockLang);
          if (formattedCode.length > 0) {
            result.push(formattedCode);
          }
          result.push(line);
          prevLineType = "code";
        }
        continue;
      }
      if (inCodeBlock) {
        codeBuffer.push(line);
        continue;
      }
      if (trimmed.length === 0) {
        if (prevLineType === "list" || prevLineType === "header" || prevLineType === "empty" || prevLineType === "frontmatter") {
          continue;
        }
        result.push("");
        prevLineType = "empty";
        continue;
      }
      const isHr = /^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed);
      if (isHr) {
        if (result.length > 0 && result[result.length - 1] !== "" && prevLineType !== "empty" && prevLineType !== "frontmatter") {
          result.push("");
        }
        result.push(trimmed);
        prevLineType = "hr";
        continue;
      }
      if (prevLineType === "hr") {
        result.push("");
      }
      let processedLine = line;
      const listMatch = line.match(/^(\s*)\*\s+(.*)$/);
      if (listMatch) {
        processedLine = `${listMatch[1]}- ${listMatch[2]}`;
      }
      const isTableLine = trimmed.startsWith("|") && trimmed.endsWith("|") && !/^\|(?:\s*:?-+:?\s*\|)+$/.test(trimmed);
      if (isTableLine) {
        const cells = processedLine.split("|");
        for (let c = 1; c < cells.length - 1; c++) {
          const rawCell = cells[c];
          const trimmedCell = rawCell.trim();
          if (trimmedCell === "\\|\\|" || trimmedCell === "||" || trimmedCell === "`\\|\\|`" || trimmedCell === "`||`") {
            cells[c] = ` <code>&#124;&#124;</code> `;
          } else if (trimmedCell === "\\|" || trimmedCell === "|" || trimmedCell === "`\\|`" || trimmedCell === "`|`") {
            cells[c] = ` <code>&#124;</code> `;
          } else if (rawCell.includes("\\|") || rawCell.includes("`|")) {
            cells[c] = rawCell.replace(/`\\?\|\\?\|`/g, "<code>&#124;&#124;</code>").replace(/`\\?\|`/g, "<code>&#124;</code>").replace(/\\\|\\\|/g, "<code>&#124;&#124;</code>").replace(/\\\|/g, "<code>&#124;</code>");
          }
        }
        processedLine = cells.join("|");
      }
      const isList = /^\s*[-*+]\s+/.test(processedLine);
      const isHeader = /^#+\s+/.test(processedLine);
      result.push(processedLine.trimEnd());
      if (isList) {
        prevLineType = "list";
      } else if (isHeader) {
        prevLineType = "header";
      } else {
        prevLineType = "text";
      }
    }
    if (inCodeBlock && codeBuffer.length > 0) {
      result.push(this.formatCodeBlock(codeBuffer.join("\n"), codeBlockLang));
    }
    while (result.length > 0 && result[result.length - 1] === "") {
      result.pop();
    }
    return result.join("\n");
  }
  /**
   * 에디터에서 F5 포맷터 실행 진입점
   * @param target MarkdownView 또는 Editor 인스턴스
   * @param view 선택적 MarkdownView
   */
  static execute(target, view) {
    const editor = (target instanceof import_obsidian11.MarkdownView ? target.editor : target) || (view == null ? void 0 : view.editor);
    if (!editor)
      return;
    const selection = editor.getSelection();
    if (selection && selection.length > 0) {
      const formatted = this.formatText(selection);
      editor.replaceSelection(formatted);
      new import_obsidian11.Notice("\uC120\uD0DD \uC601\uC5ED \uD3EC\uB9F7\uD305 \uC644\uB8CC! \u2728");
      return;
    }
    const cursor = editor.getCursor();
    const docText = editor.getValue();
    const lines = docText.split("\n");
    let targetCodeBlock = null;
    let currentBlockStart = -1;
    let currentBlockLang = "";
    for (let i = 0; i < lines.length; i++) {
      const t2 = lines[i].trim();
      if (t2.startsWith("```")) {
        if (currentBlockStart === -1) {
          currentBlockStart = i;
          currentBlockLang = t2.replace(/^```/, "").trim();
        } else {
          const start = currentBlockStart;
          const end = i;
          const lang = currentBlockLang;
          currentBlockStart = -1;
          currentBlockLang = "";
          if (cursor.line >= start && cursor.line <= end) {
            targetCodeBlock = { startLine: start, endLine: end, lang };
            break;
          }
        }
      }
    }
    if (targetCodeBlock) {
      const { startLine, endLine, lang } = targetCodeBlock;
      const insideLines = lines.slice(startLine + 1, endLine);
      const isInitiallyEmpty = insideLines.join("").trim().length === 0;
      const formattedInside = this.formatCodeBlock(insideLines.join("\n"), lang);
      const from = { line: startLine + 1, ch: 0 };
      const to = { line: endLine, ch: 0 };
      const replacement = formattedInside.length > 0 ? formattedInside + "\n" : "";
      editor.replaceRange(replacement, from, to);
      if (isInitiallyEmpty && formattedInside.length > 0) {
        const norm = lang.toLowerCase().trim();
        if (norm === "java") {
          editor.setCursor({ line: startLine + 3, ch: 8 });
        } else if (norm === "c" || norm === "cpp" || norm === "c++") {
          editor.setCursor({ line: startLine + 4, ch: 4 });
        } else if (norm === "python" || norm === "py") {
          editor.setCursor({ line: startLine + 2, ch: 4 });
        }
        new import_obsidian11.Notice(`\u2728 ${lang.toUpperCase()} \uAE30\uBCF8 \uC2E4\uD589 \uBF08\uB300 \uBB38\uBC95 \uC790\uB3D9 \uC0DD\uC131!`);
      } else {
        new import_obsidian11.Notice(`${lang ? lang.toUpperCase() + " " : ""}\uCF54\uB4DC \uBE14\uB85D \uD3EC\uB9F7\uD305 \uC644\uB8CC! \u2615`);
      }
      return;
    }
    const formattedDoc = this.formatText(docText);
    if (formattedDoc !== docText) {
      editor.setValue(formattedDoc);
      editor.setCursor(cursor);
      new import_obsidian11.Notice("\uBB38\uC11C \uC804\uCCB4 \uC2A4\uB9C8\uD2B8 \uC815\uB3C8 \uC644\uB8CC! \u{1F9F9}\u2728");
    } else {
      new import_obsidian11.Notice("\uC774\uBBF8 \uAE54\uB054\uD558\uAC8C \uC815\uB3C8\uB41C \uBB38\uC11C\uC785\uB2C8\uB2E4. \u{1F44D}");
    }
  }
};

