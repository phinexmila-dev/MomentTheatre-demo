import { el, button } from './ui-dom.js?v=1.4.19';
import { normalizeMemorySource } from './baibai-memory.js?v=1.4.19';

export function openMemoryInspectorModal({
  getState,
  getCurrentStory,
  getCatalog,
  host,
  popup,
  notify,
}) {
  const state = getState();
  const activeStory = getCurrentStory();
  const initialQuery = (activeStory?.continuationDraft || state.draft?.prompt || activeStory?.prompt || '').trim();
  const queryInput = el('input', {
    value: initialQuery,
    placeholder: '输入话题/关键词测试按题召回（留空则读取全部基础记忆）',
  });
  const statusBox = el('div', { class: 'shield-status-box', style: 'margin:0' }, '正在读取记忆插件数据并执行召回…');
  const tabsBar = el('div', { class: 'prompt-viewer-tabs' });
  const contentBox = el('div', { class: 'prompt-viewer-scroll' });
  let latestResult = null;
  let activeFilter = 'all';
  let loadSeq = 0;
  let closed = false;

  const renderInspectorBody = () => {
    tabsBar.replaceChildren();
    contentBox.replaceChildren();
    if (!latestResult) return;
    const secs = latestResult.sections || [];
    const filters = [
      { id: 'all', label: `全部 (${secs.length})` },
      ...secs.map((sec, idx) => ({ id: `${sec.plugin}:${sec.id}:${idx}`, label: `${sec.title}${sec.count ? ` (${sec.count})` : ''}` })),
    ];
    for (const f of filters) {
      tabsBar.append(button(f.label, () => { activeFilter = f.id; renderInspectorBody(); }, {
        class: activeFilter === f.id ? 'active' : '',
      }));
    }
    const visible = activeFilter === 'all'
      ? secs
      : secs.filter((sec, idx) => `${sec.plugin}:${sec.id}:${idx}` === activeFilter);
    if (!visible.length) {
      contentBox.append(el('p', { class: 'muted', style: 'padding:12px 0' }, latestResult.statusText || '当前没有可注入的记忆内容。'));
      return;
    }
    for (const sec of visible) {
      contentBox.append(el('div', { class: 'prompt-msg-card' },
        el('div', { class: 'prompt-msg-header' },
          el('span', { class: 'prompt-msg-role' }, `${sec.pluginName || ''} · ${sec.title}`),
          el('span', { class: 'muted' }, `${sec.count ? `${sec.count} 项 · ` : ''}${(sec.text || '').length.toLocaleString()} 字符`)
        ),
        el('pre', { class: 'prompt-msg-content' }, sec.text || '')
      ));
    }
  };

  const loadMemoryData = async () => {
    const seq = ++loadSeq;
    statusBox.textContent = '正在读取记忆插件并执行按题召回…';
    try {
      const curSettings = getState().settings;
      const curCatalog = getCatalog();
      const src = normalizeMemorySource(curSettings);
      const q = queryInput.value.trim();
      const participants = [
        curCatalog.currentCharacter,
        curSettings.personaMode === 'custom' ? curSettings.customPersonaName : curCatalog.currentPersona,
      ].filter(Boolean);
      const result = await host.readPluginMemoryStructured?.({
        source: src,
        maxSummaryFloors: curSettings.memorySummaryFloors ?? 25,
        enableRecall: curSettings.memoryEnableRecall !== false,
        query: q,
        focusQuery: q,
        participantNames: participants,
      });
      if (closed || seq !== loadSeq) return;
      latestResult = result;
      activeFilter = 'all';
      const totalChars = latestResult?.totalChars || 0;
      const secCount = latestResult?.sections?.length || 0;
      statusBox.textContent = `${latestResult?.statusText || '未读取到记忆'} · 共 ${secCount} 个分区 / ${totalChars.toLocaleString()} 字符${latestResult?.recallUsed ? '（含召回结果）' : ''}`;
      renderInspectorBody();
    } catch (err) {
      if (closed || seq !== loadSeq) return;
      statusBox.textContent = `读取记忆失败：${err?.message || err}`;
    }
  };

  const body = el('div', { class: 'prompt-viewer-body' },
    el('div', { class: 'prompt-viewer-toolbar' },
      el('div', { style: 'display:flex;gap:8px;flex:1;min-width:220px' },
        queryInput,
        button('刷新 / 测试召回', () => { void loadMemoryData(); }, { class: 'outline', style: 'white-space:nowrap' })
      )
    ),
    statusBox,
    tabsBar,
    contentBox
  );
  const pop = popup('已调用记忆与关系总览', body, [
    button('复制完整注入文本', async () => {
      const fullText = latestResult?.promptMessage?.content || '';
      if (!fullText) return notify('当前没有可复制的记忆内容。', true);
      try { await navigator.clipboard.writeText(fullText); notify('已复制完整注入记忆文本。'); }
      catch { popup('手动复制注入记忆', el('textarea', { rows: 14, value: fullText, readonly: true })); }
    }, { class: 'outline' }),
    button('关闭', () => pop.close(), { class: 'primary' }),
  ], 'prompt-viewer-popup');
  pop.addEventListener('close', () => { closed = true; }, { once: true });
  void loadMemoryData();
}
