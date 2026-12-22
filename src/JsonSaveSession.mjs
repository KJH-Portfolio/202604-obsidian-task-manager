// Shared JSON transaction rules. Each plugin supplies its file, validation and backups.
class JsonSaveSession {
  constructor() {
    this.queue = Promise.resolve();
    this.base = null;
    this.lastEdit = null;
    this.editRevision = 0;
    this.confirmedRevision = 0;
    this.externalRevision = 0;
    this.unverifiedWrite = null;
    this.conflictCopy = null;
  }

  canonical(value) {
    return JSON.stringify(value, (_, item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
      return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
    });
  }

  run(work) {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }

  recordEdit(value) {
    return this.recordEditText(this.canonical(value));
  }

  recordEditText(text) {
    if (text !== this.lastEdit) {
      this.lastEdit = text;
      this.editRevision++;
    }
    return {text, revision: this.editRevision};
  }

  get dirty() { return this.editRevision > this.confirmedRevision; }

  get verifiedText() {
    return this.dirty || this.unverifiedWrite ? null : this.base;
  }

  acceptFile(value, local = value) {
    this.base = this.canonical(value);
    this.lastEdit = this.canonical(local);
    this.confirmedRevision = this.editRevision;
    this.externalRevision++;
    this.unverifiedWrite = null;
    this.conflictCopy = null;
  }

  confirmWrite(attempt) {
    this.base = attempt.text;
    this.confirmedRevision = Math.max(this.confirmedRevision, attempt.revision);
    this.unverifiedWrite = null;
    if (!this.dirty) this.conflictCopy = null;
  }

  save(value, text = this.canonical(value)) {
    const attempt = this.recordEditText(text);
    const snapshot = JSON.parse(JSON.stringify(value));
    const externalRevision = this.externalRevision;
    const needsBackup = this.dirty;
    return this.run(async () => {
      const check = raw => {
        const current = this.canonical(this.decode(raw));
        if (current === attempt.text) return raw;
        if (externalRevision !== this.externalRevision) {
          throw new Error('대기 중 다른 기기의 데이터가 반영되어 이전 저장을 중단했습니다.');
        }
        if (current === this.unverifiedWrite?.text) this.confirmWrite(this.unverifiedWrite);
        if (current !== this.base) {
          throw new Error('다른 기기에서 공통 데이터가 변경되었습니다. 덮어쓰기를 중단했습니다.');
        }
        return JSON.stringify(snapshot, null, 2) + '\n';
      };

      // A write API can report failure after modifying the file.
      const writing = () => { this.unverifiedWrite = attempt; };
      try {
        const restored = externalRevision === this.externalRevision &&
          await this.restoreMissingBeforeSave?.(snapshot, writing);
        if (!restored) await this.writeChecked(check, writing);
        this.unverifiedWrite = attempt;
        if (this.canonical(await this.read()) !== attempt.text) {
          throw new Error('저장 직후 공통 데이터가 변경되었습니다.');
        }
        this.confirmWrite(attempt);
      } catch (error) {
        if (needsBackup) {
          try { error.recoveryPath = await this.preserve(snapshot); }
          catch (backupError) { error.message += ' 백업 실패: ' + backupError.message; }
        }
        throw error;
      }
    });
  }

  async writeChecked(check, writing) {
    const {vault} = this.app;
    const file = vault.getAbstractFileByPath?.(this.path);
    if (file && vault.process) {
      await vault.process(file, before => {
        const after = check(before);
        if (after !== before) writing();
        return after;
      });
      return;
    }
    // Older Obsidian adapters cannot lock the file against outside writers.
    const before = await vault.adapter.read(this.path);
    const after = check(before);
    if (after === before) return;
    const latest = await vault.adapter.read(this.path);
    if (latest !== before && check(latest) === latest) return;
    writing();
    await vault.adapter.write(this.path, after);
  }

