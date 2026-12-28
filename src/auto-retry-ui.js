import { el, button, label } from './ui-dom.js?v=1.4.19';
import {
  getAutoRetryLogs,
  clearAutoRetryLogs,
  getAutoRetryRuntimeState,
  forceStopAutoRetry,
} from './auto-retry.js?v=1.4.19';

export function openAutoRetryConsoleModal({
  getState,
  host,
  popup,
  notify,
  stop,
  openSettings,
}) {
  let currentFilter = 'ALL';
  const types = ['ALL', 'EVENT', 'STATE', 'RETRY', 'ACTION', 'REQUEST', 'INFO', 'WARN', 'ERROR'];
  const logContainer = el('div', { class: 'retry-console-logs' });
  const stateBar1 = el('div', { class: 'retry-console-meta' });
  const stateBar2 = el('div', { class: 'retry-console-meta' });
  const tailPreview = el('div', { class: 'retry-console-tail' });
  const filterWrap = el('div', { class: 'retry-console-filters' });
  const headingCount = el('small', { class: 'muted' });

  const renderConsole = () => {
    const state = getState();
    const logs = host.getAutoRetryLogs ? host.getAutoRetryLogs() : getAutoRetryLogs();
    const rt = host.getAutoRetryState ? host.getAutoRetryState(state.settings) : getAutoRetryRuntimeState(state.settings);
    headingCount.textContent = `共 ${logs.length} 条记录`;
    stateBar1.replaceChildren(
      el('span', {}, '状态: ', el('strong', { style: `color:${rt.isEnabled ? '#3b8c40' : '#c94a4a'}` }, rt.isEnabled ? '已启用' : '已禁用')),
      el('span', {}, '|'),
      el('span', {}, `当前重试计数: ${rt.regenCount}/${rt.maxRegenCount}`),
      el('span', {}, '|'),
      el('span', {}, `累计重roll: ${rt.totalRetriesTriggered || 0} 次（挽回 ${rt.totalSuccessAfterRetry || 0} 次）`),
      el('span', {}, '|'),
      el('span', {}, `gotToken: ${Boolean(rt.gotToken)}`),
      el('span', {}, '|'),
      el('span', {}, `isRetrying: ${Boolean(rt.isRetrying)}`),
      el('span', {}, '|'),
      el('span', {}, `forceStop: ${Boolean(rt.forceStopFlag)}`)
    );
    stateBar2.replaceChildren(
      el('span', {}, `最短回复: ${rt.minTokenLength} 字符`),
      el('span', {}, '|'),
      el('span', {}, `重试延迟: ${rt.retryDelay}ms`),
      el('span', {}, '|'),
      el('span', {}, `超时重试: ${rt.requestTimeout > 0 ? `${rt.requestTimeout}ms` : '关闭(0)'}`),
      el('span', {}, '|'),
      el('span', {}, `API末尾检测: ${rt.inputTailEnabled ? '开启' : '关闭'}`),
      el('span', {}, '|'),
      el('span', {}, `source: ${rt.lastRequestSource || '(无)'}`),
      el('span', {}, '|'),
      el('span', {}, `阶段: ${rt.currentGenerationType || '(无)'}`)
    );
    tailPreview.replaceChildren(
      el('div', { class: 'muted', style: 'margin-bottom:4px' }, '最近一次 API 请求内容末尾预览：'),
      el('div', { class: 'retry-console-tail-text' }, (rt.lastRequestText || '').slice(-500) || '(空)')
    );
    filterWrap.replaceChildren(
      ...types.map(t => button(t, () => { currentFilter = t; renderConsole(); }, { class: currentFilter === t ? 'active' : '' })),
      button('清空', () => {
        if (host.clearAutoRetryLogs) host.clearAutoRetryLogs();
        else clearAutoRetryLogs();
        renderConsole();
      }, { class: 'text-button', style: 'margin-left:auto' }),
      button('刷新', () => renderConsole(), { class: 'text-button' })
    );
    const filtered = currentFilter === 'ALL' ? logs : logs.filter(e => e.type === currentFilter);
    if (!filtered.length) {
      logContainer.replaceChildren(el('p', { class: 'muted', style: 'text-align:center;padding:32px 0' }, '暂无日志记录'));
    } else {
      logContainer.replaceChildren(...filtered.map(entry => {
        const dataStr = entry.data !== null && entry.data !== undefined
          ? (typeof entry.data === 'object' ? JSON.stringify(entry.data) : String(entry.data))
          : '';
        return el('div', { class: `retry-log-row retry-log-${(entry.type || 'info').toLowerCase()}` },
          el('span', { class: 'retry-log-time' }, entry.timestamp),
          el('strong', { class: 'retry-log-type' }, `[${entry.type}]`),
          el('span', { class: 'retry-log-msg' }, entry.message),
          dataStr ? el('span', { class: 'retry-log-data' }, dataStr) : null
        );
      }));
      logContainer.scrollTop = logContainer.scrollHeight;
    }
  };

  renderConsole();
  let pop;
  pop = popup('断流自动重roll日志', el('div', { class: 'retry-console-body' },
    headingCount,
    filterWrap,
    stateBar1,
    stateBar2,
    tailPreview,
    logContainer
  ), [
    button('重roll设置', () => { pop.close(); openSettings(); }, { class: 'outline' }),
    button('强制停止重试与生成', () => {
      if (host.forceStopAutoRetry) host.forceStopAutoRetry();
      else forceStopAutoRetry();
      stop();
      renderConsole();
      notify('已强制停止所有自动重roll与当前生成。');
    }, { class: 'outline' }),
    button('关闭', () => pop.close(), { class: 'primary' }),
  ], 'prompt-viewer-popup');
}

