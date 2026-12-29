import { readStickerFiles, localStickerUrl } from './sticker-files.js?v=1.4.21';
import { phoneAppearance, avatarUrl, avatarFile, checkAvatarImage } from './phone-appearance.js?v=1.4.21';
import { libraryBackup, restoreLibraryBackup } from './library-backup.js?v=1.4.21';
import { limitDraftStories } from './draft-retention.js?v=1.4.21';
import { readerFullscreen, readingIcon } from './reader-fullscreen.js?v=1.4.21';
import { loadDefaultAvatars, getCachedDefaultAvatars } from './avatar-loader.js?v=1.4.21';
import { installLauncherStyle } from './launcher.js?v=1.4.21';
import { completionSound } from './completion-sound.js?v=1.4.21';
import { filterScripts, newScriptDraft, saveScriptDraft, scriptModeLabel, scriptToPrompt, parseTags, parseScriptImport, prepareScriptImport, formatScriptExport } from './scripts.js?v=1.4.21';
import { migrateStickerCatalogue } from './default-stickers.js?v=1.4.21';
import { htmlFilterRules } from './html-filters.js?v=1.4.21';
import { probeConnection } from './connection-test.js?v=1.4.21';
import { LibrarySync, sharedState, applyShared, equalSync } from './library-sync.js?v=1.4.21';
import { AutoSync } from './auto-sync.js?v=1.4.21';
import { readerToken } from './regex-card.js?v=1.4.21';
import { syncCharacterBooks } from './character-sources.js?v=1.4.21';
import { ReaderAssets } from './reader-assets.js?v=1.4.21';
import { defaultRegexSelection, selectedRegexRules, extractThinkingBlocks, parseThinkTagList } from './preset-regex.js?v=1.4.21';
import { generateTitle } from './story-title.js?v=1.4.21';
import { parsePhoneReport, serializePhone, safeStickerUrl, editablePhoneText, savePhoneEdit, phoneSourceBlock, captureStickerSnapshot } from './phone-format.js?v=1.4.21';
import { PROSE_PREVIEW_TITLE, PROSE_PREVIEW_CONTENT } from './theme-preview.js?v=1.4.21';
import { VERSION, modeLabel, clone, id, newStory, appendChapter, snapshotChapterSwipe, invalidateSummaries, removeCategory } from './model.js?v=1.4.21';
import { LibraryStore } from './storage.js?v=1.4.21';
import { BUILTIN_THEMES, validateTheme, resolveTheme, captureReadingTheme, resolveChapterTheme, removeImportedTheme } from './themes.js?v=1.4.21';
import { renderReader, buildTypographyCss, loadPhoneCss } from './reader.js?v=1.4.21';
import { proseDiagnosticText, originalProse } from './prose-diagnostics.js?v=1.4.21';
import { cleanHtml, htmlIssue, htmlDocument, HTML_SANDBOX } from './html-work.js?v=1.4.21';
import { PHONE_EXAMPLES } from './phone-examples.js?v=1.4.21';
import { phoneIcon } from './phone-assets.js?v=1.4.21';
import { generateChapter, ensureSummaries, contentLength } from './generation.js?v=1.4.21';
import { buildMessages, normalizeMemoryInjectConfig } from './prompt.js?v=1.4.21';
import { forceStopAutoRetry, getAutoRetryRuntimeState } from './auto-retry.js?v=1.4.21';
import { errorRecord } from './errors.js?v=1.4.21';
import { categoryFiles, makeZip, download } from './archive.js?v=1.4.21';
import { canExportText, storyHtmlFile, storyTextFile } from './story-export.js?v=1.4.21';
import { normalizeMemorySource } from './baibai-memory.js?v=1.4.21';
import { el, button, label, sourceRow } from './ui-dom.js?v=1.4.21';
import { openPromptViewerModal } from './prompt-viewer-ui.js?v=1.4.21';
import { openMemoryInspectorModal } from './memory-inspector-ui.js?v=1.4.21';
import { openAutoRetryConsoleModal, openAutoRetrySettingsUiModal } from './auto-retry-ui.js?v=1.4.21';
import { buildLibraryPage } from './library-page.js?v=1.4.21';

