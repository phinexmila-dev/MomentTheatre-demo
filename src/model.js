import { recoverStoryTitle } from './story-title.js?v=1.4.20';
import { phoneAppearance as normalizePhoneAppearance } from './phone-appearance.js?v=1.4.20';
import { normalizeStickers } from './phone-format.js?v=1.4.20';
import { DEFAULT_STICKERS } from './default-stickers.js?v=1.4.20';
import { normalizeRegexRules } from './preset-regex.js?v=1.4.20';
import { captureReadingTheme, resolveTheme, resolveLegacyTheme, validateTheme, BUILTIN_THEMES, THEME_ALIASES, RETIRED_THEME_IDS } from './themes.js?v=1.4.20';

import { createId } from './id.js?v=1.4.20';

export const VERSION = '1.4.20';
export const DEFAULT_THINK_TAGS = 'think, thinking, cot, chain_of_thought, thought, antthinking';
export const normalizeMode = mode => ['prose', 'phone', 'html'].includes(mode) ? mode : 'prose';
export const modeLabel = mode => ({ prose: '正文', phone: '小手机', html: 'HTML' }[mode] || '正文');
export const SCHEMA = 1;
export const id = createId;
export const clone = value => structuredClone(value);
export const text = (value, max = Infinity) => typeof value === 'string' ? (Number.isFinite(max) ? value.slice(0, max) : value) : '';
export const unique = values => [...new Set(values)];
export const clamp = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'day', apiMode: 'main', endpoint: '', model: '', character: '', persona: '', books: [], preset: '',
  readContext: false, contextCount: 10, words: 5000, targetMessages: 50, maxTokens: 32768, stream: true, regexPresets: {}, regexCharacters: {}, bookCharacter: '', characterBooks: {},
  proseTheme: 'prose-stamp', phoneTheme: 'phone-light', launcherEnabled: true, launcher: { x: null, y: null }, models: [], modelsEndpoint: '',
  personaMode: 'current', customPersonaName: '', customPersonaDescription: '', presetOverrides: {}, bookOverrides: {}, stickers: DEFAULT_STICKERS, stickerCatalogVersion: 2, stickerDraft: null,
});
export function emptyState() {
  return { schemaVersion: SCHEMA, themeCatalogVersion: 1, settings: clone(DEFAULT_SETTINGS), categories: [], stories: [], scripts: [], scriptDrafts: [], themes: [], errors: [], editorDraft: null, draft: { prompt: '', mode: 'prose' } };
}
export function newStory({ title, prompt, mode, themeId, snapshot }) {
  return { id: id(), title: text(title, 120) || '未命名番外', prompt: text(prompt), mode: normalizeMode(mode),
    themeId, snapshot: clone(snapshot), chapters: [], categoryIds: [], tags: [], saved: false,
    continuationDraft: '', continuationMode: normalizeMode(mode), summaries: [], createdAt: Date.now(), updatedAt: Date.now() };
}
export function snapshotChapterSwipe(chapter) {
  return {
    content: text(chapter.content),
    sourceContent: text(chapter.sourceContent),
    wordCount: Number(chapter.wordCount) || 0,
    messageCount: Number(chapter.messageCount) || 0,
    complete: chapter.complete !== false,
    createdAt: Number(chapter.createdAt) || Date.now(),
    ...(Array.isArray(chapter.stickerSnapshot) && chapter.stickerSnapshot.length ? { stickerSnapshot: normalizeStickers(chapter.stickerSnapshot) } : {}),
  };
}
export function appendChapter(story, { content, instruction = '', subtitle = '', complete = true, mode = story.mode, themeId = story.themeId, readingTheme = null, phoneAppearance, stickerSnapshot = [], wordCount = 0, targetWords = 0, messageCount = 0, targetMessages = 0, sourceContent = '', readingRegex = [], swipes = null, swipeIndex = 0 }) {
  if (!text(content).trim()) throw new Error('没有可保存的生成内容。');
  if ((story.mode === 'html' || mode === 'html') && (story.mode !== 'html' || mode !== 'html')) throw new Error('HTML 作品不支持与正文或小手机混合章节。');
  const last = story.chapters.at(-1);
  if (last && !last.complete) {
    if (text(last.content).trim()) last.complete = true;
    else throw new Error('请先整理未完成的最后一节，再继续续写。');
  }
  const cleanSubtitle = text(subtitle, 80).trim();
  const normalizedSwipes = Array.isArray(swipes) && swipes.length ? swipes.slice(0, 50).map(snapshotChapterSwipe) : null;
  story.chapters.push({
    id: id(), content: text(content), sourceContent: text(sourceContent), readingRegex: normalizeRegexRules(readingRegex), stickerSnapshot: normalizeStickers(stickerSnapshot), instruction: text(instruction),
    ...(cleanSubtitle ? { subtitle: cleanSubtitle } : {}),
    ...(normalizedSwipes ? { swipes: normalizedSwipes, swipeIndex: Math.max(0, Math.min(normalizedSwipes.length - 1, Math.floor(Number(swipeIndex) || 0))) } : {}),
    complete, mode, themeId, readingTheme: mode !== 'html' && readingTheme ? captureReadingTheme(readingTheme, mode) : null,
    ...(mode === 'phone' && phoneAppearance !== undefined ? { phoneAppearance: normalizePhoneAppearance(phoneAppearance) } : {}),
    wordCount, targetWords, messageCount, targetMessages, createdAt: Date.now(),
  });
  story.continuationMode = mode;
  story.updatedAt = Date.now();
  return story;
}
export function invalidateSummaries(story, chapterIndex) {
  story.summaries = (story.summaries || []).filter(s => s.through <= chapterIndex);
}
export function removeCategory(state, categoryId) {
  state.categories = state.categories.filter(c => c.id !== categoryId);
  for (const story of state.stories) story.categoryIds = story.categoryIds.filter(c => c !== categoryId);
}
export function stripHtmlForSearch(content) {
  return String(content || '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterStories(state, {
  category = 'all',
  tag = '',
  query = '',
  mode = 'all',
  character = '',
  sort = 'updated_desc',
} = {}) {
  const needle = query.trim().toLocaleLowerCase();
  const charNeedle = character.trim().toLocaleLowerCase();
  const terms = needle ? needle.split(/\s+/).filter(Boolean) : [];
  const filtered = state.stories
    .filter(s => s.saved)
    .filter(s => category === 'all' || (category === 'uncategorized' ? s.categoryIds.length === 0 : s.categoryIds.includes(category)))
    .filter(s => !tag || s.tags.includes(tag))
    .filter(s => {
      if (!mode || mode === 'all') return true;
      const modes = new Set((s.chapters || []).map(ch => ch.mode || s.mode));
      if (!modes.size) modes.add(s.mode);
      if (mode === 'mixed') return modes.size > 1;
      return modes.has(mode);
    })
    .filter(s => {
      if (!charNeedle) return true;
      return String(s.snapshot?.character?.name || '').trim().toLocaleLowerCase() === charNeedle;
    })
    .filter(s => {
      if (!terms.length) return true;
      const haystack = [
        s.title,
        s.prompt,
        s.tags.join(' '),
        s.snapshot?.character?.name || '',
        ...(s.chapters || []).flatMap(ch => {
          const chMode = ch.mode || s.mode;
          const body = chMode === 'html' ? stripHtmlForSearch(ch.content) : (ch.content || '');
          return [ch.subtitle || '', ch.instruction || '', body];
        }),
      ].join('\n').toLocaleLowerCase();
      return terms.every(term => haystack.includes(term));
    });

  const chapterCount = s => (s.chapters || []).length;
  return filtered.sort((a, b) => {
    if (sort === 'updated_asc') return (a.updatedAt || 0) - (b.updatedAt || 0);
    if (sort === 'chapters_desc') return chapterCount(b) - chapterCount(a) || (b.updatedAt || 0) - (a.updatedAt || 0);
    if (sort === 'chapters_asc') return chapterCount(a) - chapterCount(b) || (b.updatedAt || 0) - (a.updatedAt || 0);
    if (sort === 'title_asc') return String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN');
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}
function assert(condition, message) { if (!condition) throw new Error(message); }
function list(value, max, label) { assert(Array.isArray(value) && value.length <= max, `${label}格式或数量不正确。`); return value; }
function safeId(value) { assert(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value), '资料中的标识格式不正确。'); return value; }
function strings(value, max = 1000) { return unique(list(value ?? [], max, '列表').map(v => text(v, 200)).filter(Boolean)); }
export function normalizeState(raw) {
  assert(raw && typeof raw === 'object' && raw.schemaVersion === SCHEMA, '此资料版本不受当前插件支持，请更新插件；原数据未覆盖。');
  const state = emptyState();
  const s = raw.settings ?? {};
  // Device-local opt-in; do not add a field to legacy snapshot checksum shapes.
  if (Object.hasOwn(s, 'autoSync')) state.settings.autoSync = s.autoSync === true;
  if (Object.hasOwn(s, 'autoTopUp')) state.settings.autoTopUp = s.autoTopUp === true;
  if (Object.hasOwn(s, 'autoSummary')) state.settings.autoSummary = s.autoSummary === true;
  if (Object.hasOwn(s, 'readBaiBaiMemory')) state.settings.readBaiBaiMemory = s.readBaiBaiMemory !== false;
  if (Object.hasOwn(s, 'memoryPluginSource') && ['auto', 'myriad_knots', 'baibai', 'both', 'off'].includes(s.memoryPluginSource)) state.settings.memoryPluginSource = s.memoryPluginSource;
  if (Object.hasOwn(s, 'memoryEnableRecall')) state.settings.memoryEnableRecall = s.memoryEnableRecall !== false;
  if (Object.hasOwn(s, 'memorySummaryFloors')) state.settings.memorySummaryFloors = clamp(s.memorySummaryFloors, 0, 100000, 25);
  if (Object.hasOwn(s, 'memoryInjectPosition') && ['top', 'before_char', 'after_char', 'after_wi_after', 'before_history', 'before_preset', 'after_preset', 'in_chat'].includes(s.memoryInjectPosition)) state.settings.memoryInjectPosition = s.memoryInjectPosition;
  if (Object.hasOwn(s, 'memoryInjectRole') && ['system', 'user', 'assistant'].includes(s.memoryInjectRole)) state.settings.memoryInjectRole = s.memoryInjectRole;
  if (Object.hasOwn(s, 'memoryInjectDepth')) state.settings.memoryInjectDepth = clamp(s.memoryInjectDepth, 0, 100, 4);
  if (Object.hasOwn(s, 'memoryInjectAnchor')) state.settings.memoryInjectAnchor = text(s.memoryInjectAnchor, 200);
  if (Object.hasOwn(s, 'continuationGenType') && ['normal', 'continue'].includes(s.continuationGenType)) state.settings.continuationGenType = s.continuationGenType;
  if (Object.hasOwn(s, 'thinkTags')) state.settings.thinkTags = text(s.thinkTags, 500);
  if (Object.hasOwn(s, 'readerFontSize')) state.settings.readerFontSize = clamp(s.readerFontSize, 12, 26, 14);
  if (Object.hasOwn(s, 'readerLineHeight')) state.settings.readerLineHeight = Math.round(clamp(s.readerLineHeight, 1.3, 2.6, 1.8) * 100) / 100;
  if (Object.hasOwn(s, 'autoRetryEnabled')) state.settings.autoRetryEnabled = s.autoRetryEnabled !== false;
  if (Object.hasOwn(s, 'autoRetryMaxCount')) state.settings.autoRetryMaxCount = clamp(s.autoRetryMaxCount, 1, 20, 3);
  if (Object.hasOwn(s, 'autoRetryMinLength')) state.settings.autoRetryMinLength = clamp(s.autoRetryMinLength, 0, 50000, 50);
  if (Object.hasOwn(s, 'autoRetryDelay')) state.settings.autoRetryDelay = clamp(s.autoRetryDelay, 0, 60000, 600);
  if (Object.hasOwn(s, 'autoRetryTimeout')) state.settings.autoRetryTimeout = clamp(s.autoRetryTimeout, 0, 1800000, 0);
  if (Object.hasOwn(s, 'autoRetryTailEnabled')) state.settings.autoRetryTailEnabled = s.autoRetryTailEnabled === true;
  if (Object.hasOwn(s, 'autoRetryTailPattern')) state.settings.autoRetryTailPattern = text(s.autoRetryTailPattern, 5000);
  if (Object.hasOwn(s, 'autoRetryMainChat')) state.settings.autoRetryMainChat = s.autoRetryMainChat === true;
  // Optional on legacy states: adding defaults would invalidate old sync snapshots.
  if (Object.hasOwn(s, 'phoneAppearance')) state.settings.phoneAppearance = normalizePhoneAppearance(s.phoneAppearance);
  for (const key of ['endpoint', 'model', 'character', 'persona', 'preset', 'proseTheme', 'phoneTheme']) state.settings[key] = text(s[key], 2000) || DEFAULT_SETTINGS[key];
  state.settings.theme = s.theme === 'night' ? 'night' : 'day';
  state.settings.apiMode = s.apiMode === 'independent' ? 'independent' : 'main';
  state.settings.books = strings(s.books);
  state.settings.bookCharacter = text(s.bookCharacter, 2000);
  state.settings.characterBooks = Object.fromEntries(Object.entries(s.characterBooks || {}).slice(0, 1000).map(([key, value]) => [key, { selected:strings(value?.selected), linked:strings(value?.linked) }]));
  for (const field of ['regexPresets', 'regexCharacters']) state.settings[field] = Object.fromEntries(Object.entries(s[field] || {}).slice(0, 1000).map(([name, config]) => [name, {
    selected: strings(config.selected, 200),
    edits: Object.fromEntries(Object.entries(config.edits || {}).slice(0, 200).map(([key, rule]) => [key, normalizeRegexRules([{ ...rule, id: key }])[0]])),
  }]));
  state.settings.stickers = normalizeStickers(s.stickers);
  if (![1,2].includes(s.stickerCatalogVersion)) {
    const existing = new Set(state.settings.stickers.map(row => row.name.trim()));
    state.settings.stickers.push(...clone(DEFAULT_STICKERS.filter(row => !existing.has(row.name))));
  }
  state.settings.stickerCatalogVersion = s.stickerCatalogVersion === 2 ? 2 : 1;
  if (s.stickerDraft && typeof s.stickerDraft === 'object') {
    const item = normalizeStickers([s.stickerDraft.item])[0];
    const index = Number.isInteger(s.stickerDraft.index) && s.stickerDraft.index >= 0 && s.stickerDraft.index < state.settings.stickers.length ? s.stickerDraft.index : null;
    state.settings.stickerDraft = { index, item };
  }
  if (Object.hasOwn(s, 'stickerBatchDraft')) {
    const batch = s.stickerBatchDraft;
    const items = batch && Array.isArray(batch.items) ? normalizeStickers(batch.items).slice(0, 9) : [];
    state.settings.stickerBatchDraft = items.length ? { items, selected: Math.max(0, Math.min(items.length - 1, Math.floor(Number(batch.selected) || 0))) } : null;
  }
  state.settings.personaMode = s.personaMode === 'custom' ? 'custom' : 'current';
  state.settings.customPersonaName = text(s.customPersonaName, 120);
  state.settings.customPersonaDescription = text(s.customPersonaDescription);
  for (const key of ['presetOverrides', 'bookOverrides']) {
    state.settings[key] = Object.fromEntries(Object.entries(s[key] || {}).slice(0, 1000).map(([name, entries]) => [name,
      Object.fromEntries(Object.entries(entries || {}).slice(0, 5000).map(([entry, value]) => [entry,
        { ...(typeof value?.enabled === 'boolean' ? { enabled: value.enabled } : {}), ...(typeof value?.content === 'string' ? { content: text(value.content) } : {}) }]))]));
  }
  state.settings.readContext = s.readContext === true;
  for (const [key, min, max] of [['contextCount', 1, 100000], ['words', 100, 100000], ['targetMessages', 1, 10000], ['maxTokens', 128, 1000000]]) {
    const rawVal = key === 'maxTokens' && Number(s[key]) === 60000 ? 32768 : s[key];
    state.settings[key] = clamp(rawVal ?? DEFAULT_SETTINGS[key], min, max, DEFAULT_SETTINGS[key]);
  }
  state.settings.stream = s.stream !== false;
  state.settings.launcherEnabled = s.launcherEnabled !== false;
  state.settings.models = strings(s.models, 10000);
  state.settings.modelsEndpoint = text(s.modelsEndpoint, 2000);
  if (Number.isFinite(s.launcher?.x) && Number.isFinite(s.launcher?.y)) state.settings.launcher = { x: s.launcher.x, y: s.launcher.y };
  state.draft = { prompt: text(raw.draft?.prompt), mode: normalizeMode(raw.draft?.mode) };
  state.editorDraft = raw.editorDraft && typeof raw.editorDraft === 'object' ? { storyId: text(raw.editorDraft.storyId, 100), chapterId: text(raw.editorDraft.chapterId, 100), title: text(raw.editorDraft.title, 120), ...(Object.hasOwn(raw.editorDraft, 'subtitle') ? { subtitle: text(raw.editorDraft.subtitle, 80) } : {}), content: text(raw.editorDraft.content), complete: raw.editorDraft.complete !== false } : null;
  const categoryIds = new Set();
  state.categories = list(raw.categories ?? [], 1000, '分类').map(c => {
    const key = safeId(c.id); assert(!categoryIds.has(key), '分类标识重复。'); categoryIds.add(key);
    return { id: key, name: text(c.name, 120).trim() || '未命名分类' };
  });
  const storyIds = new Set();
  const scriptIds = new Set();
  state.scripts = list(raw.scripts ?? [], 10000, '剧本').map(s => {
    const key = safeId(s.id); assert(!scriptIds.has(key), '剧本标识重复。'); scriptIds.add(key);
    return { id: key, title: text(s.title, 120), content: text(s.content), tags: strings(s.tags, 100),
      mode: ['prose', 'phone', 'html'].includes(s.mode) ? s.mode : 'any',
      createdAt: Number(s.createdAt) || 1, updatedAt: Number(s.updatedAt) || 1, syncConflict: s.syncConflict === true };
  });
  const scriptDraftIds = new Set();
  state.scriptDrafts = list(raw.scriptDrafts ?? [], 10000, '剧本草稿').map(d => {
    const key = safeId(d.id); assert(!scriptDraftIds.has(key), '剧本草稿标识重复。'); scriptDraftIds.add(key);
    return { id: key, scriptId: text(d.scriptId, 100), title: text(d.title, 120), content: text(d.content), tagsText: text(d.tagsText, 10000),
      mode: ['prose', 'phone', 'html'].includes(d.mode) ? d.mode : 'any' };
  });
  state.themes = list(raw.themes ?? [], 100, '主题').map(theme => validateTheme(theme));
  state.stories = list(raw.stories ?? [], 10000, '番外').map(s => {
    const key = safeId(s.id); assert(!storyIds.has(key), '番外标识重复。'); storyIds.add(key);
    const chapters = list(s.chapters, 2000, '章节').map(c => {
      const hasSwipes = Array.isArray(c.swipes) && c.swipes.length > 0;
      const normSwipes = hasSwipes ? list(c.swipes, 50, '章节版本').map(snapshotChapterSwipe) : null;
      return {
        id: safeId(c.id), content: text(c.content), sourceContent: text(c.sourceContent), readingRegex: normalizeRegexRules(c.readingRegex), stickerSnapshot: normalizeStickers(c.stickerSnapshot), instruction: text(c.instruction),
        ...(Object.hasOwn(c, 'subtitle') && text(c.subtitle, 80).trim() ? { subtitle: text(c.subtitle, 80).trim() } : {}),
        ...(normSwipes ? { swipes: normSwipes, swipeIndex: Math.max(0, Math.min(normSwipes.length - 1, Math.floor(Number(c.swipeIndex) || 0))) } : {}),
        complete: c.complete !== false,
        ...(Object.hasOwn(c, 'phoneAppearance') ? { phoneAppearance: normalizePhoneAppearance(c.phoneAppearance) } : {}),
        mode: normalizeMode(c.mode || s.mode), themeId: text(c.themeId || s.themeId, 100), wordCount: Number(c.wordCount) || 0, targetWords: Number(c.targetWords) || 0,
        readingTheme: normalizeMode(c.mode || s.mode) === 'html' ? null : captureReadingTheme(c.readingTheme || (raw.themeCatalogVersion === 1 ? resolveTheme : resolveLegacyTheme)(state, normalizeMode(c.mode || s.mode), c.themeId || s.themeId), normalizeMode(c.mode || s.mode)),
        messageCount: Number(c.messageCount) || 0, targetMessages: Number(c.targetMessages) || 0, createdAt: Number(c.createdAt) || Date.now(),
      };
    });
    assert(new Set(chapters.map(c => c.id)).size === chapters.length, '章节标识重复。');
    assert(s.mode === 'html' ? chapters.every(c => c.mode === 'html') : chapters.every(c => c.mode !== 'html'), 'HTML 作品不支持与正文或小手机混合章节。');
    return { id: key, title: text(s.title, 120) || '未命名番外', prompt: text(s.prompt), mode: normalizeMode(s.mode),
      themeId: text(s.themeId, 100), snapshot: s.snapshot && typeof s.snapshot === 'object' ? clone(s.snapshot) : null,
      chapters, categoryIds: strings(s.categoryIds).filter(c => categoryIds.has(c)), tags: strings(s.tags, 100), saved: s.saved === true, syncConflict: s.syncConflict === true,
      continuationDraft: text(s.continuationDraft), continuationMode: s.mode === 'html' ? 'html' : (s.continuationMode || chapters.at(-1)?.mode || s.mode) === 'phone' ? 'phone' : 'prose',
      summaries: list(s.summaries ?? [], 200, '剧情总结').filter(x => Number.isInteger(x.through) && x.through > 0 && x.through <= chapters.length && x.through % 10 === 0).map(x => ({ through: x.through, content: text(x.content, 2000) })),
      createdAt: Number(s.createdAt) || Date.now(), updatedAt: Number(s.updatedAt) || Date.now() };
  });
  state.errors = list(raw.errors ?? [], 50, '报错记录').map(e => ({ time: Number(e.time) || Date.now(), stage: text(e.stage, 80), code: text(e.code, 80), message: text(e.message, 1500) }));
  if (raw.themeCatalogVersion !== 1) {
    // Freeze old chapters above before removing superseded development themes.
    state.themes = state.themes.filter(t => !THEME_ALIASES[t.id] && !RETIRED_THEME_IDS.includes(t.id));
    for (const [key, mode] of [['proseTheme', 'prose'], ['phoneTheme', 'phone']]) {
      const candidate = THEME_ALIASES[state.settings[key]] || state.settings[key];
      state.settings[key] = [...BUILTIN_THEMES, ...state.themes].some(t => t.id === candidate && t.mode === mode) ? candidate : DEFAULT_SETTINGS[key];
    }
    state.errors = state.errors.filter(e => !e.stage.startsWith('预览模拟'));
  }
  state.stories.forEach(recoverStoryTitle);
  return state;
}
export function backup(state) {
  // Whitelisted settings never contain credentials. Credentials live separately in scoped browser storage.
  const clean = normalizeState(state);
  return JSON.stringify({ ...clean, exportedAt: new Date().toISOString(), app: 'shunxi' }, null, 2);
}
