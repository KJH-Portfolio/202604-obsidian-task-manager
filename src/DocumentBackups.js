// Document recovery snapshots, separate from live notes and plugin settings.
var DocumentBackups = class {
  constructor(app) {
    this.adapter = app.vault.adapter;
    this.folder = '10.File/01.중요/02.플러그인 관리/백업/Task/' + (app.vault.configDir === '.obsidian-mobile' ? '모바일' : 'PC');
    this.queue = Promise.resolve();
  }
  run(work) {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }
  async prepare() {
    let current='';
    for(const part of this.folder.split('/')){current+=(current?'/':'')+part;if(!await this.adapter.exists(current))await this.adapter.mkdir(current);}
  }
  managed(path, folder) {
    return path.startsWith(folder + '/') && /^(routine|month|script)-\d+-[a-z0-9]+(?:-(?:루틴원본|월초기화전|스크립트갱신전)_\d{4}-\d{2}-\d{2}_\d{6})?\.json$/.test(path.slice(folder.length + 1));
  }
  initialize() {
    return this.run(async () => {
      await this.prepare();
      await this.prune();
    });
  }
  save(kind, payload) {
    return this.run(async () => {
      if (!['routine', 'month', 'script'].includes(kind)) throw new Error('Unknown backup kind');
      await this.prepare();
      let path;
      const label={routine:'루틴원본',month:'월초기화전',script:'스크립트갱신전'}[kind];
      const stamp=new Date().toLocaleString('sv-SE',{timeZone:'Asia/Seoul'}).replace(' ','_').replace(/:/g,'');
      do { path = this.folder + '/' + kind + '-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-'+label+'_'+stamp+'.json'; }
      while (await this.adapter.exists(path));
      const text = JSON.stringify(payload, null, 2);
      await this.adapter.write(path, text);
      if (await this.adapter.read(path) !== text) throw new Error('백업 저장 검증에 실패했습니다.');
      // Cleanup failure must not turn a successful backup into a failed note edit.
      try { await this.prune(path); } catch (error) { console.warn('Document backup cleanup failed', error); }
    });
  }
  async prune(protectedPath) {
    const {files} = await this.adapter.list(this.folder);
    for (const kind of ['routine', 'month', 'script']) {
      const snapshots = files.filter(path => this.managed(path, this.folder) && path.startsWith(this.folder + '/' + kind + '-'));
      snapshots.sort((a, b) => Number(b.slice(this.folder.length + 1).split('-')[1]) - Number(a.slice(this.folder.length + 1).split('-')[1]) || b.localeCompare(a));
      if (protectedPath && snapshots.includes(protectedPath)) snapshots.unshift(...snapshots.splice(snapshots.indexOf(protectedPath), 1));
      for (const path of snapshots.slice(5)) await this.adapter.remove(path);
    }
  }
};
