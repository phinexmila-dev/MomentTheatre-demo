import { phonePrompt, parsePhoneReport, serializePhone } from './phone-format.js?v=1.4.21';
import { HTML_PROMPT, HTML_CONTINUE_PROMPT, summarizeHtmlForContext } from './html-work.js?v=1.4.21';
import { expandPrompt, macroContext } from './prompt-macros.js?v=1.4.21';
import { shouldTrigger, promptRole, injectHistory } from './prompt-injection.js?v=1.4.21';
import { stripDefaultFilters, applyPromptRegex } from './preset-regex.js?v=1.4.21';
import { hasInjectedPluginMemory } from './baibai-memory.js?v=1.4.21';

const string = value => typeof value === 'string' ? value : '';

function cleanProseHistoryContent(raw, thinkTags = '') {
  const text = string(raw);
  if (!text) return '';
  const out = stripDefaultFilters(text, thinkTags)
    .replace(/<shunxi-title>[\s\S]*?(?:<\/shunxi-title>|$)/gi, '')
    .trim();
  return out || text;
}

export const expand = expandPrompt;
function matchesKey(key, corpus, sensitive = false, whole = false) {
  key = string(key);
  if (!key) return false;
  if (/^\/.+\/[a-z]*$/.test(key)) {
    const last = key.lastIndexOf('/');
    try { return new RegExp(key.slice(1, last), key.slice(last + 1).replace(/[gy]/g, '')).test(corpus); }
    catch { return false; }
  }
  const needle = sensitive ? key : key.toLocaleLowerCase();
  const haystack = sensitive ? corpus : corpus.toLocaleLowerCase();
  if (!whole) return haystack.includes(needle);
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`, 'u').test(haystack);
}
export function selectWorldEntries(books, corpus, snapshot, macros = macroContext(), generationType = 'normal') {
  const selected = [];
  for (const book of books || []) for (const entry of Object.values(book.entries || {})) {
    if (entry.disable || !shouldTrigger(entry.triggers, generationType)) continue;
    const name = entry.comment || `条目 ${entry.uid}`;
    if (entry.sticky || entry.cooldown || entry.delay || entry.group || entry.vectorized || entry.scanDepth != null || entry.delayUntilRecursion) {
      macros.warnings.add(`世界书「${book.name} / ${name}」使用复杂触发设置；本次按独立番外的常驻／关键词匹配取材，不复用正文的计时、分组、扫描深度或向量状态。`);
    }
    if (entry.useProbability && Number(entry.probability) < 100 && Math.random() * 100 >= Math.max(0, Number(entry.probability))) continue;
    const searchCorpus = [corpus, entry.matchCharacterDescription ? snapshot.character?.description : '', entry.matchCharacterPersonality ? snapshot.character?.personality : '', entry.matchScenario ? snapshot.character?.scenario : '', entry.matchPersonaDescription ? snapshot.persona?.description : ''].filter(Boolean).join('\n');
    let active = entry.constant === true;
    if (!active) {
      const keys = Array.isArray(entry.key) ? entry.key : [];
      active = keys.some(key => matchesKey(expand(key, snapshot, macros), searchCorpus, entry.caseSensitive === true, entry.matchWholeWords === true));
      const secondary = Array.isArray(entry.keysecondary) ? entry.keysecondary : [];
      if (active && entry.selective && secondary.length) {
        const checks = secondary.map(key => matchesKey(expand(key, snapshot, macros), searchCorpus, entry.caseSensitive === true, entry.matchWholeWords === true));
        const logic = Number(entry.selectiveLogic || 0);
        active = logic === 0 ? checks.some(Boolean) : logic === 1 ? !checks.every(Boolean) : logic === 2 ? !checks.some(Boolean) : logic === 3 ? checks.every(Boolean) : false;
      }
    }
    if (active) {
      let position = Number(entry.position || 0);
      if ([2, 3].includes(position)) {
        macros.warnings.add(`世界书「${name}」位于作者注释附近；独立番外没有正文作者注释，已放入番外前文深度位置。`);
        position = 4;
      } else if (![0, 1, 4, 5, 6].includes(position)) {
        macros.warnings.add(`世界书「${name}」的扩展插入位置在番外中按角色后资料提供。`);
        position = 1;
      }
      selected.push({ content: expand(entry.content, snapshot, macros), position, order: Number(entry.order || 0), depth: Number(entry.depth ?? 4), role: ['system', 'user', 'assistant'][Number(entry.role || 0)] || 'system' });
    }
  }
  return selected.sort((a, b) => b.order - a.order);
}
export const MEMORY_INJECT_POSITIONS = Object.freeze([
  'top',
  'before_char',
  'after_char',
  'after_wi_after',
  'before_history',
  'before_preset',
  'after_preset',
  'in_chat',
]);

export function normalizeMemoryInjectConfig(input = {}) {
  const s = input && typeof input === 'object' ? input : {};
  const rawPos = s.position ?? s.memoryInjectPosition;
  const position = MEMORY_INJECT_POSITIONS.includes(rawPos) ? rawPos : 'after_char';
  const rawRole = s.role ?? s.memoryInjectRole;
  const role = promptRole(rawRole);
  const rawDepth = Number(s.depth ?? s.memoryInjectDepth);
  const depth = Number.isFinite(rawDepth) ? Math.min(100, Math.max(0, Math.floor(rawDepth))) : 4;
  const rawAnchor = s.anchorId ?? s.memoryInjectAnchor;
  const anchorId = typeof rawAnchor === 'string' ? rawAnchor.trim().slice(0, 200) : '';
  return { position, role, depth, anchorId };
}

export function buildMessages({ snapshot, prompt, mode, chapters = [], instruction = '', words = 5000, targetMessages = 50, summary = null, stickers = [], allowRetract = false, maxInputChars = Infinity, thinkTags = '', priorContent = '', continuePrompt = '', promptRegex = [], pluginMemory = null, memoryInject = null, generationType: explicitGenType = '' }) {
  if (!snapshot) throw new Error('这篇番外缺少人物资料，请重新选择资料后创建。');
  const macros = macroContext();
  const c = snapshot.character || {}, u = snapshot.persona || {};
  const reference = chapters.slice(summary?.through || 0).map(chapter => chapter.mode === 'phone'
    ? { ...chapter, content: serializePhone(parsePhoneReport(chapter.content, { character: snapshot.character?.name, persona: snapshot.persona?.name }).messages) }
    : chapter.mode === 'html'
      ? { ...chapter, content: summarizeHtmlForContext(chapter.content) }
      : { ...chapter, content: cleanProseHistoryContent(chapter.content, thinkTags) });
  const initial = expand(prompt, snapshot, macros);
  const continuation = expand(instruction, snapshot, macros);
  const originalContext = Array.isArray(snapshot.context) ? snapshot.context : [];
  const corpus = [initial, summary?.content || '', ...originalContext.map(m => m.content), ...reference.map(ch => ch.content), continuation].join('\n');
  const generationType = ['normal', 'continue', 'quiet'].includes(explicitGenType)
    ? explicitGenType
    : (priorContent && continuePrompt ? 'continue' : 'normal');
  const activePromptRegex = Array.isArray(promptRegex) ? promptRegex : [];
  const entries = selectWorldEntries(snapshot.books, corpus, snapshot, macros, generationType).map(e => (
    activePromptRegex.length
      ? { ...e, content: applyPromptRegex(e.content, activePromptRegex, { placement: 5, depth: 0, snapshot }) }
      : e
  )).filter(e => e.content?.trim());
  const before = entries.filter(e => e.position === 0).map(e => e.content).join('\n\n');
  const after = entries.filter(e => e.position === 1).map(e => e.content).join('\n\n');
  const hasPresetPrompts = Boolean(snapshot.preset?.prompts?.length);
  const format = mode === 'html' ? (chapters.length ? HTML_CONTINUE_PROMPT : HTML_PROMPT) : mode === 'phone'
    ? phonePrompt(stickers, allowRetract)
    : hasPresetPrompts
      ? '请严格遵循当前预设的叙事文风与标签结构输出本节完整正文（正文使用自然段落，无需额外添加章节编号标题；发言使用成对引号，按文意可使用 **加粗**、*斜体*、~~删除线~~）。'
      : '输出可直接阅读的正文，用自然段落，不输出章节编号、创作说明或 HTML。发言使用成对引号；按文意可使用 **加粗**、*斜体*、~~删除线~~，无需刻意凑齐格式。';
  const target = mode === 'html' ? '一份完整可独立运行的 HTML 文档' : mode === 'phone' ? `至少 ${targetMessages} 条消息（按有效消息行计数，不按字数）` : `至少 ${words} 字`;
  const history = [{ role: 'system', content: '[Start a new Chat]' }];
  for (const message of originalContext) { if (['user','assistant'].includes(message.role) && typeof message.content==='string') history.push({role:message.role,content:message.content}); }
  if (!chapters.length) {
    const htmlTitleHint = mode === 'html' && !chapters.some(ch => (ch.mode || 'prose') === 'prose')
      ? '\n必须根据故事内容拟定一个独立标题，放在完整 HTML 的 <title> 中。'
      : '';
    history.push({
      role: 'user',
      content: mode === 'html'
        ? `番外要求：\n${initial}\n\n${format}${htmlTitleHint}`
        : `番外要求：\n${initial}\n\n现在生成第一节，${target}。\n${format}`,
    });
  } else {
    history.push({ role: 'user', content: `番外要求：\n${initial}` });
    if (summary) history.push({ role: 'system', content: `截至第 ${summary.through} 节的剧情总结：\n${summary.content}` });
    reference.forEach((chapter, i) => {
      const chapterNum = (summary?.through || 0) + i + 1;
      if (chapter.instruction) history.push({ role: 'user', content: chapter.instruction });
      else if (i > 0 || summary) history.push({ role: 'user', content: `继续第 ${chapterNum} 节剧情。` });
      history.push({ role: 'assistant', content: chapter.content });
    });
    history.push({
      role: 'user',
      content: mode === 'html'
        ? `根据以上番外续写第 ${chapters.length + 1} 节，请直接从第 ${chapters.length} 节结束之后开始创作全新内容，严禁复述或重写上一节。本节${target}。${continuation ? `本次要求：${continuation}` : '请自然接续。'}\n${format}`
        : `【新章节 · 第 ${chapters.length + 1} 节】请直接从上一节结束之后的时间/场景开始写全新剧情，严禁重写、复述或复制上一节已出现的正文。本节${target}。${continuation ? `本次要求：${continuation}` : '请自然接续。'}\n${format}`,
    });
  }
  if (priorContent && continuePrompt) {
    history.push(
      { role: 'assistant', content: priorContent },
      { role: 'user', content: continuePrompt },
    );
  }
  const blocks = {
    charDescription: expand(c.description, snapshot, macros), charPersonality: expand(c.personality, snapshot, macros), scenario: expand(c.scenario, snapshot, macros),
    personaDescription: expand(u.description, snapshot, macros), dialogueExamples: [entries.filter(e => e.position === 5).map(e => e.content).join('\n'), expand(c.mes_example, snapshot, macros), entries.filter(e => e.position === 6).map(e => e.content).join('\n')].filter(Boolean).join('\n\n'), worldInfoBefore: before, worldInfoAfter: after,
  };
  // Track the exact origin key for each pushed message so injection positions
  // match real preset slots cleanly (even with wrapper prompts or macro-based presets).
  const messages = [{ role: 'system', content: `当前角色：${c.name || '角色'}。当前用户人物：${u.name || '我'}。`, __slot: 'header' }];
  const preset = snapshot.preset;
  let historyAdded = false;
  const injections = entries.filter(e => e.position === 4);
  const historySlot = { history: true };
  if (preset?.prompts?.length) {
    const order = preset.prompt_order?.find(o => String(o.character_id) === String(snapshot.characterIndex))
      || preset.prompt_order?.find(o => Number(o.character_id) === 100001)
      || preset.prompt_order?.find(o => Number(o.character_id) === 100000)
      || preset.prompt_order?.[0];
    const sequence = order?.order || preset.prompts.map(p => ({ identifier: p.identifier, enabled: p.enabled !== false }));
    for (const item of sequence) {
      if (!item.enabled) continue;
      const p = preset.prompts.find(p => p.identifier === item.identifier);
      if (!p) continue;
      if (!shouldTrigger(p.injection_trigger, generationType)) continue;
      if (p.marker && p.identifier === 'chatHistory') {
        if (!historyAdded) { messages.push(historySlot); historyAdded = true; }
        continue;
      }
      let content;
      let slot = p.identifier || '';
      if (p.marker && Object.hasOwn(blocks, p.identifier)) content = blocks[p.identifier];
      else if (p.content) {
        content = expand(p.content, snapshot, macros);
        if (!p.marker) {
          if (blocks.worldInfoAfter?.trim() && content.includes(blocks.worldInfoAfter)) slot = 'worldInfoAfter';
          else if (blocks.charDescription?.trim() && content.includes(blocks.charDescription)) slot = 'charDescription';
          else if (blocks.worldInfoBefore?.trim() && content.includes(blocks.worldInfoBefore)) slot = 'worldInfoBefore';
        }
      } else if (p.marker) { macros.warnings.add('预设占位项「' + (p.name || p.identifier) + '」没有可读取的内容，本次略过该空项。'); continue; }
      if (!content?.trim()) continue;
      const role = promptRole(p.role);
      if (Number(p.injection_position) === 1) {
        injections.push({ content, role, depth: p.injection_depth ?? 4, order: p.injection_order ?? 100 });
      } else messages.push({ role, content, __slot: slot });
    }
  } else {
    for (const key of ['worldInfoBefore', 'charDescription', 'charPersonality', 'scenario', 'personaDescription', 'dialogueExamples', 'worldInfoAfter']) {
      if (blocks[key]) messages.push({ role: 'system', content: blocks[key], __slot: key });
    }
    if (c.system_prompt) messages.push({ role: 'system', content: expand(c.system_prompt, snapshot, macros), __slot: 'charSystemPrompt' });
  }
  // Custom presets sometimes omit native material slots entirely. Fill those
  // missing slots without re-enabling a declared/disabled marker or duplicating macros.
  if(preset?.prompts?.length){
    const declared=new Set(preset.prompts.filter(p=>p.marker).map(p=>p.identifier));
    const existing=[...messages.filter(m=>!m.history),...injections].map(m=>m.content||'').join('\n');
    const missing=['worldInfoBefore','charDescription','charPersonality','scenario','personaDescription','dialogueExamples','worldInfoAfter']
      .filter(key=>!declared.has(key)&&blocks[key]?.trim()&&!existing.includes(blocks[key]))
      .map(key=>({role:'system',content:blocks[key],__slot:key}));
    const position=historyAdded?messages.indexOf(historySlot):messages.length;
    messages.splice(position,0,...missing);
  }
  // Inject plugin memory according to user-selected position / role / depth.
  const injectCfg = normalizeMemoryInjectConfig(memoryInject || {});
  if (pluginMemory?.content?.trim() && !hasInjectedPluginMemory(messages)) {
    const memoryMsg = { role: injectCfg.role, content: pluginMemory.content, __slot: 'pluginMemory' };
    const coreCharSlots = new Set(['charDescription', 'charPersonality', 'scenario']);
    const charSlots = new Set(['charDescription', 'charPersonality', 'scenario', 'personaDescription', 'dialogueExamples']);
    const firstSlotIdx = slotSet => messages.findIndex(m => m && !m.history && slotSet.has(m.__slot));
    const lastSlotIdx = slotSet => messages.findLastIndex(m => m && !m.history && slotSet.has(m.__slot));
    const findPresetIdx = id => id ? messages.findIndex(m => m && !m.history && m.__slot === id) : -1;
    const histIdx = historyAdded ? messages.indexOf(historySlot) : -1;
    const beforeHistoryPos = () => {
      if (histIdx >= 0) return histIdx;
      const lastSys = messages.findLastIndex(m => m && !m.history && m.role === 'system');
      return lastSys >= 0 ? lastSys + 1 : messages.length;
    };

    if (injectCfg.position === 'in_chat') {
      injections.push({ content: memoryMsg.content, role: memoryMsg.role, depth: injectCfg.depth, order: 999 });
    } else if (injectCfg.position === 'top') {
      messages.unshift(memoryMsg);
    } else if (injectCfg.position === 'before_char') {
      const charIdx = firstSlotIdx(coreCharSlots);
      if (charIdx >= 0) {
        messages.splice(charIdx, 0, memoryMsg);
      } else {
        const anyCharIdx = firstSlotIdx(charSlots);
        const wiBeforeIdx = lastSlotIdx(new Set(['worldInfoBefore']));
        messages.splice(anyCharIdx >= 0 ? anyCharIdx : (wiBeforeIdx >= 0 ? wiBeforeIdx + 1 : beforeHistoryPos()), 0, memoryMsg);
      }
    } else if (injectCfg.position === 'after_wi_after') {
      const wiAfterIdx = lastSlotIdx(new Set(['worldInfoAfter']));
      if (wiAfterIdx >= 0) {
        messages.splice(wiAfterIdx + 1, 0, memoryMsg);
      } else {
        const lastCharIdx = lastSlotIdx(coreCharSlots);
        messages.splice(lastCharIdx >= 0 ? lastCharIdx + 1 : beforeHistoryPos(), 0, memoryMsg);
      }
    } else if (injectCfg.position === 'before_history') {
      messages.splice(beforeHistoryPos(), 0, memoryMsg);
    } else if (injectCfg.position === 'before_preset' || injectCfg.position === 'after_preset') {
      const anchorIdx = findPresetIdx(injectCfg.anchorId);
      if (anchorIdx >= 0) {
        messages.splice(injectCfg.position === 'after_preset' ? anchorIdx + 1 : anchorIdx, 0, memoryMsg);
      } else {
        const wiAfterIdx = firstSlotIdx(new Set(['worldInfoAfter']));
        const lastCharIdx = lastSlotIdx(coreCharSlots);
        messages.splice(wiAfterIdx >= 0 ? wiAfterIdx : (lastCharIdx >= 0 ? lastCharIdx + 1 : beforeHistoryPos()), 0, memoryMsg);
      }
    } else {
      // default: after_char (between char info and worldInfoAfter)
      const wiAfterIdx = firstSlotIdx(new Set(['worldInfoAfter']));
      const lastCoreCharIdx = lastSlotIdx(coreCharSlots);
      // Prefer placing immediately after the last core char block and BEFORE worldInfoAfter;
      // fall back carefully when either side is absent or macro-wrapped.
      const firstCoreCharIdx = firstSlotIdx(coreCharSlots);
      if (wiAfterIdx >= 0 && lastCoreCharIdx >= 0 && lastCoreCharIdx < wiAfterIdx) {
        messages.splice(wiAfterIdx, 0, memoryMsg);
      } else if (lastCoreCharIdx >= 0 && (wiAfterIdx < 0 || lastCoreCharIdx > wiAfterIdx)) {
        messages.splice(lastCoreCharIdx + 1, 0, memoryMsg);
      } else if (wiAfterIdx >= 0) {
        messages.splice(wiAfterIdx, 0, memoryMsg);
      } else {
        messages.splice(beforeHistoryPos(), 0, memoryMsg);
      }
    }
  }
  // Strip internal slot tags before returning so outbound payloads remain pristine.
  for (const m of messages) {
    if (m && !m.history && Object.hasOwn(m, '__slot')) delete m.__slot;
  }
  let processedHistory = history;
  if (activePromptRegex.length) {
    const chatIndices = [];
    for (let i = 0; i < history.length; i++) {
      if (history[i].role === 'user' || history[i].role === 'assistant') chatIndices.push(i);
    }
    const totalChat = chatIndices.length;
    const depthMap = new Map();
    chatIndices.forEach((idx, pos) => depthMap.set(idx, totalChat - 1 - pos));
    processedHistory = [];
    for (let i = 0; i < history.length; i++) {
      const msg = history[i];
      if (!depthMap.has(i)) {
        processedHistory.push(msg);
        continue;
      }
      const depth = depthMap.get(i);
      const placement = msg.role === 'user' ? 1 : 2;
      const transformed = applyPromptRegex(msg.content, activePromptRegex, { placement, depth, snapshot });
      if (!transformed.trim()) {
        if (depth === 0) processedHistory.push(msg);
        continue;
      }
      processedHistory.push({ ...msg, content: transformed });
    }
  }
  const injectedHistory = injectHistory(processedHistory, injections);
  if (historyAdded) messages.splice(messages.indexOf(historySlot), 1, ...injectedHistory);
  else messages.push(...injectedHistory);
  Object.defineProperty(messages, 'warnings', { value: [...macros.warnings] });
  return messages;
}
