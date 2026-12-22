// src/RoutineSyncEngine.ts
var RoutineSyncEngine = class {
  static moveAffirmationToEnd(content) {
    const lines=content.split("\n");
    const start=lines.findIndex(line=>/^>\s*\[!routine\]/i.test(line));
    if(start<0)return content;
    let end=start+1;
    while(end<lines.length && (lines[end].trim().startsWith(">") || !lines[end].trim()))end++;
    const block=lines.slice(start,end);
    const affirmation=block.find(line=>/^>\s*(?:확언|Affirmation)\s*:/i.test(line));
    if(!affirmation)return content;
    const kept=block.filter(line=>!/^>\s*(?:확언|Affirmation)\s*:/i.test(line));
    while(kept.length && (!kept.at(-1).trim() || /^>\s*$/.test(kept.at(-1))))kept.pop();
    lines.splice(start,end-start,...kept,"");
    return lines.join("\n");
  }
  // Migrate only the Step immediately beside the routine, never archived prose.
  static placeRoutineStep(content, value) {
    const lines = content.split("\n");
    let start = lines.findIndex(line => /^>\s*\[!routine\]/i.test(line));
    if (start < 0) return content;
    const pattern = /^\s*(?:>\s*)?(?:Step|도전)\s*:\s*(.*)$/i;
    let previous = start - 1;
    while (previous >= 0 && !lines[previous].trim()) previous--;
    let step = "";
    if (previous >= 0 && pattern.test(lines[previous])) {
      step = lines[previous].match(pattern)[1];
      lines.splice(previous, 1);
      start--;
    }
    for (let i = start + 1; i < lines.length; i++) {
      if (/^>\s*##\s/.test(lines[i]) || (lines[i].trim() && !lines[i].trim().startsWith(">"))) break;
      if (pattern.test(lines[i])) {
        step = lines[i].match(pattern)[1];
        lines.splice(i, /^>\s*$/.test(lines[i + 1] || "") ? 2 : 1);
        i--;
      }
    }
    step = String(value === undefined ? step : value).replace(/[\r\n]+/g, " ").trim();
    if (step) lines.splice(start + 1, 0, `> Step : ${step}`, ">");
    return this.moveAffirmationToEnd(lines.join("\n"));
  }
  static mergeChecklistTables(before, incoming) {
    const parse=text=>text.trim().split("\n").filter(l=>l.trim().startsWith("|")).map(l=>l.trim().slice(1,-1).split("|").map(v=>v.trim()));
    const old=parse(before),fresh=parse(incoming),headers=[...new Set([...(old[0] || []),...(fresh[0] || []).slice(1)])],rows=new Map();
    for(const table of [old,fresh])for(const cells of table.slice(2)) {
      const key=cells[0];if(!/^\d/.test(key))continue;
      const day=key.match(/^\d{4}-\d{2}-(\d{2})/)?.[1] || key;
      const dayKey=String(parseInt(day));
      if(Number(dayKey)<1 || Number(dayKey)>31)throw new Error("월간 표의 날짜가 유효하지 않습니다: "+key);
      const row=rows.get(dayKey) || {};
      table[0].slice(1).forEach((name,index)=>{const value=cells[index+1] || "";if(value && !["-","—"].includes(value) || !row[name])row[name]=value;});
      rows.set(dayKey,row);
    }
    return ["| "+headers.join(" | ")+" |","| "+headers.map(()=>":--:").join(" | ")+" |",...[...rows].sort((a,b)=>Number(a[0])-Number(b[0])).map(([day,row])=>"| "+[day,...headers.slice(1).map(name=>row[name] || "-")].join(" | ")+" |")].join("\n");
  }
  static validateStructure(structure, lang) {
    const names = new Set();
    for (const {name} of structure.categories) {
      const key = name.trim().toLowerCase();
      if (names.has(key)) throw new Error(lang === 'en'
        ? `A routine named “${name}” already exists. Choose a different name.`
        : `‘${name}’ 루틴이 이미 있습니다. 다른 이름을 입력해 주세요.`);
      names.add(key);
    }
    const dailyIds = new Set(structure.categories.filter(cat => cat.resetCycle !== 'weekly').map(cat => cat.id));
    if (structure.sections?.some(section => !dailyIds.has(section.startRoutineId))) {
      throw new Error('섹션의 시작 루틴을 선택하거나 사용하지 않는 경계를 삭제해 주세요.');
    }
    this.ensureSections(structure);
  }

  static async planRecordKeys(previous, next, loadDocuments) {
    const normalize = key => key.trim().toLowerCase();
    const oldById = new Map(previous.categories.map(cat => [cat.id, cat]));
    const assigned = new Set();
    const pending = [];
    const renames = new Map();
    for (const cat of next.categories) {
      const old = oldById.get(cat.id);
      const source = old && (old.recordKey || old.name);
      if (old?.name === cat.name && !assigned.has(normalize(source))) {
        cat.recordKey = source;
        assigned.add(normalize(source));
      } else {
        pending.push({cat, source});
      }
    }
    if (!pending.length) return renames;

    const oldKeyCounts = new Map();
    const history = new Map();
    const remember = key => {
      const normalized = normalize(key);
      if (!history.has(normalized)) history.set(normalized, key);
      else if (history.get(normalized) !== key) history.set(normalized, null);
    };
    for (const text of await loadDocuments()) for (const key of this.checklistKeys(text)) remember(key);
    for (const cat of previous.categories) {
      const key = cat.recordKey || cat.name;
      remember(key);
      const normalized = normalize(key);
      oldKeyCounts.set(normalized, (oldKeyCounts.get(normalized) || 0) + 1);
    }

    for (const {cat, source} of pending) {
      const normalizedSource = source && normalize(source);
      let key = source ? cat.name : history.get(normalize(cat.name)) || cat.name;
      const unavailable = candidate => {
        const normalized = normalize(candidate);
        return assigned.has(normalized) || (source && history.has(normalized) && candidate !== source &&
          (normalized !== normalizedSource || history.get(normalized) === null));
      };
      if (unavailable(key)) {
        let suffix = 2;
        do { key = `${cat.name} (${suffix++})`; } while (unavailable(key) || history.has(normalize(key)));
      }
      cat.recordKey = key;
      assigned.add(normalize(key));
      if (source && source !== key && oldKeyCounts.get(normalizedSource) === 1) renames.set(source, key);
    }
    return renames;
  }
  static readRecordKey(header, fallback) {
    try {return decodeURIComponent(header.match(/data-record-key="([^"]*)"/)?.[1] || encodeURIComponent(fallback));}
    catch (_) {return fallback;}
  }
  static ensureSections(structure) {
    if(!Array.isArray(structure.sections))structure.sections=[];
    if(structure.sections.some(section=>Object.prototype.hasOwnProperty.call(section,'startRoutineId'))) {
      const boundaries=new Map(structure.sections.filter(section=>section.startRoutineId).map(section=>[section.startRoutineId,section.id]));
      let current='';
      for(const cat of structure.categories) {
        if(cat.resetCycle==='weekly')continue;
        if(boundaries.has(cat.id))current=boundaries.get(cat.id);
        cat.sectionId=current;
      }
      const positions=new Map(structure.categories.map((cat,index)=>[cat.id,index]));
      structure.sections.sort((a,b)=>(positions.get(a.startRoutineId) ?? Infinity)-(positions.get(b.startRoutineId) ?? Infinity));
    }
    for(const cat of structure.categories) {
      if(!structure.sections.some(section=>section.id===cat.sectionId))cat.sectionId='';
    }
    return structure;
  }
  static orderedCategories(structure) {
    this.ensureSections(structure);
    if(structure.sections.some(section=>Object.prototype.hasOwnProperty.call(section,'startRoutineId')))return [...structure.categories.filter(cat=>cat.resetCycle!=='weekly'),...structure.categories.filter(cat=>cat.resetCycle==='weekly')];
    return [...structure.sections.flatMap(section=>structure.categories.filter(cat=>cat.resetCycle!=='weekly' && cat.sectionId===section.id)),
      ...structure.categories.filter(cat=>cat.resetCycle!=='weekly' && !structure.sections.some(section=>section.id===cat.sectionId)),
      ...structure.categories.filter(cat=>cat.resetCycle==='weekly')];
  }
  static ensureIdentity(structure) {
    for (const cat of structure.categories) {
      cat.id ||= "r-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
      cat.itemIds ||= [];
      cat.items.forEach((_, i) => {cat.itemIds[i] ||= "i-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);});
    }
    return this.ensureSections(structure);
  }
  static checklistKeys(content) {
    const keys = new Set();
    let inside = false;
    for (const line of content.split("\n")) {
      if (/^#\s+/.test(line)) inside = /^#\s+(체크리스트|Checklist)\s*$/i.test(line);
      if (inside && /^\|\s*(날짜|Date)\s*\|/i.test(line.trim())) {
        line.trim().slice(1,-1).split("|").slice(1).forEach(v=>keys.add(v.trim()));
      }
    }
    return keys;
  }

  static clickHeading(line) {
    const header = line.trimEnd().match(/^>\s*##\s+(.*)$/);
    if (!header) return null;
    const category = header[1].replace(/<[^>]+>/g,"").replace(/==/g,"").replace(/\s*\(누적형\)/g,"").trim();
    const id = header[1].match(/data-routine-id="([^"]+)"/)?.[1];
    const cumulative = /data-mode=["']step["']|data-cumulative=["']true["']|\(누적형\)/i.test(header[1]);
    return {category,id,cumulative};
  }
  static sourceClickTarget(doc, lineNumber) {
    let heading, index = 0;
    for (let i=lineNumber-1; i>=1; i--) {
      const line = doc.line(i).text;
      if (/^>\s*\[![^\]]+\]/.test(line)) return /^>\s*\[!routine\]/i.test(line) && heading ? {...heading,index} : null;
      if (line.trim() && !line.startsWith(">")) break;
      if (heading) continue;
      heading = this.clickHeading(line);
      if (!heading && /^>\s*[-*+]\s+\[.\]/.test(line)) index++;
    }
    return null;
  }
  static routineClickGroup(lines,category,categoryId) {
    const tasks=[];
    let inside=false,found=false,matched=false,cumulative=false;
    for(let i=0;i<lines.length;i++) {
      const line=lines[i];
      if(/^>\s*\[![^\]]+\]/.test(line)){inside=/^>\s*\[!routine\]/i.test(line);found=false;continue;}
      if(!inside)continue;
      if(!line.trim().startsWith(">") && line.trim()){inside=false;found=false;continue;}
      const header=this.clickHeading(line);
      if(header){
        found=categoryId ? header.id===categoryId : header.category.toLowerCase()===category.toLowerCase();
        if(found) {
          if(matched)return null;
          matched=true;
          cumulative=header.cumulative;
        }
      } else if(found && /^>\s*[-*+]\s+\[.\]/.test(line))tasks.push(i);
    }
    return matched ? {tasks,cumulative} : null;
  }
  static applyRoutineClick(content,category,index,half=false,categoryId,rendered,normalize) {
    const lines=content.split("\n");
    const group=this.routineClickGroup(lines,category,categoryId);
    if(!group)return content;
    const {tasks,cumulative}=group;
    if(rendered) {
      const itemId=line=>line?.match(/<!--mw-item:([^>]+)-->\s*$/)?.[1];
      const body=line=>line.replace(/^>\s*[-*+]\s+\[.\]\s*/, "").replace(/\s*<!--mw-item:[^>]+-->\s*$/, "").trim();
      const label=normalize(rendered.label);
      let id=rendered.itemId;
      let originalRows;
      if(!id && rendered.source) {
        const original=rendered.source.split(/\r?\n/);
        const oldGroup=this.routineClickGroup(original,category,categoryId);
        originalRows=oldGroup?.tasks.map(i=>original[i]);
        if(originalRows?.[index] && normalize(body(originalRows[index]))===label)id=itemId(originalRows[index]);
        else originalRows=undefined;
      }
      const matches=tasks.map((line,i)=>({line:lines[line],i})).filter(({line})=>
        id ? itemId(line)===id : normalize(body(line))===label);
      if(id) {
        if(matches.length!==1)return content;
        index=matches[0].i;
      } else if(matches.length===1 && !originalRows?.some((line,i)=>i!==index && normalize(body(line))===label)) {
        index=matches[0].i;
      } else {
        // Handwritten rows can lack IDs. Keep a duplicate's position only
        // while the rendered group still has the exact same items in order.
        if(!originalRows || originalRows.length!==tasks.length || !matches.some(match=>match.i===index))return content;
        if(!originalRows.every((line,i)=>body(line)===body(lines[tasks[i]]) && itemId(line)===itemId(lines[tasks[i]])))return content;
      }
    }
    if(index<0 || index>=tasks.length)return content;
    const states=tasks.map(i=>lines[i].match(/\[(.)\]/)[1].toLowerCase());
    const next=half ? (states[index]==="/" ? " " : "/") : (states[index]==="x" ? " " : "x");
    let result=states.slice();
    if(cumulative) {
      if(half)result=states.map((_,i)=>i<index ? "x" : i===index ? next : " ");
      else {
        const exact=states.every((state,i)=>state===(i<=index ? "x" : " "));
        result=states.map((_,i)=>(exact ? i<index : i<=index) ? "x" : " ");
      }
    } else result[index]=next;
    tasks.forEach((line,i)=>{lines[line]=lines[line].replace(/^(>\s*[-*+]\s+\[).(\])/,(_,a,b)=>a+result[i]+b);});
    return lines.join("\n");
  }
  static getRoutineProgress(total,checked,target) {
    const goal=Number.isInteger(target) && target>0 ? Math.min(target,total) : total;
    return {goal,completed:goal>0 && checked>=goal,percent:goal>0 ? Math.min(100,Math.round(checked/goal*100)) : 0,bonus:goal>0 ? Math.max(0,checked-goal) : 0,ratio:goal>0 ? Math.min(1,checked/goal) : 0};
  }
  /**
   * 기본 루틴 구조 반환 (초기 설정 또는 파싱 실패 시 fallback)
   */
  static getDefaultRoutineStructure(lang = "ko") {
    if (lang === "en") {
      return {
        affirmation: "Well begun is half done.",
        categories: [
          { id: "step", name: "Step", description: "Execute 1st Priority Task", items: ["Write", "Execute"] },
          { id: "block", name: "Block", description: "Focus Time Blocks", items: ["1", "2", "3", "4", "5", "6"] },
          { id: "mental", name: "Mental", description: "5 min meditation", items: ["Read affirmation", "10 min meditation"] },
          { id: "diet", name: "Diet", description: "Healthy eating", items: ["Breakfast", "Lunch", "Dinner"] },
          { id: "exercise", name: "Exercise", description: "Stretching & Workout", items: ["Squat 60, Pushup 20"] },
          { id: "sleep", name: "Sleep", description: "Rest before 12", items: ["Quiet time from 11"] },
          { id: "detox", name: "Detox", description: "25 min Pomodoro", items: ["1 time", "3 times", "5 times+"] }
        ]
      };
    }
    return {
      affirmation: "\uC2DC\uC791\uC774 \uBC18 \uC774\uB2E4.",
      categories: [
        { id: "step", name: "Step", description: "\uD575\uC2EC 1\uC21C\uC704 \uC2E4\uD589", items: ["\uC791\uC131", "\uC2E4\uD589"] },
        { id: "block", name: "Block", description: "\uC9D1\uC911 \uBE14\uB85D \uB2EC\uC131", items: ["1", "2", "3", "4", "5", "6"] },
        { id: "mental", name: "\uBA58\uD0C8", description: "5\uBD84 \uD655\uC5B8 \uBC0F \uBA85\uC0C1", items: ["\uD655\uC5B8 \uC77D\uAE30", "10\uBD84 \uBA85\uC0C1"] },
        { id: "diet", name: "\uC2DD\uB2E8", description: "\uAC74\uAC15\uD55C 3\uB07C \uC2DD\uC0AC", items: ["\uC544\uCE68", "\uC810\uC2EC", "\uC800\uB141"] },
        { id: "exercise", name: "\uC6B4\uB3D9", description: "\uC2A4\uD2B8\uB808\uCE6D 5\uBD84 + \uC6B4\uB3D9", items: ["\uC2A4\uCFFC\uD2B8 60, \uD314\uAD7D 20"] },
        { id: "sleep", name: "\uCDE8\uCE68", description: "12\uC2DC \uC774\uC804 \uCDE8\uCE68 \uC900\uBE44", items: ["11\uC2DC\uBD80\uD130 \uC815\uC801 \uD65C\uB3D9"] },
        { id: "detox", name: "\uB514\uD1A1\uC2A4", description: "25\uBD84 \uD0C0\uC774\uBA38 \uC9D1\uC911", items: ["1\uD68C", "3\uD68C", "5\uD68C+"] }
      ]
    };
  }
  /**
   * 메인 스케줄 마크다운 내용에서 루틴 구조 파싱
   */
  static parseRoutineStructureFromMarkdown(content, defaultLang = "ko") {
    if (!content)
      return this.getDefaultRoutineStructure(defaultLang);
    content = this.placeRoutineStep(content.replace(/\r\n/g,"\n"));
    const lines = content.split("\n");
    let step = "";
    let inRoutineCallout = false;
    let affirmation = "";
    const categories = [];
    let currentCat = null;
    for (let l of lines) {
      const trimmed = l.trim();
      if (/^>\s*\[!routine\]/i.test(trimmed)) {
        inRoutineCallout = true;
        continue;
      }
      if (inRoutineCallout) {
        if (!trimmed.startsWith(">") && trimmed !== "") {
          inRoutineCallout = false;
          if (currentCat) {
            categories.push(currentCat);
            currentCat = null;
          }
          break;
        }
        const stepMatch = l.match(/^>\s*Step\s*:\s*(.*)$/i);
        if (stepMatch) { step = stepMatch[1].trim(); continue; }
        const affMatch = l.match(/^>\s*(?:확언|Affirmation)\s*:\s*(.*)$/i);
        if (affMatch) {
          affirmation = affMatch[1].trim();
          continue;
        }
        const catMatch = l.match(/^>\s*##\s+(.*)$/);
        if (catMatch) {
          if (currentCat) {
            categories.push(currentCat);
          }
          const rawHeader = catMatch[1].trim();
          let desc = "";
          const descMatch = rawHeader.match(/(?:aria-label|title)="([^"]+)"/i);
          if (descMatch) {
            desc = descMatch[1].trim().replace(/&(quot|lt|gt|amp);/g, (_, entity) => ({quot:'"',lt:'<',gt:'>',amp:'&'})[entity]);
          }
          let catName = rawHeader.replace(/<[^>]+>/g, "").replace(/==/g, "").trim();
          const isCumulative = /data-mode=["']step["']|data-cumulative=["']true["']/i.test(rawHeader) || catName.includes("(\uB204\uC801\uD615)");
          if (isCumulative) {
            catName = catName.replace(/\s*\(누적형\)/g, "").trim();
          }
          currentCat = {
            id: rawHeader.match(/data-routine-id="([^"]+)"/)?.[1] || "legacy-" + encodeURIComponent(catName) + "-" + categories.length,
            recordKey: this.readRecordKey(rawHeader, catName),
            itemIds: [],
            name: this.readRecordKey(rawHeader.replace(/data-record-key=/g,"data-ignore-key=").replace(/data-routine-name=/g,"data-record-key="),catName),
            description: desc,
            isCumulative,
            sectionId: rawHeader.match(/data-section-id="([^"]*)"/)?.[1] ? decodeURIComponent(rawHeader.match(/data-section-id="([^"]*)"/)[1]) : undefined,
            resetCycle: /data-reset-cycle=["']weekly["']/i.test(rawHeader) ? "weekly" : undefined,
            weeklyResetOn: rawHeader.match(/data-weekly-reset=["'](\d{4}-\d{2}-\d{2})["']/i)?.[1],
            adjustment: rawHeader.match(/data-adjustment=["'](up|down)["']/i)?.[1] || undefined,
            targetCount: Number(rawHeader.match(/data-target=["'](\d+)["']/i)?.[1]) || undefined,
            items: []
          };
          continue;
        }
        const itemMatch = l.match(/^>\s*[-*+]\s+\[.\]\s+(.*)$/);
        if (itemMatch && currentCat) {
          currentCat.itemIds.push(itemMatch[1].match(/<!--mw-item:([^>]+)-->/)?.[1] || currentCat.id + "-item-" + currentCat.items.length);
          currentCat.items.push(itemMatch[1].replace(/\s*<!--mw-item:[^>]+-->/g, "").trim());
        }
      }
    }
    if (currentCat) {
      categories.push(currentCat);
    }
    let sections;
    const sectionsMatch=content.match(/<!--mw-routine-sections:([^>]+)-->/);
    if(sectionsMatch){try{sections=JSON.parse(decodeURIComponent(sectionsMatch[1]));}catch(error){throw new Error('루틴 섹션 정보를 읽을 수 없습니다.');}}
    if (categories.length === 0 && !sections) {
      return this.getDefaultRoutineStructure(defaultLang);
    }
    return this.ensureSections({
      sections,
      affirmation: affirmation || (defaultLang === "ko" ? "\uC2DC\uC791\uC774 \uBC18 \uC774\uB2E4." : "Well begun is half done."),
      categories,
      step
    });
  }
  /**
   * 기존 마크다운 본문의 루틴 콜아웃 내 체크 상태(체크 여부) 추출
   */
  static parseExistingCheckStates(content) {
    const map = new Map();
    const structure = this.parseRoutineStructureFromMarkdown(content);
    let catIndex = -1, itemIndex = 0, inside = false;
    for (const line of content.split("\n")) {
      if (/^>\s*\[!routine\]/i.test(line)) {inside=true;continue;}
      if (!inside) continue;
      if (!line.trim().startsWith(">") && line.trim()) break;
      if (/^>\s*##\s/.test(line)) {catIndex++;itemIndex=0;continue;}
      const m=line.match(/^>\s*[-*+]\s+\[(.)\]/),cat=structure.categories[catIndex];
      if (m && cat) {
        const state=m[1]==="/" ? 0.5 : m[1].toLowerCase()==="x";
        map.set(cat.id+":::"+cat.itemIds[itemIndex],state);
        itemIndex++;
      }
    }
    return map;
  }
  /**
   * RoutineStructure 데이터를 마크다운 Callout 텍스트로 생성
   * (기존에 체크되어 있던 [x] 상태를 완벽히 계승 보존)
   */
  static generateRoutineCalloutMarkdown(structure, lang = "ko", existingCheckedMap) {
    this.ensureIdentity(structure);
    const lines = [];
    lines.push("> [!routine]");
    lines.push('> <!--mw-routine-sections:'+encodeURIComponent(JSON.stringify(structure.sections)).replace(/-/g,'%2D')+'-->');
    if (structure.step?.trim()) lines.push(`> Step : ${structure.step.replace(/[\r\n]+/g, " ").trim()}`, ">");

    for (const cat of this.orderedCategories(structure)) {
      const cleanDesc = cat.description ? cat.description.replace(/^(?:💡|\uD83D\uDCA1|\uFFFD|\?|\s)+/u, "").trim() : "";
      const target=Number.isInteger(cat.targetCount) && cat.targetCount>0 ? Math.min(cat.targetCount,cat.items.length) : 0;
      const weeklyAttr = cat.resetCycle === "weekly" ? ` data-reset-cycle="weekly" data-weekly-reset="${/^\d{4}-\d{2}-\d{2}$/.test(cat.weeklyResetOn || "") ? cat.weeklyResetOn : window.moment().isoWeekday(7).format("YYYY-MM-DD")}"` : "";
      const stepAttr = ` data-routine-id="${cat.id}" data-routine-name="${encodeURIComponent(cat.name)}" data-record-key="${encodeURIComponent(cat.recordKey || cat.name)}"` + weeklyAttr + ` data-section-id="${encodeURIComponent(cat.sectionId || '')}" data-section-name="${encodeURIComponent(structure.sections.find(section=>section.id===cat.sectionId)?.name || '')}"` + (cat.isCumulative ? ' data-mode="step"' : "") + (target ? ` data-target="${target}"` : "") + (["up","down"].includes(cat.adjustment) ? ` data-adjustment="${cat.adjustment}"` : "");
      const badge = `<span class="routine-cumulative-badge" style="font-size: 0.72em; opacity: 0.55; font-weight: normal; margin-left: 4px;">(\uB204\uC801\uD615)</span>`;
      const displayLabel=cat.recordKey || cat.name;
      const displayName = cat.isCumulative ? `${displayLabel} ${badge}` : displayLabel;
      if (cleanDesc) {
        const safeDesc = cleanDesc.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
        lines.push(`> ## <span aria-label="${safeDesc}"${stepAttr}>${displayName}</span>`);
      } else if (stepAttr) {
        lines.push(`> ## <span${stepAttr}>${displayName}</span>`);
      } else {
        lines.push(`> ## ${displayName}`);
      }
      for (let idx = 0; idx < cat.items.length; idx++) {
        const item = cat.items[idx];
        if (!item || !item.trim())
          continue;
        let isChecked = false;
        if (existingCheckedMap) isChecked = existingCheckedMap.get(cat.id+":::"+cat.itemIds[idx]) || false;
        const checkMarker = isChecked === 0.5 ? "/" : isChecked ? "x" : " ";
        lines.push(`> - [${checkMarker}] ${item.trim()} <!--mw-item:${cat.itemIds[idx]}-->`);
      }
    }
    return this.moveAffirmationToEnd(lines.join("\n"));
  }
  /**
   * 루틴 콜아웃 내부의 체크박스 상태를 분석하여 각 카테고리별 이모지 매핑 맵 생성
   * - 100% 이상 달성: 🟦
   * - 75% 이상~100% 미만: 🟩
   * - 50% 이상~75% 미만: 🟨
   * - 50% 미만: 🟥
   */
  static weeklyResetDue(header, now) {
    if (!/data-reset-cycle=["']weekly["']/i.test(header)) return true;
    const due = header.match(/data-weekly-reset=["'](\d{4}-\d{2}-\d{2})["']/i)?.[1];
    return due ? now.format("YYYY-MM-DD") >= due : now.isoWeekday() === 7;
  }
  static calculateRoutineEmojiMap(content, now) {
    const emojiMap = /* @__PURE__ */ new Map();
    if (!content)
      return emojiMap;
    const lines = content.split(/\r?\n/);
    let inRoutine = false;
    let currentCatName = "";
    let totalCount = 0;
    let checkedCount = 0;
    let targetCount = 0;
    let adjustment = "";
    let due = true;
    const flushCategory = () => {
      if (currentCatName) {
        let emoji = "\u{1F7E5}";
        if (totalCount > 0) {
          const {ratio} = this.getRoutineProgress(totalCount,checkedCount,targetCount);
          if (ratio >= 1) {
            emoji = "\u{1F7E6}";
          } else if (ratio >= 0.75) {
            emoji = "\u{1F7E9}";
          } else if (ratio >= 0.5) {
            emoji = "\u{1F7E8}";
          } else {
            emoji = "\u{1F7E5}";
          }
        }
        emojiMap.set(currentCatName, !due ? "—" : emoji + (adjustment === "up" ? " ▲" : adjustment === "down" ? " ▽" : ""));
      }
      currentCatName = "";
      totalCount = 0;
      checkedCount = 0;
      targetCount = 0;
      adjustment = "";
    };
    for (const line of lines) {
      if (/^>\s*\[!routine\]/i.test(line)) {
        inRoutine = true;
        continue;
      }
      if (inRoutine) {
        if (!line.startsWith(">") && line.trim() !== "") {
          inRoutine = false;
          flushCategory();
          break;
        }
        const catMatch = line.match(/^>\s*##\s+(.*)$/);
        if (catMatch) {
          flushCategory();
          const rawHeader = catMatch[1].trim();
          currentCatName = rawHeader.replace(/<[^>]+>/g, "").replace(/==/g, "").replace(/\s*\(누적형\)/g, "").trim();
          due = !/data-reset-cycle=["']weekly["']/i.test(rawHeader) || this.weeklyResetDue(rawHeader, now || window.moment());
          adjustment=rawHeader.match(/data-adjustment=["'](up|down)["']/i)?.[1] || "";
          currentCatName=this.readRecordKey(rawHeader,currentCatName);
          targetCount=Number(rawHeader.match(/data-target=["'](\d+)["']/i)?.[1]) || 0;
          continue;
        }
        const itemMatch = line.match(/^>\s*[-*+]\s+\[(.)\]/);
        if (itemMatch && currentCatName) {
          totalCount++;
          const checkChar = itemMatch[1].trim();
          if (checkChar.toLowerCase() === "x") checkedCount++;
          else if(checkChar === "/") checkedCount+=0.5;
        }
      }
    }
    flushCategory();
    return emojiMap;
  }
  /**
   * 상단 루틴 콜아웃 내부의 모든 체크박스를 [ ] (미체크)로 초기화
   */
  static resetRoutineCalloutCheckboxes(content, now) {
    if (!content)
      return content;
    const lines = content.split("\n");
    let inRoutine = false;
    let resetCategory = true;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^>\s*\[!routine\]/i.test(line)) {
        inRoutine = true;
        continue;
      }
      if (inRoutine) {
        if (!line.startsWith(">") && line.trim() !== "") {
          inRoutine = false;
          continue;
        }
        if (/^>\s*##\s/.test(line)) {
          const weekly = /data-reset-cycle=["']weekly["']/i.test(line);
          const date = weekly ? now || window.moment() : now;
          resetCategory = !weekly || this.weeklyResetDue(line, date);
          if (resetCategory) {
            lines[i] = line.replace(/\sdata-adjustment=["'](?:up|down)["']/gi, "");
            if (weekly) {
              const next = date.clone().isoWeekday(7);
              if (!next.isAfter(date, "day")) next.add(7, "days");
              lines[i] = lines[i].replace(/\sdata-weekly-reset=["'][^"']*["']/gi, "").replace(/data-reset-cycle=["']weekly["']/i, `data-reset-cycle="weekly" data-weekly-reset="${next.format("YYYY-MM-DD")}"`);
            }
          }
        }
        if (resetCategory && /^>\s*[-*+]\s+\[.\]/.test(line)) {
          lines[i] = line.replace(/^((?:>\s*)*[-*+]\s+\[).(\])/, "$1 $2");
        }
      }
    }
    return lines.join("\n");
  }
  /**
   * 메인 스케줄 문서 텍스트 전체에서 루틴 Callout 및 체크리스트 테이블 컬럼 동기화
   */
  static syncRoutineToMarkdown(content, newStructure, renames, lang = "ko", adjustedNowDay) {
    if (!content)
      return content;
    const eol=content.match(/\r?\n/)?.[0] || "\n";
    content = this.placeRoutineStep(content.replace(/\r\n/g,"\n"), newStructure.step);
    if (newStructure.step === undefined) newStructure = {...newStructure, step:this.parseRoutineStructureFromMarkdown(content, lang).step};
    let lines = content.split("\n");
    let calloutStart = -1;
    let calloutEnd = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^>\s*\[!routine\]/i.test(lines[i])) {
        calloutStart = i;
        calloutEnd = i;
        for (let j = i + 1; j < lines.length; j++) {
          const l = lines[j].trim();
          if (l.startsWith(">") || l === "") {
            calloutEnd = j;
          } else {
            break;
          }
        }
        break;
      }
    }
    const existingCheckedMap = this.parseExistingCheckStates(content);
    const newCalloutStr = this.generateRoutineCalloutMarkdown(newStructure, lang, existingCheckedMap);
    if (calloutStart !== -1) {
      lines.splice(calloutStart, calloutEnd - calloutStart + 1, newCalloutStr);
    } else {
      let insertIdx = 0;
      for (let i = 0; i < lines.length; i++) {
        if (/^#+\s*(루틴|Routine)/i.test(lines[i])) {
          insertIdx = i + 1;
          break;
        }
      }
      lines.splice(insertIdx, 0, newCalloutStr);
    }
    let updatedContent = lines.join("\n");
    updatedContent = this.syncChecklistTableColumns(updatedContent, newStructure, renames, adjustedNowDay);
    return eol==="\r\n" ? updatedContent.replace(/\n/g,eol) : updatedContent;
  }
  /**
   * 체크리스트 테이블의 컬럼 및 데이터 행(Data Rows) 무결성 재배열 (Align)
   * 1. 활성 루틴 컬럼을 앞쪽에 배치, 비활성(삭제) 루틴 컬럼은 가장 뒤로 이동
   * 2. 비활성 루틴의 빈 셀에는 '-' 표기
   * 3. 신규 활성 루틴의 과거 날짜 빈 셀에는 '-' 표기, 오늘/미래는 빈칸
   */
  static syncChecklistTableColumns(content, newStructure, renames, adjustedNowDay) {
    let lines = content.split("\n");
    let idx = 0;
    let inChecklist = !lines.some(line=>/^#/.test(line));
    while (idx < lines.length) {
      let tableStart = -1;
      let tableEnd = -1;
      for (let i = idx; i < lines.length; i++) {
        if (/^#\s+/.test(lines[i])) inChecklist=/^#\s+(체크리스트|Checklist)\s*$/i.test(lines[i]);
        if (inChecklist && lines[i].trim().startsWith("|") && (lines[i].includes("\uB0A0\uC9DC") || lines[i].includes("Date"))) {
          tableStart = i;
          tableEnd = i;
          for (let j = i; j < lines.length; j++) {
            if (lines[j].trim().startsWith("|")) {
              tableEnd = j;
            } else if (lines[j].trim() !== "") {
              break;
            }
          }
          break;
        }
      }
      if (tableStart === -1)
        break;
      const tableLines = lines.slice(tableStart, tableEnd + 1).filter((l) => l.trim().startsWith("|"));
      if (tableLines.length > 0) {
        const originalHeaderCols = tableLines[0].split("|").map((c) => c.trim()).filter((c) => c !== "");
        if (originalHeaderCols.length > 1) {
          const dateColName = originalHeaderCols[0];
          const usedLabels=new Set();
          const existingCatCols = originalHeaderCols.slice(1).map(label=>{let key=label,n=2;while(usedLabels.has(key))key=`${label} (이전 기록 ${n++})`;usedLabels.add(key);return key;});
          const updatedExistingCatCols = existingCatCols.map(col => renames.get(col) ?? col);
          const targetActiveCatNames = [...new Set(newStructure.categories.map((c) => c.recordKey || c.name))];
          const activeSet = new Set(targetActiveCatNames);
          const inactiveCatNames = [];
          for (const col of updatedExistingCatCols) {
            if (!activeSet.has(col) && !inactiveCatNames.includes(col)) {
              inactiveCatNames.push(col);
            }
          }
          const finalCatCols = [...targetActiveCatNames, ...inactiveCatNames];
          const newHeaderLine = `| ${dateColName} | ${finalCatCols.join(" | ")} |`;
          const newSeparatorLine = `| :-: | ${finalCatCols.map(() => ":--:").join(" | ")} |`;
          const newTableLines = [newHeaderLine, newSeparatorLine];
          const momentFn = window.moment;
          const nowDay = adjustedNowDay !== void 0 ? adjustedNowDay : momentFn ? momentFn().date() : (/* @__PURE__ */ new Date()).getDate();
          for (let r = 2; r < tableLines.length; r++) {
            const rowStr = tableLines[r];
            const cols = rowStr.split("|").map((c) => c.trim());
            if (cols.length < 3)
              continue;
            const dateVal = cols[1];
            const rowDay = parseInt(dateVal, 10);
            const isTodayOrFuture = !isNaN(rowDay) && rowDay >= nowDay;
            const oldRowCatValues = cols.slice(2, cols.length - 1);
            const valMap = new Map();
            for (let cIdx = 0; cIdx < existingCatCols.length; cIdx++) {
              const oldCatName = existingCatCols[cIdx];
              const mappedName = renames.get(oldCatName) ?? oldCatName;
              if (!valMap.has(mappedName)) valMap.set(mappedName, oldRowCatValues[cIdx] || "");
            }
            const newRowCatValues = finalCatCols.map((cat) => {
              const existingVal = valMap.get(cat);
              if (existingVal && existingVal.trim() !== "") {
                return existingVal;
              }
              if (activeSet.has(cat)) {
                return isTodayOrFuture ? " " : "-";
              } else {
                return "-";
              }
            });
            const newRowLine = `| ${dateVal} | ${newRowCatValues.join(" | ")} |`;
            newTableLines.push(newRowLine);
          }
          lines.splice(tableStart, tableEnd - tableStart + 1, ...newTableLines);
          idx = tableStart + newTableLines.length;
        } else {
          idx = tableEnd + 1;
        }
      } else {
        idx = tableEnd + 1;
      }
    }
    return lines.join("\n");
  }
};

