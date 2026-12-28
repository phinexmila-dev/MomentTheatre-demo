import { normalizeState, clone, id } from './model.js?v=1.4.19';
import { packAvatars, unpackAvatars, avatarReferences } from './avatar-assets.js?v=1.4.19';
import {LibraryVersions,VERSION_STORES} from './storage-versions.js?v=1.4.19';
import {StorageCompute} from './storage-compute.js?v=1.4.19';

function createMemoryIDBFactory() {
  const dbs = new Map();
  const keyStr = k => JSON.stringify(k);
  class MemStore {
    constructor() { this.map = new Map(); }
    get(key) {
      const req = { result: this.map.get(keyStr(key)), onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    }
    getAllKeys() {
      const req = { result: [...this.map.keys()].map(k => JSON.parse(k)), onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    }
    put(value, key) {
      this.map.set(keyStr(key), clone(value));
      const req = { result: key, onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    }
    delete(key) {
      this.map.delete(keyStr(key));
      const req = { onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    }
    openKeyCursor() {
      const keys = [...this.map.keys()].map(k => JSON.parse(k));
      let idx = 0;
      const req = { result: null, onsuccess: null, onerror: null };
      const step = () => {
        if (idx < keys.length) req.result = { key: keys[idx++], continue: () => queueMicrotask(step) };
        else req.result = null;
        req.onsuccess?.();
      };
      queueMicrotask(step);
      return req;
    }
  }
  return {
    open(name, version = 3) {
      let db = dbs.get(name);
      const isNew = !db;
      if (!db) {
        const stores = new Map();
        db = {
          version,
          objectStoreNames: { contains: n => stores.has(n) },
          createObjectStore: n => { const s = new MemStore(); stores.set(n, s); return s; },
          transaction: (names, mode = 'readonly') => {
            const tx = {
              mode, durability: 'default', oncomplete: null, onerror: null, onabort: null,
              abort() { queueMicrotask(() => tx.onabort?.()); },
              objectStore: n => stores.get(n) || db.createObjectStore(n),
            };
            setTimeout(() => tx.oncomplete?.(), 0);
            return tx;
          },
          close() {},
        };
        dbs.set(name, db);
      }
      const req = { result: db, transaction: { abort() {} }, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        if (isNew) req.onupgradeneeded?.();
        queueMicrotask(() => req.onsuccess?.());
      });
      return req;
    }
  };
}

export class LibraryStore {
  constructor(scope, indexedDBFactory = globalThis.indexedDB, journalStorage = null) {
    this.knownAssets = new Set(); this.knownImages = new Map(); this.scope = scope; this.factory = indexedDBFactory || createMemoryIDBFactory(); this.revision = 0; this.queue = Promise.resolve();
    this.writer = id(); this.sequence = 0; this.persistedSequence = 0; this.syncEpoch = 0; this.activeSync = null; this.journalKey = `shunxi:${scope}:pending-input`;
    this.health={kind:'loading',writable:false,issues:[]};
    this.compute=new StorageCompute();
    try { this.journal = journalStorage || globalThis.localStorage; } catch { this.journal = null; }
  }
  checkpoint(state) {
    if(!this.health.writable)throw new Error('资料正在保护性只读，输入未写回。');
    if (this.activeSync) { try { this.activeSync.abort(); } catch { /* Already committed: journal recovers newer input. */ } }
    this.sequence++;
    if (!this.journal) return;
    // Confirmed phone appearance lives in IndexedDB. Embedded avatars can exceed
    // localStorage's quota even when both uploads are within their size limit.
    // They are not keystroke drafts, so never duplicate them in this journal.
    const settings = { ...state.settings }; delete settings.phoneAppearance;
    const record = { writer: this.writer, sequence: this.sequence, revision: this.revision,
      draft: state.draft, settings: packAvatars(settings, { knownHashes: this.knownAssets, knownUrls: this.knownImages }).data, packedStickerImages: true, retainPhoneAppearance: true, editorDraft: state.editorDraft, scriptDrafts: state.scriptDrafts,
      continuations: state.stories.map(s => ({ id: s.id, continuationDraft: s.continuationDraft, continuationMode: s.continuationMode })) };
    try { this.journal.setItem(this.journalKey, JSON.stringify(record)); }
    catch { throw new Error('即时草稿保存失败，请先复制当前输入或导出备份，检查浏览器存储空间。'); }
  }
  readCheckpoint() {
    try { return JSON.parse(this.journal?.getItem(this.journalKey) || 'null'); } catch { return null; }
  }
  openDatabase(factory, dbName, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      let request;
      try { request = factory.open(dbName, 3); } catch (err) { reject(err); return; }
      let abandoned = false;
      const timer = timeoutMs > 0
        ? setTimeout(() => fail(new Error('番外资料库打开超时，正在尝试备用存储。')), timeoutMs)
        : null;
      const clearTimer = () => { if (timer) clearTimeout(timer); };
      const fail = error => { if (abandoned) return; abandoned = true; clearTimer(); this.cancelOpen = null; reject(error); };
      this.cancelOpen = () => fail(new Error('资料库读取已取消。'));
      request.onupgradeneeded = () => {
        if (abandoned) { try { request.transaction.abort(); } catch {} return; }
        for(const name of VERSION_STORES)if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name);
      };
      request.onsuccess = () => { clearTimer(); if (abandoned) request.result.close(); else { this.cancelOpen = null; resolve(request.result); } };
      request.onerror = () => fail(new Error('番外资料库打开失败，请检查浏览器存储权限。'));
      request.onblocked = () => fail(new Error('资料库正在其他页面升级，请关闭旧页面后重试。'));
    });
  }
  async open() {
    const candidates = [
      [this.factory, 'shunxi-library'],
      [this.factory, 'shunxi-library-v3'],
      [createMemoryIDBFactory(), 'shunxi-library'],
    ];
    let lastError = null;
    for (const [factory, dbName] of candidates) {
      if (!factory) continue;
      try {
        this.db = await this.openDatabase(factory, dbName);
        this.db.onversionchange = () => {this.health={kind:'closed',writable:false,issues:[{stage:'versionchange'}]};this.onHealth?.(this.health);this.db.close();};
        this.versions = new LibraryVersions(this);
        return await this.load();
      } catch (error) {
        lastError = error;
        if (error?.message === '资料库读取已取消。') throw error;
        try { this.db?.close(); } catch {}
        this.db = null;
      }
    }
    throw lastError || new Error('番外资料库打开失败，请检查浏览器存储权限。');
  }
  async load() {
    this.migratedFrom=null;
    let state=await this.versions.load();
    if(!this.health.writable)return state;
    const pending = this.readCheckpoint();
    const manifest=this.versions.current?.manifest;
    if (pending && (!this.versions.current || pending.revision === this.revision || pending.revision===this.migratedFrom?.revision || (manifest?.writer === pending.writer && (manifest.sequence || 0) < pending.sequence))) {
      const appearance = pending.retainPhoneAppearance && Object.hasOwn(state.settings, 'phoneAppearance') ? { phoneAppearance: state.settings.phoneAppearance } : {};
      let pendingSettings = pending.settings;
      if (pending.packedStickerImages) {
        try { pendingSettings = (await this.decodeRow({ storageVersion: 2, settings: pending.settings })).settings; }
        catch { pendingSettings = unpackAvatars({ settings: pending.settings }, new Map(), { allowMissing: true }).settings; }
      }
      state.settings = { ...pendingSettings, ...appearance }; state.draft = pending.draft; state.editorDraft = pending.editorDraft || null;
      if (Array.isArray(pending.scriptDrafts)) state.scriptDrafts = pending.scriptDrafts;
      for (const s of state.stories) {
        const entry = pending.continuations?.find(c => c.id === s.id);
        if (entry) { s.continuationDraft = entry.continuationDraft; s.continuationMode = entry.continuationMode; }
      }
      state = normalizeState(state);
      this.sequence = Math.max(this.sequence, Number(pending.sequence) || 0);
      Promise.resolve().then(async () => {
        try {
          await this.save(state);
          if (this.readCheckpoint()?.writer === pending.writer) this.journal?.removeItem(this.journalKey);
        } catch { /* Keep recovered state in memory even if background save fails. */ }
      });
    }
    return state;
  }
  async decodeRow(row) {
    if (!row || row.storageVersion === undefined) return row;
    if (row.storageVersion !== 2) throw new Error('资料库版本不支持，请更新瞬息。');
    const refs = avatarReferences(row), assets = new Map();
    if (refs.size) await new Promise(resolve => {
      try {
        const tx = this.db.transaction('avatars'), store = tx.objectStore('avatars');
        for (const hash of refs) {
          const req = store.get([this.scope, hash]);
          req.onsuccess = () => { if (req.result !== undefined) assets.set(hash, req.result); };
          req.onerror = e => { e?.preventDefault?.(); e?.stopPropagation?.(); };
        }
        tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
      } catch { resolve(); }
    });
    const decoded = unpackAvatars(row, assets, { allowMissing: true });
    for (const [hash, url] of assets) if (typeof url === 'string') { this.knownAssets.add(hash); this.knownImages.set(url, hash); }
    return decoded;
  }
  save(state, { syncMeta = this.syncMeta, recovery = false, expectedRevision = null, expectedSequence = null } = {}) {
    if(!this.health.writable)return Promise.reject(new Error('资料正在保护性只读，不能保存或同步。'));
    const snapshot=clone(state),metadata=clone(syncMeta||null),sequence=this.sequence,epoch=this.syncEpoch;
    const work=()=>this.versions.commit(snapshot,{syncMeta:metadata,recovery,expectedRevision,expectedSequence,sequence,epoch});
    const result=this.queue.then(work);this.queue=result.catch(()=>{});return result;
  }
  async syncRecovery() {
    if(!this.health.writable)throw new Error('资料完整性尚未确认，不能导出完整同步备份。');
    return clone(this.versions.current?.value.recovery||null);
  }
  diagnostic(){
    const stages={};for(const item of this.health.issues||[])stages[item.stage]=(stages[item.stage]||0)+1;
    return {format:'momenttheatre-storage-diagnostic',version:1,databaseVersion:this.db?.version||0,health:this.health.kind,revision:this.revision,stages,durability:this.durability||'unknown'};
  }
  async close() { this.cancelOpen?.(); this.cancelOpen = null; await this.queue; this.compute.close(); this.db?.close(); }
}
