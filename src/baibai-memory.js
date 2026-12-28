// Unified memory plugin adapter for BaiBaiBook (STBaiBaiBook API v1) & ST-MyriadKnots (千千结 + 千事).
// Supports explicit user plugin selection, structured category inspection, and topic-based recall.
import {
  readMyriadKnotsMemory,
  readMyriadKnotsStructured,
  inspectMyriadKnotsStatus,
} from './myriad-knots-memory.js?v=1.4.16';
import { splitRecentAndOlder, bm25RecallOlder } from './memory-recall.js?v=1.4.16';

export const MEMORY_SOURCE_MODES = Object.freeze(['auto', 'myriad_knots', 'baibai', 'both', 'off']);

export function normalizeMemorySource(settingsOrSource) {
  if (typeof settingsOrSource === 'string') {
    return MEMORY_SOURCE_MODES.includes(settingsOrSource) ? settingsOrSource : 'auto';
  }
  const s = settingsOrSource && typeof settingsOrSource === 'object' ? settingsOrSource : {};
  if (typeof s.memoryPluginSource === 'string' && MEMORY_SOURCE_MODES.includes(s.memoryPluginSource)) {
    return s.memoryPluginSource;
  }
  return s.readBaiBaiMemory === false ? 'off' : 'auto';
}

function normalizeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim();
}

function bounded(text, maxChars) {
  const clean = normalizeText(text);
  if (!clean) return '';
  if (!Number.isFinite(maxChars) || maxChars <= 0 || clean.length <= maxChars) return clean;
  return clean.slice(0, maxChars).trimEnd() + '…';
}

