import { parsePhoneReport, serializePhone, resolveMessageStickers, phoneSourceBlock, captureStickerSnapshot } from './phone-format.js?v=1.4.21';
import { extractTitle } from './story-title.js?v=1.4.21';
import { cleanHtml, htmlIssue } from './html-work.js?v=1.4.21';
import { parsePhone } from './reader.js?v=1.4.21';
import { buildMessages, normalizeMemoryInjectConfig } from './prompt.js?v=1.4.21';
import { normalizeMemorySource } from './baibai-memory.js?v=1.4.21';
import { stripDefaultFilters } from './preset-regex.js?v=1.4.21';

function stripLeadingOverlap(body, reference, thinkTags = '') {
  const raw = String(body || '');
  const ref = String(reference || '').trim();
  if (!raw || !ref) return raw;
  const cleanRef = stripNonStoryBlocks(ref, thinkTags).trim() || ref;
  for (const candidate of [ref, cleanRef]) {
    if (!candidate) continue;
    if (raw.startsWith(candidate)) return raw.slice(candidate.length).trim();
    // Fuzzy prefix check: handle minor punctuation/whitespace/tag drift
    // when a model echoes the entire previous chapter before writing the next one.
    const probeLen = Math.min(candidate.length, 60);
    if (probeLen >= 16) {
      const stripNoise = s => s.replace(/[\s\p{P}\p{S}]/gu, '');
      const candNorm = stripNoise(candidate);
      const headNorm = stripNoise(candidate.slice(0, probeLen));
      const rawHeadNorm = stripNoise(raw.slice(0, Math.min(raw.length, probeLen + 20)));
      if (headNorm.length >= 12 && rawHeadNorm.startsWith(headNorm)) {
        const tailAnchor = candNorm.slice(-Math.min(candNorm.length, 32));
        if (tailAnchor.length >= 8) {
          let norm = '';
          const origEnd = [];
          const scanLimit = Math.min(raw.length, Math.ceil(candidate.length * 1.25) + 120);
          for (let i = 0; i < scanLimit; i++) {
            const ch = raw[i];
            if (!/[\s\p{P}\p{S}]/u.test(ch)) {
              norm += ch;
              origEnd.push(i + 1);
            }
          }
          const searchStart = Math.max(0, candNorm.length - tailAnchor.length - Math.max(8, Math.floor(candNorm.length * 0.15)));
          const searchEnd = Math.min(norm.length, candNorm.length + Math.max(8, Math.floor(candNorm.length * 0.15)));
          const idx = norm.lastIndexOf(tailAnchor, searchEnd);
          if (idx >= searchStart) {
            const cutEnd = origEnd[idx + tailAnchor.length - 1];
            const rest = raw.slice(cutEnd).replace(/^[\s\p{P}]+/u, '').trim();
            return rest;
          }
        }
      }
    }
  }
  return raw;
}

export function stripNonStoryBlocks(text, customThinkTags = '') {
  return stripDefaultFilters(text, customThinkTags)
    .replace(/<shunxi-title>[\s\S]*?(?:<\/shunxi-title>|$)/gi, '');
}

export const countWords = (text, customThinkTags = '') => Array.from(stripNonStoryBlocks(text, customThinkTags).replace(/[^\p{L}\p{N}]/gu, '')).length;
export function readableText(content, mode, names, customThinkTags = '') {
  if (mode !== 'phone') return stripNonStoryBlocks(content, customThinkTags).trim() || content;
  return parsePhone(content, names).map(m => [m.group ? `群聊：${m.group}，${m.sender === 'user' ? '我方' : m.speaker || '系统'}` : '', m.type, m.text, m.title, m.description, m.address, m.source, m.sticker, m.amount, m.status].filter(Boolean).join(' ')).join('\n');
}
export const contentLength = (content, mode, names, customThinkTags = '') => !content?.trim() ? 0 : mode === 'html' ? content.length : mode === 'phone' ? parsePhone(content, names).length : countWords(content, customThinkTags);
const checkInput = () => {};