  watch(plugin, {snapshot, apply, canApply = () => true, notice, onConfirmed = () => {}}) {
    if (this.dirty || this.unverifiedWrite) this.recordEdit(snapshot());
    else this.lastEdit = this.canonical(snapshot());
    const {vault} = this.app;
    let stopped = false, checking = false, pending = false, lastError = '';
    let verifiedStamp = null, verifiedAt = 0;
    const fileStamp = async () => {
      try {
        const stat = await vault.adapter.stat?.(this.path);
        if (stat && Number.isFinite(stat.mtime) && Number.isFinite(stat.size)) {
          return [stat.ctime, stat.mtime, stat.size].join('/');
        }
      } catch { /* Read the document when metadata is unavailable. */ }
      return null;
    };

    const poll = async (force = false) => {
      if (stopped) return;
      if (checking) {
        if (force) pending = true;
        return;
      }
      checking = true;
      try {
        await this.run(async () => {
          if (stopped) return;
          const stamp = await fileStamp();
          const age = Date.now() - verifiedAt;
          if (!force && !this.unverifiedWrite && stamp !== null && stamp === verifiedStamp && age >= 0 && age < 60000) return;
          verifiedStamp = null;
          const remote = await this.read();
          if (stopped) return;
          const text = this.canonical(remote);
          const local = this.recordEdit(snapshot());
          if (text === this.unverifiedWrite?.text) {
            // Confirm the earlier write without applying it over a later edit.
            this.confirmWrite(this.unverifiedWrite);
            if (!this.dirty) onConfirmed();
          } else if (text !== this.base) {
            if (local.text === text) {
              this.acceptFile(remote);
              onConfirmed();
            } else if (this.dirty || this.unverifiedWrite || !canApply()) {
              const path = this.dirty || this.unverifiedWrite ? await this.preserve(JSON.parse(local.text)) : null;
              if (!stopped && lastError !== text) {
                notice('다른 기기의 ' + this.id + ' 변경이 도착했습니다. 현재 작업은 유지했습니다. 공통 데이터 다시 불러오기 명령으로 반영하세요.' + (path ? ' 백업: ' + path : ''));
                lastError = text;
              }
              return;
            } else {
              apply(remote);
              this.acceptFile(remote, snapshot());
            }
          }
          verifiedStamp = stamp;
          verifiedAt = Date.now();
          lastError = '';
        });
      } catch (error) {
        if (!stopped && lastError !== error.message) {
          notice('공통 데이터 확인 실패: ' + error.message);
          lastError = error.message;
        }
      } finally {
        checking = false;
        if (pending) {
          pending = false;
          void poll(true);
        }
      }
    };

    if (vault.on && plugin.registerEvent) {
      const changed = (file, oldPath) => {
        if (file?.path === this.path || oldPath === this.path) void poll(true);
      };
      for (const event of ['modify', 'create', 'delete', 'rename']) plugin.registerEvent(vault.on(event, changed));
    }
    plugin.registerInterval(window.setInterval(() => void poll(), 5000));
    plugin.registerDomEvent(window, 'focus', () => void poll(true));
    plugin.registerDomEvent(document, 'visibilitychange', () => { if (!document.hidden) void poll(true); });
    plugin.register(() => { stopped = true; });
    plugin.addCommand({
      id: 'reload-shared-data',
      name: '공통 데이터 다시 불러오기 (현재 변경 백업)',
      callback: async () => {
        if (stopped) return;
        try {
          const requested = this.recordEdit(snapshot());
          await this.run(async () => {
            if (stopped) return;
            const requireIdle = () => {
              if (!canApply({manual: true})) throw new Error('작업 중입니다. 완료 후 다시 실행해 주세요.');
            };
            requireIdle();
            let remote = await this.read();
            if (stopped) return;
            if (requested.text !== this.canonical(remote) &&
                (requested.revision > this.confirmedRevision || this.unverifiedWrite)) {
              await this.preserve(JSON.parse(requested.text));
              if (stopped) return;
              remote = await this.read();
            }
            if (stopped) return;
            requireIdle();
            const latest = this.recordEdit(snapshot());
            if (latest.revision !== requested.revision && latest.text !== this.canonical(remote)) {
              await this.preserve(JSON.parse(latest.text));
              throw new Error('불러오는 동안 변경된 내용을 백업하고 현재 화면을 유지했습니다.');
            }
            apply(remote);
            this.acceptFile(remote, snapshot());
            onConfirmed();
            notice('공통 데이터를 다시 불러왔습니다.');
          });
        } catch (error) {
          if (!stopped) notice('공통 데이터 반영 보류: ' + error.message);
        }
      }
    });
  }
}

export { JsonSaveSession };