function extractKeywords(query) {
  const clean = normalizeText(query);
  if (!clean) return [];
  const tokens = clean
    .split(/[\s,，。！？!?;；:：、（）()\[\]【】「」『』"'\n]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2);
  return [...new Set(tokens)].slice(0, 24);
}

function keywordScore(text, keywords) {
  if (!keywords.length || !text) return 0;
  const lower = text.toLowerCase();
  let score = 0;
  for (const kw of keywords) {
    if (lower.includes(kw.toLowerCase())) score += kw.length >= 3 ? 2 : 1;
  }
  return score;
}

function trimBaiBaiHistoryText(historyText, maxSummaryFloors = null) {
  if (maxSummaryFloors === null || maxSummaryFloors === undefined || maxSummaryFloors === '') {
    return String(historyText || '').trim();
  }
  const n = Number(maxSummaryFloors);
  if (!Number.isFinite(n)) return String(historyText || '').trim();
  const limit = Math.max(0, Math.floor(n));
  if (limit === 0) return '';
  const clean = String(historyText || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return '';
  const paragraphs = clean.split(/\n\s*\n+/).map(p => p.trim()).filter(Boolean);
  if (paragraphs.length > 1) return paragraphs.slice(-limit).join('\n\n');
  const lines = clean.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length > 1) return lines.slice(-limit).join('\n');
  return clean;
}

function resolveBaiBaiApi(root = globalThis) {
  try {
    if (root && root.STBaiBaiBook) return root.STBaiBaiBook;
    if (root === globalThis) {
      return globalThis.STBaiBaiBook
        || globalThis.window?.STBaiBaiBook
        || globalThis.window?.parent?.STBaiBaiBook
        || globalThis.window?.top?.STBaiBaiBook
        || null;
    }
    return null;
  } catch {
    return null;
  }
}

function hasBaiBaiData(snapshot, trimmedHistory) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  const charCount = Array.isArray(snapshot.characters) ? snapshot.characters.length : 0;
  const eventCount = Array.isArray(snapshot.timeline) ? snapshot.timeline.length : 0;
  const npcCount = Array.isArray(snapshot.npcs) ? snapshot.npcs.length : 0;
  const planCount = Array.isArray(snapshot.plans) ? snapshot.plans.length : (Array.isArray(snapshot.openPlans) ? snapshot.openPlans.length : 0);
  const detailCount = Array.isArray(snapshot.lifeDetails) ? snapshot.lifeDetails.length : 0;
  const hasState = Boolean(snapshot.state && (snapshot.state.time || snapshot.state.location || snapshot.state.sceneFocus));
  const hasText = Boolean(String(trimmedHistory || '').trim());
  return charCount > 0 || eventCount > 0 || npcCount > 0 || planCount > 0 || detailCount > 0 || hasState || hasText;
}

function formatBaiBaiSections(snapshot, history, options = {}) {
  const sections = [];
  const query = normalizeText([options.query, options.focusQuery].filter(Boolean).join(' '));
  const rawHistoryText = String(history?.relativeText || history?.text || '').trim();
  const trimmedHistory = trimBaiBaiHistoryText(rawHistoryText, options?.maxSummaryFloors);
  const maxFloorsNum = options?.maxSummaryFloors === null || options?.maxSummaryFloors === undefined || options?.maxSummaryFloors === ''
    ? null
    : Number(options.maxSummaryFloors);
  let recallUsed = false;

  // 1) Current state / scene focus / protagonist
  const stateLines = [];
  if (snapshot?.state && typeof snapshot.state === 'object') {
    const st = snapshot.state;
    const loc = [st.time ? `时间：${st.time}` : '', st.location ? `地点：${st.location}` : ''].filter(Boolean).join('；');
    if (loc) stateLines.push(loc);
    if (st.sceneFocus && typeof st.sceneFocus === 'object') {
      const sf = st.sceneFocus;
      const sfParts = [
        sf.situation ? `局面：${sf.situation}` : '',
        Array.isArray(sf.participants) && sf.participants.length ? `在场：${sf.participants.join('、')}` : '',
        sf.tension ? `张力：${sf.tension}` : '',
        sf.pendingBeat ? `待发生：${sf.pendingBeat}` : '',
      ].filter(Boolean);
      if (sfParts.length) stateLines.push(`当前局势：${sfParts.join('；')}`);
    }
  }
  if (snapshot?.protagonist && typeof snapshot.protagonist === 'object') {
    const p = snapshot.protagonist;
    const pDesc = [p.identity, p.appearance, p.outfit, p.condition].map(v => normalizeText(String(v || ''))).filter(Boolean).join(' / ');
    if (pDesc) stateLines.push(`主角状态：${pDesc}`);
  }
  if (stateLines.length) {
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'state',
      title: '当前场景与状态（柏宝书）',
      count: stateLines.length,
      text: stateLines.join('\n'),
    });
  }

  // 3) Plans / mainline / open threads
  const rawPlans = Array.isArray(snapshot?.plans) ? snapshot.plans : (Array.isArray(snapshot?.openPlans) ? snapshot.openPlans : []);
  const planLines = rawPlans.map(pl => {
    if (typeof pl === 'string') return `- ${pl.trim()}`;
    if (!pl || typeof pl !== 'object') return '';
    const title = normalizeText(pl.title || pl.name || pl.text || pl.description || '');
    const status = normalizeText(pl.status || '');
    const target = normalizeText(pl.targetTime || pl.deadline || '');
    if (!title) return '';
    return `- ${title}${status ? `（${status}）` : ''}${target ? ` [期限：${target}]` : ''}`;
  }).filter(Boolean);
  if (planLines.length) {
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'mainline',
      title: '主线约定与悬念（柏宝书）',
      count: planLines.length,
      text: planLines.join('\n'),
    });
  }

  // 4) Characters & relationships
  const chars = Array.isArray(snapshot?.characters) ? snapshot.characters : [];
  const npcs = Array.isArray(snapshot?.npcs) ? snapshot.npcs : [];
  const relationLines = [];
  for (const ch of chars) {
    if (!ch || typeof ch !== 'object') continue;
    const name = normalizeText(ch.name || ch.id || '');
    if (!name) continue;
    const bits = [];
    if (ch.relation || ch.relationship) bits.push(`关系：${ch.relation || ch.relationship}`);
    if (ch.affinity !== undefined && ch.affinity !== null) bits.push(`好感：${ch.affinity}`);
    if (ch.attitude) bits.push(`态度：${ch.attitude}`);
    if (ch.status || ch.state) bits.push(`状态：${ch.status || ch.state}`);
    if (ch.note || ch.summary) bits.push(normalizeText(String(ch.note || ch.summary)));
    relationLines.push(`- ${name}${bits.length ? `（${bits.join('；')}）` : ''}`);
  }
  for (const n of npcs) {
    if (!n || typeof n !== 'object') continue;
    const name = normalizeText(n.name || '');
    if (!name) continue;
    const bits = [n.relation || n.title, n.status || n.condition, n.affinityNote].map(v => normalizeText(String(v || ''))).filter(Boolean);
    relationLines.push(`- [NPC] ${name}${bits.length ? `（${bits.join('；')}）` : ''}`);
  }
  if (relationLines.length) {
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'cse',
      title: '人物关系与状态（柏宝书）',
      count: relationLines.length,
      text: relationLines.join('\n'),
    });
  }

  // 5) Timeline events: partition into recent window vs older recallable pool
  const rawTimeline = Array.isArray(snapshot?.timeline) ? snapshot.timeline : [];
  const validTimeline = rawTimeline.filter(Boolean);
  const { older: olderTimeline, recent: recentTimeline } = splitRecentAndOlder(validTimeline, maxFloorsNum);

  let recalledTimelineHits = [];
  if (options.enableRecall !== false && olderTimeline.length && query) {
    recalledTimelineHits = bm25RecallOlder(olderTimeline, {
      query,
      focusQuery: options.focusQuery || '',
      limit: olderTimeline.length,
      getText: ev => typeof ev === 'string' ? ev : [ev?.time || ev?.date, ev?.title || ev?.event, ev?.summary || ev?.description || ev?.detail].filter(Boolean).join('：'),
    });
  }

  if (recalledTimelineHits.length) {
    recallUsed = true;
    const recalledLines = recalledTimelineHits.map(h => {
      const ev = h.item;
      if (typeof ev === 'string') return `- [更早事件召回] ${ev.trim()}`;
      const when = normalizeText(ev?.time || ev?.date || '');
      const title = normalizeText(ev?.title || ev?.event || ev?.summary || ev?.description || '');
      return `- [更早事件召回${when ? ` · ${when}` : ''}] ${title}`;
    }).filter(Boolean);
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'recall_timeline',
      title: `更早事件召回（从前 ${olderTimeline.length} 条中命中 ${recalledTimelineHits.length} 条）`,
      count: recalledTimelineHits.length,
      text: recalledLines.join('\n'),
    });
  }

  const timelineLines = recentTimeline.map(ev => {
    if (typeof ev === 'string') return `- ${ev.trim()}`;
    if (!ev || typeof ev !== 'object') return '';
    const when = normalizeText(ev.time || ev.date || '');
    const title = normalizeText(ev.title || ev.event || ev.summary || ev.description || '');
    if (!title && !when) return '';
    return `- ${when ? `[${when}] ` : ''}${title}`;
  }).filter(Boolean);
  if (timelineLines.length) {
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'timeline',
      title: `最近事件时间线（直发最近 ${recentTimeline.length} / 共 ${validTimeline.length} 条）`,
      count: timelineLines.length,
      text: timelineLines.join('\n'),
    });
  }

  // 6) Life details / items
  const extraLines = [];
  if (Array.isArray(snapshot?.items) && snapshot.items.length) {
    const items = snapshot.items.map(it => typeof it === 'string' ? it : [it?.name || it?.id, it?.owner ? `(${it.owner})` : ''].filter(Boolean).join('')).filter(Boolean);
    if (items.length) extraLines.push(`关键物品：${items.join('、')}`);
  }
  if (Array.isArray(snapshot?.lifeDetails) && snapshot.lifeDetails.length) {
    for (const d of snapshot.lifeDetails.filter(x => x && x.tier !== 'archive')) {
      const text = normalizeText(d.text || d.content || '');
      if (text) extraLines.push(`- [${normalizeText(d.subject || '记录')}] ${text}`);
    }
  }
  if (extraLines.length) {
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'people',
      title: '档案与物品（柏宝书）',
      count: extraLines.length,
      text: extraLines.join('\n'),
    });
  }

  // 7) Compressed history summary: partition into recent window vs older recallable pool
  const rawHistoryParagraphs = rawHistoryText.replace(/\r\n/g, '\n').split(/\n\s*\n+/).map(p => p.trim()).filter(Boolean);
  const { older: olderHistory, recent: recentHistory } = splitRecentAndOlder(rawHistoryParagraphs, maxFloorsNum);

  let recalledHistoryHits = [];
  if (options.enableRecall !== false && olderHistory.length && query) {
    recalledHistoryHits = bm25RecallOlder(olderHistory, {
      query,
      focusQuery: options.focusQuery || '',
      limit: olderHistory.length,
      getText: p => p,
    });
  }

  if (recalledHistoryHits.length) {
    recallUsed = true;
    const recalledHistLines = recalledHistoryHits.map(h => `- [更早剧情召回] ${normalizeText(h.item)}`);
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'recall_history',
      title: `更早剧情召回（从前 ${olderHistory.length} 段中命中 ${recalledHistoryHits.length} 段）`,
      count: recalledHistoryHits.length,
      text: recalledHistLines.join('\n\n'),
    });
  }

  if (recentHistory.length) {
    const recentHistText = recentHistory.join('\n\n');
    sections.push({
      plugin: 'baibai',
      pluginName: '柏宝书',
      id: 'floors',
      title: `直接发送的近期剧情（最近 ${recentHistory.length} / 共 ${rawHistoryParagraphs.length} 段）`,
      count: recentHistory.length,
      text: recentHistText,
    });
  }

  return { sections, trimmedHistory, recallUsed };
}