export function openAutoRetrySettingsUiModal({
  getState,
  host,
  popup,
  action,
  persist,
  render,
  notify,
  openConsole,
}) {
  const s = getState().settings;
  const enabledCheck = el('input', { type: 'checkbox', checked: s.autoRetryEnabled !== false });
  const maxCountInput = el('input', { type: 'number', min: 1, max: 20, value: s.autoRetryMaxCount ?? 3 });
  const minLenInput = el('input', { type: 'number', min: 0, max: 50000, value: s.autoRetryMinLength ?? 50 });
  const delayInput = el('input', { type: 'number', min: 0, max: 60000, step: 100, value: s.autoRetryDelay ?? 600 });
  const timeoutInput = el('input', { type: 'number', min: 0, max: 1800000, step: 1000, value: s.autoRetryTimeout ?? 0 });
  const tailEnabledCheck = el('input', { type: 'checkbox', checked: s.autoRetryTailEnabled === true });
  const tailPatternInput = el('textarea', { rows: 3, value: s.autoRetryTailPattern || '', placeholder: '输入要检测的 API 请求内容末尾文本（留空或不勾选则对所有生成生效）' });
  const mainChatCheck = el('input', { type: 'checkbox', checked: s.autoRetryMainChat === true });

  let pop;
  pop = popup('断流与失败自动重roll设置', el('div', {},
    el('label', { class: 'check-row' }, enabledCheck, '启用断流／空回复／过短自动重roll'),
    el('div', { class: 'parameter-pair', style: 'margin-top:10px' },
      label('最大重试次数 (1–20)', maxCountInput, '连续失败超过此次数将停止自动重试'),
      label('最小回复长度（字符）', minLenInput, '回复低于此长度自动重roll，设为 0 禁用过短检测')
    ),
    el('div', { class: 'parameter-pair' },
      label('重试延迟（毫秒）', delayInput, '触发重试前的等待时间（默认 600ms）'),
      label('超时自动重试（毫秒）', timeoutInput, '默认 0（不设超时，兼容 FC 3–5 分钟等待）；可按需设为 360000（6分钟）')
    ),
    el('hr', {}),
    el('label', { class: 'check-row' }, tailEnabledCheck, '启用 API 请求末尾文本匹配检测（仅当请求末尾包含指定文本时才启用自动重roll）'),
    label('API 请求末尾检测文本', tailPatternInput, '检测 API 请求内容末尾（忽略空白与换行差异），不匹配则跳过重roll'),
    el('label', { class: 'check-row' }, mainChatCheck, '同时接管酒馆主聊天窗口的断流自动重发（若已在酒馆助手启用独立 13.0 脚本，请勿重复勾选）')
  ), [
    button('打开重roll日志', () => { pop.close(); openConsole(); }, { class: 'text-button', style: 'margin-right:auto' }),
    button('取消', () => pop.close()),
    button('保存设置', () => action(async () => {
      s.autoRetryEnabled = enabledCheck.checked;
      s.autoRetryMaxCount = Math.max(1, Math.min(20, Math.floor(Number(maxCountInput.value) || 3)));
      s.autoRetryMinLength = Math.max(0, Math.min(50000, Math.floor(Number(minLenInput.value) ?? 50)));
      s.autoRetryDelay = Math.max(0, Math.min(60000, Math.floor(Number(delayInput.value) ?? 600)));
      s.autoRetryTimeout = Math.max(0, Math.min(1800000, Math.floor(Number(timeoutInput.value) || 0)));
      s.autoRetryTailEnabled = tailEnabledCheck.checked;
      s.autoRetryTailPattern = tailPatternInput.value.trim().slice(0, 5000);
      s.autoRetryMainChat = mainChatCheck.checked;
      host.syncSettings?.(s);
      await persist();
      pop.close();
      render();
      notify(`已保存重roll设置：${s.autoRetryEnabled ? `开启（最多 ${s.autoRetryMaxCount} 次 | 最短 ${s.autoRetryMinLength} 字 | 延迟 ${s.autoRetryDelay}ms）` : '已关闭'}`);
    }), { class: 'primary' }),
  ]);
}
