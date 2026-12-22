// Shared vault data; compare the last observed document before every write.
var MyWorldSharedData = class extends JsonSaveSession {
  constructor(app, id) {
    super();
    this.app=app; this.id=id; this.path='10.File/01.중요/01.플러그인 데이터/'+id+'.json';
  }
  decode(text) {
    const value=JSON.parse(text);
    if(!value || typeof value!=='object' || Array.isArray(value))throw new Error('공통 데이터 형식 오류: '+this.path);
    if(this.id==='rpg') {
      const record=v=>v && typeof v==='object' && !Array.isArray(v);
      if(!record(value.gameState)||!record(value.settings))throw new Error('RPG 공통 데이터 형식 오류');
      for(const key of ['character','pomodoro','timerSettlements'])if(Object.prototype.hasOwnProperty.call(value.gameState,key)&&!record(value.gameState[key]))throw new Error('RPG 공통 데이터 형식 오류: '+key);
      if(value.gameState.calm!=null&&!record(value.gameState.calm))throw new Error('RPG 공통 데이터 형식 오류: calm');
    }
    return value;
  }
  async read() {return this.decode(await this.app.vault.adapter.read(this.path));}
  async load() {
    const value=await this.read();this.acceptFile(value);return value;
  }
  async preserve(value) {
    const text=this.canonical(value), adapter=this.app.vault.adapter;
    if(this.conflictCopy?.text===text) {
      try {
        if(this.canonical(this.decode(await adapter.read(this.conflictCopy.path)))===text)return this.conflictCopy.path;
      } catch { /* Rebuild and verify a missing or unreadable snapshot below. */ }
    }
    const label=this.id==='task'?'Task':'RPG';
    const folder='10.File/01.중요/02.플러그인 관리/백업/데이터충돌/'+label;
    let current='';for(const part of folder.split('/')){current+=(current?'/':'')+part;if(!await adapter.exists(current))await adapter.mkdir(current);}
    const managed=path=>new RegExp('^(?:'+label+'_미저장변경_|'+this.id+'-).*\\.json$').test(path.slice(folder.length+1));
    const listing=await adapter.list(folder);
    // Reuse identical content across restarts; never create a copy on each poll.
    for(const path of listing.files.filter(managed)) {
      try {if(this.canonical(this.decode(await adapter.read(path)))===text){this.conflictCopy={text,path};return path;}}catch{}
    }
    const now=Date.now(),stamp=new Date(now).toLocaleString('sv-SE',{timeZone:'Asia/Seoul'}).replace(' ','_').replace(/:/g,'');
    const path=folder+'/'+label+'_미저장변경_'+stamp+'_'+now+'-'+Math.random().toString(36).slice(2)+'.json';
    await adapter.write(path,JSON.stringify(value,null,2)+'\n');
    if(this.canonical(this.decode(await adapter.read(path)))!==text)throw new Error('충돌 백업 검증 실패');
    const previousPath=this.conflictCopy?.path;
    this.conflictCopy={text,path};
    // Only prune known snapshots after the latest one has been verified.
    try {
      const files=(await adapter.list(folder)).files.filter(managed);
      const time=p=>Number(p.match(/_(\d{13})-/)?.[1] || p.match(/-(\d+)-/)?.[1] || 0);
      files.sort((a,b)=>time(b)-time(a)||b.localeCompare(a));
      if(previousPath && files.includes(previousPath))files.unshift(...files.splice(files.indexOf(previousPath),1));
      if(files.includes(path))files.unshift(...files.splice(files.indexOf(path),1));
      for(const old of files.slice(5))await adapter.remove(old);
    }catch(error){console.warn('충돌 백업 정리 실패',error);}
    return path;
  }

};
// Preserve object references held by engines and existing views.
var reconcileMyWorldData = function(target, source) {
  for(const key of Object.keys(target))if(!Object.prototype.hasOwnProperty.call(source,key))delete target[key];
  for(const [key,value] of Object.entries(source)) {
    if(value && typeof value==='object' && target[key] && typeof target[key]==='object' && Array.isArray(value)===Array.isArray(target[key]))reconcileMyWorldData(target[key],value);
    else target[key]=value;
  }
  if(Array.isArray(target))target.length=source.length;
  return target;
};