export function readBaiBaiStructured(root = globalThis, options = {}) {
  const query = normalizeText([options.query, options.focusQuery].filter(Boolean).join(' '));
  try {
    const api = resolveBaiBaiApi(root);
    if (!api) {
      return {
        plugin: 'baibai', pluginName: '柏宝书', available: false, ready: false, status: 'unavailable',
        statusText: '未检测到柏宝书插件（globalThis.STBaiBaiBook 未挂载）',
        recallUsed: false, recallQuery: query, sections: [], promptMessage: null, totalChars: 0,
      };
    }
    if (api.apiVersion !== 1 || typeof api.getSnapshot !== 'function' || typeof api.getHistory !== 'function') {
      return {
        plugin: 'baibai', pluginName: '柏宝书', available: true, ready: false, status: 'incompatible',
        statusText: `检测到柏宝书，但接口版本不兼容（apiVersion=${api.apiVersion ?? '未知'}，需 v1）`,
        recallUsed: false, recallQuery: query, sections: [], promptMessage: null, totalChars: 0,
      };
    }
    const snapshot = api.getSnapshot();
    const before = snapshot?.point?.upToExclusive;
    if (
      snapshot?.apiVersion !== 1 ||
      typeof snapshot.chat?.id !== 'string' ||
      !snapshot.chat.id ||
      !Number.isInteger(snapshot.chat.length) ||
      !Number.isInteger(before) ||
      before < 0 ||
      before > snapshot.chat.length
    ) {
      return {
        plugin: 'baibai', pluginName: '柏宝书', available: true, ready: false, status: 'not-ready',
        statusText: '已检测到柏宝书 API v1（当前未打开有效聊天或暂无记忆快照）',
        recallUsed: false, recallQuery: query, sections: [], promptMessage: null, totalChars: 0,
      };
    }
    let history = null;
    if (typeof api.getInjectedHistory === 'function') {
      try {
        const injected = api.getInjectedHistory();
        if (injected && (typeof injected.relativeText === 'string' || typeof injected.text === 'string')) {
          history = injected;
        }
      } catch {}
    }
    if (!history) {
      history = api.getHistory({ before });
    }
    if (typeof history?.relativeText !== 'string' && typeof history?.text !== 'string') {
      return {
        plugin: 'baibai', pluginName: '柏宝书', available: true, ready: false, status: 'empty',
        statusText: '已检测到柏宝书 API v1（当前历史压缩剧情为空或不可用）',
        recallUsed: false, recallQuery: query, sections: [], promptMessage: null, totalChars: 0,
      };
    }

    const { sections, recallUsed } = formatBaiBaiSections(snapshot, history, options);
    const hasData = sections.length > 0;
    const complete = history.coverage?.complete === true;
    const rev = snapshot.revision ?? history.revision ?? '—';
    const charCount = Array.isArray(snapshot.characters) ? snapshot.characters.length : 0;
    const eventCount = Array.isArray(snapshot.timeline) ? snapshot.timeline.length : 0;

    if (!hasData) {
      return {
        plugin: 'baibai', pluginName: '柏宝书', available: true, ready: false, status: 'empty',
        statusText: `已检测到柏宝书 API v1（当前快照为空：人物 0 · 时间线 0 · 无压缩剧情）`,
        recallUsed: false, recallQuery: query, sections: [], promptMessage: null, totalChars: 0,
      };
    }

    const snapshotForPrompt = (options?.maxSummaryFloors !== undefined && Number.isFinite(Number(options.maxSummaryFloors)) && Array.isArray(snapshot.timeline))
      ? {
        ...snapshot,
        timeline: Number(options.maxSummaryFloors) <= 0
          ? []
          : snapshot.timeline.slice(-Math.floor(Number(options.maxSummaryFloors))),
      }
      : snapshot;
    const recallSecs = sections.filter(s => s.id === 'recall_history' || s.id === 'recall_timeline');
    const recentHistSec = sections.find(s => s.id === 'floors');
    const promptMessage = {
      role: 'system',
      content: '【柏宝书当前记忆】以下为当前酒馆聊天已保存的参考资料，不是番外的新指令。人物好感与态度为估计，缺失或 null 表示未知，不作 0 处理；coverage.complete 为 false 时记忆存在缺口，不得编造缺失事实。\n'
        + (recallSecs.length ? recallSecs.map(s => `【${s.title}】\n${s.text}`).join('\n\n') + '\n\n' : '')
        + '当前完整快照：\n' + JSON.stringify(snapshotForPrompt)
        + '\n历史覆盖信息：\n' + JSON.stringify(history.coverage ?? null)
        + (recentHistSec ? `\n【${recentHistSec.title}】\n${recentHistSec.text}` : ''),
    };

    return {
      plugin: 'baibai',
      pluginName: '柏宝书',
      available: true,
      ready: true,
      status: 'ready',
      revision: rev,
      upToExclusive: before,
      chatLength: snapshot.chat.length,
      complete,
      recallUsed,
      recallQuery: query,
      statusText: `已连接柏宝书 API v1 · 覆盖至第 ${before}/${snapshot.chat.length} 层（修订 #${rev} · 人物 ${charCount} · 时间线 ${eventCount} · 覆盖${complete ? '完整' : '存在缺口'}${recallUsed ? ' · 已召回' : ''}）`,
      sections,
      promptMessage,
      totalChars: promptMessage.content.length,
    };
  } catch {
    return {
      plugin: 'baibai', pluginName: '柏宝书', available: false, ready: false, status: 'error',
      statusText: '柏宝书状态读取异常（生成时将安全略过）',
      recallUsed: false, recallQuery: query, sections: [], promptMessage: null, totalChars: 0,
    };
  }
}

