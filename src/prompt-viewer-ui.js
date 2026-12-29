import { el, button, estimateTokens } from './ui-dom.js?v=1.4.21';
import { clone } from './model.js?v=1.4.21';
import { syncCharacterBooks } from './character-sources.js?v=1.4.21';
import { selectedRegexRules } from './preset-regex.js?v=1.4.21';
import { buildMessages, normalizeMemoryInjectConfig } from './prompt.js?v=1.4.21';
import { normalizeMemorySource } from './baibai-memory.js?v=1.4.21';

export function openPromptViewerModal({
  initialScope = 'auto',
  getState,
  getCurrentStory,
  getCatalog,
  host,
  popup,
  notify,
  onPromptSourceChange,
}) {
  const story = getCurrentStory();
  const canContinue = Boolean(story?.chapters?.length);
  const logs = [...(host.getPromptLogs?.() || [])];
  let sourceMode = initialScope === 'continue' && canContinue
    ? 'live-continue'
    : initialScope === 'history' && logs.length
      ? 'history'
      : 'live-new';
  let viewTab = 'messages';
  let selectedLogIdx = 0;
  let selectedLogId = logs[0]?.id || null;
  let currentData = null;
  let loadingPreview = false;
  let autoRefresh = true;
  let refreshSeq = 0;
  let refreshTimer = null;
  let closed = false;
  let lastUpdatedAt = 0;

  const statusLine = el('div', { class: 'prompt-viewer-meta' });
  const scrollArea = el('div', { class: 'prompt-viewer-scroll' });
  const sourceButtons = el('div', { class: 'prompt-viewer-sources' });
  const tabButtons = el('div', { class: 'prompt-viewer-tabs' });
  const autoRefreshInput = el('input', {
    type: 'checkbox',
    checked: autoRefresh,
    onChange: e => {
      autoRefresh = e.target.checked;
      if (autoRefresh) scheduleAutoRefresh(80);
    },
  });
  const autoRefreshLabel = el(
    'label',
    { class: 'prompt-viewer-auto', title: '当酒馆切换角色、更新世界书/预设、收发消息或产生新的实际请求时自动刷新提示词' },
    autoRefreshInput,
    '自动刷新'
  );
  const logPickerWrap = el('div', { class: 'prompt-viewer-log-row', hidden: true });

  const copyText = async (val, labelText = '内容已复制。') => {
    try {
      await navigator.clipboard.writeText(val);
      notify(labelText);
    } catch {
      popup('手动复制', el('textarea', { rows: 14, value: val, readonly: true }));
    }
  };

  const buildLivePreview = async isContinuation => {
    const state = getState();
    const activeStory = getCurrentStory();
    const catalog = getCatalog();
    const s = clone(state.settings);
    let snap = null;
    let snapshotOrigin = 'live';
    let liveSnap = null;
    let liveSnapError = '';
    try {
      if (host.characterSources) {
        const detail = await host.characterSources();
        syncCharacterBooks(state.settings, detail);
        s.books = [...state.settings.books];
        s.bookCharacter = detail.key;
      }
      liveSnap = await host.snapshot(s);
    } catch (err) {
      liveSnapError = err?.message || String(err);
      if (!activeStory?.snapshot) throw err;
    }
    const directCtx = (!liveSnap && s.readContext && typeof host.readContextSnapshot === 'function')
      ? host.readContextSnapshot(s)
      : null;
    if (isContinuation && activeStory?.snapshot) {
      snap = clone(activeStory.snapshot);
      snapshotOrigin = 'story';
      // Always reflect live main-chat context toggle/count in preview so users immediately
      // see changes when toggling 读取正文上下文 or sending new messages in SillyTavern.
      if (liveSnap) {
        snap.context = s.readContext ? (liveSnap.context || []) : [];
        if (s.readContext) snapshotOrigin = 'story+live-context';
      } else if (directCtx) {
        snap.context = directCtx.context || [];
        snapshotOrigin = 'story+live-context';
      }
    } else if (liveSnap) {
      snap = liveSnap;
      snapshotOrigin = 'live';
    } else if (activeStory?.snapshot) {
      snap = clone(activeStory.snapshot);
      if (directCtx) snap.context = directCtx.context || [];
      snapshotOrigin = directCtx ? 'story+live-context' : 'story';
    }
    const mode = isContinuation ? (activeStory.continuationMode || activeStory.mode) : state.draft.mode;
    const promptText = isContinuation
      ? (activeStory.prompt || '（未填写番外设定）')
      : (state.draft.prompt.trim() || '（未填写番外要求，此处为实时预览占位文本）');
    const instruction = isContinuation ? (activeStory.continuationDraft || '') : '';
    const chapters = isContinuation ? (activeStory.chapters || []) : [];
    const target = mode === 'phone' ? (s.targetMessages || 50) : (s.words || 5000);
    const maxThrough = Math.floor(chapters.length / 10) * 10;
    const summaryObj = isContinuation && activeStory.summaries?.length
      ? [...activeStory.summaries].filter(x => x.through <= maxThrough).sort((a, b) => b.through - a.through)[0] || null
      : null;
    let livePromptRegex = [];
    try {
      livePromptRegex = selectedRegexRules(await host.presetRegexDetail(s.preset), s);
    } catch {}
    if (snap?.characterKey) {
      livePromptRegex.push(...selectedRegexRules({ key: snap.characterKey, rules: snap.characterRegex || [] }, s, 'regexCharacters'));
    }
    const memSource = normalizeMemorySource(s);
    const memoryInject = normalizeMemoryInjectConfig(s);
    let bbMem = null;
    if (memSource !== 'off') {
      const queryStr = [promptText, instruction].filter(Boolean).join('\n').slice(0, 8000);
      const focusStr = (instruction || promptText || '').slice(0, 2000);
      const participants = [snap?.character?.name, snap?.persona?.name].filter(Boolean);
      const structured = await host.readPluginMemoryStructured?.({
        source: memSource,
        maxSummaryFloors: s.memorySummaryFloors ?? 25,
        enableRecall: s.memoryEnableRecall !== false,
        query: queryStr,
        focusQuery: focusStr,
        participantNames: participants,
      });
      bbMem = structured?.promptMessage || null;
    }
    const previewGenType = (isContinuation && s.continuationGenType === 'continue') ? 'continue' : 'normal';
    const msgs = buildMessages({
      snapshot: snap,
      prompt: promptText,
      mode,
      chapters,
      instruction,
      words: s.words || 5000,
      targetMessages: target,
      stickers: s.stickers,
      summary: summaryObj,
      thinkTags: s.thinkTags || '',
      promptRegex: livePromptRegex,
      pluginMemory: bbMem,
      memoryInject,
      generationType: previewGenType,
    });
    const rawPayload = {
      type: previewGenType,
      model: s.apiMode === 'independent' ? (s.model || 'custom-model') : (catalog.mainApi || 'main-api-model'),
      max_tokens: s.maxTokens,
      stream: s.stream !== false,
      messages: clone(msgs),
    };
    for (const k of ['temperature', 'top_p', 'frequency_penalty', 'presence_penalty']) {
      if (typeof snap?.preset?.[k] === 'number') rawPayload[k] = snap.preset[k];
    }
    const labelMap = {
      top: '最前',
      before_char: '角色定义前',
      after_char: '角色定义后 / 世界书 after 前',
      after_wi_after: '世界书 after 后',
      before_history: '对话历史前',
      before_preset: `预设条目[${memoryInject.anchorId || '未选'}]前`,
      after_preset: `预设条目[${memoryInject.anchorId || '未选'}]后`,
      in_chat: `对话内 @D=${memoryInject.depth}`,
    };
    const memIdx = msgs.findIndex(x => typeof x?.content === 'string' && (x.content.includes('【千千结当前记忆】') || x.content.includes('【柏宝书当前记忆】')));
    const warnings = Array.isArray(msgs.warnings) ? [...msgs.warnings] : [];
    if (liveSnapError) {
      warnings.unshift(`读取实时酒馆快照失败（已回退${directCtx ? '故事设定 + 实时聊天记录' : '旧快照'}）：${liveSnapError}`);
    }
    if (s.readContext && (snap?.context?.length || 0) === 0 && typeof host.readContextSnapshot === 'function') {
      const diag = host.readContextSnapshot(s);
      warnings.unshift(`上下文诊断：酒馆当前 chat 共 ${diag.totalChat} 条（非系统 ${diag.nonSystem} 条，含非空正文 ${diag.nonEmpty} 条），实际读取 0 条。`);
    }
    return {
      stage: isContinuation ? `实时预览 · 续写第 ${chapters.length + 1} 节` : '实时预览 · 新建首节',
      time: Date.now(),
      snapshotOrigin,
      snapshotTime: snap?.capturedAt || 0,
      apiMode: s.apiMode,
      model: rawPayload.model,
      mode,
      contextCount: snap?.context?.length || 0,
      generationType: previewGenType,
      memoryPlacement: memIdx >= 0 ? `#${memIdx + 1}/${msgs.length} (${msgs[memIdx].role} · ${labelMap[memoryInject.position] || memoryInject.position})` : (bbMem ? '未插入' : '无记忆'),
      rawMessages: msgs,
      warnings,
      payload: rawPayload,
    };
  };

  const syncHistoryLogs = () => {
    const latestLogs = host.getPromptLogs?.() || [];
    logs.length = 0;
    logs.push(...latestLogs);
    if (!logs.length) {
      selectedLogIdx = 0;
      selectedLogId = null;
      return;
    }
    if (selectedLogId) {
      const found = logs.findIndex(item => item.id === selectedLogId);
      selectedLogIdx = found >= 0 ? found : 0;
    } else {
      selectedLogIdx = Math.min(selectedLogIdx, logs.length - 1);
    }
    selectedLogId = logs[selectedLogIdx]?.id || null;
  };

  const renderContent = () => {
    const activeStory = getCurrentStory();
    const canContinueNow = Boolean(activeStory?.chapters?.length);
    sourceButtons.replaceChildren(
      button('新建首节预览', () => { sourceMode = 'live-new'; void refreshData(); }, { class: sourceMode === 'live-new' ? 'active' : '' }),
      canContinueNow ? button(`续写第 ${activeStory.chapters.length + 1} 节预览`, () => { sourceMode = 'live-continue'; void refreshData(); }, { class: sourceMode === 'live-continue' ? 'active' : '' }) : null,
      button(`最近实际发送 (${logs.length})`, () => { sourceMode = 'history'; void refreshData(); }, { class: sourceMode === 'history' ? 'active' : '', disabled: !logs.length })
    );

    tabButtons.replaceChildren(
      button('原始提示词列表', () => { viewTab = 'messages'; renderView(); }, { class: viewTab === 'messages' ? 'active' : '' }),
      button('完整请求 JSON', () => { viewTab = 'json'; renderView(); }, { class: viewTab === 'json' ? 'active' : '' })
    );

    if (sourceMode === 'history' && logs.length) {
      logPickerWrap.hidden = false;
      const select = el('select', {
        class: 'shield-log-select',
        'aria-label': '选择历史发送记录',
        onChange: e => {
          selectedLogIdx = Number(e.target.value) || 0;
          selectedLogId = logs[selectedLogIdx]?.id || null;
          currentData = logs[selectedLogIdx] || null;
          renderView();
        },
      }, logs.map((item, idx) => el('option', {
        value: String(idx),
        selected: idx === selectedLogIdx,
      }, `#${logs.length - idx} · ${new Date(item.time).toLocaleTimeString('zh-CN')} · ${item.stage}（${item.rawMessages?.length || 0} 条消息 / ${(item.rawMessages || []).reduce((n, m) => n + (m.content?.length || 0), 0)} 字符）`)));
      const clearBtn = button('清空记录', () => {
        host.clearPromptLogs?.();
        syncHistoryLogs();
        currentData = null;
        renderContent();
      }, { class: 'text-button', style: 'white-space:nowrap' });
      logPickerWrap.replaceChildren(select, clearBtn);
    } else {
      logPickerWrap.hidden = true;
      logPickerWrap.replaceChildren();
    }
    renderView();
  };

  const renderView = () => {
    if (loadingPreview) {
      statusLine.replaceChildren(el('span', {}, '正在组装完整提示词与世界书、预设条目…'));
      scrollArea.replaceChildren(el('p', { class: 'muted' }, '正在读取酒馆角色、面具、世界书与预设…'));
      return;
    }
    if (!currentData) {
      statusLine.replaceChildren(el('span', {}, '暂无可显示的提示词数据'));
      scrollArea.replaceChildren(el('p', { class: 'muted' }, '未找到提示词记录。'));
      return;
    }

    const rawMsgs = currentData.rawMessages || [];
    const joinedTexts = rawMsgs.map(m => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content || '')));
    const totalChars = joinedTexts.reduce((n, t) => n + t.length, 0);
    const totalTokens = joinedTexts.reduce((n, t) => n + estimateTokens(t), 0);
    const snapLabel = currentData.snapshotOrigin === 'story+live-context'
      ? '故事设定 + 实时上下文'
      : currentData.snapshotOrigin === 'story' && currentData.snapshotTime
        ? `故事快照：${new Date(currentData.snapshotTime).toLocaleTimeString('zh-CN')}`
        : currentData.snapshotOrigin === 'live'
          ? '实时快照'
          : '';
    statusLine.replaceChildren(
      el('span', {}, el('strong', {}, currentData.stage || '提示词')),
      el('span', {}, `消息数：${rawMsgs.length} 条`),
      el('span', {}, `总字符数：${totalChars.toLocaleString()}（估算约 ${totalTokens.toLocaleString()} tokens）`),
      currentData.contextCount !== undefined ? el('span', {}, `上下文：${currentData.contextCount} 条`) : null,
      (currentData.generationType || currentData.payload?.type) ? el('span', {}, `请求类型：${currentData.generationType || currentData.payload?.type}`) : null,
      currentData.memoryPlacement ? el('span', {}, `记忆位置：${currentData.memoryPlacement}`) : null,
      snapLabel ? el('span', {}, snapLabel) : null,
      lastUpdatedAt ? el('span', {}, `刷新于 ${new Date(lastUpdatedAt).toLocaleTimeString('zh-CN')}`) : null
    );

    if (viewTab === 'messages') {
      const cards = [];
      if (currentData.warnings?.length) {
        cards.push(el('div', { class: 'shield-status-box' },
          el('strong', {}, '取材提示：'),
          ...currentData.warnings.map(w => el('p', { class: 'muted', style: 'margin:4px 0 0' }, w))));
      }
      rawMsgs.forEach((msg, i) => {
        const textContent = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content, null, 2);
        cards.push(el('div', { class: 'prompt-msg-card' },
          el('div', { class: 'prompt-msg-header' },
            el('span', {}, el('span', { class: 'prompt-msg-role' }, `#${i + 1} [${msg.role || 'user'}]`), ` · ${textContent.length.toLocaleString()} 字符 / 约 ${estimateTokens(textContent).toLocaleString()} tok`),
            button('复制此条', () => copyText(textContent, `第 ${i + 1} 条消息已复制。`), { class: 'text-button' })
          ),
          el('pre', { class: 'prompt-msg-content' }, textContent)
        ));
      });
      scrollArea.replaceChildren(...(cards.length ? cards : [el('p', { class: 'muted' }, '消息列表为空。')]));
    } else {
      const jsonStr = JSON.stringify(currentData.payload || { messages: currentData.rawMessages || [] }, null, 2);
      scrollArea.replaceChildren(el('textarea', { class: 'prompt-json-textarea', value: jsonStr, readonly: true, 'aria-label': '完整请求 JSON' }));
    }
  };

  const refreshData = async (options = {}) => {
    const seq = ++refreshSeq;
    if (sourceMode === 'history') {
      syncHistoryLogs();
      currentData = logs[selectedLogIdx] || null;
      lastUpdatedAt = Date.now();
      loadingPreview = false;
      renderContent();
      return;
    }
    if (!options.silent) {
      loadingPreview = true;
      renderContent();
    }
    try {
      const nextData = await buildLivePreview(sourceMode === 'live-continue');
      if (closed || seq !== refreshSeq) return;
      currentData = nextData;
      lastUpdatedAt = Date.now();
    } catch (err) {
      if (closed || seq !== refreshSeq) return;
      currentData = null;
      loadingPreview = false;
      statusLine.replaceChildren(el('span', {}, '预览构建失败'));
      scrollArea.replaceChildren(el('div', { class: 'generation-error', role: 'alert' }, el('strong', {}, '无法实时构建提示词预览'), el('p', {}, err.message || String(err))));
      return;
    }
    loadingPreview = false;
    renderContent();
  };

  const scheduleAutoRefresh = (delay = 350) => {
    if (closed || !autoRefresh) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      if (!closed && autoRefresh) void refreshData({ silent: true });
    }, delay);
  };

  const body = el('div', { class: 'prompt-viewer-body' },
    el('div', { class: 'prompt-viewer-toolbar' }, sourceButtons, el('div', { class: 'prompt-viewer-tools-right' }, tabButtons, autoRefreshLabel)),
    logPickerWrap,
    statusLine,
    scrollArea
  );

  let pop;
  pop = popup('提示词查看器', body, [
    button('刷新预览', () => void refreshData(), { class: 'outline' }),
    button('复制原始提示词', () => {
      if (!currentData?.rawMessages?.length) return notify('暂无可复制的提示词。');
      const formatted = currentData.rawMessages.map((m, i) => `=== #${i + 1} [${m.role}] ===\n${typeof m.content === 'string' ? m.content : JSON.stringify(m.content, null, 2)}`).join('\n\n');
      void copyText(formatted, '完整原始提示词已复制。');
    }, { class: 'outline' }),
    button('复制最终发送 JSON', () => {
      const jsonStr = JSON.stringify(currentData?.payload || { messages: currentData?.rawMessages || [] }, null, 2);
      void copyText(jsonStr, '最终发送给 AI 的请求 JSON 已复制。');
    }, { class: 'primary' }),
    button('关闭', () => pop.close()),
  ], 'prompt-viewer-popup');

  const offLog = host.onPromptLog?.(() => {
    if (closed) return;
    const wasLatest = selectedLogIdx === 0;
    syncHistoryLogs();
    if (autoRefresh && sourceMode === 'history') {
      if (wasLatest) {
        selectedLogIdx = 0;
        selectedLogId = logs[0]?.id || null;
      }
      currentData = logs[selectedLogIdx] || null;
      lastUpdatedAt = Date.now();
    }
    renderContent();
  });
  const offSource = host.onPromptSourceChange?.(() => {
    if (closed) return;
    if (sourceMode !== 'history') scheduleAutoRefresh(300);
  });
  const offLocalSource = onPromptSourceChange?.(() => {
    if (closed) return;
    if (sourceMode !== 'history') scheduleAutoRefresh(200);
  });
  pop.addEventListener('close', () => {
    closed = true;
    clearTimeout(refreshTimer);
    offLog?.();
    offSource?.();
    offLocalSource?.();
  }, { once: true });

  void refreshData();
}
