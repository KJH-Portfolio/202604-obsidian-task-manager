// Persist a complete intent before touching notes. Recovery infers progress from
// exact before/after contents, so a crash after a write needs no progress update.
var DailyResetRecovery = class {
  constructor(app, fileManager) {
    this.app=app;this.fm=fileManager;
    this.folder='10.File/01.중요/02.플러그인 관리/복구중/Task/'+(app.vault.configDir==='.obsidian-mobile'?'모바일':'PC');
    this.path=this.folder+'/daily-reset-pending.json';
    this.busy=false;
  }
  async prepare() {
    const adapter=this.app.vault.adapter;if(!adapter.mkdir)return;
    let current='';for(const part of this.folder.split('/')){current+=(current?'/':'')+part;if(!await adapter.exists(current))await adapter.mkdir(current);}
  }
  async pending() {
    return this.app.vault.adapter.exists(this.path);
  }
  async load() {
    const record=JSON.parse(await this.app.vault.adapter.read(this.path));
    if(record.version!==1 || !Array.isArray(record.writes) || typeof record.schedule!=='string' || typeof record.draftKey!=='string')throw Error('마감 복구 기록을 확인해 주세요.');
    const paths=new Set();
    for(const entry of record.writes) {
      if(typeof entry.path!=='string' || entry.path.includes('\\') || entry.path.startsWith('/') || entry.path.includes(':') || entry.path.split('/').some(p=>!p || p==='.' || p==='..') || !entry.path.endsWith('.md') || paths.has(entry.path) || !(entry.before===null || typeof entry.before==='string') || typeof entry.after!=='string')throw Error('잘못된 마감 복구 대상입니다.');
      paths.add(entry.path);
    }
    return record;
  }
  stage() {
    const entries=new Map(),base=this.app,fm=this.fm;
    const virtual=path=>{const f=Object.create(import_obsidian7.TFile.prototype);f.path=path;f.extension='md';return f;};
    const vault=new Proxy(base.vault,{get(target,key){
      if(key==='getAbstractFileByPath')return path=>entries.has(path)?virtual(path):target.getAbstractFileByPath(path);
      if(key==='getFiles')return ()=>[...target.getFiles(),...[...entries.values()].filter(e=>e.before===null).map(e=>virtual(e.path))];
      if(key==='create')return async(path,after)=>{if(entries.has(path)||target.getAbstractFileByPath(path))throw Error('이미 존재하는 파일입니다.');entries.set(path,{path,before:null,after});return virtual(path);};
      const value=target[key];return typeof value==='function'?value.bind(target):value;
    }});
    const app=new Proxy(base,{get(target,key){if(key==='vault')return vault;const v=target[key];return typeof v==='function'?v.bind(target):v;}});
    const manager=Object.create(fm);
    manager.getActiveViewOrFileText=async file=>entries.has(file.path)?entries.get(file.path).after:fm.getActiveViewOrFileText(file);
    manager.getCachedArchiveText=manager.getActiveViewOrFileText;
    manager.saveIfChanged=async(file,before,after,{normalize=true}={})=>{
      if(await manager.getActiveViewOrFileText(file)!==before)throw Error('마감 준비 중 파일이 변경되었습니다.');
      if(normalize)after=normalizeSegmentGoals(after);
      if(before===after)return false;
      const existing=entries.get(file.path);
      entries.set(file.path,{path:file.path,before:existing?existing.before:before,after});return true;
    };
    return {app,fileManager:manager,entries};
  }
  async commit(record,finish) {
    if(this.busy)throw Error('마감 복구가 진행 중입니다.');
    this.busy=true;
    try {
    if(await this.pending())throw Error('미완료 마감이 있습니다. 먼저 복구해 주세요.');
    await this.prepare();
    const text=JSON.stringify({version:1,...record});
    await this.app.vault.adapter.write(this.path,text);
    if(await this.app.vault.adapter.read(this.path)!==text)throw Error('마감 복구 기록 저장 검증에 실패했습니다.');
    return await this.apply(finish);
    } finally {this.busy=false;}
  }
  async resume(finish) {
    if(this.busy)throw Error('마감 복구가 진행 중입니다.');
    this.busy=true;
    try {return await this.apply(finish);} finally {this.busy=false;}
  }
  async apply(finish) {
    const record = await this.load();
    const current = async entry => {
      const file = this.fm.getFile(entry.path);
      return file ? await this.fm.getActiveViewOrFileText(file) : null;
    };
    const disk = async entry => {
      const file = this.fm.getFile(entry.path);
      return file ? await this.app.vault.read(file) : null;
    };
    const assertComplete = async () => {
      for (const entry of record.writes) {
        if (await disk(entry) !== entry.after || await current(entry) !== entry.after) {
          throw Error('마감 결과를 확인하지 못했습니다. 복구 기록을 유지합니다: ' + entry.path);
        }
      }
    };

    // Detect existing conflicts before writing any more notes.
    for (const entry of record.writes) {
      const text = await current(entry);
      if (text !== entry.before && text !== entry.after) {
        throw Error('외부 수정이 있어 마감을 보류했습니다: ' + entry.path);
      }
    }
    for (const entry of record.writes) {
      const text = await current(entry);
      if (text !== entry.after) {
        if (text !== entry.before) throw Error('외부 수정이 있어 마감을 보류했습니다: ' + entry.path);
        if (entry.before === null) await this.app.vault.create(entry.path, entry.after);
        else await this.fm.saveIfChanged(this.fm.getFile(entry.path), entry.before, entry.after, {normalize: false});
        // Editor transactions can return before Obsidian finishes autosaving.
        for (let wait = 0; wait < 20 && await disk(entry) !== entry.after; wait++) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        if (await disk(entry) !== entry.after) {
          throw Error('편집기 저장 대기 중입니다. 저장 후 마감 복구를 실행해 주세요: ' + entry.path);
        }
      }
    }
    await assertComplete();
    await finish(record);
    await assertComplete();
    await this.app.vault.adapter.remove(this.path);
    return true;
  }
};