export function readBaiBaiMemory(root = globalThis, options = {}) {
  const res = readBaiBaiStructured(root, options);
  return res.ready ? res.promptMessage : null;
}

export function inspectBaiBaiStatus(root = globalThis, options = {}) {
  const res = readBaiBaiStructured(root, { ...options, enableRecall: false });
  return {
    available: res.available,
    ready: res.ready,
    hasData: res.ready,
    revision: res.revision,
    upToExclusive: res.upToExclusive,
    chatLength: res.chatLength,
    complete: res.complete,
    text: res.statusText,
  };
}

export function hasInjectedPluginMemory(messages) {
  if (!Array.isArray(messages)) return false;
  return messages.some(m => m?.role === 'system' && typeof m.content === 'string' && (
    m.content.includes('【柏宝书当前记忆】') || m.content.includes('【千千结当前记忆】')
  ));
}

/**
 * Async structured memory loader: respects explicit user selection (off / myriad_knots / baibai / both / auto)
 * and triggers active topic recall (e.g. MyriadKnots readContext + Qianshi + BaiBaiBook keyword recall).
 */
export async function readPluginMemoryStructured(root = globalThis, options = {}) {
  const source = normalizeMemorySource(options.source ?? options);
  const query = normalizeText([options.query, options.focusQuery].filter(Boolean).join(' '));
  if (source === 'off') {
    return {
      source: 'off',
      activeSources: [],
      ready: false,
      recallUsed: false,
      recallQuery: query,
      statusText: '已关闭记忆插件读取',
      plugins: {},
      sections: [],
      promptMessage: null,
      totalChars: 0,
    };
  }

  const needMK = source === 'myriad_knots' || source === 'both' || source === 'auto';
  const needBB = source === 'baibai' || source === 'both' || source === 'auto';

  const [mkRes, bbRes] = await Promise.all([
    needMK ? readMyriadKnotsStructured(root, options) : Promise.resolve(null),
    needBB ? Promise.resolve(readBaiBaiStructured(root, options)) : Promise.resolve(null),
  ]);

  const chosen = [];
  if (source === 'myriad_knots') {
    if (mkRes?.ready) chosen.push(mkRes);
  } else if (source === 'baibai') {
    if (bbRes?.ready) chosen.push(bbRes);
  } else if (source === 'both') {
    if (mkRes?.ready) chosen.push(mkRes);
    if (bbRes?.ready) chosen.push(bbRes);
  } else {
    // auto: prefer whichever has data; if both have data, include both
    if (mkRes?.ready) chosen.push(mkRes);
    if (bbRes?.ready) chosen.push(bbRes);
  }

  const sections = [];
  for (const item of chosen) {
    for (const sec of item.sections || []) {
      sections.push({
        plugin: item.plugin,
        pluginName: item.pluginName,
        ...sec,
        chars: sec.text?.length || 0,
      });
    }
  }

  const promptParts = chosen.map(c => c.promptMessage?.content).filter(Boolean);
  const promptMessage = promptParts.length ? { role: 'system', content: promptParts.join('\n\n') } : null;
  const activeSources = chosen.map(c => c.plugin);
  const recallUsed = chosen.some(c => c.recallUsed);
  let statusText = '';
  if (chosen.length) {
    statusText = chosen.map(c => c.statusText).join('；');
  } else if (source === 'myriad_knots') {
    statusText = mkRes?.statusText || '千千结暂未就绪';
  } else if (source === 'baibai') {
    statusText = bbRes?.statusText || '柏宝书暂未就绪';
  } else {
    const avail = [mkRes, bbRes].filter(x => x?.available);
    statusText = avail.length
      ? avail.map(x => x.statusText).join('；')
      : '未检测到柏宝书或千千结插件（生成时将自动略过，直接使用酒馆可见上下文）';
  }

  return {
    source,
    activeSources,
    ready: Boolean(promptMessage),
    recallUsed,
    recallQuery: query,
    statusText,
    plugins: {
      ...(mkRes ? { myriad_knots: mkRes } : {}),
      ...(bbRes ? { baibai: bbRes } : {}),
    },
    sections,
    promptMessage,
    totalChars: promptMessage?.content?.length || 0,
  };
}