function chevron(kind = 'down') {
  const node = el('span', { class: 'chevron', 'aria-hidden': true });
  node.innerHTML = phoneIcon(kind); return node;
}
function choiceRow(input, text, trailing = null) {
  const activate = () => { input.focus({ preventScroll: true }); input.click(); };
  // Explicit forwarding works throughout a shadow root, including padded label space.
  // Cancel the label's default forwarding so a checkbox only toggles once.
  const choice = el('label', { class: 'source-option-choice', onPointerdown: e => {
    if (e.target !== input) e.preventDefault();
  }, onClick: e => {
    if (e.target === input) return;
    e.preventDefault(); activate();
  } }, input, el('span', {}, text));
  const row = el('div', { class: 'source-option', onClick: e => { if (e.target === row) activate(); } }, choice, trailing);
  return row;
}
function mobius() {
  const wrapper = el('span', { class: 'mark', 'aria-hidden': 'true' });
  // Authored vector icon; a single twisted ribbon, no external font/icon dependency.
  const ribbon = 'M13 5C3 5-2 16 3 25c5 9 15 7 25-2l9-8c5-4 10-3 12 1 2 4 0 8-4 8-3 0-6-2-9-5l-6 6c6 6 12 8 18 5 9-4 10-17 3-23-8-6-17-2-26 6l-9 8c-4 4-8 4-10 0-2-4 0-8 4-8 3 0 6 2 9 5l6-6C21 7 17 5 13 5Z';
  const track = 'M28 18C20 11 17 8 12 9C1 9 1 27 12 27C19 27 24 21 28 18C34 12 39 7 45 9C55 12 52 27 44 27C38 27 32 22 28 18Z';
  const clipId = `shunxi-ring-${id()}`;
  wrapper.innerHTML = `<svg viewBox="0 0 56 36" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="${clipId}"><path d="${ribbon}"/></clipPath></defs><path fill="currentColor" d="${ribbon}"/><g clip-path="url(#${clipId})"><path class="mobius-trail" pathLength="100" d="${track}"/><path class="mobius-spark" pathLength="100" d="${track}"/></g></svg>`;
  return wrapper;
}
function windowIcon(kind) {
  const node = el('span', { class: 'window-icon', 'aria-hidden': 'true' });
  const paths = kind === 'night'
    ? '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>'
    : kind === 'minimize'
      ? '<path d="M5 12h14"/>'
      : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>';
  node.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${paths}</svg>`;
  return node;
}
export async function mount(host, { preview = false, stylesheet = null } = {}) {
  const previous = document.getElementById('shunxi-extension-root');
  if (previous) {
    if (previous.dataset.version === VERSION) return;
    try { previous.remove(); } catch {}
  }
  let store = null, state = null, ready = false, loading = null, startupError = null;
  let catalog = { characters: [], personas: [], books: [], presets: [] };
  let tab = 'generate', storyId = null, chapterIndex = 0, continuationOpen = false, streamPreviewCollapsed = false, lastCompletedStoryId = null;
  let category = 'all', tag = '', query = '', libraryMode = 'all', libraryCharacter = '', librarySort = 'updated_desc', libraryVisibleLimit = 30, skinPreview = 'prose', task = null, editing = false, editText = '';
  let scriptTag = '', scriptQuery = '';
  const filterExpanded = { 分类: false, 标签: false }, filterLayouts = new Map();
  const filterObserver = new ResizeObserver(entries => {
    for (const entry of entries) filterLayouts.get(entry.target)?.(entry.contentRect.width);
  });
  let sync = null, autoSync = null;
  let saveTimer, checkpointTimer = null, noticeTimer, imageCommit = null, unread = false, disposed = false, busyAction = false;
  const tocSnippetCache = new WeakMap();
  let backgroundSave = null, saveAgain = false;
  let generationError = null, nativePanel = null, wandEntry = null, refreshRegexOptions = () => {}, catalogRequest = 0;
  const finishedSound = completionSound();
  const readingWarnings = new Set(), readerTokens = new WeakMap();
  const promptSourceListeners = new Set();
  const notifyPromptSourceChanged = () => {
    for (const cb of promptSourceListeners) {
      try { cb(); } catch {}
    }
  };
  const onReaderMessage = event => {
    const data = event.data;
    if (!data || data.type !== 'shunxi-reader-error' || typeof data.error !== 'string') return;
    const frame = [...shadow.querySelectorAll('iframe.prose-frame')].find(frame => frame.contentWindow === event.source);
    if (!frame || !readerTokens.get(frame) || readerTokens.get(frame) !== data.token) return;
    const warning = data.error.slice(0, 1000);
    if (!readingWarnings.has(warning)) { readingWarnings.add(warning); report(new Error(warning), '正文正则'); }
  };
  const readerAssets = new ReaderAssets(), panes = new Map();
  const root = el('div', { id: 'shunxi-extension-root', 'data-theme': 'day', 'data-version': VERSION });
  const shadow = root.attachShadow({ mode: 'open' });
  // This small shell must work even when the main stylesheet or library cannot load.
  const startupStyle = el('style', {}, ':host{font:14px/1.7 system-ui;color:#282724}.shell{box-sizing:border-box;position:fixed;inset:0;width:min(960px,96vw);height:min(820px,94dvh);margin:auto;padding:calc(18px + env(safe-area-inset-top,0px)) 20px calc(18px + env(safe-area-inset-bottom,0px));border:0;background:#faf9f6;color:#282724;overflow:auto}.shell::backdrop{background:#0005}.topbar,.window-actions{display:flex;align-items:center;justify-content:space-between;gap:12px}.brand{display:flex;align-items:center;gap:8px}.mark,.window-icon{display:inline-block;width:24px}.workspace{padding-top:24px}.startup-message{white-space:pre-wrap;overflow-wrap:anywhere}.startup-page button{padding:8px 20px}button{cursor:pointer}.tabs:empty{display:none}');
  shadow.append(startupStyle);
  window.addEventListener('message', onReaderMessage);
  const launcher = button('', () => open(), { id: 'shunxi-floating-launcher', class: 'launcher shunxi-floating-ball', slot: 'launcher', 'data-theme': 'day', 'aria-label': '打开瞬息番外小剧场', title: '瞬息 · 拖动可移动，点击打开' });
  launcher.append(mobius(), el('span', { class: 'unread', hidden: true }));
  const dialog = el('dialog', { class: 'shell', 'aria-label': '瞬息番外小剧场' });
  const content = el('div', { class: 'workspace' });
  const fullscreen = readerFullscreen(dialog, content);
  const status = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const protection = el('p', { class:'status library-protection', role:'status', hidden:true });
  const nav = el('nav', { class: 'tabs', 'aria-label': '页面' });
  const themeButton = button(windowIcon('day'), toggleTheme, { disabled: true, class: 'icon-button', 'aria-label': '切换日夜模式' });
  const header = el('header', { class: 'topbar' }, el('div', { class: 'brand' }, mobius(), el('span', {}, '瞬息')), nav,
    el('div', { class: 'window-actions' }, themeButton, button(windowIcon('minimize'), () => dialog.close(), { class: 'icon-button', 'aria-label': '收起瞬息，生成继续' })));
  dialog.append(header);
  dialog.append(status, protection, content);
  // A slotted light-DOM button is discoverable by document selectors/hit testing.
  // Collectors may move this one node; they never move the actual dialog or its styles.
  const removeLauncherStyle = installLauncherStyle(document);
  shadow.append(el('slot', { name: 'launcher' }), dialog); root.append(launcher); document.body.append(root);
  const openDropdowns = new Set();
  function setDropdownOpen(menu, open) {
    if (!open && menu.sourceSaving) return;
    menu.dataset.open = String(open);
    menu.querySelector('.dropdown-trigger').setAttribute('aria-expanded', String(open));
    menu.querySelector('.dropdown-panel').hidden = !open;
    if (open) openDropdowns.add(menu); else { openDropdowns.delete(menu); menu.onSourceClose?.(); }
  }
  // Close on an actual outside interaction, never during a label's focus transfer.
  // Hiding a native details/label while its click is being forwarded can hang Chromium.
  const closeOutsideDropdowns = e => {
    for (const menu of [...openDropdowns]) if (!e.composedPath().includes(menu)) setDropdownOpen(menu, false);
  };
  shadow.addEventListener('pointerdown', closeOutsideDropdowns);
  const syncActivity = () => autoSync?.activity();
  for (const type of ['pointerdown', 'keydown', 'input']) shadow.addEventListener(type, syncActivity);
  shadow.addEventListener('focusin', e => {
    // A real outside control can close menus; transient label/body blur cannot.
    if (e.composedPath()[0]?.matches?.('input,button,textarea,select,a[href],[tabindex]')) closeOutsideDropdowns(e);
  });
  function dropdown(title, initial, className = '') {
    const caption = el('span', { class: 'source-selection' }, initial);
    const panel = el('div', { class: 'dropdown-panel source-menu', hidden: true, role: 'group', 'aria-label': `${title}选项` });
    let menu;
    const trigger = button('', () => {
      const next = menu.dataset.open !== 'true';
      for (const other of [...openDropdowns]) if (other !== menu) setDropdownOpen(other, false);
      setDropdownOpen(menu, next);
    }, { class: 'dropdown-trigger', 'aria-label': title, 'aria-expanded': false });
    trigger.append(caption, chevron());
    menu = el('div', { class: `source-dropdown ${className}`, 'data-open': 'false', onKeydown: e => {
      if (e.key === 'Escape' && menu.dataset.open === 'true') { e.preventDefault(); e.stopPropagation(); setDropdownOpen(menu, false); trigger.focus(); }
      if (e.key === 'Tab') setTimeout(() => { if (!menu.contains(shadow.activeElement)) setDropdownOpen(menu, false); }, 0);
    } }, trigger, panel);
    return { menu, caption, panel };
  }
  function singleChoice(title, options, value, onChange) {
    const choice = dropdown(title, options.find(o => o.value === value)?.label || value);
    const groupName = id();
    choice.panel.setAttribute('role', 'radiogroup');
    choice.panel.append(...options.map(option => {
      const input = el('input', { type: 'radio', name: groupName, value: option.value, checked: option.value === value, 'aria-label': `${title}：${option.label}`, onChange: () => {
        choice.caption.textContent = option.label; choice.caption.title = option.label;
        onChange(option.value);
      } });
      return choiceRow(input, option.label);
    }));
    return choice.menu;
  }
  const dropdownField = (title, menu) => el('div', { class: 'field' }, el('span', { class: 'field-label' }, title), menu);
  // Inputs are journalled on change; the existing autosave continues while closed.
  // Merely collapsing must not enqueue another full-library integrity commit.
  dialog.addEventListener('close', () => { autoSync?.pause(); if (!launcher.hidden) launcher.focus({ preventScroll: true }); });
  dialog.addEventListener('cancel', () => { if (task) notify('已收起，番外仍在生成。'); });
  const current = () => state.stories.find(s => s.id === storyId);
  function notify(message, error = false) {
    if (disposed) return;
    if (error) {
      report(new Error(message));
      if (!task) {
        clearTimeout(noticeTimer);
        status.textContent = message;
        status.dataset.error = 'true';
        noticeTimer = setTimeout(() => { if (!task) { status.textContent = ''; status.dataset.error = 'false'; } }, 8000);
      }
      return;
    }
    clearTimeout(noticeTimer); status.textContent = message; status.dataset.error = 'false';
    noticeTimer = setTimeout(() => { if (!task) status.textContent = ''; }, 8000);
  }
  function report(error, stage = task?.stage || '操作') {
    if (!ready) { startupError = error; renderStartup(); return; }
    const entry = errorRecord(error, stage, host.getKey());
    state.errors.unshift(entry); state.errors = state.errors.slice(0, 50);
    if (task || tab === 'generate') {
      generationError = entry;
      const feedback = shadow.querySelector('.generation-feedback');
      if (feedback && !task) {
        feedback.replaceChildren(el('div', { class: 'generation-error', role: 'alert' }, el('strong', {}, `${generationError.stage} · ${generationError.code}`), el('p', {}, generationError.message), button('查看报错记录', () => changeTab('settings'), { class: 'text-button' })));
      }
    }
    clearTimeout(noticeTimer); status.textContent = ''; status.dataset.error = 'false';
    if(store.health.writable)Promise.resolve(imageCommit).catch(() => {}).then(() => store.save(state)).catch(() => {});
    const list = shadow.querySelector('.error-list'); if (list) list.replaceChildren(...errorRows());
  }
  function writeCheckpointNow() {
    clearTimeout(checkpointTimer);
    checkpointTimer = null;
    if (!ready || disposed || imageCommit || !store?.health.writable) return;
    try { store.checkpoint(state); } catch (error) { report(error, '保存'); }
  }
  async function persist(overrides = null) {
    if (!ready) return;
    if(!store.health.writable)throw new Error('资料正在保护性只读，未保存或同步。');
    while (imageCommit) await imageCommit;
    clearTimeout(saveTimer); saveTimer = null; clearTimeout(checkpointTimer); checkpointTimer = null; saveAgain = false; store.checkpoint(state);
    const retained = limitDraftStories(overrides ? { ...state, ...overrides } : state);
    const keep = new Set(retained.stories.map(story => story.id));
    const removed = new Set(state.stories.filter(story => !keep.has(story.id)).map(story => story.id));
    const saving = store.save(retained);
    if (overrides) {
      imageCommit = saving.then(() => { Object.assign(state, overrides); });
      try { await imageCommit; } finally { imageCommit = null; }
    } else await saving;
    // Pruning becomes visible only once the replacement is committed.
    if (retained !== state) {
      state.stories = state.stories.filter(story => !removed.has(story.id));
    }
    notifyPromptSourceChanged();
  }
  function scheduleSave() {
    if (!ready || disposed || !store.health.writable) return;
    autoSync?.changed();
    if (!checkpointTimer) {
      checkpointTimer = setTimeout(writeCheckpointNow, 180);
    }
    clearTimeout(saveTimer); saveTimer = setTimeout(() => saveWhenIdle().catch(report), 2000);
  }
  async function saveWhenIdle() {
    if (backgroundSave) { saveAgain = true; return; }
    backgroundSave = (async () => {
      do { saveAgain = false; await persist(); }
      while (saveAgain && !disposed && store.health.writable);
    })();
    try { await backgroundSave; } finally { backgroundSave = null; }
  }
  function setLauncherEnabled(value) { if (!ready) { nativePanel?.sync(!launcher.hidden, true); return; } state.settings.launcherEnabled = value; launcher.hidden = !value; nativePanel?.sync(value); scheduleSave(); }
  async function action(fn) { if (busyAction||store?.health.writable===false) return; busyAction = true; try { await fn(); } catch (e) { report(e); } finally { busyAction = false; } }
  function open() { unread = false; launcher.querySelector('.unread').hidden = true; launcher.classList.remove('complete'); if (!dialog.open) dialog.showModal(); autoSync?.wake(); if (ready) refreshCatalog(false); }
  function toggleTheme() { if (!ready) return; state.settings.theme = state.settings.theme === 'night' ? 'day' : 'night'; root.dataset.theme = launcher.dataset.theme = state.settings.theme; themeButton.replaceChildren(windowIcon(state.settings.theme)); scheduleSave(); }
  function changeTab(value) { if (editing) { notify('请先保存或取消章节编辑。'); return; } tab = value; render(true); content.scrollTop = 0; }
  function renderNav() { nav.replaceChildren(...[['generate', '番外'], ['scripts', '剧本'], ['library', '故事'], ['themes', '美化'], ['settings', '设置']].map(([value, title]) => button(title, () => changeTab(value), { 'aria-current': value === tab ? 'page' : null, class: value === tab ? 'active' : '' }))); }
  function render(switching = false) {
    if (!ready) { renderStartup(); return; }
    fullscreen.exit(false);
    filterObserver.disconnect(); filterLayouts.clear();
    for (const menu of [...openDropdowns]) setDropdownOpen(menu, false);
    renderNav();
    const story = current();
    const activeCh = story?.chapters?.[chapterIndex];
    const signature = tab === 'generate' ? JSON.stringify([storyId, story?.updatedAt, story?.title, story?.chapters.length, chapterIndex, activeCh?.swipeIndex || 0, activeCh?.swipes?.length || 0, activeCh?.subtitle || '', editing, Boolean(task), task?.story?.id || '', streamPreviewCollapsed, lastCompletedStoryId || '', generationError, state.draft.mode, state.settings.autoTopUp === true, state.settings.autoSummary === true, state.settings.autoRetryEnabled !== false, state.settings.thinkTags || '', state.settings.readerFontSize || 14, state.settings.readerLineHeight || 1.8]) : tab === 'themes' ? JSON.stringify([state.settings.proseTheme, state.settings.phoneTheme, state.themes, state.settings.phoneAppearance, catalog.currentCharacter]) : '';
    let entry = panes.get(tab);
    if (!switching || !entry || entry.signature !== signature || !['generate','themes'].includes(tab)) {
      const page = tab === 'generate' ? generationPage() : tab === 'scripts' ? scriptsPage() : tab === 'library' ? libraryPage() : tab === 'themes' ? themesPage() : settingsPage();
      if (entry) entry.page.replaceWith(page); else content.append(page);
      entry = { page, signature }; panes.set(tab, entry);
    } else if (tab === 'generate') {
      const mode = state.draft.mode;
      entry.page.querySelector('.composer .properties')?.replaceWith(summary(mode, state.settings.words, state.settings[mode === 'phone' ? 'phoneTheme' : 'proseTheme']));
    }
    for (const [name, item] of panes) item.page.hidden = name !== tab;
    applyReadOnly();
  }
  function applyReadOnly(){
    const locked=ready&&store.health.writable===false;
    protection.hidden=!locked;
    if(locked&&!protection.children.length)protection.append(el('span',{},'资料完整性检查未通过，当前仅供阅读；保存、同步和完整备份已暂停。'),button('复制诊断',async()=>{
      const value=JSON.stringify({appVersion:VERSION,...store.diagnostic()},null,2);
      try{await navigator.clipboard.writeText(value);notify('诊断信息已复制。');}catch{popup('手动复制诊断信息',el('textarea',{rows:10,value,readonly:true}));}
    },{class:'text-button'}));
    if(!locked)protection.replaceChildren();
    if(!locked)return;
    for(const control of shadow.querySelectorAll('input,textarea,select,button')){
      if(control.matches('.tabs button,.story-title,.chapter-buttons button,.reading-toggle,.library-protection button,textarea[readonly]')||['收起瞬息，生成继续','关闭'].includes(control.getAttribute('aria-label'))||['关闭','取消','复制'].includes(control.textContent.trim()))continue;
      control.disabled=true;
    }
  }
  async function captureLegacyHtmlFilters(story) {
    if (story.snapshot?.htmlFiltersCaptured) return;
    // Old HTML did not save regex snapshots. An explicit edit/save captures only
    // its original named preset, never a different currently selected preset.
    const name = story.snapshot?.presetName;
    if (!name) return;
    const detail = await host.presetRegexDetail(name);
    const rules = htmlFilterRules(selectedRegexRules(detail, state.settings));
    for (const chapter of story.chapters) chapter.readingRegex = clone(rules);
    story.snapshot.htmlFiltersCaptured = true;
  }
  function makeReader(story, index = null, previewThemeId = null) {
    const mode = story.chapters[index]?.mode || story.mode;
    if (mode === 'html') {
      const chapter = story.chapters[index ?? 0], issue = htmlIssue(chapter?.content);
      if ((!chapter?.complete && cleanHtml(chapter?.content) === chapter?.content?.trim()) || issue) return el('div', { class: 'html-diagnostic' }, el('p', {}, issue || 'HTML 代码尚未标记完成，请编辑后保存。'), el('pre', { class: 'stream-output' }, chapter?.content || ''));
      return el('iframe', { class: 'reader-frame html-frame', title: `${story.title} HTML 作品`, sandbox: HTML_SANDBOX, referrerpolicy: 'no-referrer', allow: 'fullscreen', srcdoc: htmlDocument(chapter.content, chapter.readingRegex, story.snapshot, warnings => { for(const warning of warnings) if(!readingWarnings.has(warning)) { readingWarnings.add(warning); report(new Error(warning), 'HTML 过滤'); } }) });
    }
    const themeForChapter = ch => previewThemeId ? resolveTheme(state, ch.mode || story.mode, previewThemeId) : resolveChapterTheme(state, story, ch);
    const issues = [];
    const html = renderReader(story, themeForChapter(story.chapters[index ?? 0] || {}), index, themeForChapter, warnings => {
      for (const warning of warnings) if (!readingWarnings.has(warning)) { readingWarnings.add(warning); report(new Error(warning), '正文正则'); }
    }, {
      emptyNotice: false,
      onEmpty: (issue, number) => issues.push({ ...issue, chapter: number }),
      fontSize: state.settings.readerFontSize || 14,
      lineHeight: state.settings.readerLineHeight || null,
      thinkTags: state.settings.thinkTags || '',
    });
    const token = readerToken(html);
    const frame = el('iframe', { class: mode === 'phone' ? 'reader-frame phone-frame' : 'reader-frame prose-frame', title: story.title + '阅读区', sandbox: token ? 'allow-scripts allow-same-origin' : '', referrerpolicy: 'no-referrer' });
    if (token) readerTokens.set(frame, token);
    // This outer document contains only sanitized markup and our nonce-protected
    // bridge. Keeping its origin avoids Chromium nested opaque-frame blanking.
    // Every rule script remains in a separate allow-scripts-only opaque card.
    if (host.prepareReaderHtml) {
      frame.srcdoc = host.prepareReaderHtml(html);
    } else {
      frame.srcdoc = html;
      readerAssets.prepare(html, { cachedOnly: true }).then(doc => {
        if (!disposed && doc && doc !== html) frame.srcdoc = doc;
      }).catch(() => {});
    }
    const hasPhoneChapter = index === null
      ? story.chapters.some(ch => (ch.mode || story.mode) === 'phone')
      : mode === 'phone';
    const targetChapter = index === null ? null : story.chapters[index];
    const needsDefaultUser = hasPhoneChapter && (index === null
      ? story.chapters.some(ch => (ch.mode || story.mode) === 'phone' && !phoneAppearance(ch.phoneAppearance).userAvatar)
      : !phoneAppearance(targetChapter?.phoneAppearance).userAvatar);
    const needsDefaultChar = hasPhoneChapter && (index === null
      ? story.chapters.some(ch => (ch.mode || story.mode) === 'phone' && !phoneAppearance(ch.phoneAppearance).charAvatar)
      : !phoneAppearance(targetChapter?.phoneAppearance).charAvatar);
    if ((needsDefaultUser || needsDefaultChar) && !getCachedDefaultAvatars()) {
      loadPhoneCss().then(phoneCss => {
        if (disposed || !frame.isConnected) return;
        try {
          const nextHtml = renderReader(story, themeForChapter(story.chapters[index ?? 0] || {}), index, themeForChapter, null, {
            emptyNotice: false,
            fontSize: state.settings.readerFontSize || 14,
            lineHeight: state.settings.readerLineHeight || null,
            thinkTags: state.settings.thinkTags || '',
            phoneCss,
          });
          const nextToken = readerToken(nextHtml);
          if (nextToken) readerTokens.set(frame, nextToken);
          else readerTokens.delete(frame);
          if (host.prepareReaderHtml) {
            frame.srcdoc = host.prepareReaderHtml(nextHtml);
          } else {
            frame.srcdoc = nextHtml;
            readerAssets.prepare(nextHtml, { cachedOnly: true }).then(doc => {
              if (!disposed && frame.isConnected && doc && doc !== nextHtml) frame.srcdoc = doc;
            }).catch(() => {});
          }
        } catch {}
      }).catch(() => {});
    }
    if (issues.length) {
      let raw = false;
      const rawText = issues.map(issue => originalProse(story.chapters[issue.chapter - 1])).join('\n\n');
      const rawView = el('pre', { class: 'raw-prose-view', hidden: true, tabindex: 0, role: 'region', 'aria-label': '原文阅读' }, rawText);
      const message = el('p', { role: 'status' }, issues[0].message);
      const toggle = button('直接阅读原文', () => {
        raw = !raw;
        rawView.hidden = !raw; frame.hidden = raw;
        message.textContent = raw ? '正在临时阅读原文，可能包含思考或标签；作品和规则未修改。' : issues[0].message;
        toggle.textContent = raw ? '返回原显示' : '直接阅读原文';
      }, { class: 'text-button' });
      const diagnostic = button('复制诊断信息', async () => {
        const value = proseDiagnosticText(issues, VERSION);
        try { await navigator.clipboard.writeText(value); notify('诊断信息已复制，不含故事正文和 API 密钥。'); }
        catch { popup('手动复制诊断信息', el('textarea', { rows: 12, value, readonly: true })); }
      }, { class: 'text-button' });
      return el('div', { class: 'reader-recovery' }, el('div', { class: 'prose-recovery' }, message, el('div', { class: 'actions' }, toggle, diagnostic)), frame, rawView);
    }
    return frame;
  }
  function summary(mode, words, themeId) {
    const s = state.settings;
    if (mode === 'html') return el('div', { class: 'properties html-properties' }, `最大回复 ${s.maxTokens} token`, el('span', {}, s.apiMode === 'main' ? '跟随主 API' : `独立 API${s.model ? ` · ${s.model}` : ''}`), el('span', {}, '作品自带样式'));
    return el('div', { class: 'properties' }, mode === 'phone' ? `目标 ${s.targetMessages} 条消息` : `目标 ${words} 字`, el('span', {}, s.apiMode === 'main' ? '跟随主 API' : `独立 API${s.model ? ` · ${s.model}` : ''}`), el('span', {}, `${mode === 'phone' ? '小手机' : '正文'} · ${resolveTheme(state, mode, themeId).name}`));
  }
  function chapterCount(story, chapter) {
    const mode = chapter.mode || story.mode;
    if (mode === 'html') return !htmlIssue(chapter.content) && (chapter.complete || cleanHtml(chapter.content)!==chapter.content.trim()) ? 'HTML · 代码已保存' : 'HTML · 代码未完整';
    const cachedCount = mode === 'phone' ? chapter.messageCount : chapter.wordCount;
    let actual = '—';
    if (chapter.complete && Number.isFinite(cachedCount) && cachedCount > 0 && !state.settings.thinkTags) {
      actual = cachedCount;
    } else {
      try { actual = contentLength(chapter.content, mode, { character: story.snapshot?.character?.name, persona: story.snapshot?.persona?.name }, state.settings.thinkTags || ''); } catch { /* Keep malformed partial JSON editable. */ }
    }
    const target = mode === 'phone' ? chapter.targetMessages : chapter.targetWords;
    const unit = mode === 'phone' ? '条' : '字';
    const countText = Number.isFinite(Number(target)) && Number(target) > 0 ? `${actual}/${target}${unit}` : `${actual}${unit}`;
    return chapter.subtitle ? `${countText} · ${chapter.subtitle}` : countText;
  }
  function chapterTocTitle(story, chapter, idx) {
    if (chapter.subtitle?.trim()) return `第 ${idx + 1} 节 · ${chapter.subtitle.trim()}`;
    const rawContent = chapter.content || '';
    const thinkTags = state.settings.thinkTags || '';
    const cached = tocSnippetCache.get(chapter);
    if (cached && cached.contentLen === rawContent.length && cached.thinkTags === thinkTags) {
      return cached.snippet ? `第 ${idx + 1} 节 · ${cached.snippet}` : `第 ${idx + 1} 节`;
    }
    const mode = chapter.mode || story.mode;
    let snippet = '';
    if (mode === 'phone') {
      try {
        const msgs = parsePhoneReport(rawContent.slice(0, 1600), { character: story.snapshot?.character?.name, persona: story.snapshot?.persona?.name }).messages;
        const firstText = msgs.find(m => m.text?.trim())?.text?.trim() || '手机消息';
        snippet = `${firstText.slice(0, 12)}${firstText.length > 12 ? '…' : ''}`;
      } catch {
        snippet = '小手机';
      }
    } else {
      const stripped = extractThinkingBlocks(rawContent, thinkTags).stripped
        .slice(0, 800)
        .replace(/<shunxi-title>[\s\S]*?(?:<\/shunxi-title>|$)/gi, '')
        .replace(/<[^>]*>/g, '')
        .trim();
      const firstLine = (stripped.split(/\r?\n/).find(l => l.trim()) || '').trim();
      if (firstLine) snippet = `${firstLine.slice(0, 12)}${firstLine.length > 12 ? '…' : ''}`;
    }
    tocSnippetCache.set(chapter, { contentLen: rawContent.length, thinkTags, snippet });
    return snippet ? `第 ${idx + 1} 节 · ${snippet}` : `第 ${idx + 1} 节`;
  }
  function editChapterSubtitle(story, idx) {
    const ch = story?.chapters?.[idx];
    if (!ch || task || editing) return;
    ask(`第 ${idx + 1} 节小标题（留空则自动显示首句预览）`, ch.subtitle || '', async val => {
      if (val) ch.subtitle = val.slice(0, 80);
      else delete ch.subtitle;
      story.updatedAt = Date.now();
      await persist();
      notify(ch.subtitle ? `已设置小标题：${ch.subtitle}` : '已恢复首句自动预览。');
    });
  }
  function switchChapterSwipe(story, idx, nextSwipeIdx) {
    if (task || editing) return;
    const ch = story?.chapters?.[idx];
    if (!ch || !Array.isArray(ch.swipes) || ch.swipes.length <= 1) return;
    const curIdx = Math.max(0, Math.min(ch.swipes.length - 1, Number(ch.swipeIndex) || 0));
    const targetIdx = (nextSwipeIdx + ch.swipes.length) % ch.swipes.length;
    if (targetIdx === curIdx) return;
    ch.swipes[curIdx] = snapshotChapterSwipe(ch);
    const chosen = ch.swipes[targetIdx];
    ch.content = chosen.content;
    ch.sourceContent = chosen.sourceContent || '';
    ch.wordCount = Number(chosen.wordCount) || 0;
    ch.messageCount = Number(chosen.messageCount) || 0;
    ch.complete = chosen.complete !== false;
    if (Array.isArray(chosen.stickerSnapshot)) ch.stickerSnapshot = clone(chosen.stickerSnapshot);
    ch.swipeIndex = targetIdx;
    invalidateSummaries(story, idx);
    story.updatedAt = Date.now();
    scheduleSave();
    render();
  }
  function deleteCurrentSwipe(story, idx) {
    if (task || editing) return;
    const ch = story?.chapters?.[idx];
    if (!ch || !Array.isArray(ch.swipes) || ch.swipes.length <= 1) return;
    const curIdx = Math.max(0, Math.min(ch.swipes.length - 1, Number(ch.swipeIndex) || 0));
    confirm('删除此版本', `确认删除第 ${idx + 1} 节的第 ${curIdx + 1}/${ch.swipes.length} 个生成版本吗？其余 ${ch.swipes.length - 1} 个版本会保留。`, async () => {
      ch.swipes.splice(curIdx, 1);
      const nextIdx = Math.min(curIdx, ch.swipes.length - 1);
      const chosen = ch.swipes[nextIdx];
      ch.content = chosen.content;
      ch.sourceContent = chosen.sourceContent || '';
      ch.wordCount = Number(chosen.wordCount) || 0;
      ch.messageCount = Number(chosen.messageCount) || 0;
      ch.complete = chosen.complete !== false;
      if (Array.isArray(chosen.stickerSnapshot)) ch.stickerSnapshot = clone(chosen.stickerSnapshot);
      if (ch.swipes.length <= 1) {
        delete ch.swipes;
        delete ch.swipeIndex;
      } else {
        ch.swipeIndex = nextIdx;
      }
      invalidateSummaries(story, idx);
      story.updatedAt = Date.now();
      await persist();
      notify('已删除该版本。');
    });
  }
  function forkStoryFromChapter(story, idx) {
    if (task || editing || !story?.chapters?.length) return;
    const defaultTitle = `${story.title} · 第${idx + 1}节支线`.slice(0, 120);
    const input = el('input', { value: defaultTitle, maxlength: 120 });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    let pop;
    pop = popup(`从第 ${idx + 1} 节分叉新支线`, el('div', {},
      el('p', { class: 'muted' }, `将复制本篇第 1～${idx + 1} 节的完整内容、人物快照与阅读样式，创建为一篇独立的新支线番外并立即跳转，原故事保持不变。`),
      label('新支线标题', input),
      error
    ), [
      button('取消', () => pop.close()),
      button('创建并跳转支线', () => action(async () => {
        const titleVal = input.value.trim() || defaultTitle;
        const forked = clone(story);
        forked.id = id();
        forked.title = titleVal.slice(0, 120);
        forked.chapters = forked.chapters.slice(0, idx + 1).map(ch => ({ ...ch, id: id() }));
        forked.summaries = (forked.summaries || []).filter(s => s.through <= idx + 1);
        forked.continuationMode = forked.chapters.at(-1)?.mode || forked.mode;
        forked.createdAt = Date.now();
        forked.updatedAt = Date.now();
        delete forked.syncConflict;
        state.stories.unshift(forked);
        storyId = forked.id;
        chapterIndex = forked.chapters.length - 1;
        continuationOpen = true;
        await persist();
        pop.close();
        render();
        notify(`已从第 ${idx + 1} 节创建新支线「${forked.title}」，可直接向下续写。`);
      }), { class: 'primary' }),
    ]);
    input.focus();
  }
  function editThinkTagsModal() {
    const curVal = state.settings.thinkTags || 'thinking, think, cot, chain_of_thought, thought';
    const input = el('input', { value: curVal, maxlength: 500, placeholder: '例如：<thinking>, <think>, <cot>, <构思>' });
    const presetTags = ['<thinking>', '<think>', '<cot>', '<Chain_of_Thought>', '<thought>', '<antthinking>', '<构思>', '<内心独白>'];
    const chips = el('div', { class: 'think-tag-chips' }, presetTags.map(tag => button(tag, () => {
      const bare = tag.replace(/[<>]/g, '');
      const list = parseThinkTagList(input.value);
      if (!list.map(x => x.toLowerCase()).includes(bare.toLowerCase())) {
        input.value = (input.value.trim() ? input.value.trim() + ', ' : '') + tag;
      }
    })));
    let pop;
    pop = popup('思维链标签设置', el('div', {},
      el('p', { class: 'muted' }, '配置模型思考过程所使用的标签名（支持直接填 <thinking>、<think> 或不带尖括号的标签名，多个用逗号分隔）。匹配到的思考块会在正文中自动隐藏，并收纳进阅读区顶部的「💭 展开本节思考过程」折叠栏。'),
      el('div', {}, el('small', { class: 'muted' }, '点击快捷添加常用标签：'), chips),
      label('当前识别的思维链标签', input, '内置默认始终兼容 think / thinking / cot / chain_of_thought / thought')
    ), [
      button('恢复默认', () => { input.value = 'thinking, think, cot, chain_of_thought, thought'; }),
      button('取消', () => pop.close()),
      button('保存', () => action(async () => {
        state.settings.thinkTags = input.value.trim();
        await persist();
        pop.close();
        render();
        notify('思维链标签设置已更新。');
      }), { class: 'primary' }),
    ]);
    input.focus();
  }
  function openAutoRetryConsole() {
    openAutoRetryConsoleModal({ getState: () => state, host, popup, notify, stop, openSettings: openAutoRetrySettingsModal });
  }
  function openAutoRetrySettingsModal() {
    openAutoRetrySettingsUiModal({ getState: () => state, host, popup, action, persist, render, notify, openConsole: openAutoRetryConsole });
  }
  function generationPage() {
    const story = current(), page = el('section', { class: 'page generation-page' });
    const hasChapters = Boolean(story?.chapters.length), mode = state.draft.mode;
    if (preview && host.proseCases) page.append(el('details', { class: 'prose-recovery', open: true },
      el('summary', {}, '仅预览 · 空白正文模拟'), el('div', { class: 'actions' }, host.proseCases.map(item => button(item.label, () => {
        if (task || editing) return notify('请先结束生成或保存编辑。');
        const sample = item.create();
        state.stories = [sample, ...state.stories.filter(s => s.id !== sample.id)];
        storyId = sample.id; chapterIndex = 0; generationError = null; continuationOpen = false;
        scheduleSave(); render();
      }, { class: 'text-button' })))));
    const drafts = state.stories.filter(item => !item.saved && item.chapters.length && item.id !== story?.id);
    const resume = item => { if (editing) return notify('请先保存或取消章节编辑。'); if (lastCompletedStoryId === item.id) lastCompletedStoryId = null; storyId=item.id;chapterIndex=Math.max(0,item.chapters.length-1);continuationOpen=false;render(); };
    const justFinishedStory = lastCompletedStoryId && lastCompletedStoryId !== story?.id ? state.stories.find(s => s.id === lastCompletedStoryId) : null;
    page.append(el('div', { class: 'page-heading' }, el('h1', {}, '番外'), el('div', { class: 'heading-actions' },
      justFinishedStory ? button(`查看刚生成 · ${justFinishedStory.title.slice(0, 12)}`, () => resume(justFinishedStory), { class: 'text-button', disabled: editing }) : null,
      drafts.length ? button('返回草稿', () => {
        if(drafts.length===1)return resume(drafts[0]);
        let pop;pop=popup('返回草稿',el('div',{class:'choice-list'},drafts.map(item=>button(item.title,()=>{pop.close();resume(item);}))));
      }, {class:'text-button',disabled:editing}) : null,
      button('保存剧本', saveComposerScript, { class: 'text-button', disabled: editing }),
      button('提示词查看器', () => openPromptViewer(), { class: 'text-button' })
    )));
    const promptInput = el('textarea', { rows: 3, value: state.draft.prompt, 'aria-label': '番外设定', placeholder: '想看看另一个世界的你们？写下这篇番外的设定与要求（支持 Ctrl+Enter 快捷生成）。', disabled: Boolean(task) || editing, onInput: e => { state.draft.prompt = e.target.value; scheduleSave(); notifyPromptSourceChanged(); }, onKeydown: e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !task && !editing) { e.preventDefault(); void run(false); } } });
    const modes = el('fieldset', { class: 'mode-choice', disabled: Boolean(task) || editing }, el('legend', {}, '生成模式'), ['prose', 'phone', 'html'].map(value => el('label', {}, el('input', { type: 'radio', name: 'story-mode', value, checked: mode === value, onChange: () => { state.draft.mode = value; scheduleSave(); render(); } }), modeLabel(value))));
    const themeId = state.settings[mode === 'phone' ? 'phoneTheme' : 'proseTheme'];
    const autoTopUpToggle = mode !== 'html' ? el('label', { class: 'stream-setting', title: '开启后，字数或消息条数未达目标时将自动多轮补写；关闭后单轮生成即直接完成' }, el('input', { type: 'checkbox', checked: state.settings.autoTopUp === true, disabled: Boolean(task) || editing, onChange: e => { state.settings.autoTopUp = e.target.checked; scheduleSave(); render(); } }), el('span', {}, '不足自动补写')) : null;
    const autoSummaryToggle = mode !== 'html' ? el('label', { class: 'stream-setting', title: '开启后，每满 10 节在续写时自动调用 AI 总结前文剧情；关闭后直接携带前文续写，不额外请求总结' }, el('input', { type: 'checkbox', checked: state.settings.autoSummary === true, disabled: Boolean(task) || editing, onChange: e => { state.settings.autoSummary = e.target.checked; scheduleSave(); render(); } }), el('span', {}, '自动剧情总结')) : null;
    const autoRetryToggle = el('label', { class: 'stream-setting', title: '开启后，遇到 API 报错、断流、空回复或回复过短时将自动重roll重试' }, el('input', { type: 'checkbox', checked: state.settings.autoRetryEnabled !== false, disabled: Boolean(task) || editing, onChange: e => { state.settings.autoRetryEnabled = e.target.checked; host.syncSettings?.(state.settings); scheduleSave(); render(); } }), el('span', {}, '失败自动重roll'));
    page.append(el('div', { class: 'composer' }, promptInput, el('div', { class: 'composer-options' }, modes, summary(mode, state.settings.words, themeId), autoTopUpToggle, autoSummaryToggle, autoRetryToggle, button(task ? '生成中…' : '生成番外', () => run(false), { class: 'primary', disabled: Boolean(task) || editing }))));
    page.append(el('div', { class: 'generation-feedback', 'aria-live': 'polite' }, generationError ? el('div', { class: 'generation-error', role: 'alert' }, el('strong', {}, `${generationError.stage} · ${generationError.code}`), el('p', {}, generationError.message), button('查看报错记录', () => changeTab('settings'), { class: 'text-button' })) : null));
    if (task) {
      const readingOtherStory = Boolean(story && task.story && story.id !== task.story.id);
      const hideStream = readingOtherStory ? streamPreviewCollapsed !== false : streamPreviewCollapsed === true;
      page.append(
        el('div', { class: 'task-bar', role: 'status' },
          el('span', {}, readingOtherStory ? `后台生成中（${task.story?.title || '新番外'}）· 可安心阅读当前故事` : '生成中 · 可切换至「故事」页阅读收藏番外'),
          el('div', { class: 'actions', style: 'margin:0' },
            readingOtherStory && task.story?.chapters?.length ? button('切回生成中番外', () => { storyId = task.story.id; chapterIndex = Math.max(0, task.story.chapters.length - 1); render(); }, { class: 'text-button' }) : null,
            button(hideStream ? '展开生成流' : '收起生成流', () => { streamPreviewCollapsed = !hideStream; render(); }, { class: 'text-button' }),
            button('停止', stop, { class: 'outline' })
          )
        ),
        hideStream ? null : el('pre', { class: 'stream-output', 'data-stream': true }, task.stream ? (task.visiblePartial || task.streamStatusText || (task.stage === '读取资料' ? '正在读取角色、世界书与预设资料…' : '已发送请求，正在等待上游响应…')) : (task.streamStatusText || '正在等待完整回复…'))
      );
    }
    if (hasChapters) {
      chapterIndex = Math.min(chapterIndex, story.chapters.length - 1);
      const activeCh = story.chapters[chapterIndex];
      let readingSurface;
      const expand = button('', () => fullscreen.enter(readingSurface, expand, activeCh.mode || story.mode), { class: 'reading-toggle reader-expand', 'aria-label': '全屏阅读', 'aria-expanded': 'false', title: '全屏阅读', disabled: editing, hidden: editing });
      expand.innerHTML = readingIcon();
      const tocSelect = story.chapters.length > 1 ? el('select', {
        class: 'chapter-toc-select',
        'aria-label': '章节目录跳转',
        title: '章节目录跳转',
        disabled: editing,
        onChange: e => {
          if (editing) return notify('请先保存编辑。');
          chapterIndex = Number(e.target.value) || 0;
          render();
        },
      }, story.chapters.map((ch, i) => el('option', { value: String(i), selected: i === chapterIndex }, chapterTocTitle(story, ch, i)))) : null;
      page.append(el('div', { class: 'chapter-bar' },
        el('div', { class: 'toc-controls' },
          el('span', { class: 'chapter-count muted', 'aria-live': 'polite' }, chapterCount(story, activeCh)),
          !editing ? button(activeCh.subtitle ? '改小标题' : '＋小标题', () => editChapterSubtitle(story, chapterIndex), { class: 'text-button', disabled: Boolean(task), title: '为本节添加或修改目录小标题' }) : null
        ),
        el('div', { class: 'chapter-tools' },
          tocSelect,
          story.chapters.length <= 1 && story.mode === 'html' ? null : el('div', { class: 'chapter-buttons', 'aria-label': '章节' }, story.chapters.map((ch, i) => button(String(i + 1), () => { if (editing) return notify('请先保存编辑。'); chapterIndex = i; render(); }, { 'aria-pressed': chapterIndex === i, class: chapterIndex === i ? 'selected' : '', title: chapterTocTitle(story, ch, i) }))),
          expand
        )
      ));
      if (editing) {
        const phoneChapter = (activeCh.mode || story.mode) === 'phone';
        const titleInput = el('input', { value: state.editorDraft?.title ?? story.title, maxlength: 120, onInput: e => { state.editorDraft.title = e.target.value; scheduleSave(); } });
        const subtitleInput = el('input', { value: state.editorDraft?.subtitle ?? (activeCh.subtitle || ''), maxlength: 80, placeholder: '选填，如：雨夜便利店（用于章节目录展示）', onInput: e => { state.editorDraft.subtitle = e.target.value; scheduleSave(); } });
        const editor = el('textarea', { rows: 14, value: editText, onInput: e => { editText = e.target.value; state.editorDraft.content = editText; scheduleSave(); } });
        const complete = el('input', { type: 'checkbox', checked: state.editorDraft?.complete ?? activeCh.complete, onChange: e => { state.editorDraft.complete = e.target.checked; scheduleSave(); } });
        const cancelEdit = button('取消', () => { editing = false; state.editorDraft = null; scheduleSave(); render(); });
        const saveEdit = button('保存编辑', () => action(async () => {
          for (const control of [titleInput, subtitleInput, editor, complete, saveEdit, cancelEdit]) control.disabled = true;
          saveEdit.textContent = '保存中…';
          try {
          if (!editText.trim()) throw new Error('章节内容不能为空。');
          if (story.mode === 'html') { await captureLegacyHtmlFilters(story); if (complete.checked && htmlIssue(editText)) throw new Error(htmlIssue(editText)); activeCh.sourceContent=editText; }
          const phoneEdit = phoneChapter ? savePhoneEdit(activeCh, editText, state.settings.stickers, { character: story.snapshot?.character?.name, persona: story.snapshot?.persona?.name }) : null;
          if (!phoneChapter && story.mode !== 'html') activeCh.sourceContent = '';
          const size = complete.checked ? phoneEdit ? phoneEdit.messages.length : contentLength(editText, activeCh.mode || story.mode, { character: story.snapshot?.character?.name, persona: story.snapshot?.persona?.name }, state.settings.thinkTags || '') : 0;
          if (!phoneChapter) story.title = titleInput.value.trim() || story.title;
          const cleanSub = subtitleInput.value.trim().slice(0, 80);
          if (cleanSub) activeCh.subtitle = cleanSub; else delete activeCh.subtitle;
          activeCh.content = story.mode==='html' ? cleanHtml(editText)||editText : editText;
          activeCh.complete = complete.checked;
          activeCh[(activeCh.mode || story.mode) === 'phone' ? 'messageCount' : 'wordCount'] = size;
          if (Array.isArray(activeCh.swipes) && activeCh.swipes.length) {
            const sIdx = Math.max(0, Math.min(activeCh.swipes.length - 1, Number(activeCh.swipeIndex) || 0));
            activeCh.swipes[sIdx] = snapshotChapterSwipe(activeCh);
          }
          invalidateSummaries(story, chapterIndex);
          story.updatedAt = Date.now(); await persist({ editorDraft: null }); editing = false; render(); notify(story.mode === 'html' ? 'HTML 编辑已保存。' : '编辑已保存，后续续写会使用修改后的内容。');
          } finally {
            for (const control of [titleInput, subtitleInput, editor, complete, saveEdit, cancelEdit]) control.disabled = false;
            saveEdit.textContent = '保存编辑'; if (!store.health.writable) applyReadOnly();
          }
        }), { class: 'primary' });
        page.append(phoneChapter ? null : label('标题', titleInput), story.mode === 'html' ? null : label(`第 ${chapterIndex + 1} 节小标题（选填）`, subtitleInput), label(story.mode === 'html' ? 'HTML 源代码' : (activeCh.mode || story.mode) === 'phone' ? '小手机消息' : '章节内容', editor, phoneChapter ? '每行一条，如 [char|23:48|你好]；特殊消息保留类型与对应字段。' : ''), el('label', { class: 'check-row' }, complete, story.mode === 'html' ? '页面代码完整' : '这一节已完成'), el('div', { class: 'actions' }, saveEdit, cancelEdit));
      } else {
        if (story.mode !== 'html') {
          const swipeCount = Array.isArray(activeCh.swipes) && activeCh.swipes.length ? activeCh.swipes.length : 1;
          const curSwipe = swipeCount > 1 ? Math.max(0, Math.min(swipeCount - 1, Number(activeCh.swipeIndex) || 0)) : 0;
          const swipeBar = el('div', { class: 'swipe-controls', role: 'group', 'aria-label': '章节版本切换' },
            button('‹', () => switchChapterSwipe(story, chapterIndex, curSwipe - 1), { disabled: Boolean(task) || swipeCount <= 1, title: '上一个生成版本' }),
            el('span', { class: 'swipe-badge', title: '当前章节保留的生成版本（重roll本节会自动保留旧版本）' }, `版本 ${curSwipe + 1} / ${swipeCount}`),
            button('›', () => switchChapterSwipe(story, chapterIndex, curSwipe + 1), { disabled: Boolean(task) || swipeCount <= 1, title: '下一个生成版本' }),
            swipeCount > 1 ? button('删除此版', () => deleteCurrentSwipe(story, chapterIndex), { disabled: Boolean(task), class: 'text-button', title: '删除当前正在查看的版本' }) : null
          );
          let curFontSize = state.settings.readerFontSize || 14;
          let curLineHeight = state.settings.readerLineHeight || 1.8;
          const fontDownBtn = button('A-', () => adjustFont(-1), { disabled: curFontSize <= 12, title: '缩小阅读字号' });
          const fontBadge = el('span', { class: 'typography-badge', title: '当前阅读字号' }, `${curFontSize}px`);
          const fontUpBtn = button('A+', () => adjustFont(1), { disabled: curFontSize >= 26, title: '放大阅读字号' });
          const lhDownBtn = button('行距-', () => adjustLineHeight(-0.1), { disabled: curLineHeight <= 1.3, title: '减小行距' });
          const lhBadge = el('span', { class: 'typography-badge', title: '当前阅读行距' }, `${curLineHeight.toFixed(1)}`);
          const lhUpBtn = button('行距+', () => adjustLineHeight(0.1), { disabled: curLineHeight >= 2.6, title: '增大行距' });
          const applyLiveTypography = () => {
            fontBadge.textContent = `${curFontSize}px`;
            fontDownBtn.disabled = curFontSize <= 12;
            fontUpBtn.disabled = curFontSize >= 26;
            lhBadge.textContent = `${curLineHeight.toFixed(1)}`;
            lhDownBtn.disabled = curLineHeight <= 1.3;
            lhUpBtn.disabled = curLineHeight >= 2.6;
            const frame = readingSurface?.querySelector('iframe.reader-frame');
            const doc = frame?.contentDocument;
            const styleEl = doc?.getElementById('shunxi-typo-override');
            if (styleEl) {
              styleEl.textContent = buildTypographyCss(curFontSize, curLineHeight);
              const paneEntry = panes.get('generate');
              if (paneEntry) {
                paneEntry.signature = JSON.stringify([storyId, story?.updatedAt, story?.title, story?.chapters.length, chapterIndex, activeCh?.swipeIndex || 0, activeCh?.swipes?.length || 0, activeCh?.subtitle || '', editing, Boolean(task), task?.story?.id || '', streamPreviewCollapsed, lastCompletedStoryId || '', generationError, state.draft.mode, state.settings.autoTopUp === true, state.settings.autoSummary === true, state.settings.autoRetryEnabled !== false, state.settings.thinkTags || '', curFontSize, curLineHeight]);
              }
            } else {
              render();
            }
          };
          const adjustFont = delta => {
            const next = Math.max(12, Math.min(26, curFontSize + delta));
            if (next === curFontSize) return;
            curFontSize = next;
            state.settings.readerFontSize = next;
            scheduleSave();
            applyLiveTypography();
          };
          const adjustLineHeight = delta => {
            const next = Math.round(Math.max(1.3, Math.min(2.6, curLineHeight + delta)) * 10) / 10;
            if (next === curLineHeight) return;
            curLineHeight = next;
            state.settings.readerLineHeight = next;
            scheduleSave();
            applyLiveTypography();
          };
          const typoBar = el('div', { class: 'typography-controls', role: 'group', 'aria-label': '阅读字号与行距调节' },
            fontDownBtn, fontBadge, fontUpBtn, lhDownBtn, lhBadge, lhUpBtn,
            button('思维链标签', editThinkTagsModal, { title: '自定义思维链标签（默认 <thinking> / <think>）' })
          );
          page.append(el('div', { class: 'reader-subbar' }, swipeBar, typoBar));

          const thinkTagsSetting = state.settings.thinkTags || '';
          let extractedThink = activeCh.sourceContent ? extractThinkingBlocks(activeCh.sourceContent, thinkTagsSetting) : { thoughts: [], stripped: '' };
          if (!extractedThink.thoughts.length && activeCh.content && activeCh.content !== activeCh.sourceContent) {
            extractedThink = extractThinkingBlocks(activeCh.content, thinkTagsSetting);
          }
          if (extractedThink.thoughts.length) {
            const thinkText = extractedThink.thoughts.join('\n\n────────────────\n\n');
            page.append(el('details', { class: 'thinking-drawer' },
              el('summary', {}, el('span', {}, `展开本节思考过程（共 ${thinkText.length.toLocaleString()} 字符）`)),
              el('div', { class: 'thinking-body' },
                el('pre', { class: 'thinking-pre' }, thinkText),
                el('div', { class: 'thinking-actions' },
                  button('思维链标签设置', editThinkTagsModal, { class: 'text-button' }),
                  button('复制思考过程', async () => {
                    try { await navigator.clipboard.writeText(thinkText); notify('思考过程已复制。'); }
                    catch { popup('手动复制思考过程', el('textarea', { rows: 12, value: thinkText, readonly: true })); }
                  }, { class: 'text-button' })
                )
              )
            ));
          }
        }
        if (story.mode === 'html') {
          const swipeCount = Array.isArray(activeCh.swipes) && activeCh.swipes.length ? activeCh.swipes.length : 1;
          const curSwipe = swipeCount > 1 ? Math.max(0, Math.min(swipeCount - 1, Number(activeCh.swipeIndex) || 0)) : 0;
          if (swipeCount > 1) {
            const swipeBar = el('div', { class: 'swipe-controls', role: 'group', 'aria-label': '章节版本切换' },
              button('‹', () => switchChapterSwipe(story, chapterIndex, curSwipe - 1), { disabled: Boolean(task) || swipeCount <= 1, title: '上一个生成版本' }),
              el('span', { class: 'swipe-badge', title: '当前章节保留的生成版本（重roll本节会自动保留旧版本）' }, `版本 ${curSwipe + 1} / ${swipeCount}`),
              button('›', () => switchChapterSwipe(story, chapterIndex, curSwipe + 1), { disabled: Boolean(task) || swipeCount <= 1, title: '下一个生成版本' }),
              button('删除此版', () => deleteCurrentSwipe(story, chapterIndex), { disabled: Boolean(task), class: 'text-button', title: '删除当前正在查看的版本' })
            );
            page.append(el('div', { class: 'reader-subbar' }, swipeBar));
          }
        }
        const collapse = button('', () => fullscreen.exit(), { class: 'reading-toggle reader-collapse', 'aria-label': '退出全屏阅读', title: '退出全屏阅读' });
        collapse.innerHTML = readingIcon(true);
        readingSurface = el('div', { class: 'reading-surface' }, makeReader(story, chapterIndex), collapse);
        const canTopUpCurrent = story.mode !== 'html' && chapterIndex === story.chapters.length - 1 && Boolean(activeCh) && (activeCh.mode || story.mode) !== 'html';
        page.append(readingSurface, el('div', { class: 'actions reader-actions' },
          button('编辑', () => { editing = true; const chapter = story.chapters[chapterIndex]; editText = editablePhoneText(chapter); state.editorDraft = { storyId: story.id, chapterId: chapter.id, content: editText, title: story.title, ...(chapter.subtitle ? { subtitle: chapter.subtitle } : {}), complete: chapter.complete }; scheduleSave(); render(); }, { disabled: Boolean(task) }),
          canTopUpCurrent ? button('补写本节末尾', () => run(false, true), { disabled: Boolean(task), title: '不新建章节，直接在本节末尾继续顺延补写（固定使用 continue）' }) : null,
          chapterIndex === story.chapters.length - 1 ? button('重roll本节', () => rerollLastChapter(story), { disabled: Boolean(task), title: '重新生成本节并保留当前版本供左右切换对比' }) : null,
          button('分叉支线', () => forkStoryFromChapter(story, chapterIndex), { disabled: Boolean(task), title: `以第 1～${chapterIndex + 1} 节为起点另存为新支线番外` }),
          button('更新资料', () => refreshStorySnapshotModal(story), { disabled: Boolean(task), title: '从当前酒馆热更新角色卡、面具、预设、世界书或上下文' }),
          button('查看提示词', () => openPromptViewer('continue')), button('复制', () => copyStory(story)), button('保存', () => organize(story), { disabled: Boolean(task) }),
          button('删除', () => deleteStory(story), { disabled: Boolean(task) })));
      }
      if (!editing && story.mode === 'html') {
        let htmlCont;
        const toggle = button('续写下一节 HTML', () => {
          continuationOpen = !continuationOpen;
          toggle.setAttribute('aria-expanded', String(continuationOpen));
          htmlCont.hidden = !continuationOpen;
        }, { class: 'section-toggle', 'aria-expanded': continuationOpen });
        toggle.append(chevron()); page.append(toggle);
        const input = el('textarea', { rows: 3, value: story.continuationDraft || '', placeholder: '描述下一节 HTML 篇章的剧情走向、场景或新增交互（支持 Ctrl+Enter 快捷续写）。', disabled: Boolean(task), onInput: e => { story.continuationDraft = e.target.value; scheduleSave(); notifyPromptSourceChanged(); }, onKeydown: e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !task && !editing) { e.preventDefault(); void run(true); } } });
        const contGenTypeSelect = el('select', {
          'aria-label': '新一节生成类型',
          disabled: Boolean(task),
          style: 'width:auto;min-width:140px;padding:6px 8px;font-size:12px',
          onChange: e => { state.settings.continuationGenType = e.target.value; scheduleSave(); },
        },
          el('option', { value: 'normal', selected: (state.settings.continuationGenType || 'normal') !== 'continue' }, '新一节：新楼层 (normal)'),
          el('option', { value: 'continue', selected: state.settings.continuationGenType === 'continue' }, '新一节：续写 (continue)')
        );
        htmlCont = el('div', { class: 'continuation', hidden: !continuationOpen },
          el('p', { class: 'muted' }, `承接第 ${story.chapters.length} 节，真·续写生成第 ${story.chapters.length + 1} 节独立的 HTML 文档`),
          label('续写要求（选填）', input, '留空则紧接上一节 HTML 剧情自然创作下一节'),
          el('div', { class: 'submit-row' },
            contGenTypeSelect,
            el('div', { class: 'actions', style: 'margin-top:0' },
              button('预览提示词', () => openPromptViewer('continue'), { class: 'outline' }),
              button(task ? '生成中…' : '开始续写下一节 HTML', () => run(true), { class: 'primary', disabled: Boolean(task) })
            )
          )
        );
        page.append(htmlCont);
      } else if (!editing && story.mode !== 'html') {
        let continuation;
        const lastCh = story.chapters.at(-1);
        const lastIncomplete = lastCh && !lastCh.complete;
        const toggle = button('续写本篇', () => {
          continuationOpen = !continuationOpen;
          toggle.setAttribute('aria-expanded', String(continuationOpen)); continuation.hidden = !continuationOpen;
        }, { class: 'section-toggle', 'aria-expanded': continuationOpen });
        toggle.append(chevron()); page.append(toggle);
        {
          const input = el('textarea', { rows: 3, value: story.continuationDraft || '', placeholder: '想让接下来发生什么？也可以填写台词、动作或文风要求（支持 Ctrl+Enter 快捷续写）。', disabled: Boolean(task), onInput: e => { story.continuationDraft = e.target.value; scheduleSave(); notifyPromptSourceChanged(); }, onKeydown: e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !task && !editing) { e.preventDefault(); void run(true); } } });
          const incompleteBanner = lastIncomplete ? el('div', { class: 'shield-status-box', style: 'margin-bottom:12px' },
            el('div', {}, el('strong', {}, `提示：第 ${story.chapters.length} 节尚未标记完成`), '。直接点击下方「开始续写」将自动保留现有内容并生成下一节，也可选择补足上一节：'),
            el('div', { class: 'actions', style: 'margin-top:8px' },
              button(`继续补足第 ${story.chapters.length} 节`, () => { chapterIndex = story.chapters.length - 1; void run(false, true); }, { class: 'outline', disabled: Boolean(task) }),
              button(`标记第 ${story.chapters.length} 节为已完成`, () => action(async () => {
                const chMode = lastCh.mode || story.mode;
                lastCh.complete = true;
                const size = contentLength(lastCh.content, chMode, { character: story.snapshot?.character?.name, persona: story.snapshot?.persona?.name });
                lastCh[chMode === 'phone' ? 'messageCount' : 'wordCount'] = size;
                story.updatedAt = Date.now();
                await persist();
                render();
                notify(`第 ${story.chapters.length} 节已标记为完成。`);
              }), { class: 'text-button', disabled: Boolean(task) })
            )
          ) : null;
          const contAutoTopUp = el('label', { class: 'stream-setting', title: '开启后，字数或消息条数未达目标时将自动多轮补写；关闭后单轮生成即直接完成' }, el('input', { type: 'checkbox', checked: state.settings.autoTopUp === true, disabled: Boolean(task), onChange: e => { state.settings.autoTopUp = e.target.checked; scheduleSave(); render(); } }), el('span', {}, '不足自动补写'));
          const contAutoSummary = el('label', { class: 'stream-setting', title: '开启后，每满 10 节在续写时自动调用 AI 总结前文剧情；关闭后直接携带前文续写，不额外请求总结' }, el('input', { type: 'checkbox', checked: state.settings.autoSummary === true, disabled: Boolean(task), onChange: e => { state.settings.autoSummary = e.target.checked; scheduleSave(); render(); } }), el('span', {}, '自动剧情总结'));
          const contAutoRetry = el('label', { class: 'stream-setting', title: '开启后，遇到 API 报错、断流、空回复或回复过短时将自动重roll重试' }, el('input', { type: 'checkbox', checked: state.settings.autoRetryEnabled !== false, disabled: Boolean(task), onChange: e => { state.settings.autoRetryEnabled = e.target.checked; host.syncSettings?.(state.settings); scheduleSave(); render(); } }), el('span', {}, '失败自动重roll'));
          const contGenTypeSelect = el('select', {
            'aria-label': '新一节生成类型',
            disabled: Boolean(task),
            style: 'width:auto;min-width:140px;padding:6px 8px;font-size:12px',
            title: '仅影响「开始续写（新章节）」；字数不足自动补写与顺延尾节始终使用 continue',
            onChange: e => { state.settings.continuationGenType = e.target.value; scheduleSave(); },
          },
            el('option', { value: 'normal', selected: (state.settings.continuationGenType || 'normal') !== 'continue' }, '新一节：新楼层 (normal)'),
            el('option', { value: 'continue', selected: state.settings.continuationGenType === 'continue' }, '新一节：续写 (continue)')
          );
          continuation = el('div', { class: 'continuation', hidden: !continuationOpen }, el('p', { class: 'muted' }, `接续第 ${story.chapters.length} 节，生成第 ${story.chapters.length + 1} 节`),
            incompleteBanner,
            label('续写要求（选填）', input, '留空则根据上文自然续写'),
            el('div', { class: 'submit-row' }, el('fieldset', { class: 'mode-choice', disabled: Boolean(task) }, el('legend', {}, '续写模式'), ['prose','phone'].map(value => el('label', {}, el('input', { type: 'radio', name: 'continuation-mode', value, checked: (story.continuationMode || story.mode) === value, onChange: () => { story.continuationMode = value; scheduleSave(); } }), value === 'prose' ? '正文' : '小手机'))), contGenTypeSelect, contAutoTopUp, contAutoSummary, contAutoRetry, el('div', { class: 'actions', style: 'margin-top:0' }, button('预览提示词', () => openPromptViewer('continue'), { class: 'outline' }), button('补写本节末尾（不建新节）', () => { chapterIndex = story.chapters.length - 1; if (story.continuationDraft?.trim() && story.chapters.at(-1)) story.chapters.at(-1).instruction = story.continuationDraft.trim(); void run(false, true); }, { class: 'outline', disabled: Boolean(task), title: '不新建章节，直接接着当前最后一节末尾往下补写（固定 continue）' }), button(task ? '生成中…' : '开始续写（新章节）', () => run(true), { class: 'primary', disabled: Boolean(task) }))));
          page.append(continuation);
        }
      }
    } else if (!task && story) page.append(el('div', { class: 'empty-state' }, el('h2', {}, story.title || '番外'), el('p', {}, '这篇番外暂无章节。'), button('删除整篇', () => deleteStory(story))));
    else if (!task) page.append(el('div', { class: 'empty-state' }, el('h2', {}, '故事从这里开始'), el('p', {}, '写下另一种相遇。正文、小手机与 HTML，由你选择。')));
    return page;
  }
  async function run(continuing, toppingUp = false, targetStoryOverride = null) {
    if (!ready || disposed || !store.health.writable || task || editing) return;
    const settings = clone(state.settings), previousStory = targetStoryOverride || (continuing || toppingUp ? current() : null);
    const unfinished = toppingUp ? previousStory?.chapters.at(-1) : null;
    if (toppingUp && !unfinished) return;
    if (unfinished) { settings.stickers = [...new Map([...settings.stickers, ...(unfinished.stickerSnapshot || [])].map(item => [item.name, item])).values()]; settings.words = unfinished.targetWords || settings.words; settings.targetMessages = unfinished.targetMessages || settings.targetMessages; }
    const mode = unfinished ? unfinished.mode || previousStory.mode : continuing ? previousStory?.continuationMode || previousStory?.mode : state.draft.mode;
    const prompt = previousStory ? previousStory.prompt : state.draft.prompt;
    if (!prompt.trim()) return notify('请先填写番外内容。', true);
    if (continuing && (!previousStory?.chapters.length || (previousStory.mode === 'html' && mode !== 'html') || (previousStory.mode !== 'html' && mode === 'html'))) return;
    if (continuing && previousStory.chapters.at(-1).complete === false) {
      const lastCh = previousStory.chapters.at(-1);
      if (lastCh?.content?.trim()) {
        const chMode = lastCh.mode || previousStory.mode;
        lastCh.complete = true;
        let size = 0;
        try { size = contentLength(lastCh.content, chMode, { character: previousStory.snapshot?.character?.name, persona: previousStory.snapshot?.persona?.name }); } catch {}
        lastCh[chMode === 'phone' ? 'messageCount' : 'wordCount'] = size;
        previousStory.updatedAt = Date.now();
      } else {
        return notify('上一节内容为空，请先编辑补充或删除空章节后再续写。', true);
      }
    }
    const controller = new AbortController();
    finishedSound.prepare();
    let readingTheme = null;
    generationError = null;
    const appearance = mode === 'phone' ? phoneAppearance(unfinished ? unfinished.phoneAppearance : settings.phoneAppearance) : undefined;
    const initialViewStoryId = storyId;
    streamPreviewCollapsed = false;
    lastCompletedStoryId = null;
    const generation = { controller, partial: unfinished?.content || '', stream: settings.stream !== false, story: previousStory, instruction: unfinished?.instruction || (continuing ? previousStory.continuationDraft || '' : ''), conflict: false, appended: false, stage: '读取资料', streamStatusText: '正在读取角色、世界书与预设资料…' };
    task = generation; launcher.classList.remove('complete'); launcher.classList.add('busy'); render();
    host.onMainConflict = () => { generation.conflict = true; controller.abort(); };
    try {
      if (!previousStory && host.characterSources) {
        const detail = await host.characterSources(); syncCharacterBooks(state.settings, detail);
        settings.books = [...state.settings.books]; settings.bookCharacter = detail.key;
      }
      readingTheme = mode === 'html' ? null : captureReadingTheme(resolveTheme(state, mode, settings[mode === 'phone' ? 'phoneTheme' : 'proseTheme']), mode);
      if (readingTheme && !preview && !previousStory?.chapters?.length) readerAssets.prepare(renderReader(sampleStory(mode), readingTheme, 0)).catch(() => {});
      const snapshot = previousStory?.snapshot || await host.snapshot(settings);
      let promptRegex = [];
      try {
        promptRegex = selectedRegexRules(await host.presetRegexDetail(settings.preset), settings);
        if (snapshot.characterKey) promptRegex.push(...selectedRegexRules({ key: snapshot.characterKey, rules: snapshot.characterRegex || [] }, settings, 'regexCharacters'));
      } catch (error) {
        if (continuing && previousStory?.chapters?.at(-1)?.readingRegex?.length) {
          promptRegex = clone(previousStory.chapters.at(-1).readingRegex);
        } else {
          report(error, '读取预设正则');
          if (snapshot.characterKey) promptRegex.push(...selectedRegexRules({ key: snapshot.characterKey, rules: snapshot.characterRegex || [] }, settings, 'regexCharacters'));
        }
      }
      generation.readingRegex = unfinished?.readingRegex ? [...unfinished.readingRegex] : [];
      if ((mode === 'prose' || mode === 'html') && !unfinished) {
        generation.readingRegex = clone(promptRegex);
        if (mode === 'html') snapshot.htmlFiltersCaptured = true;
      }
      if (mode === 'html') { generation.readingRegex = htmlFilterRules(generation.readingRegex); }
      const needsTitle = mode !== 'phone' && (previousStory?.title === '未命名番外' || !(previousStory?.chapters || []).some(ch => (ch.mode || previousStory.mode) === 'prose')); 
      if (unfinished?.readingTheme) settings.phoneTheme = unfinished.readingTheme.id;
      if (controller.signal.aborted) throw new DOMException('已停止', 'AbortError');
      const onPhase = message => {
        generation.stage = message.includes('总结') ? '剧情总结' : message.includes('补') ? '自动补写' : '生成';
        generation.streamStatusText = message;
        status.textContent = message;
        if (!generation.visiblePartial) {
          const output = shadow.querySelector('[data-stream]');
          if (output) output.textContent = message;
        }
      };
      const referenceStory = unfinished ? { ...previousStory, chapters: previousStory.chapters.slice(0, -1) } : previousStory;
      const summary = referenceStory ? await ensureSummaries({ story: referenceStory, host, settings, signal: controller.signal, onPhase, onSave: persist }) : null;
      const createdNewStory = !generation.story;
      if (!generation.story) {
        generation.story = newStory({ title: mode === 'phone' ? '小手机 · ' + (snapshot.character?.name || '角色') + ' · ' + new Date().toLocaleString('zh-CN') : '未命名番外', prompt, mode, themeId: mode === 'html' ? '' : settings[mode === 'phone' ? 'phoneTheme' : 'proseTheme'], snapshot });
        state.stories.unshift(generation.story);
        if (storyId === initialViewStoryId) storyId = generation.story.id;
      }
      generation.stage = '生成';
      generation.streamStatusText = '资料准备完成，正在发送请求…';
      status.textContent = generation.streamStatusText;
      scheduleSave();
      if (createdNewStory && storyId === generation.story.id) render();
      else {
        const output = shadow.querySelector('[data-stream]');
        if (output && !generation.visiblePartial) output.textContent = generation.streamStatusText;
      }
      let streamFrameId = null;
      const flushStreamChunk = () => {
        streamFrameId = null;
        const content = generation.partial || '';
        let isThinkingOnly = false;
        if (generation.stream) {
          const output = shadow.querySelector('[data-stream]');
          if (output) {
            if (mode === 'prose') {
              const extracted = extractThinkingBlocks(content, state.settings.thinkTags || '');
              const bodyText = extracted.stripped
                .replace(/<shunxi-title>[\s\S]*?(?:<\/shunxi-title>|$)/gi, '')
                .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
                .trimStart();
              if (bodyText) {
                generation.visiblePartial = bodyText;
              } else if (content.trim()) {
                isThinkingOnly = true;
                const rawThink = (extracted.thoughts.join('\n\n') || content)
                  .replace(/^<(?:konatan_planning~?|thinking|think|cot|chain_of_thought|thought|antthinking|ta_plan|storyboard_blueprint)[^>]*>\s*/i, '')
                  .replace(/<\/(?:konatan_planning~?|thinking|think|cot|chain_of_thought|thought|antthinking|ta_plan|storyboard_blueprint)>\s*$/i, '')
                  .trim();
                generation.visiblePartial = `正在思考与构思分镜（已接收 ${content.length} 字符，思考完成后自动切入正文）：\n\n${rawThink}`;
              } else {
                generation.visiblePartial = '';
              }
            } else if (mode === 'phone') {
              generation.visiblePartial = serializePhone(parsePhoneReport(content, { character: snapshot.character?.name, persona: snapshot.persona?.name }).messages);
            } else {
              generation.visiblePartial = cleanHtml(content, generation.readingRegex, snapshot);
            }
            const nearBottom = output.scrollHeight - output.scrollTop - output.clientHeight < 64;
            output.textContent = generation.visiblePartial || generation.streamStatusText || '正在生成…';
            if (nearBottom) output.scrollTop = output.scrollHeight;
          }
        }
        status.textContent = mode === 'phone'
          ? `${generation.stage}中 · 正在接收手机消息 · 可以收起窗口`
          : isThinkingOnly
            ? `${generation.stage}中 · 正在输出思考过程（已收到 ${content.length} 字符） · 可以收起窗口`
            : `${generation.stage}中 · 已收到 ${content.length} 字符 · 可以收起窗口`;
      };
      const result = await generateChapter({ host, settings, snapshot, story: referenceStory, initialContent: unfinished?.content || '', prompt, mode, instruction: generation.instruction, summary, promptRegex, signal: controller.signal, onPhase, onSource: source => { const initial = unfinished?.sourceContent || unfinished?.content; generation.sourceContent = [initial ? mode === 'phone' ? phoneSourceBlock(initial) : initial : '', source].filter(Boolean).join('\n\n'); }, onWarnings: warnings => { for (const warning of warnings) if (mode === 'phone' && /^(本次有|本次回复)/.test(warning) && !generation.warnings?.has(warning)) { (generation.warnings ||= new Set()).add(warning); report(new Error(warning), '消息整理'); } }, onTitle: title => { if (needsTitle) { generation.story.title = title; scheduleSave(); } }, onChunk: content => {
        generation.partial = content;
        if (typeof requestAnimationFrame === 'function') {
          if (!streamFrameId) streamFrameId = requestAnimationFrame(flushStreamChunk);
        } else {
          flushStreamChunk();
        }
      } });
      if (streamFrameId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(streamFrameId);
      if (generation.partial) flushStreamChunk();
      if (controller.signal.aborted) throw new DOMException('已停止', 'AbortError');
      if (unfinished) {
        Object.assign(unfinished, result, { sourceContent: generation.sourceContent || unfinished.sourceContent });
        if (Array.isArray(unfinished.swipes) && unfinished.swipes.length) {
          const sIdx = Math.max(0, Math.min(unfinished.swipes.length - 1, Number(unfinished.swipeIndex) || 0));
          unfinished.swipes[sIdx] = snapshotChapterSwipe(unfinished);
        }
        generation.story.updatedAt = Date.now();
      }
      else appendChapter(generation.story, { ...result, readingRegex: generation.readingRegex, instruction: generation.instruction, mode, phoneAppearance: appearance, themeId: readingTheme?.id || '', readingTheme });
      generation.appended = true;
      if (result.title && needsTitle) generation.story.title = result.title;
      if (!storyId || storyId === generation.story.id || storyId === initialViewStoryId) {
        storyId = generation.story.id;
        chapterIndex = generation.story.chapters.length - 1;
      } else {
        lastCompletedStoryId = generation.story.id;
      }
      if (needsTitle && !result.title) {
        try { generation.story.title = await generateTitle({ host, settings, snapshot, prompt, content: result.content, signal: controller.signal }); } catch {}
      }
      await persist();
      if (controller.signal.aborted || disposed) throw new DOMException('已停止', 'AbortError');
      if (result.complete !== false) void finishedSound.play();
      unread = !dialog.open; launcher.querySelector('.unread').hidden = !unread;
      launcher.classList.add('complete'); setTimeout(() => launcher.classList.remove('complete'), 3000);
      if (mode === 'html') { clearTimeout(noticeTimer); status.textContent = ''; }
      else if (storyId !== generation.story.id) {
        notify(`「${generation.story.title}」本节已生成完毕（${result.actual}${result.unit}），可点击右上角「查看刚生成」跳转阅读。`);
      } else {
        notify(`本节已生成 · ${result.actual}${result.unit}${result.rounds ? ` · 自动补写 ${result.rounds} 轮` : ''}`);
      }
    } catch (error) {
      if (!generation.appended && generation.story && (generation.partial.trim() || generation.sourceContent?.trim())) {
        try {
          if (unfinished) { unfinished.content = generation.partial || generation.sourceContent; unfinished.sourceContent = generation.sourceContent || unfinished.sourceContent; if (mode === 'phone') unfinished.stickerSnapshot = captureStickerSnapshot(unfinished.content, settings.stickers, { character: generation.story.snapshot?.character?.name, persona: generation.story.snapshot?.persona?.name }); unfinished.complete = false; generation.story.updatedAt = Date.now(); }
          else appendChapter(generation.story, { content: generation.partial || generation.sourceContent, sourceContent: generation.sourceContent, stickerSnapshot: mode === 'phone' ? captureStickerSnapshot(generation.partial || generation.sourceContent, settings.stickers, { character: generation.story.snapshot?.character?.name, persona: generation.story.snapshot?.persona?.name }) : [], readingRegex: generation.readingRegex, instruction: generation.instruction, complete: false, mode, phoneAppearance: appearance, targetWords: mode === 'prose' ? settings.words : 0, targetMessages: mode === 'phone' ? settings.targetMessages : 0, themeId: readingTheme?.id || '', readingTheme });
          if (!storyId || storyId === generation.story.id || storyId === initialViewStoryId) {
            storyId = generation.story.id;
            chapterIndex = generation.story.chapters.length - 1;
          } else {
            lastCompletedStoryId = generation.story.id;
          }
          await persist();
        }
        catch (saveError) { report(saveError); }
      }
      if (!continuing && generation.story && generation.story.chapters.length === 0) {
        state.stories = state.stories.filter(s => s.id !== generation.story.id);
        if (storyId === generation.story.id) storyId = state.stories[0]?.id || null;
        await persist().catch(error => report(error, '保存'));
      }
      if (controller.signal.aborted) notify(mode === 'html' ? 'HTML 生成已停止。已收到的代码已保留，可编辑补全或重新生成。' : generation.appended ? '已停止总结，本节已保存；下次续写会重新总结。' : generation.conflict ? '正文开始生成，已停止跟随模式的番外；已收到的内容保留为草稿。' : '已停止。收到的内容已保留；请编辑并标记本节完成后再续写。');
      else report(error);
    } finally { task = null; host.onMainConflict = null; launcher.classList.remove('busy'); render(); }
  }
  function stop() { if (host.forceStopAutoRetry) host.forceStopAutoRetry(); else forceStopAutoRetry(); task?.controller.abort(); }
  function refreshStorySnapshotModal(story) {
    if (task || editing || !story) return;
    const chkChar = el('input', { type: 'checkbox', checked: true });
    const chkPersona = el('input', { type: 'checkbox', checked: true });
    const chkBooks = el('input', { type: 'checkbox', checked: true });
    const chkPreset = el('input', { type: 'checkbox', checked: true });
    const chkContext = el('input', { type: 'checkbox', checked: false });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    let pop;
    pop = popup('更新资料快照', el('div', {},
      el('p', { class: 'muted' }, '默认情况下，番外会冻结创建时的角色卡、面具、预设、世界书与上下文。勾选需要同步的最新酒馆资料后，仅影响后续续写与重roll，不会改写已生成的章节内容。'),
      el('label', { class: 'check-row' }, chkChar, '更新角色卡与角色正则'),
      el('label', { class: 'check-row' }, chkPersona, '更新用户面具（跟随当前设置）'),
      el('label', { class: 'check-row' }, chkBooks, '更新世界书与条目覆盖'),
      el('label', { class: 'check-row' }, chkPreset, '更新预设与提示词覆盖'),
      el('label', { class: 'check-row' }, chkContext, '更新最近正文上下文'),
      error
    ), [
      button('取消', () => pop.close()),
      button('应用更新', () => action(async () => {
        error.hidden = true;
        if (!chkChar.checked && !chkPersona.checked && !chkBooks.checked && !chkPreset.checked && !chkContext.checked) {
          error.textContent = '请至少勾选一项需要更新的资料。';
          error.hidden = false;
          return;
        }
        const settings = clone(state.settings);
        if (host.characterSources) {
          const detail = await host.characterSources();
          syncCharacterBooks(state.settings, detail);
          settings.books = [...state.settings.books];
          settings.bookCharacter = detail.key;
        }
        const fresh = await host.snapshot(settings);
        const next = story.snapshot ? clone(story.snapshot) : clone(fresh);
        const updatedParts = [];
        if (chkChar.checked) {
          next.character = fresh.character;
          next.characterKey = fresh.characterKey;
          next.characterRegex = fresh.characterRegex;
          next.characterIndex = fresh.characterIndex;
          updatedParts.push('角色卡');
        }
        if (chkPersona.checked) {
          next.persona = fresh.persona;
          updatedParts.push('面具');
        }
        if (chkBooks.checked) {
          next.books = fresh.books;
          updatedParts.push('世界书');
        }
        if (chkPreset.checked) {
          next.presetName = fresh.presetName;
          next.preset = fresh.preset;
          updatedParts.push('预设');
        }
        if (chkContext.checked) {
          next.context = fresh.context;
          updatedParts.push('上下文');
        }
        next.capturedAt = Date.now();
        story.snapshot = next;
        story.updatedAt = Date.now();
        await persist();
        pop.close();
        render();
        notify(`已热更新资料快照：${updatedParts.join('、')}。`);
      }), { class: 'primary' }),
    ]);
  }
  function rerollLastChapter(story) {
    if (task || editing || !story?.chapters?.length) return;
    const idx = story.chapters.length - 1;
    const targetChapter = story.chapters[idx];
    const existingSwipes = Array.isArray(targetChapter.swipes) && targetChapter.swipes.length
      ? targetChapter.swipes.map(clone)
      : [snapshotChapterSwipe(targetChapter)];
    const curSwipeIdx = Math.max(0, Math.min(existingSwipes.length - 1, Number(targetChapter.swipeIndex) || 0));
    existingSwipes[curSwipeIdx] = snapshotChapterSwipe(targetChapter);
    confirm('重roll本节（保留多版本）', `为第 ${idx + 1} 节重新生成一个新版本？当前版本会自动保留在版本列表中（已有 ${existingSwipes.length} 个版本），生成完成后可通过阅读区上方的「‹ 版本 m/n ›」随时左右切换对比。`, async () => {
      if (task || editing) return;
      const backupChapter = clone(targetChapter);
      backupChapter.swipes = existingSwipes;
      backupChapter.swipeIndex = curSwipeIdx;
      const isFirstChapter = story.chapters.length === 1;
      if (!isFirstChapter && !story.continuationDraft?.trim() && backupChapter.instruction) {
        story.continuationDraft = backupChapter.instruction;
      }
      story.continuationMode = backupChapter.mode || story.mode;
      invalidateSummaries(story, idx);
      story.chapters.pop();
      chapterIndex = Math.max(0, story.chapters.length - 1);
      story.updatedAt = Date.now();
      const beforeLen = story.chapters.length;
      if (isFirstChapter) {
        state.draft.prompt = story.prompt;
        state.draft.mode = backupChapter.mode || story.mode;
        await run(false, false, story);
      } else {
        await run(true, false, story);
      }
      if (story.chapters.length > beforeLen) {
        const newCh = story.chapters.at(-1);
        const mergedSwipes = [...existingSwipes, snapshotChapterSwipe(newCh)].slice(-50);
        newCh.swipes = mergedSwipes;
        newCh.swipeIndex = mergedSwipes.length - 1;
        if (backupChapter.subtitle && !newCh.subtitle) newCh.subtitle = backupChapter.subtitle;
        chapterIndex = story.chapters.length - 1;
        story.updatedAt = Date.now();
        await persist();
        render();
        notify(`已生成第 ${idx + 1} 节的第 ${mergedSwipes.length} 个版本，可通过「‹ 版本 ${mergedSwipes.length}/${mergedSwipes.length} ›」切换对比。`);
      } else {
        story.chapters.push(backupChapter);
        storyId = story.id;
        chapterIndex = story.chapters.length - 1;
        story.updatedAt = Date.now();
        await persist();
        render();
        notify('重roll未产生新内容，已自动恢复原章节版本。');
      }
    });
  }
  function popup(title, body, footer = [], className = '') {
    const pop = el('dialog', { class: `popup ${className}`, 'aria-label': title, onClick: e => { if (e.target === pop && !pop.inert) pop.close(); } });
    pop.append(el('div', { class: 'popup-heading' }, el('h2', {}, title), button('×', () => pop.close(), { class: 'icon-button', 'aria-label': '关闭' })), body, el('div', { class: 'actions' }, footer));
    shadow.append(pop); pop.addEventListener('close', () => { for (const menu of [...openDropdowns]) if (pop.contains(menu)) setDropdownOpen(menu, false); pop.remove(); }, { once: true }); pop.showModal(); applyReadOnly(); return pop;
  }
  function ask(title, initial, submit) {
    const input = el('input', { value: initial, maxlength: 120 });
    const error = el('p', {class:'form-error',role:'alert',hidden:true});
    let pop; pop = popup(title, el('div',{},label(title,input),error), [button('取消', () => pop.close()), button('保存', () => action(async () => { try { await submit(input.value.trim()); pop.close(); render(); } catch (e) { error.hidden=false; error.textContent=e.message; report(e,title); } }), { class: 'primary' })]);
    input.focus();
  }
  function confirm(title, message, submit) {
    let pop; pop = popup(title, el('p', {}, message), [button('取消', () => pop.close()), button('确认', () => action(async () => { await submit(); pop.close(); render(); }), { class: 'primary' })]);
  }
  function organize(story) {
    const title = el('input', { value: story.title, maxlength: 120 });
    const tags = el('input', { value: story.tags.join('，'), placeholder: '用逗号分隔，如：现代，甜，已完结' });
    const categorySet = new Set(story.categoryIds);
    const names = () => state.categories.filter(c => categorySet.has(c.id)).map(c => c.name).join('、') || '未分类';
    const choices = dropdown('分类（多选）', names(), 'category-dropdown');
    const optionList = el('div', { class: 'category-options' });
    const empty = el('small', {}, '未选择分类时保存到未分类。');
    const search = el('input', { type:'search', placeholder:'搜索分类', 'aria-label':'搜索保存分类', onInput:() => paintCategories() });
    const paintCategories = () => {
      const query = search.value.trim().toLocaleLowerCase();
      const visible = state.categories.filter(c => c.name.toLocaleLowerCase().includes(query));
      optionList.replaceChildren(...visible.map(c => choiceRow(el('input', { type:'checkbox', checked:categorySet.has(c.id), 'aria-label':'归入' + c.name, onChange:e => {
        if (e.target.checked) categorySet.add(c.id); else categorySet.delete(c.id);
        choices.caption.textContent = names(); choices.caption.title = names();
      } }), c.name)));
      empty.hidden = visible.length > 0; empty.textContent = state.categories.length ? '没有匹配的分类。' : '未选择分类时保存到未分类。';
      choices.caption.textContent = names(); choices.caption.title = names();
    };
    choices.panel.append(search, optionList, el('div', {class:'category-create-row'}, empty, button('新建分类', () => addCategory(created => {
      categorySet.add(created.id); search.value = ''; paintCategories(); setDropdownOpen(choices.menu, true);
    }), {class:'text-button'})));
    paintCategories();
    let pop; pop = popup('保存番外', el('div', {}, label(story.chapters.every(ch => (ch.mode || story.mode) === 'phone') ? '收藏名称' : '标题', title), el('div', { class: 'field' }, el('span', { class: 'field-label' }, '分类'), choices.menu), label('标签', tags)), [button('取消', () => pop.close()), button('保存', () => action(async () => {
      story.title = title.value.trim() || story.title; story.tags = parseTags(tags.value);
      story.categoryIds = [...categorySet]; story.saved = true; story.updatedAt = Date.now(); await persist(); pop.close(); render(); notify('已保存到收藏。');
    }), { class: 'primary' })]);
    const exportButton = button('导出', () => exportStory({ ...story, title: title.value.trim() || story.title }), { class: 'text-button save-story-export', disabled: !story.chapters.length });
    const heading = pop.querySelector('.popup-heading');
    heading.insertBefore(exportButton, heading.lastElementChild);
  }
  function exportStory(story) {
    const snapshot = clone(story), error = el('p', { class: 'form-error', hidden: true, role: 'alert' });
    const exportFile = format => action(async () => {
      error.hidden = true; pop.inert = true;
      try {
        const file = format === 'txt' ? await storyTextFile(state, snapshot) : await storyHtmlFile(state, snapshot);
        download(file.content, file.name, file.type); pop.close(); notify('整篇番外已导出。');
      } catch (e) { error.textContent = e.message; error.hidden = false; }
      finally { pop.inert = false; }
    });
    const pop = popup('导出番外', el('div', {}, el('p', {}, '按章节顺序导出整篇番外。'), error), [
      button('取消', () => pop.close()), button('HTML', () => exportFile('html'), { class: 'primary' }),
      canExportText(snapshot) ? button('TXT', () => exportFile('txt'), { class: 'outline' }) : null,
    ]);
  }
  function copyStory(story) {
    if (story.mode === 'html') {
      const ch = story.chapters[chapterIndex] || story.chapters[0];
      const currentValue = cleanHtml(ch?.content || '', ch?.readingRegex, story.snapshot);
      if (story.chapters.length <= 1) {
        Promise.resolve().then(() => navigator.clipboard.writeText(currentValue)).then(() => notify('HTML 源代码已复制。'), () => popup('手动复制 HTML', el('textarea', { rows: 12, value: currentValue, readonly: true })));
        return;
      }
      let pop;
      const copyHtml = async all => {
        const value = all ? story.chapters.map((c, i) => `<!-- 第 ${i + 1} 节${c.subtitle ? ' · ' + c.subtitle : ''} -->\n${cleanHtml(c.content || '', c.readingRegex, story.snapshot)}`).join('\n\n') : currentValue;
        try { await navigator.clipboard.writeText(value); notify(all ? '全部 HTML 章节源代码已复制。' : '当前章节 HTML 源代码已复制。'); pop.close(); }
        catch { popup('手动复制 HTML', el('textarea', { rows: 12, value, readonly: true })); }
      };
      pop = popup('复制 HTML 作品', el('p', {}, '选择复制当前章节或全部 HTML 章节源代码。'), [button('当前章节', () => copyHtml(false)), button('全部章节', () => copyHtml(true), { class: 'primary' })]);
      return;
    }
    let pop; const copy = async all => { const value = all ? story.chapters.map((c, i) => `第 ${i + 1} 节\n\n${c.content}`).join('\n\n') : story.chapters[chapterIndex].content;
      try { await navigator.clipboard.writeText(value); notify('已复制。'); pop.close(); } catch { popup('手动复制', el('textarea', { rows: 12, value, readonly: true })); } };
    pop = popup('复制番外', el('p', {}, '选择复制当前章节或整篇番外。'), [button('当前章节', () => copy(false)), button('整篇番外', () => copy(true), { class: 'primary' })]);
  }
  function deleteStory(story) {
    const whole = () => confirm(story.mode === 'html' ? '删除 HTML 作品' : '删除整篇番外', `删除「${story.title}」及全部章节？`, async () => {
      state.stories = state.stories.filter(s => s.id !== story.id);
      if (state.editorDraft?.storyId === story.id) state.editorDraft = null;
      storyId = null; chapterIndex = 0; await persist();
    });
    if (!story.chapters.length || (story.mode === 'html' && story.chapters.length <= 1)) return whole();
    const chapterId = story.chapters[chapterIndex]?.id;
    let pop; pop = popup('删除内容', el('p', {}, '删除后无法在插件内撤销。可以先到设置导出备份。'), [
      button('删除本节', () => {
        if (story.chapters.length <= 1) return;
        pop.close(); confirm('删除本节', `删除第 ${chapterIndex + 1} 节？后续章节不会自动重写。`, async () => {
          const target = state.stories.find(s => s.id === story.id), index = target?.chapters.findIndex(ch => ch.id === chapterId) ?? -1;
          // Recheck after confirmation; a stale dialog must never remove the last chapter.
          if (!target || target.chapters.length <= 1 || index < 0) return;
          invalidateSummaries(target, index); target.chapters.splice(index, 1); target.updatedAt = Date.now();
          chapterIndex = Math.max(0, index - 1); await persist();
        });
      }, { disabled: story.chapters.length <= 1 }),
      button('删除整篇', () => { pop.close(); whole(); })
    ]);
  }
  function categoryItems() { return [...(state.categories.length ? [{ id: 'all', name: '全部' }, ...state.categories] : []), { id: 'uncategorized', name: '未分类' }]; }
  function chooseCategory(value) { category = value; render(); }
  function addCategory(onCreated) { ask('新建分类', '', async name => { if (!name) throw new Error('分类名称不能为空。'); if (state.categories.some(c => c.name === name)) throw new Error('已有同名分类。'); const created = {id:id(),name}; state.categories.push(created); await persist(); if (typeof onCreated === 'function') onCreated(created); }); }
  function manageCategories() {
    let pop; pop = popup('管理分类', el('div', { class: 'choice-list' }, state.categories.map(c => el('div', { class: 'manage-row' }, el('span', {}, c.name), button('改名', () => { pop.close(); ask('重命名分类', c.name, async name => { if (!name || state.categories.some(other => other.id !== c.id && other.name === name)) throw new Error('名称不能为空或重复。'); c.name = name; await persist(); }); }), button('删除', () => { pop.close(); confirm('删除分类', '只解除归类，保留分类中的番外。', async () => { removeCategory(state, c.id); if (category === c.id) category = 'all'; await persist(); }); })))));
  }
  async function commitScripts(collections) {
    if (task) throw new Error('请等待当前生成完成，再保存或删除剧本。');
    await persist();
    await store.save({ ...state, ...collections });
    Object.assign(state, collections);
  }
  function saveComposerScript() {
    const content = state.draft.prompt;
    if (!content.trim()) return notify('先写下想保存的番外指令。');
    let draft = state.scriptDrafts.find(d => !d.scriptId && d.content === content && d.mode === state.draft.mode);
    if (!draft) { draft = newScriptDraft({ content, mode: state.draft.mode }); state.scriptDrafts.push(draft); scheduleSave(); }
    editScriptDraft(draft);
  }
  function startScript(script = null) {
    if (!script) {
      const pending = state.scriptDrafts.filter(d => !d.scriptId || !state.scripts.some(s => s.id === d.scriptId));
      if (pending.length) {
        let pop; pop = popup('新建剧本', el('div', { class: 'choice-list' },
          button('新建空白剧本', () => { pop.close(); const draft = newScriptDraft(); state.scriptDrafts.push(draft); scheduleSave(); editScriptDraft(draft); }),
          pending.map(d => button(`继续编辑 · ${d.title || '未命名剧本'}`, () => { pop.close(); editScriptDraft(d); }))));
        return;
      }
    }
    let draft = state.scriptDrafts.find(d => d.scriptId === (script?.id || ''));
    if (!draft) { draft = newScriptDraft({ script }); state.scriptDrafts.push(draft); scheduleSave(); }
    editScriptDraft(draft);
  }
  function editScriptDraft(draft) {
    const update = (key, value) => { draft[key] = value; scheduleSave(); };
    const title = el('input', { value: draft.title, maxlength: 120, onInput: e => update('title', e.target.value) });
    const content = el('textarea', { rows: 10, value: draft.content, onInput: e => update('content', e.target.value) });
    const tags = el('input', { value: draft.tagsText, placeholder: '用逗号分隔，如：小手机，甜', onInput: e => update('tagsText', e.target.value) });
    const mode = singleChoice('生成方式', ['any', 'prose', 'phone', 'html'].map(value => ({ value, label: scriptModeLabel(value) })), draft.mode, value => update('mode', value));
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    let pop; pop = popup(draft.scriptId ? '编辑剧本' : '新建剧本', el('div', {}, label('名称', title), label('指令内容', content), label('标签', tags), dropdownField('生成方式', mode), error), [
      button('删除草稿', () => { pop.close(); confirm('删除剧本草稿', '删除这份未完成的编辑？已保存的剧本不受影响。', async () => {
        await commitScripts({ scriptDrafts: state.scriptDrafts.filter(d => d.id !== draft.id) });
      }); }),
      button('关闭', () => pop.close()), button('保存', () => action(async () => {
        pop.inert = true;
        try {
          const next = saveScriptDraft(state, draft.id);
          await commitScripts({ scripts: next.scripts, scriptDrafts: next.scriptDrafts });
          pop.close(); render(); notify('剧本已保存。');
        } catch (e) { error.hidden = false; error.textContent = e.message; report(e, '保存剧本'); }
        finally { pop.inert = false; }
      }), { class: 'primary' })], 'script-editor');
    title.focus();
  }
  function importScripts() {
    let rows = null, request = 0, pop;
    const result = el('div', { class: 'script-import-result', 'aria-live': 'polite' });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const submit = button('确认导入', () => action(async () => {
      if (!rows) return;
      pop.inert = true;
      try {
        const next = prepareScriptImport(state, rows);
        await commitScripts({ scripts: next.scripts });
        pop.close(); render(); notify(`已导入 ${next.added.length} 份剧本${next.skipped ? `，跳过 ${next.skipped} 份重复剧本` : ''}。`);
      } catch (e) { error.hidden = false; error.textContent = e.message; }
      finally { pop.inert = false; }
    }), { class: 'primary', disabled: true });
    const fileInput = el('input', { type: 'file', accept: '.json,application/json', onChange: async e => {
      const file = e.target.files?.[0], current = ++request;
      rows = null; submit.disabled = true; result.replaceChildren(); error.hidden = true;
      if (!file) return;
      try {
        if (file.size > 50000000) throw new Error('剧本文件请小于 50 MB。');
        const source = await file.text(); if (current !== request || !pop.isConnected) return;
        let raw; try { raw = JSON.parse(source.replace(/^\uFEFF/, '')); } catch { throw new Error('文件不是有效 JSON，请按格式样例转换后再导入。'); }
        rows = parseScriptImport(raw); const next = prepareScriptImport(state, rows);
        result.append(el('p', {}, `共 ${rows.length} 条，将新增 ${next.added.length} 条，跳过重复 ${next.skipped} 条。`),
          el('div', { class: 'choice-list' }, next.added.slice(0, 20).map(s => el('p', {}, s.title))),
          next.added.length > 20 ? el('small', {}, `其余 ${next.added.length - 20} 条将一并导入。`) : null);
        submit.disabled = !next.added.length;
      } catch (e) { rows = null; error.hidden = false; error.textContent = e.message; }
    } });
    pop = popup('导入剧本', el('div', {}, label('选择 JSON 文件', fileInput),
      el('p', { class: 'muted' }, '使用瞬息标准格式，可导入单条剧本或剧本合集。已有剧本不会被覆盖。'), result, error),
      [button('取消', () => pop.close()), submit]);
    pop.addEventListener('cancel', e => { if (pop.inert) e.preventDefault(); });
  }
  function useScript(script) {
    if (task || editing) return notify('请先结束当前生成或章节编辑。');
    const apply = async () => {
      if (task || editing) throw new Error('请先结束当前生成或章节编辑。');
      state.draft = scriptToPrompt(script, state.draft); await persist();
      storyId = null; chapterIndex = 0; continuationOpen = false; generationError = null; tab = 'generate';
      render(); content.scrollTop = 0;
    };
    if (state.draft.prompt && state.draft.prompt !== script.content) confirm('使用剧本', '指令框里已有其他内容，是否替换为这个剧本？', apply);
    else action(apply);
  }
  function deleteScript(script) {
    confirm('删除剧本', `删除「${script.title}」？已生成的故事会保留。`, async () => {
      await commitScripts({ scripts: state.scripts.filter(s => s.id !== script.id) });
    });
  }
  function exportSingleScript(script) {
    try {
      const json = formatScriptExport(script);
      const safeName = (script.title || '未命名剧本').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
      download(json, `瞬息剧本-${safeName}.json`, 'application/json');
      notify(`剧本「${script.title}」已导出为 JSON。`);
    } catch (e) { report(e, '导出剧本'); }
  }
  function exportScriptsModal() {
    const visibleScripts = filterScripts(state, { tag: scriptTag, query: scriptQuery });
    const allScripts = state.scripts;
    if (!allScripts.length) return notify('当前还没有可导出的剧本。');
    const selected = new Set((visibleScripts.length ? visibleScripts : allScripts).map(s => s.id));
    const listWrap = el('div', { class: 'choice-list' });
    const statusText = el('small', { class: 'muted' });
    let pop;
    const submitBtn = button('导出所选 JSON', () => {
      const chosen = allScripts.filter(s => selected.has(s.id));
      if (!chosen.length) return notify('请至少勾选一份剧本。');
      const json = formatScriptExport(chosen);
      const name = chosen.length === 1
        ? `瞬息剧本-${(chosen[0].title || '未命名').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60)}.json`
        : `瞬息剧本合集-${chosen.length}篇-${new Date().toISOString().slice(0, 10)}.json`;
      download(json, name, 'application/json');
      pop.close();
      notify(`已导出 ${chosen.length} 份剧本。`);
    }, { class: 'primary' });
    const paint = () => {
      statusText.textContent = `已选 ${selected.size} / ${allScripts.length} 份剧本（导出格式与「导入剧本」标准格式完全兼容）。`;
      submitBtn.disabled = selected.size === 0;
      listWrap.replaceChildren(...allScripts.map(s => el('label', { class: 'check-row' },
        el('input', {
          type: 'checkbox',
          checked: selected.has(s.id),
          onChange: e => {
            if (e.target.checked) selected.add(s.id);
            else selected.delete(s.id);
            statusText.textContent = `已选 ${selected.size} / ${allScripts.length} 份剧本（导出格式与「导入剧本」标准格式完全兼容）。`;
            submitBtn.disabled = selected.size === 0;
          },
        }),
        `${s.title}（${scriptModeLabel(s.mode)}${s.tags.length ? ' · ' + s.tags.join(' / ') : ''}）`
      )));
    };
    paint();
    pop = popup('导出剧本（单条／批量 JSON）', el('div', {},
      el('div', { class: 'actions', style: 'margin:0 0 10px' },
        button('全选', () => { allScripts.forEach(s => selected.add(s.id)); paint(); }, { class: 'text-button' }),
        button('取消全选', () => { selected.clear(); paint(); }, { class: 'text-button' }),
        visibleScripts.length && visibleScripts.length < allScripts.length ? button(`仅选当前筛选 (${visibleScripts.length})`, () => { selected.clear(); visibleScripts.forEach(s => selected.add(s.id)); paint(); }, { class: 'text-button' }) : null
      ),
      listWrap,
      statusText
    ), [button('取消', () => pop.close()), submitBtn]);
  }
  function viewScript(script) {
    let pop; pop = popup(script.title, el('div', {}, el('p', { class: 'muted' }, [scriptModeLabel(script.mode), ...script.tags].join(' · ')),
      label('指令内容', el('textarea', { rows: 12, value: script.content, readonly: true }))), [
      button('删除', () => { pop.close(); deleteScript(script); }),
      button('导出 JSON', () => exportSingleScript(script), { class: 'outline' }),
      button('编辑', () => { pop.close(); startScript(script); }),
      button('使用剧本', () => { pop.close(); useScript(script); }, { class: 'primary', disabled: Boolean(task) || editing })], 'script-detail');
  }
  function scriptRows() {
    const scripts = filterScripts(state, { tag: scriptTag, query: scriptQuery });
    if (!scripts.length) return [el('div', { class: 'empty-state' }, el('h2', {}, '这里还没有剧本'), el('p', {}, '新建一份剧本，或换个标签、关键词看看。'))];
    return scripts.map(script => el('article', { class: 'story-row script-row' }, button(script.title, () => viewScript(script), { class: 'story-title' }),
      el('span', { class: 'story-meta' }, scriptModeLabel(script.mode)), el('span', { class: 'script-excerpt' }, script.content),
      el('span', { class: 'story-tags' }, script.tags.slice(0, 3).join(' · ')), button('⋯', () => viewScript(script), { 'aria-label': `查看${script.title}`, class: 'icon-button' })));
  }
  function scriptsPage() {
    const tags = [...new Set(state.scripts.flatMap(s => s.tags))];
    if (!tags.includes(scriptTag)) scriptTag = '';
    const list = el('div', { class: 'story-list' }, scriptRows());
    const search = el('input', { type: 'search', placeholder: '搜索剧本', value: scriptQuery, 'aria-label': '搜索剧本', onInput: e => { scriptQuery = e.target.value; list.replaceChildren(...scriptRows()); } });
    return el('section', { class: 'page library-main scripts-page' }, el('div', { class: 'page-heading' }, el('h1', {}, '剧本收藏')), search,
      el('div', { class: 'library-tools' }, button('＋ 新建剧本', () => startScript()), button('导入剧本', importScripts), button('导出剧本', exportScriptsModal, { disabled: !state.scripts.length })),
      libraryFilterRow('标签', [{ value: '', name: '全部' }, ...tags.map(t => ({ value: t, name: t }))].map(t => button(t.name, () => { scriptTag = t.value; render(); }, { 'aria-pressed': scriptTag === t.value, class: scriptTag === t.value ? 'active' : '' })), 'tag-filter', 'scripts-tags'), list);
  }
  function libraryFilterRow(title, controls, className, key = className) {
      filterExpanded[key] ??= false;
      const strip = el('div', { id: `shunxi-filter-${key}`, class: 'filter-strip', role: 'group', 'aria-label': `${title}筛选` }, controls);
      const toggle = button(chevron('doubleDown'), () => { filterExpanded[key] = !filterExpanded[key]; layout(); }, { class: 'filter-toggle', 'aria-controls': strip.id, 'aria-expanded': filterExpanded[key], 'aria-label': `${filterExpanded[key] ? '收起' : '展开'}${title}`, hidden: true });
      let lastWidth = -1;
      const layout = width => {
        if (!strip.isConnected || width !== undefined && width === lastWidth) return;
        lastWidth = strip.getBoundingClientRect().width;
        controls.forEach(control => { control.hidden = false; });
        const firstTop = controls[0]?.offsetTop;
        const overflow = controls.filter(control => control.offsetTop > firstTop + 1);
        toggle.hidden = !overflow.length;
        toggle.setAttribute('aria-expanded', String(filterExpanded[key]));
        toggle.setAttribute('aria-label', `${filterExpanded[key] ? '收起' : '展开'}${title}`);
        if (!filterExpanded[key]) overflow.forEach(control => { control.hidden = true; });
      };
      filterLayouts.set(strip, layout); filterObserver.observe(strip);
      requestAnimationFrame(() => layout());
      return el('div', { class: `filter-row ${className}` }, el('span', { class: 'filter-label' }, title), strip, toggle);
  }
  function libraryPage() {
    const categories = categoryItems();
    if (!categories.some(c => c.id === category)) category = state.categories.length ? 'all' : 'uncategorized';
    return buildLibraryPage({
      state,
      filters: { category, tag, query, mode: libraryMode, character: libraryCharacter, sort: librarySort, visibleLimit: libraryVisibleLimit },
      setFilters: (patch, { rerender = false } = {}) => {
        if (Object.hasOwn(patch, 'category')) category = patch.category;
        if (Object.hasOwn(patch, 'tag')) tag = patch.tag;
        if (Object.hasOwn(patch, 'query')) query = patch.query;
        if (Object.hasOwn(patch, 'mode')) libraryMode = patch.mode;
        if (Object.hasOwn(patch, 'character')) libraryCharacter = patch.character;
        if (Object.hasOwn(patch, 'sort')) librarySort = patch.sort;
        if (Object.hasOwn(patch, 'visibleLimit')) libraryVisibleLimit = patch.visibleLimit;
        if (rerender) render();
      },
      categories,
      libraryFilterRow,
      onChooseCategory: value => { libraryVisibleLimit = 30; chooseCategory(value); },
      onOpenStory: story => {
        if (editing) return notify('请先保存或取消章节编辑。');
        if (lastCompletedStoryId === story.id) lastCompletedStoryId = null;
        if (task && task.story?.id !== story.id) streamPreviewCollapsed = true;
        storyId = story.id; chapterIndex = 0; tab = 'generate'; continuationOpen = false; render();
      },
      onOrganizeStory: story => organize(story),
      onAddCategory: addCategory,
      onManageCategories: manageCategories,
    });
  }
  function sampleStory(mode) {
    return { title: mode === 'phone' ? '晚安之前' : PROSE_PREVIEW_TITLE, mode, snapshot: { character: { name: preview ? '林舟' : catalog.currentCharacter || '角色' } }, chapters: [{ complete: true, ...(mode === 'phone' ? { phoneAppearance: phoneAppearance(state.settings.phoneAppearance) } : {}), content: mode === 'phone' ? serializePhone([...PHONE_EXAMPLES, { type: 'retract', sender: 'char', time: '23:54', text: '其实，只是想多听一会儿你的声音。' }]) : PROSE_PREVIEW_CONTENT }] };
  }
  async function savePhoneAppearance(value) {
    const previous = state.settings.phoneAppearance;
    state.settings.phoneAppearance = phoneAppearance(value);
    try { await persist(); }
    catch (error) {
      if (previous === undefined) delete state.settings.phoneAppearance;
      else state.settings.phoneAppearance = previous;
      store.checkpoint(state); throw error;
    }
  }
  function editPhoneRemark(refresh) {
    const input = el('input', { value: phoneAppearance(state.settings.phoneAppearance).remark, maxlength: 120, placeholder: '留空使用角色姓名' });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    let pop; pop = popup('修改备注', el('div', {}, label('对方备注', input), error), [button('取消', () => pop.close()), button('确定', () => action(async () => {
      pop.inert = true;
      try { await savePhoneAppearance({ ...phoneAppearance(state.settings.phoneAppearance), remark: input.value }); pop.close(); refresh(); }
      catch (e) { error.hidden = false; error.textContent = e.message; }
      finally { pop.inert = false; }
    }), { class: 'primary' })]);
    pop.addEventListener('cancel', e => { if (pop.inert) e.preventDefault(); });
  }
  function editPhoneAvatars(refresh) {
    const values = phoneAppearance(state.settings.phoneAppearance), error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const cached = getCachedDefaultAvatars();
    let defaultAvatars = cached;
    let pop, loading = 0;
    const fieldPainters = [];
    const fields = [['userAvatar', '我方头像'], ['charAvatar', '对方头像']].map(([key, title]) => {
      let request = 0;
      const getFallback = () => (key === 'userAvatar' ? defaultAvatars?.USER_AVATAR : defaultAvatars?.CHAR_AVATAR) || '';
      const initialSrc = values[key] || getFallback();
      const img = el('img', { alt: title, referrerpolicy: 'no-referrer', ...(initialSrc ? { src: initialSrc } : {}) });
      const paint = value => {
        const nextSrc = avatarUrl(value) || getFallback();
        if (nextSrc) img.src = nextSrc;
        else img.removeAttribute('src');
      };
      fieldPainters.push(() => paint(values[key]));
      const link = el('input', { type: 'url', value: values[key].startsWith('data:') ? '' : values[key], placeholder: values[key].startsWith('data:') ? '已选择本地图片，也可改填图片直链' : 'https://…', onInput: e => {
        request++; values[key] = e.target.value.trim(); paint(values[key]); error.hidden = true;
      } });
      const upload = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp', hidden: true, onChange: async e => {
        const file = e.target.files?.[0], current = ++request; if (!file) return;
        loading++; error.hidden = true;
        try {
          const url = await avatarFile(file);
          if (current !== request || !pop.isConnected) return;
          values[key] = url; link.value = ''; link.placeholder = '已选择本地图片，也可改填图片直链'; paint(url);
        } catch (e) { if (current === request) { error.hidden = false; error.textContent = e.message; } }
        finally { loading--; upload.value = ''; }
      } });
      return el('div', { class: 'avatar-field' }, el('span', { class: 'field-label' }, title), img, label(`${title}直链`, link),
        el('div', { class: 'actions' }, button('本地上传', () => upload.click(), { 'aria-label': `本地上传${title}` }),
          button('恢复默认', () => { request++; values[key] = ''; link.value = ''; link.placeholder = 'https://…'; paint(''); }, { 'aria-label': `恢复默认${title}` })), upload);
    });
    pop = popup('修改头像', el('div', {}, el('div', { class: 'avatar-fields' }, fields), el('small', { class: 'muted' }, '本地图片会缩小为静态头像，保留透明背景。'), error), [button('取消', () => pop.close()), button('确定', () => action(async () => {
      pop.inert = true; error.hidden = true;
      try {
        if (loading) throw new Error('图片仍在读取，请稍后确认。');
        for (const [key, title] of [['userAvatar', '我方头像'], ['charAvatar', '对方头像']]) {
          if (values[key] && !avatarUrl(values[key])) throw new Error(`${title}请使用 HTTP(S) 图片直链或本地上传。`);
          values[key] = avatarUrl(values[key]);
        }
        await Promise.all([checkAvatarImage(values.userAvatar), checkAvatarImage(values.charAvatar)]);
        await savePhoneAppearance({ ...phoneAppearance(state.settings.phoneAppearance), userAvatar: values.userAvatar, charAvatar: values.charAvatar });
        pop.close(); refresh();
      } catch (e) { error.hidden = false; error.textContent = e.message; }
      finally { pop.inert = false; }
    }), { class: 'primary' })], 'avatar-editor');
    pop.addEventListener('cancel', e => { if (pop.inert) e.preventDefault(); });
    if (!defaultAvatars) {
      loadDefaultAvatars().then(loaded => {
        if (!pop?.isConnected) return;
        defaultAvatars = loaded;
        for (const repaint of fieldPainters) repaint();
      }).catch(() => {});
    }
  }
  function themesPage() {
    const themes = [...BUILTIN_THEMES, ...state.themes];
    const deleteButton = button('删除', () => {
      const mode = skinPreview, theme = resolveTheme(state, mode, state.settings[mode === 'phone' ? 'phoneTheme' : 'proseTheme']);
      if (!state.themes.some(t => t.id === theme.id)) return;
      confirm('删除主题', `确定删除${mode === 'phone' ? '小手机' : '正文'}主题「${theme.name}」？确认后会从主题库移除，并切换为${mode === 'prose' ? '邮票素笺' : '简白'}。已保存番外保留当时的样式。`, async () => {
        removeImportedTheme(state, theme.id); await persist();
      });
    }, { class: 'outline' });
    const refreshDelete = () => {
      const theme = resolveTheme(state, skinPreview, state.settings[skinPreview === 'phone' ? 'phoneTheme' : 'proseTheme']);
      deleteButton.disabled = !state.themes.some(t => t.id === theme.id);
      deleteButton.title = deleteButton.disabled ? '内置默认风格不能删除' : `删除${skinPreview === 'phone' ? '小手机' : '正文'}主题：${theme.name}`;
    };
    const panels = ['prose', 'phone'].map(mode => {
      const key = mode === 'prose' ? 'proseTheme' : 'phoneTheme', title = mode === 'prose' ? '正文风格' : '小手机风格';
      const activate = () => {
        skinPreview = mode;
        for (const column of shadow.querySelectorAll('.skin-column')) column.classList.toggle('current-preview', column.dataset.mode === mode);
        refreshDelete();
      };
      const previewPanel = el('div', { class: 'skin-preview' });
      const refreshPreview = () => previewPanel.replaceChildren(el('p', { class: 'muted' }, `正在预览：${title} · ${resolveTheme(state, mode, state.settings[key]).name}`), makeReader(sampleStory(mode), 0, state.settings[key]));
      const choice = singleChoice(title, themes.filter(t => t.mode === mode).map(t => ({ value: t.id, label: t.name })), state.settings[key], value => { selectReadingTheme(mode, value); activate(); scheduleSave(); refreshPreview(); });
      choice.addEventListener('focusin', activate); refreshPreview();
      const refreshPhone = () => { activate(); refreshPreview(); };
      return el('div', { class: `skin-column ${skinPreview === mode ? 'current-preview' : ''}`, 'data-mode': mode, onPointerdown: activate }, dropdownField(title, choice), previewPanel,
        mode === 'phone' ? el('div', { class: 'phone-customization' }, button('修改备注', () => editPhoneRemark(refreshPhone), { class: 'text-button' }), button('修改头像', () => editPhoneAvatars(refreshPhone), { class: 'text-button' })) : null);
    });
    const imported = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onChange: e => action(async () => {
      const file = e.target.files?.[0]; if (!file) return; if (file.size > 1000000) throw new Error('主题文件过大，请使用小于 1 MB 的 JSON。');
      const raw = JSON.parse(await file.text()), incoming = Array.isArray(raw.themes) ? raw.themes : [raw];
      if (!incoming.length || incoming.length > 100) throw new Error('主题包数量不正确。');
      const valid = incoming.map(validateTheme);
      const merged = new Map(state.themes.map(t => [t.id, t])); for (const t of valid) merged.set(t.id, t);
      if (merged.size > 100) throw new Error('自定义主题数量超过 100。');
      state.themes = [...merged.values()];
      for (const theme of valid) { selectReadingTheme(theme.mode, theme.id); skinPreview = theme.mode; }
      await persist(); render(); notify(`阅读主题已导入并选中：${valid.map(t => `${t.mode === 'phone' ? '小手机' : '正文'} · ${t.name}`).join('；')}。`);
    }) });
    refreshDelete();
    return el('section', { class: 'page' }, el('div', { class: 'page-heading theme-heading' }, el('h1', {}, '阅读美化'),
      el('div', { class: 'theme-actions' }, button('导入', () => imported.click(), { class: 'outline' }), button('导出', () => download(JSON.stringify({ format: 'shunxi-reading-themes', version: 1, themes: ['prose','phone'].map(mode => resolveTheme(state, mode, state.settings[mode === 'phone' ? 'phoneTheme' : 'proseTheme'])) }, null, 2), '瞬息-阅读主题.json', 'application/json'), { class: 'outline' }), deleteButton)),
      el('p', { class: 'muted' }, '选择新章节的阅读风格，已生成内容保留原样。'), el('div', { class: 'skins-grid' }, panels), imported);
  }
  function selectReadingTheme(mode, themeId) {
    state.settings[mode === 'phone' ? 'phoneTheme' : 'proseTheme'] = themeId;
  }
  async function refreshCatalog(showNotice = true) {
    if (!ready || disposed || !store.health.writable) return;
    const request = ++catalogRequest;
    try {
      const next = await host.catalog();
      if (disposed || request !== catalogRequest) return;
      catalog = next;
      if (catalog.characterSources && syncCharacterBooks(state.settings, catalog.characterSources)) scheduleSave();
      notifyPromptSourceChanged();
      if (tab === 'settings') render();
      if (showNotice) notify('酒馆资料列表已刷新。');
    } catch (e) { if (!disposed && request === catalogRequest && e.code !== 'CHARACTER_CHANGED') report(e, '读取酒馆资料'); }
  }
  function errorRows() {
    return state.errors.length ? state.errors.map(e => el('article', { class: 'error-row' }, el('small', {}, `${new Date(e.time).toLocaleString()} · ${e.stage}`), el('strong', {}, e.code), el('p', {}, e.message))) : [el('p', { class: 'muted' }, '暂无报错')];
  }
  async function saveSourcePatch(patch) {
    if (!store.health.writable) throw new Error('资料正在保护性只读，不能保存。');
    while (imageCommit) await imageCommit;
    const pending = Boolean(saveTimer), savedPatch = clone(patch);
    clearTimeout(saveTimer); saveTimer = null;
    // Keep unconfirmed edits out of state, journals, background saves and sync.
    imageCommit = store.save({ ...state, settings: { ...state.settings, ...savedPatch } })
      .then(() => { Object.assign(state.settings, savedPatch); host.syncSettings?.(state.settings); notifyPromptSourceChanged(); });
    try { await imageCommit; try { autoSync?.changed(); autoSync?.saved(); } catch { /* The settings are already confirmed. */ } }
    catch (error) { if (pending && store.health.writable) scheduleSave(); throw error; }
    finally { imageCommit = null; }
  }
  function sourceSaveControls(heading, body, close, changed, patch, done = close) {
    const feedback = el('p', { class: 'source-save-status', role: 'status', hidden: true });
    const menu = heading.closest('.source-dropdown');
    let saving = false;
    const save = button('保存', () => action(async () => {
      if (!changed()) { done(); return; }
      saving = true; if (menu) menu.sourceSaving = true;
      save.disabled = closeButton.disabled = true; body.inert = true;
      save.textContent = '保存中…'; feedback.hidden = true;
      try { await saveSourcePatch(patch()); if (menu) menu.sourceSaving = false; done(); }
      catch (error) { feedback.hidden = false; feedback.textContent = errorRecord(error, '保存设置', host.getKey()).message; }
      finally { saving = false; if (menu) menu.sourceSaving = false; body.inert = false; save.textContent = '保存'; save.disabled = !store.health.writable; closeButton.disabled = false; }
    }), { class: 'text-button source-save' });
    const closeButton = heading.querySelector('button[aria-label="关闭"]');
    closeButton.before(save); body.before(feedback);
    const pop = heading.closest('dialog.popup');
    pop?.addEventListener('cancel', e => { if (saving) e.preventDefault(); });
    if (!store.health.writable) applyReadOnly();
  }
  function sourceMenuControls(menu, panel, body, changed, patch, done = () => setDropdownOpen(menu, false)) {
    const heading = el('div', { class: 'source-menu-heading' }, el('span', {}, '修改后请保存'),
      button('×', () => setDropdownOpen(menu, false), { class: 'icon-button', 'aria-label': '关闭' }));
    panel.replaceChildren(heading, body);
    sourceSaveControls(heading, body, () => setDropdownOpen(menu, false), changed, patch, done);
  }
  function entryRows(entries, overrides) {
    const set = (id, patch) => {
      overrides[id] = { ...overrides[id], ...patch };
    };
    return entries.map(entry => {
      const change = overrides[entry.id] || {};
      const checkbox = el('input', { type: 'checkbox', checked: change.enabled ?? entry.enabled, 'aria-label': `启用${entry.name}`, onClick: e => e.stopPropagation(), onChange: e => set(entry.id, { enabled: e.target.checked }) });
      return el('details', { class: 'source-entry' }, el('summary', {}, checkbox, el('span', {}, entry.name)),
        entry.marker ? el('p', { class: 'muted' }, '酒馆资料占位项') : label(`${entry.name}内容`, el('textarea', { rows: 4, value: change.content ?? entry.content, onInput: e => set(entry.id, { content: e.target.value }) })));
    });
  }
  function sourceArrow(kind, name, title) {
    const control = button('', () => action(async () => {
      const menu = control.closest('.source-dropdown'); if (menu) { setDropdownOpen(menu, false); menu.querySelector('.dropdown-trigger').focus(); }
      const body = el('div', { class: 'source-detail' }, el('p', { class: 'muted' }, '正在读取条目…'));
      const pop = popup(kind === 'preset' ? '预设条目' : '世界书条目', body, [], 'source-popup');
      try {
        const details = [kind === 'preset' ? await host.presetDetail(name) : await host.bookDetail(name)];
        if (!pop.isConnected) return;
        const mapKey = kind === 'preset' ? 'presetOverrides' : 'bookOverrides';
        const drafts = Object.fromEntries(details.map(detail => [detail.name, clone(state.settings[mapKey][detail.name] || {})]));
        const original = JSON.stringify(drafts);
        const choices = [];
        const syncAll = () => { selectAll.textContent = choices.length && choices.every(choice => choice.input.checked) ? '全选取消' : '全选'; };
        const selectAll = button('全选', () => {
          const enabled = !choices.every(choice => choice.input.checked);
          choices.forEach(choice => {
            choice.input.checked = enabled;
            drafts[choice.name][choice.id] = { ...drafts[choice.name][choice.id], enabled };
          });
          syncAll();
        }, { class: 'text-button' });
        const sections = details.map(detail => {
          const entries = kind === 'preset' ? detail.prompts : detail.entries;
          const title = kind === 'book' ? catalog.books.find(b => b.value === detail.name)?.label || detail.name : detail.name;
          const rows = entryRows(entries, drafts[detail.name]);
          rows.forEach((row, i) => choices.push({ name: detail.name, id: entries[i].id, input: row.querySelector('input[type=checkbox]') }));
          return el('section', {}, el('h3', {}, title), entries.length ? rows : el('p', { class: 'muted' }, '暂无条目'));
        });
        selectAll.disabled = choices.length === 0;
        choices.forEach(choice => choice.input.addEventListener('change', syncAll)); syncAll();
        body.replaceChildren(el('div', { class: 'source-detail-toolbar' }, el('p', { class: 'muted' }, '修改后请点右上角保存，关闭不保存。'), selectAll), ...sections);
        sourceSaveControls(pop.querySelector('.popup-heading'), body, () => pop.close(), () => JSON.stringify(drafts) !== original,
          () => ({ [mapKey]: { ...state.settings[mapKey], ...drafts } }));
      } catch (error) { body.replaceChildren(el('p', {}, '条目读取失败，详情已记录在报错记录。')); report(error, kind === 'preset' ? '读取预设' : '读取世界书'); }
    }), { class: 'source-arrow icon-button', 'aria-label': `查看${kind === 'preset' ? '预设' : '世界书'}：${title}` });
    control.innerHTML = phoneIcon('arrow'); return control;
  }
  function sourceSelector(kind) {
    const isBook = kind === 'book', title = isBook ? '世界书' : '预设', field = isBook ? 'books' : 'preset';
    const options = isBook ? catalog.books : [{ value: '', label: '使用当前已保存预设' }, { value: '__none__', label: '不采用预设' }, ...catalog.presets];
    let draft = clone(state.settings[field]);
    const selectedNames = () => isBook ? draft.map(v => catalog.books.find(b => b.value === v)?.label || v).join('、') || '选择世界书（可多选）' : options.find(o => o.value === draft)?.label || draft;
    const { menu, caption, panel } = dropdown(`${title}（${isBook ? '多选' : '单选'}）`, selectedNames());
    panel.setAttribute('aria-label', `${title}选项`);
    const paint = () => {
      const characterKey = state.settings.bookCharacter;
      draft = clone(state.settings[field]); caption.textContent = selectedNames(); caption.title = caption.textContent;
      const body = el('div', {}, options.length ? options.map(option => {
        const input = el('input', { type: isBook ? 'checkbox' : 'radio', name: isBook ? null : 'shunxi-preset-choice', value: option.value, checked: isBook ? draft.includes(option.value) : draft === option.value, 'aria-label': `${isBook ? '使用世界书' : '使用预设'}${option.label}`, onChange: e => {
          draft = isBook ? e.target.checked ? [...new Set([...draft, option.value])] : draft.filter(v => v !== option.value) : option.value;
        } });
        return choiceRow(input, option.label, option.value === '__none__' ? null : sourceArrow(kind, option.value, option.label));
      }) : el('p', { class: 'muted' }, `当前酒馆没有${title}。`));
      sourceMenuControls(menu, panel, body, () => JSON.stringify(draft) !== JSON.stringify(state.settings[field]), () => {
        if (isBook && characterKey !== state.settings.bookCharacter) throw new Error('角色已切换，请关闭列表后重新选择世界书。');
        const patch = { [field]: draft }, key = state.settings.bookCharacter;
        if (isBook && key) patch.characterBooks = { ...state.settings.characterBooks,
          [key]: { ...state.settings.characterBooks[key], selected: [...draft] } };
        return patch;
      }, () => { setDropdownOpen(menu, false); if (!isBook) refreshRegexOptions(); });
    };
    menu.onSourceClose = paint; paint();
    return sourceRow(title, menu);
  }
  function regexSelector(kind = 'preset') {
    const character = kind === 'character', title = character ? '角色正则' : '预设正则', field = character ? 'regexCharacters' : 'regexPresets';
    const { menu, caption, panel } = dropdown(title + '（多选）', '正在读取…');
    const row = sourceRow(title, menu); row.classList.add('regex-source-row');
    let request = 0;
    const paint = detail => {
      const key = detail.key || detail.name;
      const read = () => clone(state.settings[field][key] || { selected: defaultRegexSelection(detail.rules), edits: {} });
      const draft = read(), original = JSON.stringify(draft);
      const patch = value => ({ [field]: { ...state.settings[field], [key]: value } });
      const name = rule => draft.edits[rule.id]?.scriptName || rule.scriptName;
      const updateCaption = () => { caption.textContent = detail.rules.filter(rule => draft.selected.includes(rule.id)).map(name).join('、') || (detail.rules.length ? '选择正则（可多选）' : `此${character ? '角色' : '预设'}暂无正则`); caption.title = caption.textContent; };
      updateCaption();
      const body = el('div', {}, detail.rules.length ? detail.rules.map(rule => {
        const check = el('input', { type:'checkbox', checked:draft.selected.includes(rule.id), 'aria-label':'使用正则' + name(rule), onChange:e => {
          draft.selected = e.target.checked ? [...new Set([...draft.selected, rule.id])] : draft.selected.filter(id => id !== rule.id);
        } });
        const arrow = button('', () => {
          const value = clone(draft), ruleDraft = { ...rule, ...value.edits[rule.id] };
          setDropdownOpen(menu, false);
          const controlField = (title, key, rows) => label(title, el(rows ? 'textarea' : 'input', { value: key === 'trimStrings' ? ruleDraft[key].join('\n') : ruleDraft[key], rows, onInput:e => {
            ruleDraft[key] = key === 'trimStrings' ? e.target.value.split('\n').filter(Boolean) : e.target.value;
            value.edits = { ...value.edits, [rule.id]:{ ...ruleDraft } };
          } }));
          const scopes = rule.placement.map(n => ({ 1:'用户输入', 2:'AI 回复', 3:'快捷命令', 5:'世界书', 6:'思考内容' }[n] || String(n))).join('、');
          const detailBody = el('div', { class: 'source-detail' }, controlField('正则名称','scriptName'), controlField('表达式','findRegex',4), controlField('替换式','replaceString',7), controlField('裁剪内容（每行一项）','trimStrings',3),
            el('p',{class:'muted'},'修改后请点右上角保存，关闭不保存。'),
            el('p',{class:'muted'},`来源原设置：${rule.disabled ? '已禁用' : '已启用'}；${scopes || '未指定范围'}；${rule.markdownOnly ? '仅显示' : rule.promptOnly ? '仅提示词' : '通用'}；深度 ${rule.minDepth ?? '不限'}—${rule.maxDepth ?? '不限'}；编辑时运行：${rule.runOnEdit ? '是' : '否'}；表达式宏：${['不替换','替换','转义后替换'][rule.substituteRegex]}。`),
            (rule.promptOnly && !rule.markdownOnly) || (rule.minDepth != null && Number(rule.minDepth) > 0)
              ? el('p', { class: 'muted' }, '提示：此类「仅提示词 / 楼外历史楼层」规则会在组装发送给 AI 的提示词时按酒馆深度自动执行，不会误伤当前正文阅读显示。')
              : null);
          const pop = popup(title + '详情', detailBody, [], 'source-popup');
          sourceSaveControls(pop.querySelector('.popup-heading'), detailBody, () => pop.close(), () => JSON.stringify(value) !== original, () => patch(value));
          pop.addEventListener('close', () => paint(detail), { once:true });
        }, { class:'source-arrow icon-button', 'aria-label':'查看正则：' + name(rule) });
        const tags = [];
        if (rule.promptOnly && !rule.markdownOnly) tags.push('仅提示词');
        else if (rule.markdownOnly && !rule.promptOnly) tags.push('仅显示');
        if (Array.isArray(rule.placement) && rule.placement.includes(1) && !rule.placement.includes(2)) tags.push('用户输入');
        if (rule.minDepth != null && Number.isFinite(Number(rule.minDepth)) && Number(rule.minDepth) > 0) tags.push(`楼外≥${rule.minDepth}层`);
        const labelNode = tags.length
          ? el('span', {}, name(rule), ...tags.map(t => el('span', { class: 'regex-scope-badge', title: '按酒馆作用域与深度自动分流：仅提示词/楼外规则作用于发给 AI 的上下文，仅显示规则作用于正文阅读。' }, t)))
          : name(rule);
        arrow.innerHTML = phoneIcon('arrow'); return choiceRow(check, labelNode, arrow);
      }) : el('p', {class:'muted'}, `此${character ? '角色' : '预设'}暂无正则。`));
      sourceMenuControls(menu, panel, body, () => JSON.stringify(draft) !== original, () => patch(draft));
      menu.onSourceClose = () => paint(detail);
    };
    const refresh = async () => {
      const currentRequest = ++request, preset = state.settings.preset;
      caption.textContent = '正在读取…'; panel.replaceChildren();
      try {
        const detail = character ? catalog.characterSources || {key:'',name:'',rules:[]} : await host.presetRegexDetail(preset);
        if (currentRequest === request && row.isConnected) paint(detail);
      } catch(error) {
        if (currentRequest !== request || !row.isConnected) return;
        caption.textContent = '读取失败'; panel.append(el('p', {class:'muted'}, '读取失败，请刷新酒馆资料。')); report(error, '读取' + title);
      }
    };
    if (!character) refreshRegexOptions = refresh;
    queueMicrotask(refresh);
    return row;
  }
  function editPersona() {
    action(async () => {
      const s = state.settings;
      let following = s.personaMode !== 'custom';
      const initial = following ? await host.personaDetail() : { name: s.customPersonaName, description: s.customPersonaDescription };
      const name = el('input', { value: initial.name, maxlength: 120, onInput: () => { following = false; } });
      const description = el('textarea', { value: initial.description, rows: 8, maxlength: 50000, onInput: () => { following = false; } });
      let pop;
      pop = popup('当前面具', el('div', {}, label('面具名字', name), label('面具内容', description), el('p', { class: 'muted' }, '保存后用于新番外，已有番外保留原有人设。')),
        [button('读取当前面具', () => action(async () => {
          const persona = await host.personaDetail(); following = true; name.value = persona.name; description.value = persona.description;
          s.personaMode = 'current'; s.customPersonaName = ''; s.customPersonaDescription = ''; catalog.currentPersona = persona.name;
          await persist(); render(); notify('已恢复跟随酒馆当前面具。');
        }), { class: 'outline' }), button('保存面具', () => action(async () => {
          if (!name.value.trim()) throw new Error('请填写面具名字。');
          s.personaMode = following ? 'current' : 'custom'; s.customPersonaName = following ? '' : name.value.trim(); s.customPersonaDescription = following ? '' : description.value;
          await persist(); pop.close(); render(); notify('面具已保存，后续新番外使用此人设。');
        }), { class: 'primary' })]);
    });
  }
  function stickerLibrary() {
    const grid = el('div', { class: 'sticker-grid', 'aria-label': '表情包缩略图' });
    const thumbnail = (item, className = 'sticker-thumbnail') => {
      const fallback = el('span', { class: 'sticker-image-fallback' }, (item.name || '未命名').slice(0, 2));
      const url = safeStickerUrl(item.url);
      const image = url ? el('img', { src: host.previewImage?.(url) || url, alt: item.name || '表情包', loading: 'lazy', referrerpolicy: 'no-referrer', onLoad: () => { fallback.hidden = true; }, onError: e => { e.target.hidden = true; fallback.hidden = false; } }) : null;
      return el('span', { class: className }, fallback, image);
    };
    async function commitStickers(patch) {
      clearTimeout(saveTimer);
      const next = { ...state, settings: { ...state.settings, ...patch } };
      // Debounced/generation saves wait until the image transaction commits,
      // then capture the current state instead of queuing the old catalogue.
      imageCommit = store.save(next).then(() => { Object.assign(state.settings, patch); });
      try { await imageCommit; } finally { imageCommit = null; }
    }
    function batchEditor() {
      const draft = state.settings.stickerBatchDraft;
      if (!draft?.items?.length) return;
      let pop;
      const body = el('div', { class: 'sticker-batch-body' });
      const feedback = el('p', { role: 'alert', class: 'sticker-editor-error' });
      const drawEditor = () => {
        const i = Math.max(0, Math.min(draft.items.length - 1, draft.selected || 0)), item = draft.items[i]; draft.selected = i;
        const choose = n => { draft.selected = n; scheduleSave(); drawEditor(); };
        const field = (title, key, max) => label(title, el(key === 'description' ? 'textarea' : 'input', { value: item[key], maxlength: max, rows: 3, onInput: e => { item[key] = e.target.value; scheduleSave(); } }));
        body.replaceChildren(el('div', { class: 'sticker-batch-picks', role: 'group', 'aria-label': '待添加的表情包' }, draft.items.map((row, n) => button(thumbnail(row), () => choose(n), { 'aria-label': `填写第 ${n + 1} 张表情包`, 'aria-pressed': n === i }))),
          el('p', { class: 'muted' }, `第 ${i + 1} / ${draft.items.length} 张`), field('表情包名字', 'name', 120), field('描述', 'description', 1000),
          el('div', { class: 'actions' }, button('上一张', () => choose(i - 1), { disabled: i === 0 }), button('下一张', () => choose(i + 1), { disabled: i === draft.items.length - 1 })));
      };
      drawEditor();
      pop = popup('添加表情包', el('div', {}, body, feedback), [button('关闭', () => pop.close()), button('保存全部', () => action(async () => {
        feedback.textContent = '';
        const names = new Set(state.settings.stickers.map(item => item.name.trim()));
        const items = draft.items.map(item => ({ name: item.name.trim(), url: safeStickerUrl(item.url), description: item.description.trim() }));
        for (let i = 0; i < items.length; i++) {
          if (!items[i].name || !items[i].url || names.has(items[i].name)) {
            draft.selected = i; drawEditor(); feedback.textContent = !items[i].name ? '请填写表情包名字。' : !items[i].url ? '这张图片无法读取，请重新选择。' : '已有同名表情包，请换一个名字。'; return;
          }
          names.add(items[i].name);
        }
        if (state.settings.stickers.length + items.length > 500) { feedback.textContent = '最多保存 500 个表情包。'; return; }
        body.inert = true;
        try { await commitStickers({ stickers: [...state.settings.stickers, ...items], stickerBatchDraft: null }); pop.close(); draw(); }
        catch (error) { feedback.textContent = error.message; }
        finally { body.inert = false; }
      }), { class: 'primary' })]);
    }
    const editSticker = index => {
      if (index === null && state.settings.stickerBatchDraft?.items?.length) { batchEditor(); return; }
      const old = state.settings.stickerDraft;
      const draft = old && old.index === index ? old : { index, item: { ...(index === null ? { name: '', url: '', description: '' } : state.settings.stickers[index]) } };
      state.settings.stickerDraft = draft; scheduleSave();
      const control = (key, max, placeholder, attrs = {}) => el(key === 'description' ? 'textarea' : 'input', { value: key === 'url' && localStickerUrl(draft.item.url) ? '' : draft.item[key], maxlength: max, rows: key === 'description' ? 3 : null, placeholder, onInput: e => { draft.item[key] = e.target.value; scheduleSave(); }, ...attrs });
      const field = (title, key, max, placeholder) => label(title, control(key, max, placeholder));
      const feedback = el('p', { role: 'alert', class: 'sticker-editor-error' });
      const invalid = message => { feedback.textContent = message; throw new Error(message); };
      let pop;
      const upload = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp', multiple: index === null, hidden: true, onChange: e => action(async () => {
        const files = Array.from(e.target.files || []); e.target.value = ''; if (!files.length) return;
        feedback.textContent = '正在读取图片…'; pop.inert = true;
        try {
          if (index !== null && files.length !== 1) throw new Error('修改表情包时请选择一张图片。');
          const items = await readStickerFiles(files);
          if (disposed) return;
          if (index === null) {
            await commitStickers({ stickerBatchDraft: { items, selected: 0 } }); pop.close(); batchEditor();
          } else {
            const next = { ...draft, item: { ...draft.item, url: items[0].url } };
            await commitStickers({ stickerDraft: next }); pop.close(); editSticker(index);
          }
        } catch (error) { feedback.textContent = error.message; }
        finally { pop.inert = false; }
      }) });
      const imageId = 'sticker-image-' + id();
      const imageField = el('div', { class: 'field' },
        el('div', { class: 'sticker-image-heading' }, el('label', { class: 'field-label', for: imageId }, '图片地址'), button('本地上传', () => upload.click(), { class: 'text-button' })),
        control('url', 4000, localStickerUrl(draft.item.url) ? '填写新直链可替换本地图片' : 'https://…', { id: imageId, 'aria-label': '图片地址' }), upload);
      pop = popup(index === null ? '添加表情包' : '修改表情包', el('div', {}, field('表情包名字', 'name', 120, '猫猫点头'), imageField, localStickerUrl(draft.item.url) ? thumbnail(draft.item) : null, field('描述', 'description', 1000, '开心地赞同、答应对方'), feedback),
        [button('取消', () => { pop.close(); draw(); }), button('保存', () => action(async () => {
          const item = { name: draft.item.name.trim(), url: safeStickerUrl(draft.item.url.trim()), description: draft.item.description.trim() };
          feedback.textContent = '';
          if (!item.name) return invalid('请填写表情包名字。');
          if (!item.url) return invalid('请填写 HTTP(S) 图片直链或选择本地图片。');
          if (state.settings.stickers.some((row, i) => i !== index && row.name.trim() === item.name)) return invalid('已有同名表情包，请换一个名字。');
          if (index === null && state.settings.stickers.length >= 500) return invalid('最多保存 500 个表情包。');
          const stickers = [...state.settings.stickers]; if (index === null) stickers.push(item); else stickers[index] = item;
          await commitStickers({ stickers, stickerDraft: null }); pop.close(); draw();
        }), { class: 'primary' })]);
      pop.addEventListener('close', draw, { once: true });
    };
    const inspectSticker = (index, anchor) => {
      const item = state.settings.stickers[index];
      const menu = el('div', { class: 'sticker-menu', popover: 'auto', role: 'group', 'aria-label': '表情包操作' });
      const close = () => { menu.hidePopover(); menu.remove(); };
      menu.append(button('编辑', () => { close(); editSticker(index); }), button('删除', () => {
        close(); confirm('删除表情包', `确认删除“${item.name}”吗？`, async () => {
          state.settings.stickers.splice(index, 1);
          const draft = state.settings.stickerDraft;
          if (draft?.index === index) state.settings.stickerDraft = null;
          else if (draft?.index > index) draft.index--;
          await persist();
        });
      }));
      dialog.append(menu); menu.showPopover();
      const rect = anchor.getBoundingClientRect(), box = menu.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(rect.left + rect.width / 2 - box.width / 2, innerWidth - box.width - 8)) + 'px';
      menu.style.top = Math.max(8, rect.bottom + box.height + 8 < innerHeight ? rect.bottom + 6 : rect.top - box.height - 6) + 'px';
      menu.addEventListener('toggle', e => { if (e.newState === 'closed') menu.remove(); });
      menu.querySelector('button').focus({ preventScroll: true });
    };
    const add = button('添加表情包', () => editSticker(null), { class: 'text-button' });
    const draw = () => {
      grid.replaceChildren(...state.settings.stickers.map((item, index) => {
        const tile = button('', e => inspectSticker(index, e.currentTarget), { class: 'sticker-tile', title: item.name || '未命名表情包', 'aria-label': '查看表情包：' + (item.name || '未命名') });
        tile.append(thumbnail(item)); return tile;
      }));
    };
    draw();
    return el('section', { class: 'settings-group sticker-library' }, el('div', { class: 'page-heading' }, el('h2', {}, '小手机表情包'), add), grid);
  }
  function syncCopies() {
    let pop;
    const copies=state.stories.filter(story=>story.syncConflict);
    const scripts=state.scripts.filter(script=>script.syncConflict);
    pop=popup('同步保留的副本',el('div',{},copies.map(story=>el('div',{class:'actions'},el('span',{},story.title),button('查看',()=>{
      if(!story.chapters.length){popup('保留的番外设定',label('番外设定',el('textarea',{rows:10,value:story.prompt,readonly:true})));return;}
      pop.close();storyId=story.id;chapterIndex=0;tab='generate';render();
    }))),scripts.map(script=>el('div',{class:'actions'},el('span',{},script.title),button('查看',()=>{pop.close();viewScript(script);}))),
    !copies.length&&!scripts.length?el('p',{},'目前没有需要查看的副本。'):null));
  }
  function syncPanel() {
    const recovery=()=>action(async()=>{
      const saved=await store.syncRecovery();
      if(!saved){notify('还没有同步前备份。');return;}
      download(libraryBackup(saved),`瞬息-同步前备份-${Date.now()}.zip`,'application/zip');
    });
    return el('div',{},
      el('label',{class:'check-row'},el('input',{type:'checkbox','aria-label':'使用期间自动同步',checked:state.settings.autoSync===true,disabled:!sync,onChange:e=>{
        state.settings.autoSync=e.target.checked;
        autoSync?.pause();scheduleSave();
        if(state.settings.autoSync){autoSync?.status('空闲后检查服务器更新。');autoSync?.wake();}
        refreshSyncStatus(sync.status);
      }}),'使用期间自动同步'),
      el('div',{class:'actions'},button('上传到云端',()=>sync?.run('upload'),{disabled:!sync}),button('从云端下载',()=>sync?.run('download'),{disabled:!sync}),button('查看保留副本',syncCopies),button('下载同步前备份',recovery)),
      el('p',{class:'muted','data-sync-status':true,role:'status',hidden:!syncStatusText()},syncStatusText()));
  }
  function openPromptViewer(initialScope = 'auto') {
    openPromptViewerModal({
      initialScope,
      getState: () => state,
      getCurrentStory: current,
      getCatalog: () => catalog,
      host,
      popup,
      notify,
      onPromptSourceChange: listener => {
        promptSourceListeners.add(listener);
        return () => promptSourceListeners.delete(listener);
      },
    });
  }

  function settingsPage() {
    const s = state.settings;
    const update = (key, value) => { s[key] = value; host.syncSettings?.(s); scheduleSave(); notifyPromptSourceChanged(); };
    const settingNumber = (title, key, min, max, hint) => label(title, el('input', { type: 'number', min, max, value: s[key], onInput: e => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v) && v >= min && v <= max) update(key, Math.floor(v)); }, onChange: e => { const v = Number(e.target.value); if (!Number.isFinite(v) || v < min || v > max) { e.target.value = s[key]; return notify(`${title}需在 ${min}–${max} 之间。`, true); } update(key, Math.floor(v)); } }), hint);
    const keyInput = el('input', { type: 'password', autocomplete: 'off', value: host.getKey(), placeholder: 'API Key', onInput: e => { try { host.setKey(e.target.value.trim()); } catch (error) { report(error); } } });
    const apiActions = el('div', { class:'api-actions' });
    const connectionStatus = el('small', { class:'model-status', role:'status', 'data-connection-status':true });
    const connectionKey=()=>JSON.stringify([s.apiMode,s.endpoint,s.model]);
    const testConnection = button('测试连接', () => action(async () => {
      if (task) throw new Error('请先完成当前生成。');
      const tested=connectionKey();testConnection.disabled=true;
      connectionStatus.textContent='正在测试连接…';
      try {
        await probeConnection(host,s);
        connectionStatus.textContent=connectionKey()===tested?'连接测试成功。':'连接设置已改变，请重新测试。';
      } catch(error) {
        report(error,'测试连接');
        connectionStatus.textContent=connectionKey()===tested?state.errors[0].message:'连接设置已改变，请重新测试。';
      } finally { testConnection.disabled=false; }
    }), { class:'outline' });
    const apiFields = el('div');
    const refreshApiFields = () => {
      apiActions.replaceChildren(testConnection);
      if (s.apiMode !== 'independent') { apiFields.replaceChildren(el('p', { class: 'muted' }, '支持酒馆 Chat Completion 连接。即使酒馆正在生成正文，也可直接读取上下文并生成番外。')); return; }
      const modelsArea = el('div');
      const refreshModels = () => {
        const values = s.modelsEndpoint === s.endpoint ? [...s.models] : [];
        if (s.model && !values.includes(s.model)) values.unshift(s.model);
        modelsArea.replaceChildren(dropdownField('模型', singleChoice('选择模型', [{ value: '', label: values.length ? '请选择模型' : '请先拉取模型' }, ...values.map(value => ({ value, label: value }))], s.model, value => update('model', value))));
      };
      const fetchModels = button('拉取模型', async () => {
        const endpoint = s.endpoint, controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30000);
        fetchModels.disabled = true; fetchModels.textContent = '拉取中…'; modelStatus.textContent = '';
        try {
          const models = await host.listModels(endpoint, { signal: controller.signal });
          if (s.endpoint !== endpoint) return;
          s.models = models; s.modelsEndpoint = endpoint;
          if (!models.includes(s.model)) s.model = '';
          await persist(); refreshModels(); modelStatus.textContent = '已拉取 ' + models.length + ' 个模型，请选择。';
        } catch (error) { if (error.name === 'AbortError') error = new Error('拉取模型超时，请稍后重试。'); report(error, '拉取模型'); modelStatus.textContent = state.errors[0].message; }
        finally { clearTimeout(timer); fetchModels.disabled = false; fetchModels.textContent = '拉取模型'; }
      }, { class: 'outline' });
      const modelStatus = el('small', { class: 'model-status', 'aria-live': 'polite' });
      refreshModels();
      apiActions.replaceChildren(fetchModels, testConnection);
      apiFields.replaceChildren(el('div', { class: 'form-grid' }, label('API 地址', el('input', { type: 'url', placeholder: 'https://example.com/v1', value: s.endpoint, onInput: e => { update('endpoint', e.target.value); s.model = ''; refreshModels(); scheduleSave(); } })), label('API 密钥', keyInput, '密钥保存在当前浏览器，不进入番外、主题或备份。'), modelsArea), modelStatus);
    };
    const apiChoice = singleChoice('生成连接', [{ value: 'main', label: '跟随主 API · 复用酒馆当前连接（支持生成中并发）' }, { value: 'independent', label: '独立 API · 可与正文同时请求' }], s.apiMode, value => { update('apiMode', value); refreshApiFields(); });
    refreshApiFields();
    const restore = el('input', { type: 'file', accept: '.json,.zip,application/json,application/zip', hidden: true, onChange: e => action(async () => {
      const file = e.target.files?.[0]; if (!file) return;
      const incoming = limitDraftStories(await restoreLibraryBackup(file)); incoming.themes = incoming.themes.map(validateTheme);
      // Restoring a different device's backup must never opt this device in.
      for (const k of ['autoSync', 'autoTopUp', 'autoSummary', 'readBaiBaiMemory', 'memoryPluginSource', 'memoryEnableRecall', 'memorySummaryFloors', 'memoryInjectPosition', 'memoryInjectRole', 'memoryInjectDepth', 'memoryInjectAnchor', 'continuationGenType', 'thinkTags', 'readerFontSize', 'readerLineHeight', 'autoRetryEnabled', 'autoRetryMaxCount', 'autoRetryMinLength', 'autoRetryDelay', 'autoRetryTimeout', 'autoRetryTailEnabled', 'autoRetryTailPattern', 'autoRetryMainChat']) {
        if (Object.hasOwn(state.settings, k)) incoming.settings[k] = state.settings[k];
        else delete incoming.settings[k];
      }
      confirm('恢复备份', `将替换当前资料库为 ${incoming.stories.length} 篇番外、${incoming.scripts.length} 份剧本、${incoming.categories.length} 个分类。恢复前会自动下载当前备份。`, async () => {
        if (task) throw new Error('请先停止生成再恢复备份。');
        download(libraryBackup(state,store.health), `瞬息-恢复前备份-${Date.now()}.zip`, 'application/zip');
        await store.save(incoming,{syncMeta:null}); state = incoming; storyId = state.stories[0]?.id || null; root.dataset.theme = launcher.dataset.theme = state.settings.theme; launcher.hidden = !state.settings.launcherEnabled; nativePanel?.sync(state.settings.launcherEnabled); render(); notify('备份已恢复。');
      });
    }) });
    const runHotReload = () => action(async () => {
      if (task) throw new Error('请先停止当前生成任务，再热重载插件。');
      if (typeof globalThis.__shunxiHotReload__ !== 'function') {
        throw new Error('当前入口不支持插件内热重载，请手动更新扩展后重试。');
      }
      notify('正在仅热重载瞬息插件（不会刷新酒馆）…');
      await globalThis.__shunxiHotReload__({ reopenTab: tab, forceOpen: dialog.open });
    });
    const ctxDiag = s.readContext && typeof host.readContextSnapshot === 'function' ? host.readContextSnapshot(s) : null;
    return el('section', { class: 'page settings-page' }, el('div', { class: 'page-heading' }, el('h1', {}, '设置', el('small', { class: 'muted', style: 'font-size:12px;font-weight:400;margin-left:8px' }, `v${VERSION}`)), el('div', { style: 'display:flex;gap:8px;align-items:center' }, button('热重载插件', runHotReload, { class: 'text-button', title: '仅清理瞬息自身缓存并重新加载插件界面，不会刷新或重启酒馆' }), button('刷新酒馆资料', () => refreshCatalog(), { class: 'text-button' }))),
      el('section', { class: 'settings-group' }, el('h2', {}, '人物与资料'),
        el('div', { class: 'sources-compact' }, sourceRow('当前角色', el('div', { class: 'source-text' }, el('strong', {}, catalog.currentCharacter || '未打开角色聊天'))),
          sourceRow('当前面具', el('div', { class: 'source-text persona-current' }, el('strong', {}, s.personaMode === 'custom' ? s.customPersonaName || '我' : catalog.currentPersona || '我'), (() => { const arrow = button('', editPersona, { class: 'source-arrow icon-button', 'aria-label': '编辑当前面具' }); arrow.innerHTML = phoneIcon('arrow'); return arrow; })())),
          sourceSelector('preset'), regexSelector(), regexSelector('character'), sourceSelector('book')),
        el('div', { class: 'context-row' }, el('label', { class: 'check-row' }, el('input', { type: 'checkbox', checked: s.readContext, onChange: e => { update('readContext', e.target.checked); queueMicrotask(() => { if (!disposed && tab === 'settings') render(); }); } }), '读取正文上下文'),
          el('input', { type: 'number', min: 1, max: 100000, value: s.contextCount, disabled: !s.readContext, 'aria-label': '读取最近消息数', onInput: e => { const n = Math.floor(Number(e.target.value)); if (e.target.value !== '' && Number.isFinite(n) && n >= 1 && n <= 100000) update('contextCount', n); }, onChange: e => { update('contextCount', Math.min(100000, Math.max(1, Math.floor(Number(e.target.value)) || 10))); e.target.value = s.contextCount; queueMicrotask(() => { if (!disposed && tab === 'settings') render(); }); } }), el('small', {}, ctxDiag ? `条（当前可读取 ${ctxDiag.context.length}/${ctxDiag.nonEmpty} 条非空消息，酒馆 chat 共 ${ctxDiag.totalChat} 条）` : '条（无字符上限，正文生成中也可直接读取并生成番外）')),
        (() => {
          const memSource = normalizeMemorySource(s);
          const summaryFloors = s.memorySummaryFloors ?? 25;
          const enableRecall = s.memoryEnableRecall !== false;
          const bbInfo = host.inspectBaiBaiStatus?.({ source: memSource, maxSummaryFloors: summaryFloors }) || { available: false, ready: false, text: '生成时自动检测柏宝书（STBaiBaiBook）或千千结（qqj_v3_public_bridge_v1）' };
          const openMemoryInspector = () => {
            openMemoryInspectorModal({
              getState: () => state,
              getCurrentStory: current,
              getCatalog: () => catalog,
              host,
              popup,
              notify,
            });
          };

          const sourceSelect = el('select', {
            'aria-label': '选择记忆插件来源',
            onChange: e => {
              const val = e.target.value;
              update('memoryPluginSource', val);
              update('readBaiBaiMemory', val !== 'off');
              queueMicrotask(() => { if (!disposed && tab === 'settings') render(); });
            },
          },
            el('option', { value: 'auto', selected: memSource === 'auto' }, '自动检测（优先有数据的插件）'),
            el('option', { value: 'myriad_knots', selected: memSource === 'myriad_knots' }, '仅千千结（含千事主线 / 人物关系 / 召回）'),
            el('option', { value: 'baibai', selected: memSource === 'baibai' }, '仅柏宝书（含状态 / 主线 / 人物 / 召回）'),
            el('option', { value: 'both', selected: memSource === 'both' }, '同时调用千千结 + 柏宝书'),
            el('option', { value: 'off', selected: memSource === 'off' }, '关闭记忆插件读取')
          );

          const injectCfg = normalizeMemoryInjectConfig(s);
          const injectPosSelect = el('select', {
            'aria-label': '选择记忆注入位置',
            disabled: memSource === 'off',
            onChange: e => { update('memoryInjectPosition', e.target.value); queueMicrotask(() => { if (!disposed && tab === 'settings') render(); }); },
          },
            el('option', { value: 'top', selected: injectCfg.position === 'top' }, '最前（所有系统提示之前）'),
            el('option', { value: 'before_char', selected: injectCfg.position === 'before_char' }, '角色定义前（世界书 before 后）'),
            el('option', { value: 'after_char', selected: injectCfg.position === 'after_char' }, '角色定义后 / 世界书 after 前（推荐）'),
            el('option', { value: 'after_wi_after', selected: injectCfg.position === 'after_wi_after' }, '世界书 after 后'),
            el('option', { value: 'before_history', selected: injectCfg.position === 'before_history' }, '对话历史前（chatHistory 开头）'),
            el('option', { value: 'before_preset', selected: injectCfg.position === 'before_preset' }, '指定预设条目之前'),
            el('option', { value: 'after_preset', selected: injectCfg.position === 'after_preset' }, '指定预设条目之后'),
            el('option', { value: 'in_chat', selected: injectCfg.position === 'in_chat' }, '对话内按深度插入（@D）')
          );
          const needAnchor = injectCfg.position === 'before_preset' || injectCfg.position === 'after_preset';
          const injectAnchorSelect = needAnchor ? (() => {
            const sel = el('select', {
              'aria-label': '选择锚点预设条目',
              disabled: memSource === 'off',
              onChange: e => { update('memoryInjectAnchor', e.target.value); },
            }, el('option', { value: '' }, '正在读取当前预设条目…'));
            Promise.resolve().then(() => host.presetDetail?.(s.preset)).then(detail => {
              const items = (detail?.prompts || []).filter(p => p.id && p.id !== 'chatHistory');
              const opts = [el('option', { value: '', selected: !injectCfg.anchorId }, items.length ? '请选择锚点条目' : '当前预设无可选条目')];
              for (const item of items) {
                const labelText = `${item.enabled ? '' : '[关] '}${item.name || item.id}${item.marker ? ' (占位)' : ''}`;
                opts.push(el('option', { value: item.id, selected: injectCfg.anchorId === item.id }, labelText));
              }
              if (injectCfg.anchorId && !items.some(p => p.id === injectCfg.anchorId)) {
                opts.push(el('option', { value: injectCfg.anchorId, selected: true }, `已选：${injectCfg.anchorId}（不在当前预设）`));
              }
              sel.replaceChildren(...opts);
            }).catch(() => {
              sel.replaceChildren(el('option', { value: injectCfg.anchorId || '', selected: true }, injectCfg.anchorId ? `已选：${injectCfg.anchorId}` : '读取预设条目失败'));
            });
            return sel;
          })() : null;
          const injectRoleSelect = el('select', {
            'aria-label': '选择记忆消息角色',
            disabled: memSource === 'off',
            style: 'width:auto;min-width:110px',
            onChange: e => { update('memoryInjectRole', e.target.value); queueMicrotask(() => { if (!disposed && tab === 'settings') render(); }); },
          },
            el('option', { value: 'system', selected: injectCfg.role === 'system' }, 'System'),
            el('option', { value: 'user', selected: injectCfg.role === 'user' }, 'User'),
            el('option', { value: 'assistant', selected: injectCfg.role === 'assistant' }, 'Assistant')
          );
          const injectDepthInput = injectCfg.position === 'in_chat' ? el('label', { style: 'display:inline-flex;align-items:center;gap:4px', title: '距离对话末尾的楼层深度（0 = 最末尾，4 = 倒数第 4 条前）' },
            '深度 @D',
            el('input', {
              type: 'number',
              min: 0,
              max: 100,
              value: injectCfg.depth,
              disabled: memSource === 'off',
              'aria-label': '记忆插入深度',
              onChange: e => {
                const n = Math.min(100, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                update('memoryInjectDepth', n);
                e.target.value = n;
              },
            })
          ) : null;

          return el('div', { style: 'margin-top:10px' },
            sourceRow('记忆插件', sourceSelect),
            sourceRow('注入位置', injectPosSelect),
            injectAnchorSelect ? sourceRow('锚点条目', injectAnchorSelect) : null,
            el('div', { class: 'context-row', style: 'margin-top:6px' },
              el('label', { style: 'display:inline-flex;align-items:center;gap:6px' }, '角色', injectRoleSelect),
              injectDepthInput,
              el('label', { class: 'check-row', title: '从直发楼层窗口之前的更早楼层中，根据番外要求/话题自动召回重要前情、约定与伏笔' }, el('input', {
                type: 'checkbox',
                checked: enableRecall,
                disabled: memSource === 'off',
                onChange: e => { update('memoryEnableRecall', e.target.checked); render(); },
              }), '启用窗口外记忆召回'),
              el('label', { style: 'display:inline-flex;align-items:center;gap:4px', title: '直接完整发送的最近记忆楼层数；在此之前的更早楼层将自动作为召回候选池' },
                '直发最近',
                el('input', {
                  type: 'number',
                  min: 0,
                  max: 100000,
                  value: summaryFloors,
                  disabled: memSource === 'off',
                  'aria-label': '直接发送的最近记忆楼层数',
                  onChange: e => {
                    const raw = e.target.value;
                    const n = raw === '' ? 0 : Math.min(100000, Math.max(0, Math.floor(Number(raw) || 0)));
                    update('memorySummaryFloors', n);
                    e.target.value = n;
                    render();
                  },
                }),
                '楼'
              ),
              button('查看已调用记忆', openMemoryInspector, { class: 'outline', disabled: memSource === 'off', title: '查看当前直接发送的最近楼层、从更早楼层召回的内容、人物关系与主线事项' }),
              el('small', { style: 'flex-basis:100%' }, memSource === 'off' ? '已关闭记忆插件读取' : `${bbInfo.text}（逻辑：直发最近 X 楼记忆；在此之前更早的楼层若开启召回，将按话题关键词从历史池中精准召回前情、约定与主线）`)
            )
          );
        })()),
      el('section', { class: 'settings-group' }, el('h2', {}, '生成参数'),
        el('div', { class: 'parameter-pair' }, settingNumber('目标正文字数', 'words', 100, 100000), settingNumber('目标消息条数', 'targetMessages', 1, 10000)),
        el('div', { style: 'margin:8px 0 12px' }, sourceRow('新一节类型', el('select', {
          'aria-label': '续写新一节时的酒馆请求类型',
          onChange: e => { update('continuationGenType', e.target.value); render(); },
        },
          el('option', { value: 'normal', selected: (s.continuationGenType || 'normal') !== 'continue' }, '新楼层 (normal) · 推荐默认，按酒馆新消息触发'),
          el('option', { value: 'continue', selected: s.continuationGenType === 'continue' }, '续写模式 (continue) · 严格按酒馆 continue 触发')
        ))),
        el('small', { class: 'shared-hint' }, '「新一节类型」仅作用于新开第 N+1 节，严格遵循酒馆原生触发语义（normal 只触发 normal，continue 只触发 continue）；字数不足自动补写与顺延尾节始终固定为 continue。可自由开关「字数／条数不足时自动补写」：开启时未达目标会自动多轮补足，关闭时单轮生成即直接完成。'),
        el('div', { class: 'parameter-pair reply-parameters' }, settingNumber('最大回复token', 'maxTokens', 128, 1000000), el('div', { style: 'display:flex;flex-wrap:wrap;gap:14px;align-items:center' }, el('label', { class: 'stream-setting' }, el('input', { type: 'checkbox', checked: s.stream, onChange: e => update('stream', e.target.checked) }), el('span', {}, '流式传输')), el('label', { class: 'stream-setting' }, el('input', { type: 'checkbox', checked: s.autoTopUp === true, onChange: e => { update('autoTopUp', e.target.checked); render(); } }), el('span', {}, '字数／条数不足时自动补写')), el('label', { class: 'stream-setting' }, el('input', { type: 'checkbox', checked: s.autoSummary === true, onChange: e => { update('autoSummary', e.target.checked); render(); } }), el('span', {}, '每满10节自动总结剧情')))),
        label('思维链标签（用于隐藏正文内思考块并收纳至阅读区顶部折叠栏）', el('input', { value: s.thinkTags || 'thinking, think, cot, chain_of_thought, thought', maxlength: 500, placeholder: '例如：<thinking>, <think>, <cot>, <构思>', onInput: e => update('thinkTags', e.target.value.trim()) }), '支持直接填 <thinking>、<think> 或标签名，多个用逗号分隔；也可在阅读页顶部点击「💭 思维链标签」快捷修改。'),
        el('div', { class: 'actions', style: 'margin-top:8px' }, button('打开提示词查看器', () => openPromptViewer(), { class: 'outline' }))),
      (() => {
        const retryStatusBox = el('div', { class: 'shield-status-box' });
        const refreshRetryBox = () => {
          const rt = host.getAutoRetryState ? host.getAutoRetryState(s) : getAutoRetryRuntimeState(s);
          retryStatusBox.replaceChildren(
            el('div', {}, `断流与失败自动重roll：${rt.isEnabled ? `已开启（最大重试 ${rt.maxRegenCount} 次 | 最短回复 ${rt.minTokenLength} 字 | 延迟 ${rt.retryDelay}ms | 超时 ${rt.requestTimeout > 0 ? rt.requestTimeout + 'ms' : '不限时'}）` : '已关闭'}`),
            el('div', {}, `运行统计：当前重试 ${rt.regenCount}/${rt.maxRegenCount} · 累计自动重roll ${rt.totalRetriesTriggered || 0} 次（成功挽回 ${rt.totalSuccessAfterRetry || 0} 次） · API 末尾检测：${rt.inputTailEnabled ? '开启' : '关闭'} · 酒馆主聊天联动：${rt.mainChatEnabled ? '开启' : '关闭'}`)
          );
        };
        refreshRetryBox();
        return el('section', { class: 'settings-group' },
          el('h2', {}, '断流与请求失败自动重roll (13.0)'),
          el('label', { class: 'check-row' }, el('input', {
            type: 'checkbox',
            checked: s.autoRetryEnabled !== false,
            onChange: e => {
              update('autoRetryEnabled', e.target.checked);
              host.syncSettings?.(s);
              refreshRetryBox();
              render();
            },
          }), '启用断流／请求失败／空回复／回复过短自动重roll（生成番外、续写、补写遇到断流或空回复时自动重发）'),
          el('div', { class: 'parameter-pair', style: 'margin-top:12px' },
            settingNumber('最大重试次数', 'autoRetryMaxCount', 1, 20, '连续失败超过此次数将停止自动重试（默认 3 次）'),
            settingNumber('最小回复长度（字符）', 'autoRetryMinLength', 0, 50000, '有效回复低于此长度自动重roll，设为 0 禁用过短检测（默认 50）')
          ),
          el('div', { class: 'parameter-pair' },
            settingNumber('重试延迟（毫秒）', 'autoRetryDelay', 0, 60000, '触发重试前的等待时间（默认 600ms）'),
            settingNumber('超时自动重试（毫秒）', 'autoRetryTimeout', 0, 1800000, '默认 0（不设超时，兼容 FC 3–5 分钟等待）；可按需设为 360000（6分钟）')
          ),
          el('label', { class: 'check-row' }, el('input', {
            type: 'checkbox',
            checked: s.autoRetryTailEnabled === true,
            onChange: e => {
              update('autoRetryTailEnabled', e.target.checked);
              host.syncSettings?.(s);
              refreshRetryBox();
            },
          }), '启用 API 请求内容末尾文本匹配检测（仅当 API 请求末尾匹配下方文本时才触发自动重roll）'),
          label('API 请求末尾检测文本（选填）', el('textarea', {
            rows: 2,
            value: s.autoRetryTailPattern || '',
            placeholder: '输入要检测的 API 请求内容末尾特征文本（忽略空白与换行差异）',
            onInput: e => {
              update('autoRetryTailPattern', e.target.value.trim().slice(0, 5000));
              host.syncSettings?.(s);
            },
          }), '留空或不勾选上方开关时，默认对所有番外生成与续写生效。'),
          el('label', { class: 'check-row' }, el('input', {
            type: 'checkbox',
            checked: s.autoRetryMainChat === true,
            onChange: e => {
              update('autoRetryMainChat', e.target.checked);
              host.syncSettings?.(s);
              refreshRetryBox();
            },
          }), '同时接管酒馆主聊天窗口的断流自动重发（若已在酒馆助手启用独立 13.0 脚本，请勿重复勾选）'),
          retryStatusBox,
          el('div', { class: 'actions' },
            button('打开重roll日志', openAutoRetryConsole, { class: 'outline' }),
            button('配置重roll参数', openAutoRetrySettingsModal, { class: 'outline' }),
            button('强制停止重试与生成', () => {
              if (host.forceStopAutoRetry) host.forceStopAutoRetry();
              else forceStopAutoRetry();
              stop();
              refreshRetryBox();
              notify('已强制停止所有自动重roll与当前生成。');
            }, { class: 'text-button' }),
            button('刷新统计', refreshRetryBox, { class: 'text-button' })
          )
        );
      })(),
      el('section', { class: 'settings-group' }, el('h2', {}, 'API'), dropdownField('生成连接', apiChoice), apiFields, apiActions, connectionStatus),
      stickerLibrary(),
      el('section', { class: 'settings-group' }, el('h2', {}, '备份'),
        el('div', { class: 'actions' }, button('分类导出', exportCategories), button('备份全部资料', () => action(async () => download(libraryBackup(state,store.health), `瞬息-备份-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip'))), button('恢复备份', () => restore.click(), { disabled: Boolean(task) })), restore,
        el('p', { class: 'muted' }, '请养成定期备份的习惯，重要修改前建议先备份全部资料。')),
      el('section', { class: 'settings-group' }, el('h2', {}, '云同步'), syncPanel()),
      el('section', { class: 'settings-group update-group' },
        el('h2', {}, '更新'),
        el('p', {}, `当前版本 · ${VERSION}`),
        el('p', { class: 'muted' }, '更新扩展后点击下方「热重载插件」，仅清理瞬息自身缓存并原地重建插件面板，不会刷新或重启酒馆。'),
        el('div', { class: 'actions', style: 'margin-top:8px' },
          button('检查更新', () => action(async () => { notify('正在检查更新…'); notify(await host.checkUpdate()); })),
          button('热重载插件', runHotReload, { class: 'outline', title: '仅清理瞬息自身缓存并重新加载插件，不刷新酒馆' })
        )
      ),
      el('section', { class: 'settings-group' }, el('h2', {}, '报错记录'), el('div', { class: 'error-list', 'aria-live': 'polite' }, errorRows())));
  }
  function exportCategories() {
    const choices = [...state.categories, { id: 'uncategorized', name: '未分类' }], selected = new Set(choices.map(c => c.id));
    let pop; pop = popup('按分类导出', el('div', {}, el('p', {}, 'ZIP 解压后按分类展示，同篇在多个分类下各保留一份。阅读文件不展示标签。'), el('div', { class: 'choice-list' }, choices.map(c => el('label', { class: 'check-row' }, el('input', { type: 'checkbox', checked: true, onChange: e => e.target.checked ? selected.add(c.id) : selected.delete(c.id) }), c.name))), el('small', {}, '导出 HTML 自带阅读样式；外部图片仍需网络。本功能不是完整备份。')), [button('取消', () => pop.close()), button('导出 ZIP', () => action(async () => {
      if (!selected.size) throw new Error('请至少选择一个分类。');
      const hasPhone = state.stories.some(st => st.saved && (st.chapters || []).some(ch => (ch.mode || st.mode) === 'phone')); const phoneCss = hasPhone ? await loadPhoneCss() : undefined; download(makeZip(categoryFiles(state, [...selected], phoneCss)), `瞬息-分类导出-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip'); pop.close(); notify('分类导出已开始下载。');
    }), { class: 'primary' })]);
  }
  function placeLauncher() {
    if (launcher.parentElement !== root) return; // The collector owns docked positioning.
    const position = state?.settings.launcher || {}, size = 32;
    const x = Math.max(8, Math.min(innerWidth - size - 8, position.x ?? innerWidth - size - 18));
    const y = Math.max(8, Math.min(innerHeight - size - 8, position.y ?? innerHeight * 0.65));
    launcher.style.left = `${x}px`; launcher.style.top = `${y}px`;
  }
  let drag = null, wasDragged = false;
  launcher.addEventListener('pointerdown', e => { if (!ready || e.button !== 0 || launcher.parentElement !== root) return; drag = { x: e.clientX, y: e.clientY, left: parseFloat(launcher.style.left), top: parseFloat(launcher.style.top) }; wasDragged = false; launcher.setPointerCapture(e.pointerId); });
  launcher.addEventListener('pointermove', e => { if (!drag || launcher.parentElement !== root) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) < 6 && !wasDragged) return; wasDragged = true; state.settings.launcher = { x: drag.left + dx, y: drag.top + dy }; placeLauncher(); });
  launcher.addEventListener('pointerup', () => { if (wasDragged) scheduleSave(); drag = null; });
  launcher.addEventListener('pointercancel', () => { drag = null; });
  launcher.addEventListener('click', e => { if (wasDragged) { e.stopImmediatePropagation(); e.preventDefault(); wasDragged = false; } }, true);
  const launcherObserver = new MutationObserver(() => {
    drag = null; wasDragged = false;
    if (launcher.parentElement === root) placeLauncher();
  });
  launcherObserver.observe(root, { childList: true });
  const flushInputs = () => { writeCheckpointNow(); };
  const onVisibilityChange = () => { if (document.visibilityState === 'hidden') { autoSync?.pause(); flushInputs(); if(store?.health.writable)saveWhenIdle().catch(report); } else autoSync?.wake(); };
  const onOnline = () => autoSync?.wake();
  const onOffline = () => { autoSync?.pause(); if(state?.settings.autoSync)autoSync?.status('网络已断开 · 有修改尚未同步时，将在联网并空闲后重试。'); };
  const beforeUnload = e => { flushInputs(); if (task || editing) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('resize', placeLauncher); window.addEventListener('beforeunload', beforeUnload);
  launcher.hidden = false;
  try { nativePanel = host.mountSettingsPanel?.({ enabled: !launcher.hidden, setEnabled: setLauncherEnabled, disabled: true }); } catch (error) { report(error); }
  try { wandEntry = host.mountWandEntry?.({ open }); } catch (error) { report(error); }
  window.addEventListener('pagehide', flushInputs); document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('online',onOnline);window.addEventListener('offline',onOffline);
  function syncStatusText(){
    if(!sync)return '';
    if(sync.running&&!sync.automatic)return sync.status.text;
    if(state.settings.autoSync){
      const text=autoSync?.text||'';
      if(/失败/.test(text))return text;
      if(/有修改尚未同步/.test(text))return '有修改尚未同步';
      return /^(正在|已自动同步)/.test(text)?text:'';
    }
    return sync.status.automatic||sync.status.kind==='idle'?'':sync.status.text;
  }
  const refreshSyncStatus = value => {
    if(!sync?.running&&!value.automatic&&autoSync){autoSync.text=value.text;}
    for(const node of shadow.querySelectorAll('[data-sync-status]')){const text=syncStatusText();node.textContent=text;node.hidden=!text;}
    // Prevent edits while awaiting the atomic commit. Closing/reloading still leaves
    // the last committed library or its pending-input journal recoverable.
    const busy=value.kind==='syncing'&&!value.automatic;content.inert=busy;nav.inert=busy;themeButton.disabled=busy;
    if(ready)applyReadOnly();
  };
  function initializeSync() {
  if(host.libraryRemote&&store.health.writable) {
    sync=new LibrarySync({store,remote:host.libraryRemote(),getState:()=>state,prepare:persist,
      canApply:()=>!disposed&&!task&&!editing&&!busyAction&&!shadow.querySelector('.popup[open]'),
      canApplyShared:shared=>{
        // Do not reload a running HTML game or scripted card when another device
        // updates this work. Other works can still merge without touching its frame.
        const page=panes.get('generate')?.page;
        const live=page?.querySelector('iframe.html-frame,iframe.prose-frame[sandbox*="allow-scripts"]');
        return !live||equalSync(current(),shared.stories.find(story=>story.id===storyId));
      },
      onStatus:refreshSyncStatus,onError:error=>report(error,'跨设备同步'),
      apply:async(shared,metadata,guard)=>{
        const changed=!equalSync(sharedState(state),shared),next=applyShared(state,shared);
        const recovery=changed||!await store.syncRecovery();
        await store.save(next,{syncMeta:metadata,recovery,...guard});
        state=next;
        if(!state.stories.some(story=>story.id===storyId))storyId=state.stories[0]?.id||null;
        chapterIndex=Math.min(chapterIndex,Math.max(0,(current()?.chapters.length||1)-1));
        root.dataset.theme=launcher.dataset.theme=state.settings.theme;themeButton.replaceChildren(windowIcon(state.settings.theme));
        if(changed&&!disposed)render(sync.automatic);
      }
    });
    let lastDirtySeq = -1, lastDirtyRev = -1, lastDirtyBase = undefined, lastDirtyResult = false;
    autoSync=new AutoSync({sync,enabled:()=>ready&&store.health.writable&&state.settings.autoSync===true,
      active:()=>!disposed&&dialog.open&&document.visibilityState!=='hidden'&&navigator.onLine!==false,
      idle:()=>store.persistedSequence===store.sequence&&!task&&!editing&&!busyAction&&!imageCommit&&!saveTimer&&!checkpointTimer&&!shadow.querySelector('.popup[open]')&&!openDropdowns.size&&!dialog.classList.contains('reading-fullscreen')&&!shadow.activeElement?.matches('textarea,input:not([type=checkbox]):not([type=radio]),select,[contenteditable],iframe'),
      dirty:()=>{
        const curBase = store.syncMeta?.base;
        if (store.sequence === lastDirtySeq && store.revision === lastDirtyRev && curBase === lastDirtyBase) return lastDirtyResult;
        lastDirtySeq = store.sequence;
        lastDirtyRev = store.revision;
        lastDirtyBase = curBase;
        lastDirtyResult = !equalSync(sharedState(state), curBase);
        return lastDirtyResult;
      },onStatus:()=>refreshSyncStatus(sync.status)});
    store.onSaved=()=>autoSync?.saved();
    autoSync.wake();
  }
  }
  function renderStartup() {
    if (disposed) return;
    nav.replaceChildren(); themeButton.disabled = true;
    const message = startupError ? errorRecord(startupError, '启动', host.getKey()).message : '正在读取资料…';
    content.replaceChildren(el('section', { class: 'page startup-page', 'aria-busy': !startupError },
      el('h1', {}, startupError ? '资料暂时无法打开' : '正在读取资料…'),
      startupError ? el('p', { class: 'startup-message', role: 'alert' }, message) : null,
      startupError ? el('p', { class: 'muted' }, '原资料不会被空白资料替换。请根据上面的原因处理后重试。') : null,
      startupError ? button('重试', () => initialize(), { class: 'outline' }) : null));
  }
  function initialize() {
    if (loading || ready || disposed) return loading;
    startupError = null; renderStartup();
    // Defer work until loading holds the promise, so repeated clicks share one attempt.
    loading = Promise.resolve().then(async () => {
      try {
        if (disposed) return;
        const setStartupPhase = text => {
          const h1 = content.querySelector('.startup-page h1');
          if (h1 && !startupError) h1.textContent = text;
        };
        if (stylesheet === null) {
          setStartupPhase('正在加载界面样式…');
          const cssAbort = new AbortController();
          const cssTimer = setTimeout(() => cssAbort.abort(), 5000);
          try {
            const response = await fetch(new URL(`../style.css?v=${encodeURIComponent(VERSION)}`, import.meta.url), { cache: 'no-store', signal: cssAbort.signal });
            if (!response.ok) throw new Error('瞬息样式文件加载失败，请检查扩展目录是否完整。');
            stylesheet = await response.text();
          } finally { clearTimeout(cssTimer); }
        }
        if (disposed) return;
        startupStyle.textContent = stylesheet;
        setStartupPhase('正在读取资料…');
        store = new LibraryStore(host.scope);
        store.onHealth=health=>{if(ready&&!health.writable){autoSync?.pause();task?.controller.abort();applyReadOnly();}};
        let loaded = await store.open();
        if (disposed) return;
        loaded.themes = (loaded.themes || []).flatMap(t => { try { return [validateTheme(t)]; } catch { return []; } });
        let needsInitialSave = false;
        const retained = limitDraftStories(loaded);
        if (retained !== loaded) { loaded = retained; needsInitialSave = true; }
        if (migrateStickerCatalogue(loaded.settings)) { needsInitialSave = true; }
        if (disposed) return;
        state = loaded; storyId = state.stories[0]?.id || null;
        if (state.editorDraft) {
          const saved = state.stories.find(story => story.id === state.editorDraft.storyId);
          const index = saved?.chapters.findIndex(ch => ch.id === state.editorDraft.chapterId) ?? -1;
          if (index >= 0) { storyId = saved.id; chapterIndex = index; editing = true; editText = state.editorDraft.content; }
        }
        ready = true;
        host.syncSettings?.(state.settings);
        root.dataset.theme = launcher.dataset.theme = state.settings.theme;
        launcher.hidden = state.settings.launcherEnabled === false;
        nativePanel?.sync(!launcher.hidden);
        themeButton.disabled = false; themeButton.replaceChildren(windowIcon(state.settings.theme));
        placeLauncher(); content.replaceChildren(); panes.clear(); render(); initializeSync();
        if (needsInitialSave && store.health.writable) {
          scheduleSave();
        }
      } catch (error) {
        ready = false; state = null; editing = false; editText = ''; storyId = null; chapterIndex = 0; panes.clear();
        nativePanel?.sync(!launcher.hidden, true);
        autoSync?.dispose();autoSync=null;sync?.dispose(); sync = null;
        await store?.close().catch(() => {}); store = null;
        if (!disposed) { startupError = error; renderStartup(); }
      } finally { loading = null; }
      if (ready && !disposed) void refreshCatalog(false);
    });
    return loading;
  }
  placeLauncher(); renderStartup();
  host.onCharacterChange?.(() => { if (ready) refreshCatalog(false); });
  if (preview) open();
  const initialLoad = initialize();
  const openTab = nextTab => {
    if (['generate', 'scripts', 'library', 'themes', 'settings'].includes(nextTab)) {
      tab = nextTab;
    }
    open();
    if (ready) render(true);
  };
  return { open, openTab, ready: initialLoad, retry: initialize, async dispose() { disposed = true; promptSourceListeners.clear(); autoSync?.dispose(); finishedSound.dispose(); wandEntry?.dispose(); fullscreen.dispose(); sync?.dispose(); stop(); launcherObserver.disconnect(); filterObserver.disconnect(); filterLayouts.clear(); clearTimeout(saveTimer); clearTimeout(checkpointTimer); clearTimeout(noticeTimer); if (imageCommit) await imageCommit.catch(() => {}); if (ready&&store.health.writable) await store.save(state).catch(() => {}); await store?.close(); host.dispose(); window.removeEventListener('message', onReaderMessage); window.removeEventListener('resize', placeLauncher); window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('pagehide', flushInputs); document.removeEventListener('visibilitychange', onVisibilityChange); window.removeEventListener('online',onOnline);window.removeEventListener('offline',onOffline);nativePanel?.dispose(); launcher.remove(); removeLauncherStyle(); root.remove(); } };
}