export async function ensureSummaries({ story, host, settings, signal, onPhase, onSave }) {
  if (story.mode === 'html') return null;
  story.summaries ||= [];
  const target = Math.floor(story.chapters.length / 10) * 10;
  if (settings?.autoSummary !== true) {
    return story.summaries.filter(s => s.through <= target).sort((a,b) => b.through - a.through)[0] || null;
  }
  const thinkTags = settings?.thinkTags || '';
  for (let through = 10; through <= target; through += 10) {
    if (story.summaries.some(s => s.through === through)) continue;
    const block = story.chapters.slice(through - 10, through);
    if (block.some(ch => !ch.complete && !ch.content?.trim())) throw new Error('待总结的章节包含未完成内容。');
    const previous = story.summaries.find(s => s.through === through - 10);
    const source = [previous ? `此前剧情总结：${previous.content}` : '', ...block.map((ch,i) => `第 ${through - 9 + i} 节：\n${readableText(ch.content, ch.mode || story.mode, { character: story.snapshot?.character?.name, persona: story.snapshot?.persona?.name }, thinkTags)}`)].filter(Boolean).join('\n\n');
    const messages = [{ role: 'system', content: '你是剧情记录员。把提供的剧情压缩为 200—300 字的连贯叙述。保留重要事件、关系变化、未解决的线索和当前情境。包含此前总结中的必要事实，不添加事件。不分点、不加标题、不写创作说明，只输出一段叙述。' }, { role: 'user', content: source }];
    onPhase?.(`正在总结第 ${through - 9}—${through} 节…`);
    let result = '';
    const summaryMaxTokens = Math.max(4096, Math.min(Number(settings.maxTokens) || 8192, 8192));
    for (let attempt = 0; attempt < 2; attempt++) {
      checkInput(messages);
      const raw = await host.generate({ messages, settings: { ...settings, maxTokens: summaryMaxTokens }, snapshot: null, signal, onPhase, stage: `剧情总结（第 ${through - 9}—${through} 节）` });
      result = stripNonStoryBlocks(raw, thinkTags)
        .replace(/^\s*(?:#+[^\n]*\n+|[-*•]\s*)/gm, '')
        .replace(/\s*\r?\n+\s*/g, '')
        .trim();
      const size = countWords(result, thinkTags);
      if (size >= 150 && size <= 380) break;
      if (attempt === 1) {
        if (size >= 30) {
          if (result.length > 420) result = result.slice(0, 400).replace(/[，、；][^。！？!?]*$/, '。');
          break;
        }
        throw new Error(`剧情总结未达到有效叙述要求（收到 ${size} 字）。章节已保留。`);
      }
      messages.push({ role: 'assistant', content: result || raw }, { role: 'user', content: `刚才是 ${size} 字。请改写为 200—300 字的一段连贯叙述，只输出总结。` });
    }
    signal?.throwIfAborted();
    story.summaries.push({ through, content: result });
    await onSave?.();
  }
  return story.summaries.filter(s => s.through <= target).sort((a,b) => b.through - a.through)[0] || null;
}

export async function generateChapter({ host, settings, snapshot, story, prompt, mode, instruction = '', signal, onChunk, onPhase, onWarnings, onTitle, summary, initialContent = '', onSource, promptRegex = [] }) {
  const memorySource = normalizeMemorySource(settings);
  const memoryInject = normalizeMemoryInjectConfig(settings);
  let pluginMemory = null;
  if (memorySource !== 'off' && typeof host.readPluginMemoryStructured === 'function') {
    const queryStr = [prompt, instruction].filter(Boolean).join('\n').slice(0, 8000);
    const focusStr = (instruction || prompt || '').slice(0, 2000);
    const participantNames = [snapshot?.character?.name, snapshot?.persona?.name].filter(Boolean);
    try {
      const structured = await host.readPluginMemoryStructured({
        source: memorySource,
        maxSummaryFloors: settings?.memorySummaryFloors,
        enableRecall: settings?.memoryEnableRecall !== false,
        query: queryStr,
        focusQuery: focusStr,
        participantNames,
      });
      pluginMemory = structured?.promptMessage || null;
    } catch {}
  }
  const chapterGenType = (story?.chapters?.length && settings?.continuationGenType === 'continue') ? 'continue' : 'normal';
  if (mode === 'html') {
    const isCont = Boolean(story?.chapters?.length);
    const messages = buildMessages({ snapshot, prompt, mode, instruction, chapters: story?.chapters || [], summary, promptRegex, pluginMemory, memoryInject, generationType: chapterGenType });
    checkInput(messages); signal?.throwIfAborted(); onPhase?.(isCont ? `正在续写第 ${story.chapters.length + 1} 节 HTML…` : '正在生成完整 HTML…');
    const sourceContent = await host.generate({ messages, settings, snapshot, signal, onPhase, generationType: chapterGenType, stage: isCont ? `续写第 ${story.chapters.length + 1} 节 HTML` : 'HTML 番外生成', onChunk: raw=>{onSource?.(raw);onChunk?.(cleanHtml(raw));} });
    onSource?.(sourceContent);
    const content = cleanHtml(sourceContent);
    signal?.throwIfAborted();
    if (!sourceContent.trim()) throw Object.assign(new Error('HTML 回复为空。'), { code: 'EMPTY_RESPONSE' });
    const issue = htmlIssue(sourceContent); onChunk?.(content);
    return { content:content||sourceContent, sourceContent, title: extractTitle(content, 'html').title, complete: !issue, htmlIssue: issue, actual: content.length, unit: '字符', rounds: 0, short: false };
  }
  const target = mode === 'phone' ? settings.targetMessages || 50 : settings.words;
  const unit = mode === 'phone' ? '条' : '字';
  const autoTopUp = settings.autoTopUp === true;
  const thinkTags = settings.thinkTags || '';
  const base = buildMessages({ snapshot, prompt, mode, instruction, chapters: story?.chapters || [], words: settings.words, targetMessages: target, stickers: settings.stickers, summary, thinkTags, promptRegex, pluginMemory, memoryInject, generationType: chapterGenType });
  onWarnings?.(base.warnings || []);
  let sourceContent = '';
  const names = { character: snapshot?.character?.name, persona: snapshot?.persona?.name };
  let content = mode === 'phone' && initialContent ? serializePhone(parsePhoneReport(initialContent, names).messages) : initialContent, title = '', rounds = 0, failures = 0, stagnant = 0, lastPart = '';
  const metrics = (short = false) => { const size = contentLength(content, mode, names, thinkTags); return { content, sourceContent, title, complete: true, ...(mode === 'phone' ? { stickerSnapshot: captureStickerSnapshot(content, settings.stickers, names) } : {}), ...(mode === 'phone' ? { messageCount: size, targetMessages: target } : { wordCount: size, targetWords: target }), actual: size, target, unit, rounds, short }; };
  for (let attempt = 0; attempt < 50; attempt++) {
    signal?.throwIfAborted();
    const prior = content, size = prior ? contentLength(prior, mode, names, thinkTags) : 0;
    if (size >= target && !(attempt === 0 && initialContent)) return metrics(false);
    let messages = [...base];
    if (prior) {
      rounds++;
      const isManualExtend = size >= target;
      const deficit = isManualExtend
        ? (mode === 'phone' ? Math.max(15, Math.round(target * 0.5)) : Math.max(800, Math.round(target * 0.4)))
        : Math.max(mode === 'phone' ? 10 : 300, target - size + (mode === 'phone' ? 0 : 50));
      onPhase?.(attempt === 0 && initialContent
        ? (isManualExtend ? `当前已生成 ${size}${unit}，正在继续顺延续写本节…` : `当前 ${size}/${target}${unit}，正在继续补足…`)
        : `已生成 ${size}/${target}${unit}，正在自动补写（${rounds}）…`);
      const promptTail = isManualExtend
        ? `本节目前已有 ${size}${unit}，但结尾或情节尚未收束完整。请紧接上文末尾最后一句自然顺延续写至少 ${deficit} ${unit}`
        : `本节目前 ${size}${unit}，未达到 ${target}${unit}。请自然补充至少 ${deficit} ${unit}`;
      const priorClean = mode === 'prose' ? (stripNonStoryBlocks(prior, thinkTags).trim() || prior) : prior;
      const contPrompt = promptTail + (instruction?.trim() && attempt === 0 && initialContent ? `（本次续写要求：${instruction.trim()}）` : '') + (mode === 'phone' ? '消息。保持本节原有会话和发言者身份，先重申 [私聊] 或 [群聊|原群名]；群成员用 成员:原姓名。我方仍用 user。仅输出新增消息及标记，放在 <小手机>...</小手机> 内，不重复已有消息。' : '，把未写完的画面、对话或情节完整展开。请遵循当前预设的叙事文风与标签结构，只输出接在末尾的新正文，不重复上文。');
      messages = buildMessages({
        snapshot, prompt, mode, instruction, chapters: story?.chapters || [],
        words: settings.words, targetMessages: target, stickers: settings.stickers,
        summary, thinkTags, priorContent: priorClean, continuePrompt: contPrompt, promptRegex,
        pluginMemory, memoryInject, generationType: 'continue',
      });
    } else onPhase?.(settings.stream === false ? '正在等待完整回复…' : '正在生成…');
    checkInput(messages);
    let streamed = '', rawPart;
    const acceptTitle = (parsed, final = false) => { if (!(story?.chapters || []).some(ch => (ch.mode || story.mode) === 'prose') && (!title || final) && parsed.title) { title = parsed.title; onTitle?.(title); } return parsed.content; };
    try {
      const attemptGenType = prior ? 'continue' : chapterGenType;
      rawPart = await host.generate({ messages, settings, snapshot, signal, onPhase, generationType: attemptGenType, stage: prior ? `自动补写（第 ${rounds} 轮）` : (story?.chapters?.length ? `续写第 ${story.chapters.length + 1} 节` : '番外生成'), onChunk: part => {
        streamed = part;
        const body = acceptTitle(extractTitle(part, mode));
        if (mode === 'prose') {
      const cleanTail = prior ? stripLeadingOverlap(stripNonStoryBlocks(body, thinkTags).trim(), prior, thinkTags) : (() => {
        const prevCh = story?.chapters?.length ? story.chapters.at(-1) : null;
        if (prevCh && (prevCh.mode || story.mode) === 'prose' && prevCh.content) {
          const stripped = stripLeadingOverlap(body, prevCh.content, thinkTags);
          if (stripped && stripped !== body) return stripped;
        }
        return body;
      })();
      onChunk?.(prior ? (cleanTail ? prior + '\n\n' + cleanTail : prior) : cleanTail);
        } else if (!prior) {
          onChunk?.(part);
        } else {
          try {
            const old = parsePhoneReport(prior, names).messages;
            const next = resolveMessageStickers(parsePhoneReport(part, { ...names, group: old.at(-1)?.group }).messages, settings.stickers, { embedLocal: false });
            onChunk?.(serializePhone([...old, ...next]));
          } catch {
            onChunk?.(prior + '\n' + part);
          }
        }
      } });
      if (!String(rawPart || '').trim() || /^\s*<none>\s*$/i.test(rawPart)) throw Object.assign(new Error('API 返回空内容。'), { code: 'EMPTY_RESPONSE' });
      failures = 0;
    } catch (error) {
      if (mode === 'prose' && streamed.trim()) { sourceContent += (sourceContent ? '\n\n' : '') + streamed; onSource?.(sourceContent); }
      // Preserve complete streamed phone rows even on abort, 429, or retry exhaustion.
      if (mode === 'phone' && streamed.trim()) {
        sourceContent += (sourceContent ? '\n\n' : '') + phoneSourceBlock(streamed); onSource?.(sourceContent);
        const old = prior ? parsePhoneReport(prior, names).messages : [];
        const next = resolveMessageStickers(parsePhoneReport(streamed, { ...names, group: old.at(-1)?.group }).messages, settings.stickers, { embedLocal: false });
        content = serializePhone([...old, ...next]); onChunk?.(content || streamed);
      }
      signal?.throwIfAborted();
      const maxFallbackRetries = settings.autoRetryEnabled === false ? 0 : Math.max(1, Math.min(20, Number(settings.autoRetryMaxCount) || 3));
      const alreadyExhausted = error?.code === 'RETRY_EXHAUSTED';
      const retryable = !alreadyExhausted && (error?.code === 'EMPTY_RESPONSE' || error?.code === 'SHORT_RESPONSE' || error?.code === 'REQUEST_TIMEOUT' || /<none>|fetch|network|timeout|超时|502|503|504|429|stream|terminated/i.test(String(error?.message || error)));
      if (!retryable || ++failures > maxFallbackRetries) throw error;
      // Keep a partial streamed prose response ONLY during top-up/extend rounds or when the stream
      // already produced meaningful text; otherwise let a fresh retry regenerate cleanly under chapterGenType.
      const prevChapterForRetry = !prior && story?.chapters?.length ? story.chapters.at(-1) : null;
      if (mode === 'prose' && streamed.trim() && !/^\s*<none>\s*$/i.test(streamed)) {
        const rawExtracted = acceptTitle(extractTitle(streamed, mode)).trim();
        let part = prior ? stripLeadingOverlap(stripNonStoryBlocks(rawExtracted, thinkTags).trim(), prior, thinkTags) : rawExtracted;
        if (!prior && prevChapterForRetry?.content) {
          const strippedPrev = stripLeadingOverlap(part, prevChapterForRetry.content, thinkTags);
          if (strippedPrev && strippedPrev !== part) part = strippedPrev;
        }
        const canAppendPartial = Boolean(prior) || part.length >= 200;
        if (part && canAppendPartial) {
          content = prior ? prior + '\n\n' + part : part;
          onChunk?.(content);
        }
      }
      onPhase?.('回复中断或为空，已保留内容，正在重新请求…');
      continue;
    }
      const rawBody = acceptTitle(extractTitle(rawPart, mode), true).trim();
    const body = (mode === 'prose' && prior) ? stripNonStoryBlocks(rawBody, thinkTags).trim() : rawBody;
    if (mode === 'phone') {
      sourceContent += (sourceContent ? '\n\n' : '') + phoneSourceBlock(rawPart); onSource?.(sourceContent);
      const parsed = parsePhoneReport(body, { ...names, group: prior ? parsePhoneReport(prior, names).messages.at(-1)?.group : '' });
      if (parsed.warnings.length) onWarnings?.(parsed.warnings);
      if (!parsed.recognized) onWarnings?.(['本次回复未识别到消息，原始回复已保留，正在尝试补足。']);
      const next = resolveMessageStickers(parsed.messages, settings.stickers, { embedLocal: false });
      const old = prior ? parsePhoneReport(prior, names).messages : [];
      let overlap = 0;
      for (let n = Math.min(old.length, next.length); n > 0; n--) {
        if (JSON.stringify(old.slice(-n)) === JSON.stringify(next.slice(0, n))) { overlap = n; break; }
      }
      content = serializePhone([...old, ...next.slice(overlap)]);
    } else {
      sourceContent += (sourceContent ? '\n\n' : '') + rawPart; onSource?.(sourceContent);
      // Guard against models echoing either the previous chapter (when starting a new chapter)
      // or the current `prior` draft (during top-up/extend), even with minor punctuation drift.
      let deduped = body;
      const prevChapter = !prior && story?.chapters?.length ? story.chapters.at(-1) : null;
      if (prevChapter?.mode !== 'phone' && prevChapter?.mode !== 'html' && prevChapter?.content) {
        const strippedPrev = stripLeadingOverlap(deduped, prevChapter.content, thinkTags);
        if (strippedPrev && strippedPrev !== deduped) deduped = strippedPrev;
      }
      const part = prior && deduped === lastPart
        ? ''
        : prior
          ? stripLeadingOverlap(deduped, prior, thinkTags)
          : deduped;
      content = part ? (prior ? prior + '\n\n' + part : part) : prior;
    }
    lastPart = body;
    onChunk?.(content);
    const newSize = contentLength(content, mode, names, thinkTags);
    // When autoTopUp is disabled, complete immediately after a valid single generation round (or after 1 top-up round when manually clicking '继续补足').
    if (!autoTopUp && newSize > size && (!initialContent || rounds >= 1)) {
      return metrics(newSize < target);
    }
    // Treat micro-progress (< 10 words in prose) as stagnant so it cannot loop 50 times adding 1 word per round.
    const minGain = mode === 'prose' ? Math.min(10, Math.max(1, target - size)) : 1;
    stagnant = (newSize - size) < minGain ? stagnant + 1 : 0;
    if (newSize >= target) return metrics(false);
    if (stagnant >= 2) throw Object.assign(new Error('模型连续未增加新内容，尚未达到目标。内容已保留，可点击继续补足。'), { code: 'NO_PROGRESS' });
  }
  throw Object.assign(new Error('本次多轮补写仍未达到目标，已保留全部内容，可点击继续补足。'), { code: 'TARGET_UNMET' });
}