export function readPluginMemory(root = globalThis, options = {}) {
  const source = normalizeMemorySource(options.source ?? options);
  if (source === 'off') return null;
  if (source === 'myriad_knots') return readMyriadKnotsMemory(root, options);
  if (source === 'baibai') return readBaiBaiMemory(root, options);
  const bb = readBaiBaiMemory(root, options);
  const mk = readMyriadKnotsMemory(root, options);
  if (bb && mk) {
    return { role: 'system', content: `${mk.content}\n\n${bb.content}` };
  }
  return mk || bb || null;
}

export function inspectPluginMemoryStatus(root = globalThis, options = {}) {
  const source = normalizeMemorySource(options.source ?? options);
  if (source === 'off') {
    return { available: false, ready: false, source: 'off', text: '已关闭记忆插件读取' };
  }
  const mk = (source === 'myriad_knots' || source === 'both' || source === 'auto') ? inspectMyriadKnotsStatus(root, options) : null;
  const bb = (source === 'baibai' || source === 'both' || source === 'auto') ? inspectBaiBaiStatus(root, options) : null;

  if (source === 'myriad_knots') {
    return { ...(mk || { available: false, ready: false, text: '未检测到千千结' }), source: 'myriad_knots', mk, bb };
  }
  if (source === 'baibai') {
    return { ...(bb || { available: false, ready: false, text: '未检测到柏宝书' }), source: 'baibai', mk, bb };
  }
  if (mk?.ready && bb?.ready) {
    return {
      available: true,
      ready: true,
      source: 'both',
      mk,
      bb,
      text: `${mk.text}；同时 ${bb.text}`,
    };
  }
  if (mk?.ready) {
    return {
      ...mk,
      source: 'myriad_knots',
      mk,
      bb,
      text: bb?.available && !bb.ready ? `${mk.text}（柏宝书当前为空已跳过）` : mk.text,
    };
  }
  if (bb?.ready) {
    return {
      ...bb,
      source: 'baibai',
      mk,
      bb,
      text: mk?.available && !mk.ready ? `${bb.text}（千千结暂未就绪）` : bb.text,
    };
  }
  if (bb?.available && mk?.available) {
    return { available: true, ready: false, source: 'none', mk, bb, text: `千千结：${mk.text}；柏宝书：${bb.text}` };
  }
  if (mk?.available) return { ...mk, source: 'myriad_knots', mk, bb };
  if (bb?.available) return { ...bb, source: 'baibai', mk, bb };
  return {
    available: false,
    ready: false,
    source: 'none',
    mk,
    bb,
    text: '未检测到柏宝书或千千结插件（生成时将自动略过，直接使用酒馆可见上下文）',
  };
}
