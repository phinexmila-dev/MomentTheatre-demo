import { ServerLibrary } from './sync-remote.js?v=1.4.21';
import { clone, id } from './model.js?v=1.4.21';
import { mountExtensionPanel } from './extension-panel.js?v=1.4.21';
import { mountWandEntry } from './wand-entry.js?v=1.4.21';
import { normalizeRegexRules, stripDefaultFilters } from './preset-regex.js?v=1.4.21';
import { normalizeMemoryInjectConfig } from './prompt.js?v=1.4.21';
import {
  readBaiBaiMemory,
  inspectBaiBaiStatus,
  readPluginMemory,
  readPluginMemoryStructured,
  inspectPluginMemoryStatus,
  hasInjectedPluginMemory,
  normalizeMemorySource,
} from './baibai-memory.js?v=1.4.21';
import {
  executeWithAutoRetry,
  createMainChatAutoRetryBridge,
  getAutoRetryLogs,
  clearAutoRetryLogs,
  getAutoRetryRuntimeState,
  forceStopAutoRetry,
} from './auto-retry.js?v=1.4.21';

export function normalizeEndpoint(value) {
  let url;
  try { url = new URL(value.trim()); } catch { throw new Error('请输入完整 API 地址，例如 https://example.com/v1。'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('API 地址只支持不含账号、查询参数和片段的 HTTP(S) 地址。');
  url.pathname = url.pathname.replace(/\/chat\/completions\/?$/, '').replace(/\/$/, '');
  return url.toString().replace(/\/$/, '');
}
// TT v2.3.0: request-local proxy credentials avoid secret-store lookup entirely.
// Only TT uses this branch; see docs/API-COMPATIBILITY.md (1.0.17).
function independentConnection(endpoint, key) {
  const url = normalizeEndpoint(endpoint);
  if (globalThis.window?.__TAURITAVERN__) {
    return { custom_url: '', reverse_proxy: url, proxy_password: key };
  }
  return { custom_url: url, secret_id: 'shunxi-use-explicit-header',
    custom_include_headers: JSON.stringify({ Authorization: key ? `Bearer ${key}` : '' }) };
}
function presetSnapshot(preset) {
  if (!preset) return null;
  const output = {};
  for (const key of ['prompts', 'prompt_order', 'temperature', 'top_p', 'frequency_penalty', 'presence_penalty', 'openai_max_tokens']) if (preset[key] !== undefined) output[key] = clone(preset[key]);
  return output;
}
export function presetOrder(preset, characterIndex) {
  return preset?.prompt_order?.find(o => String(o.character_id) === String(characterIndex))?.order
    || preset?.prompt_order?.find(o => Number(o.character_id) === 100001)?.order
    || preset?.prompt_order?.find(o => Number(o.character_id) === 100000)?.order
    || preset?.prompt_order?.[0]?.order
    || (preset?.prompts || []).map(p => ({ identifier: p.identifier, enabled: p.enabled !== false }));
}
export function applyPresetOverrides(preset, overrides, characterIndex) {
  const result = presetSnapshot(preset);
  if (!result) return null;
  const order = clone(presetOrder(result, characterIndex));
  for (const p of result.prompts || []) {
    const change = overrides?.[p.identifier];
    if (!change) continue;
    if (typeof change.content === 'string' && !p.marker) p.content = change.content;
    if (typeof change.enabled === 'boolean') {
      const item = order.find(o => o.identifier === p.identifier);
      if (item) item.enabled = change.enabled;
      else order.push({ identifier: p.identifier, enabled: change.enabled });
    }
  }
  result.prompt_order = [{ character_id: characterIndex, order }];
  return result;
}
function withStepTimeout(promise, ms = 6000, fallbackValue = undefined) {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        if (fallbackValue !== undefined) resolve(fallbackValue);
        else reject(new Error('读取酒馆资料超时，请刷新页面后重试。'));
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}
function raceAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason || new DOMException('已停止', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason || new DOMException('已停止', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(promise).then(
      val => { signal.removeEventListener('abort', onAbort); resolve(val); },
      err => { signal.removeEventListener('abort', onAbort); reject(err); }
    );
  });
}
export class TavernHost {
  constructor(context, extensionUrl) {
    this.getContext = context; this.extensionUrl = extensionUrl; this.preview = false; this.mainBusy = false; this.disposers = [];
    this.promptLogs = [];
    this.promptLogListeners = new Set();
    this.activePromptLog = null;
    this.latestSettings = {};
    const c = context();
    if (!c?.accountStorage || !c?.eventSource) throw new Error('需要 SillyTavern 1.15.0 起提供的原生扩展接口。');
    const scopeKey = 'shunxi.library.scope.v1';
    let scope = c.accountStorage.getItem(scopeKey);
    if (!scope) { scope = id(); c.accountStorage.setItem(scopeKey, scope); }
    this.scope = `tavern:${scope}`;
    this.sessionKey = `shunxi:${scope}:api-key`;
    const on = (name, callback) => { if (!name) return; c.eventSource.on(name, callback); this.disposers.push(() => c.eventSource.removeListener(name, callback)); };
    // SillyTavern 1.15–1.18 emits GENERATION_STARTED during prompt-only dry runs too.
    on(c.eventTypes.GENERATION_STARTED, (_type, _options, dryRun) => { if (!dryRun) this.mainBusy = true; });
    on(c.eventTypes.GENERATION_ENDED, () => { this.mainBusy = false; });
    on(c.eventTypes.GENERATION_STOPPED, () => { this.mainBusy = false; });

    this.mainChatAutoRetry = createMainChatAutoRetryBridge(() => this.getContext(), () => this.latestSettings);
    this.disposers.push(() => this.mainChatAutoRetry?.dispose());
  }
  async initialize() {
    this.isGenerating = () => false;
    const safeImport = path => withStepTimeout(import(new URL(path, this.extensionUrl).href).catch(() => null), 2500, null);
    const [core, worldInfo, characterUtils] = await Promise.all([
      safeImport('../../../../script.js'),
      safeImport('../../../world-info.js'),
      safeImport('../../../utils.js'),
    ]);
    if (typeof core?.isGenerating === 'function') this.isGenerating = core.isGenerating;
    this.worldInfo = worldInfo;
    this.characterUtils = characterUtils;
  }
  syncSettings(settings = {}) {
    this.latestSettings = settings || {};
  }
  getPromptLogs() {
    return this.promptLogs || [];
  }
  clearPromptLogs() {
    this.promptLogs = [];
    this.emitPromptLogChanged();
  }
  onPromptLog(callback) {
    if (typeof callback !== 'function') return () => {};
    this.promptLogListeners.add(callback);
    const off = () => this.promptLogListeners.delete(callback);
    return off;
  }
  emitPromptLogChanged() {
    for (const cb of this.promptLogListeners) {
      try { cb(this.promptLogs); } catch {}
    }
  }
  readBaiBaiMemory(options = {}) {
    return readPluginMemory(globalThis, options);
  }
  async readPluginMemoryStructured(options = {}) {
    return readPluginMemoryStructured(globalThis, options);
  }
  inspectBaiBaiStatus(options = {}) {
    return inspectPluginMemoryStatus(globalThis, options);
  }
  getAutoRetryState(settings = this.latestSettings) {
    return getAutoRetryRuntimeState(settings);
  }
  getAutoRetryLogs() {
    return getAutoRetryLogs();
  }
  clearAutoRetryLogs() {
    clearAutoRetryLogs();
  }
  forceStopAutoRetry() {
    forceStopAutoRetry();
  }
  worldInfoNames(context = this.getContext()) {
    const names = typeof context.getWorldInfoNames === 'function'
      ? context.getWorldInfoNames()
      : this.worldInfo?.world_names;
    if (!Array.isArray(names)) throw new Error('酒馆世界书列表尚未就绪，请稍后刷新资料。');
    return [...names];
  }
  libraryRemote() { return new ServerLibrary(() => this.getContext().getRequestHeaders()); }
  getKey() { try { const saved = localStorage.getItem(this.sessionKey); if (saved) return saved; const previous = sessionStorage.getItem(this.sessionKey) || ''; if (previous) this.setKey(previous); return previous; } catch { return ''; } }
  setKey(key) { try { if (key) localStorage.setItem(this.sessionKey, key); else localStorage.removeItem(this.sessionKey); sessionStorage.removeItem(this.sessionKey); } catch { throw new Error('无法保存密钥，请检查浏览器存储权限。'); } }
  mountSettingsPanel(controller) { return mountExtensionPanel(controller); }
  mountWandEntry(controller) { return mountWandEntry(controller); }
  async listModels(endpoint, { signal } = {}) {
    const key = this.getKey();
    const response = await fetch('/api/backends/chat-completions/status', {
      method: 'POST', headers: this.getContext().getRequestHeaders(), signal,
      body: JSON.stringify({ chat_completion_source: 'custom', ...independentConnection(endpoint, key) }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.error) throw Object.assign(new Error(data?.error?.message || data?.message || (response.ok ? '服务商模型列表读取失败，请检查 API 地址、密钥及酒馆服务端日志。' : `拉取模型失败：HTTP ${response.status}`)), { status: response.ok ? undefined : response.status });
    const models = [...new Set((Array.isArray(data?.data) ? data.data : []).map(item => item?.id).filter(id => typeof id === 'string' && id.trim()))].sort();
    if (!models.length) throw new Error('API 未返回可选模型，服务商需要支持 OpenAI 兼容的 /models 接口。');
    return models;
  }
  async catalog() {
    const c = this.getContext(), p = c.powerUserSettings;
    if (!Array.isArray(c.characters) || !p) throw new Error('酒馆资料接口尚未就绪，请稍后刷新资料。');
    const manager = c.getPresetManager?.('openai');
    const characterSources = await this.characterSources();
    return { characterSources, currentCharacter: characterSources.name || '未打开角色聊天', currentPersona: c.name1 || '我',
      characters: c.characters.map((ch, i) => ({ value: ch.avatar, label: ch.name || `角色 ${i + 1}` })),
      personas: Object.entries(p.personas || {}).map(([value, label]) => ({ value, label })),
      books: this.worldInfoNames(c).map(name => ({ value: name, label: name })),
      presets: (manager?.getAllPresets() || []).map(name => ({ value: name, label: name })), mainApi: c.mainApi };
  }
  async presetDetail(name) {
    if (name === '__none__') return { name: '', prompts: [] };
    const c = this.getContext(), manager = c.getPresetManager?.('openai');
    const actual = name || manager?.getSelectedPresetName();
    const preset = actual && manager?.getCompletionPresetByName(actual);
    if (!preset) throw new Error('当前预设不存在或无法读取。');
    const order = presetOrder(preset, c.characterId);
    const prompts = (preset.prompts || []).map(p => ({ id: p.identifier, name: p.name || p.identifier, content: p.content || '', marker: Boolean(p.marker), enabled: order.some(o => o.identifier === p.identifier && o.enabled) }));
    prompts.sort((a,b) => {
      const ai = order.findIndex(o => o.identifier === a.id), bi = order.findIndex(o => o.identifier === b.id);
      return (ai < 0 ? Infinity : ai) - (bi < 0 ? Infinity : bi);
    });
    return { name: actual, prompts };
  }
  async personaDetail() {
    const c = this.getContext();
    if (!c.powerUserSettings) throw new Error('当前面具资料尚未就绪，请稍后重试。');
    return { name: c.name1 || '我', description: String(c.powerUserSettings.persona_description || '') };
  }
  async presetRegexDetail(name) {
    if (name === '__none__') return { name: '', rules: [] };
    const manager = this.getContext().getPresetManager?.('openai');
    const actual = name || manager?.getSelectedPresetName();
    if (!actual || !manager) throw new Error('当前预设不存在或无法读取正则。');
    const fallbackRules = manager.getCompletionPresetByName?.(actual)?.extensions?.regex_scripts || [];
    const rules = typeof manager.readPresetExtensionField === 'function'
      ? await withStepTimeout(manager.readPresetExtensionField({ name: actual, path: 'regex_scripts' }), 3500, fallbackRules)
      : fallbackRules;
    return { name: actual, rules: normalizeRegexRules(rules) };
  }
  async characterSources() {
    const c = this.getContext(), index = c.characterId;
    const initial = index == null ? null : c.characters?.[index];
    if (!initial) return { key:'', name:'', books:[], rules:[] };
    const key = initial.avatar;
    if (typeof c.unshallowCharacter !== 'function') throw new Error('当前酒馆不支持完整角色资料读取。');
    await withStepTimeout(c.unshallowCharacter(String(index)), 5000, null);
    const latest = this.getContext();
    if (latest.characters?.[latest.characterId]?.avatar !== key) throw Object.assign(new Error('角色已切换，正在重新读取。'), { code:'CHARACTER_CHANGED' });
    const character = latest.characters[latest.characterId];
    const filename = this.characterUtils?.getCharaFilename?.(latest.characterId);
    const additional = this.worldInfo?.world_info?.charLore?.find(item => item.name === filename)?.extraBooks || [];
    const available = new Set(this.worldInfoNames(latest));
    const books = [...new Set([character.data?.extensions?.world, ...additional].filter(name => typeof name === 'string' && available.has(name)))];
    return { key, name:character.name || '', books, rules:normalizeRegexRules(character.data?.extensions?.regex_scripts) };
  }
  onCharacterChange(callback) {
    const c = this.getContext();
    const names = ['CHAT_CHANGED','CHARACTER_EDITED','WORLDINFO_SETTINGS_UPDATED'].map(key => c.eventTypes[key]).filter(Boolean);
    for (const name of names) c.eventSource.on(name, callback);
    const off = () => { for (const name of names) c.eventSource.removeListener(name, callback); };
    this.disposers.push(off); return off;
  }
  onPromptSourceChange(callback) {
    const c = this.getContext();
    const keys = [
      'CHAT_CHANGED',
      'CHARACTER_EDITED',
      'CHARACTER_PAGE_LOADED',
      'WORLDINFO_SETTINGS_UPDATED',
      'WORLDINFO_UPDATED',
      'MESSAGE_SENT',
      'MESSAGE_RECEIVED',
      'MESSAGE_DELETED',
      'MESSAGE_SWIPED',
      'OAI_PRESET_CHANGED_BEFORE',
      'OAI_PRESET_CHANGED_AFTER',
      'SETTINGS_UPDATED',
    ];
    const names = [...new Set(keys.map(key => c.eventTypes?.[key]).filter(Boolean))];
    for (const name of names) c.eventSource.on(name, callback);

    const onExternalMemory = () => { try { callback(); } catch {} };
    const win = typeof window !== 'undefined' ? window : null;
    if (win) {
      win.addEventListener('st-baibai-book:ready', onExternalMemory);
      win.addEventListener('st-baibai-book:changed', onExternalMemory);
    }
    let offMk = null;
    try {
      const mk = globalThis.qqj_v3_public_bridge_v1 || win?.qqj_v3_public_bridge_v1;
      if (typeof mk?.subscribeReadiness === 'function') {
        offMk = mk.subscribeReadiness(onExternalMemory);
      }
    } catch {}

    let removed = false;
    const off = () => {
      if (removed) return;
      removed = true;
      for (const name of names) c.eventSource.removeListener(name, callback);
      if (win) {
        win.removeEventListener('st-baibai-book:ready', onExternalMemory);
        win.removeEventListener('st-baibai-book:changed', onExternalMemory);
      }
      try { offMk?.(); } catch {}
      const idx = this.disposers.indexOf(off);
      if (idx >= 0) this.disposers.splice(idx, 1);
    };
    this.disposers.push(off);
    return off;
  }
  async bookDetail(name) {
    const data = await this.getContext().loadWorldInfo(name);
    if (!data?.entries) throw new Error(`世界书「${name}」读取失败。`);
    return { name, entries: Object.entries(data.entries).map(([key,e]) => ({ id: key, name: e.comment || `条目 ${e.uid ?? key}`, content: e.content || '', enabled: !e.disable })) };
  }
  readContextSnapshot(settings = {}) {
    if (!settings.readContext) return { context: [], totalChat: 0, nonSystem: 0, nonEmpty: 0 };
    const latest = this.getContext();
    const rawChat = Array.isArray(latest?.chat) ? latest.chat : [];
    const limit = Math.max(1, Math.floor(Number(settings.contextCount) || 10));
    const usable = rawChat
      .filter(m => m && !m.is_system)
      .map(m => {
        const swipeText = Array.isArray(m.swipes) && m.swipes.length
          ? m.swipes[Number.isInteger(m.swipe_id) ? m.swipe_id : 0]
          : '';
        const text = typeof m.mes === 'string' && m.mes.trim()
          ? m.mes
          : (typeof swipeText === 'string' ? swipeText : '');
        return {
          role: m.is_user ? 'user' : 'assistant',
          content: text,
        };
      })
      .filter(m => m.content.trim().length > 0);
    return {
      context: usable.slice(-limit),
      totalChat: rawChat.length,
      nonSystem: rawChat.filter(m => m && !m.is_system).length,
      nonEmpty: usable.length,
    };
  }
  async snapshot(settings) {
    const c = this.getContext();
    const characterIndex = c.characterId == null ? NaN : Number(c.characterId);
    if (!Number.isInteger(characterIndex) || characterIndex < 0 || !c.characters[characterIndex]) throw new Error('酒馆当前没有打开角色聊天。');
    if (typeof c.unshallowCharacter !== 'function') throw new Error('当前酒馆不支持完整角色资料读取。');
    const avatar = c.characters[characterIndex].avatar;
    await withStepTimeout(c.unshallowCharacter(String(characterIndex)), 5000, null);
    const latest = this.getContext();
    const selected = latest.characters.find(ch => ch.avatar === avatar);
    if (!selected) throw new Error('所选角色已变化，请刷新资料后重试。');
    if (settings.bookCharacter && settings.bookCharacter !== avatar || latest.characters[latest.characterId]?.avatar !== avatar) throw new Error('读取期间角色已切换，请重新生成。');
    const d = selected.data || selected, character = { name: selected.name };
    for (const key of ['description', 'personality', 'scenario', 'mes_example', 'system_prompt']) character[key] = String(d[key] || selected[key] || '');
    const powers = latest.powerUserSettings;
    let persona;
    if (settings.personaMode === 'custom') {
      persona = { name: settings.customPersonaName?.trim() || latest.name1 || '我', description: settings.customPersonaDescription || '' };
    } else persona = { name: latest.name1 || '我', description: powers.persona_description || '' };
    const books = [];
    for (const name of settings.books) {
      const book = await latest.loadWorldInfo(name);
      if (!book?.entries) throw new Error(`无法读取世界书「${name}」。`);
      const entries = clone(book.entries);
      for (const [key, entry] of Object.entries(entries)) {
        const change = settings.bookOverrides?.[name]?.[key];
        if (typeof change?.enabled === 'boolean') entry.disable = !change.enabled;
        if (typeof change?.content === 'string') entry.content = change.content;
      }
      books.push({ name, entries });
    }
    const manager = latest.getPresetManager?.('openai');
    const presetName = settings.preset === '__none__' ? '' : settings.preset || manager?.getSelectedPresetName();
    const preset = presetName ? manager?.getCompletionPresetByName(presetName) : null;
    if (presetName && !preset) throw new Error('无法读取所选 Chat Completion 预设。请刷新资料或选择不采用预设。');
    // Allow reading context and generating side stories even when SillyTavern main chat is actively generating.
    const ctxRead = this.readContextSnapshot(settings);
    const context = ctxRead.context;
    return { character, characterKey:avatar, characterRegex:normalizeRegexRules(d.extensions?.regex_scripts), characterIndex, persona, books, presetName: presetName || '', preset: applyPresetOverrides(preset, settings.presetOverrides?.[presetName], characterIndex), context, capturedAt: Date.now() };
  }
  isMainBusy() {
    return false;
  }
  async generate({ messages, settings, snapshot, signal, onChunk, onPhase, checkMinLength = true, stage = '番外生成', generationType: explicitGenType = '' }) {
    const c = this.getContext(), Service = c.ChatCompletionService;
    if (!Service?.sendRequest || !Service?.presetToGeneratePayload) throw new Error('当前酒馆缺少 ChatCompletionService，请使用 SillyTavern 1.15.0～1.18.x。');
    this.latestSettings = settings || {};
    const isShortTask = /标题|连接测试|测试连接|剧情总结/.test(stage);
    const isConnectionTest = /连接测试|测试连接/.test(stage);
    const shouldCheckMin = checkMinLength !== false && !isShortTask;
    const thinkTags = settings?.thinkTags || '';
    const genType = ['normal', 'continue', 'quiet'].includes(explicitGenType)
      ? explicitGenType
      : (isShortTask ? 'quiet' : (/补写/.test(stage) ? 'continue' : (/续写/.test(stage) && settings?.continuationGenType === 'continue' ? 'continue' : 'normal')));
    const effMaxTokens = Number(settings?.maxTokens) === 60000 ? 32768 : (Number(settings?.maxTokens) || 32768);
    const originalWarnings = Array.isArray(messages?.warnings) ? [...messages.warnings] : [];
    const memorySource = normalizeMemorySource(settings);
    let memory = null;
    if (!isShortTask && memorySource !== 'off' && !hasInjectedPluginMemory(messages)) {
      const userMsgs = (Array.isArray(messages) ? messages : [])
        .filter(m => m?.role === 'user' && typeof m.content === 'string' && m.content.trim())
        .map(m => m.content.trim());
      const focusQuery = (userMsgs.at(-1) || '').slice(0, 2000);
      const query = [...new Set([userMsgs[0] || '', userMsgs.at(-1) || ''].filter(Boolean))].join('\n').slice(0, 8000);
      const participantNames = [snapshot?.character?.name, snapshot?.persona?.name].filter(Boolean);
      const structured = await readPluginMemoryStructured(globalThis, {
        source: memorySource,
        maxSummaryFloors: settings?.memorySummaryFloors,
        enableRecall: settings?.memoryEnableRecall !== false,
        query,
        focusQuery,
        participantNames,
      });
      memory = structured?.promptMessage || null;
    }
    if (memory && !hasInjectedPluginMemory(messages)) {
      const injectCfg = normalizeMemoryInjectConfig(settings);
      const memoryMsg = { role: injectCfg.role, content: memory.content };
      const charWords = [snapshot?.character?.description, snapshot?.character?.personality, snapshot?.character?.scenario].filter(Boolean);
      const matchChar = m => m?.role === 'system' && charWords.some(w => w && m.content?.includes(w.slice(0, 40)));
      const firstCharIdx = messages.findIndex(matchChar);
      const lastCharIdx = messages.findLastIndex(matchChar);
      const firstChatIdx = messages.findIndex(m => m.role === 'user');
      if (injectCfg.position === 'top') {
        messages.unshift(memoryMsg);
      } else if (injectCfg.position === 'before_char') {
        const pos = firstCharIdx >= 0 ? firstCharIdx : (firstChatIdx >= 0 ? firstChatIdx : 0);
        messages.splice(pos, 0, memoryMsg);
      } else if (injectCfg.position === 'in_chat') {
        const boundary = Math.max(0, messages.length - injectCfg.depth);
        messages.splice(boundary, 0, memoryMsg);
      } else if (injectCfg.position === 'before_history' || injectCfg.position === 'after_wi_after') {
        const pos = firstChatIdx >= 0 ? firstChatIdx : messages.length;
        messages.splice(pos, 0, memoryMsg);
      } else {
        // default: after_char
        const pos = lastCharIdx >= 0 ? lastCharIdx + 1 : (firstChatIdx >= 0 ? firstChatIdx : messages.length);
        messages.splice(pos, 0, memoryMsg);
      }
      if (originalWarnings.length) messages.warnings = originalWarnings;
    }

    return executeWithAutoRetry({
      stage,
      messages,
      settings,
      signal,
      checkMinLength: shouldCheckMin,
      stripFn: raw => { const s = stripDefaultFilters(raw, thinkTags).replace(/<shunxi-title>[\s\S]*?(?:<\/shunxi-title>|$)/gi, '').trim(); return s || String(raw || '').trim(); },
      onStatus: msg => { onPhase?.(msg); },
      runAttempt: async ({ signal: attemptSignal, attempt, markToken }) => {
        if (attempt > 0) {
          onChunk?.('');
        }
        this.latestSettings = settings || {};
        let payload;
        if (settings.apiMode === 'independent') {
          if (!settings.model.trim()) throw new Error('请先在独立 API 设置中拉取并选择模型。');
          const key = this.getKey();
          payload = { type: genType, chat_completion_source: 'custom', ...independentConnection(settings.endpoint, key), model: settings.model.trim(),
            max_tokens: effMaxTokens, messages: clone(messages), stream: settings.stream !== false, custom_prompt_post_processing: '' };
          for (const k of ['temperature', 'top_p', 'frequency_penalty', 'presence_penalty']) if (typeof snapshot?.preset?.[k] === 'number') payload[k] = snapshot.preset[k];
        } else {
          if (c.mainApi !== 'openai') throw new Error('基础版跟随模式目前支持酒馆 Chat Completion 连接。其他连接类型请先使用独立 OpenAI 兼容 API。');
          const basePreset = c.chatCompletionSettings && typeof c.chatCompletionSettings === 'object'
            ? { ...c.chatCompletionSettings, ...(snapshot?.preset || {}) }
            : (snapshot?.preset || {});
          payload = await Service.presetToGeneratePayload(basePreset, {}, {
            type: genType, messages: clone(messages), model: c.getChatCompletionModel(c.chatCompletionSettings), max_tokens: effMaxTokens, stream: settings.stream !== false,
          });
          payload.type = genType;
        }
        const memIdx = messages.findIndex(x => typeof x?.content === 'string' && (x.content.includes('【千千结当前记忆】') || x.content.includes('【柏宝书当前记忆】')));
        const logEntry = {
          id: id(),
          time: Date.now(),
          stage: attempt > 0 ? `${stage} (重roll #${attempt})` : stage,
          apiMode: settings.apiMode,
          generationType: genType,
          memoryPlacement: memIdx >= 0 ? `#${memIdx + 1}/${messages.length} (${messages[memIdx].role})` : '无记忆',
          model: payload.model || settings.model || '',
          rawMessages: clone(messages),
          warnings: Array.isArray(messages?.warnings) ? [...messages.warnings] : [],
          payload: clone(payload),
        };
        this.promptLogs.unshift(logEntry);
        if (this.promptLogs.length > 20) this.promptLogs.length = 20;
        this.activePromptLog = logEntry;
        this.emitPromptLogChanged();

        try {
          onPhase?.(attempt > 0 ? `正在发起第 ${attempt} 次重roll请求，等待上游响应…` : '🚀 已向 AI 发送生成请求，正在等待上游响应…');
          const response = await raceAbort(Service.sendRequest(payload, true, attemptSignal), attemptSignal);
          attemptSignal?.throwIfAborted();
          let result = '';
          if (typeof response === 'function') {
            const iterator = response()[Symbol.asyncIterator]();
            for (;;) {
              const step = await raceAbort(iterator.next(), attemptSignal);
              attemptSignal?.throwIfAborted();
              if (step.done) break;
              const chunk = step.value;
              if (chunk && typeof chunk === 'object') {
                const textVal = typeof chunk.text === 'string' ? chunk.text : '';
                const reasonVal = typeof chunk.reasoning === 'string'
                  ? chunk.reasoning
                  : typeof chunk.reasoning_content === 'string'
                    ? chunk.reasoning_content
                    : '';
                if (textVal) {
                  result = reasonVal && !textVal.includes(reasonVal) && !/<(?:thinking|think|konatan_planning~?)\b/i.test(textVal)
                    ? `<thinking>\n${reasonVal}\n</thinking>\n${textVal}`
                    : textVal;
                } else if (reasonVal) {
                  result = `<thinking>\n${reasonVal}`;
                }
                if (result.trim()) {
                  markToken();
                  onChunk?.(result);
                }
              } else if (typeof chunk === 'string' && chunk) {
                result = chunk;
                if (result.trim()) {
                  markToken();
                  onChunk?.(result);
                }
              }
            }
          } else {
            result = typeof response?.content === 'string' ? response.content : response?.content && typeof response.content === 'object' ? JSON.stringify(response.content) : '';
            if (result.trim()) {
              markToken();
            }
            onChunk?.(result);
          }
          if (!result.trim()) throw Object.assign(new Error('API 返回空内容。'), { code: 'EMPTY_RESPONSE' });
          return result;
        } catch (err) {
          if (signal?.aborted) throw new DOMException('已停止', 'AbortError');
          throw err;
        } finally {
          if (this.activePromptLog === logEntry) this.activePromptLog = null;
        }
      },
    });
  }
  async checkUpdate() {
    const match = new URL(this.extensionUrl).pathname.match(/\/scripts\/extensions\/third-party\/([^/]+)\//);
    if (!match) throw new Error('只有通过酒馆扩展安装的 Git 仓库才能检查更新。');
    for (const global of [false, true]) {
      const response = await fetch('/api/extensions/version', { method: 'POST', headers: this.getContext().getRequestHeaders(), body: JSON.stringify({ extensionName: decodeURIComponent(match[1]), global }) });
      if (response.status === 404) continue;
      if (!response.ok) throw new Error('检查更新失败，请到酒馆扩展管理重试。');
      const data = await response.json();
      return !data.remoteUrl ? '当前是本地安装包。发布后请通过 GitHub 仓库地址安装，才能原位更新。'
        : data.isUpToDate ? '当前仓库已是最新版本。' : '发现新版本。请在酒馆「扩展管理」中更新瞬息，然后刷新页面；不需要卸载。';
    }
    throw new Error('未找到扩展安装目录，请到酒馆扩展管理检查。');
  }
  dispose() { [...this.disposers].forEach(off => off()); this.disposers.length = 0; this.promptLogListeners.clear(); }
}
