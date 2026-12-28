import { sanitizeHtml, parse, walk, generate } from './reading-vendor.js?v=1.4.16';
import { renderProseInline } from './prose.js?v=1.4.16';
import { extractTitle } from './story-title.js?v=1.4.16';
import { cardToken, cardFrame } from './regex-card.js?v=1.4.16';

const str = (x, max = 100000) => typeof x === 'string' ? x.slice(0, max) : '';
const BUILTIN_THINK_TAG_LIST = ['think', 'thinking', 'cot', 'chain_of_thought', 'thought', 'antthinking', 'konatan_planning~', 'storyboard_blueprint', 'ta_plan'];

const thinkPatternCache = new Map();
const thinkExtractCache = new Map();
const compiledRegexCache = new Map();

export function parseThinkTagList(customTags = '') {
  const raw = typeof customTags === 'string' ? customTags.trim() : '';
  const extra = raw
    ? raw
        .split(/[,，;；\n|]+/)
        .map(s => s.trim().replace(/^<\/?\s*|\s*\/?>$/g, '').trim())
        .filter(s => s && /^[\p{L}\p{N}_:~-]{1,60}$/u.test(s))
    : [];
  return [...new Set([...extra, ...BUILTIN_THINK_TAG_LIST])];
}

function getThinkRegexes(customTags = '') {
  const key = typeof customTags === 'string' ? customTags.trim() : '';
  if (thinkPatternCache.has(key)) return thinkPatternCache.get(key);
  const tags = parseThinkTagList(key).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = tags.join('|');
  const entry = {
    pattern,
    openTestRe: new RegExp(`<(?:${pattern})(?:\\s[^>]*)?>`, 'iu'),
    closeTestRe: new RegExp(`<\\/(?:${pattern})\\s*>`, 'iu'),
    closedRe: new RegExp(`<(${pattern})(?:\\s[^>]*)?>([\\s\\S]*?)<\\/\\1\\s*>`, 'giu'),
    orphanCloseRe: new RegExp(`^([\\s\\S]*?)<\\/(?:${pattern})\\s*>`, 'iu'),
    unclosedRe: new RegExp(`<(?:${pattern})(?:\\s[^>]*)?>([\\s\\S]*)$`, 'iu'),
  };
  if (thinkPatternCache.size >= 32) thinkPatternCache.delete(thinkPatternCache.keys().next().value);
  thinkPatternCache.set(key, entry);
  return entry;
}

export function extractThinkingBlocks(rawText, customTags = '') {
  const input = String(rawText ?? '');
  if (!input || !input.includes('<')) return { thoughts: [], stripped: input };
  const tagKey = typeof customTags === 'string' ? customTags.trim() : '';
  const cacheKey = input.length <= 200000 ? `${tagKey}\0${input}` : null;
  if (cacheKey && thinkExtractCache.has(cacheKey)) {
    const cached = thinkExtractCache.get(cacheKey);
    return { thoughts: [...cached.thoughts], stripped: cached.stripped };
  }
  const { openTestRe, closeTestRe, closedRe, orphanCloseRe, unclosedRe } = getThinkRegexes(tagKey);
  const thoughts = [];
  let out = input;
  const hasOpenInitial = openTestRe.test(out);
  const hasCloseInitial = closeTestRe.test(out);
  if (hasOpenInitial && hasCloseInitial) {
    closedRe.lastIndex = 0;
    out = out.replace(closedRe, (_, _tag, inner) => {
      const clean = String(inner || '').trim();
      if (clean) thoughts.push(clean);
      return '';
    });
  }
  if (hasCloseInitial && closeTestRe.test(out)) {
    const closeMatch = out.match(orphanCloseRe);
    if (closeMatch && out.slice(closeMatch[0].length).trim()) {
      const clean = String(closeMatch[1] || '').trim();
      if (clean) thoughts.push(clean);
      out = out.slice(closeMatch[0].length);
    }
  }
  if (hasOpenInitial && openTestRe.test(out)) {
    const unclosedMatch = out.match(unclosedRe);
    if (unclosedMatch) {
      const before = out.slice(0, unclosedMatch.index).trim();
      if (before) {
        const clean = String(unclosedMatch[1] || '').trim();
        if (clean) thoughts.push(clean);
        out = before;
      }
    }
  }
  if (out.includes('<!--')) {
    out = out.replace(/<!--[\s\S]*?(?:-->|$)/gi, '');
  }
  if (cacheKey) {
    if (thinkExtractCache.size >= 64) thinkExtractCache.delete(thinkExtractCache.keys().next().value);
    thinkExtractCache.set(cacheKey, { thoughts: [...thoughts], stripped: out });
  }
  return { thoughts, stripped: out };
}

export function normalizeRegexRules(rules) {
  return (Array.isArray(rules) ? rules : []).slice(0, 200).map((r, i) => ({
    id: str(r.id, 160) || `rule-${i}`, scriptName: str(r.scriptName, 120) || `正则 ${i + 1}`,
    findRegex: str(r.findRegex, 20000), replaceString: str(r.replaceString),
    trimStrings: (Array.isArray(r.trimStrings) ? r.trimStrings : []).slice(0, 100).map(x => str(x, 2000)),
    disabled: r.disabled === true, placement: (Array.isArray(r.placement) ? r.placement : [2]).map(Number).filter(Number.isFinite),
    markdownOnly: r.markdownOnly === true, promptOnly: r.promptOnly === true, runOnEdit: r.runOnEdit === true,
    substituteRegex: [1, 2].includes(Number(r.substituteRegex)) ? Number(r.substituteRegex) : 0,
    minDepth: r.minDepth == null || r.minDepth === '' ? null : Number(r.minDepth),
    maxDepth: r.maxDepth == null || r.maxDepth === '' ? null : Number(r.maxDepth),
  }));
}
export const matchesDepth = (rule, depth = 0) => {
  if (!rule) return false;
  if (rule.minDepth != null && Number.isFinite(Number(rule.minDepth)) && depth < Number(rule.minDepth)) return false;
  if (rule.maxDepth != null && Number.isFinite(Number(rule.maxDepth)) && depth > Number(rule.maxDepth)) return false;
  return true;
};
export const isDepthZeroEligible = rule => matchesDepth(rule, 0);
export const isDisplayRule = rule => {
  if (!rule || rule.disabled) return false;
  if (Array.isArray(rule.placement) && rule.placement.length > 0 && !rule.placement.includes(2)) return false;
  if (rule.promptOnly && !rule.markdownOnly) return false;
  return matchesDepth(rule, 0);
};
export const isPromptRule = (rule, placement, depth = 0) => {
  if (!rule || rule.disabled) return false;
  if (rule.markdownOnly && !rule.promptOnly) return false;
  if (Array.isArray(rule.placement) && rule.placement.length > 0 && !rule.placement.includes(placement)) return false;
  return matchesDepth(rule, depth);
};
export const defaultRegexSelection = rules => (Array.isArray(rules) ? rules : [])
  .filter(r => r && !r.disabled && (!Array.isArray(r.placement) || r.placement.length === 0 || r.placement.some(n => n === 1 || n === 2 || n === 5)))
  .map(r => r.id);
export function selectedRegexRules(detail, settings, field = 'regexPresets') {
  const key = detail.key || detail.name;
  const selection = Object.hasOwn(settings[field] || {}, key) ? settings[field][key] : undefined;
  const selected = selection?.selected ?? defaultRegexSelection(detail.rules);
  return detail.rules.filter(r => selected.includes(r.id)).map(r => ({ ...r, ...selection?.edits?.[r.id], disabled: false }));
}
export function stripDefaultFilters(text, customTags = '') {
  return extractThinkingBlocks(text, customTags).stripped;
}
const VALID_REGEX_FLAGS = new Set(['d', 'g', 'i', 'm', 's', 'u', 'v', 'y']);
export function compileRegex(expression) {
  const source = String(expression || '');
  if (!source) throw new Error('表达式为空');
  let cached = compiledRegexCache.get(source);
  if (!cached) {
    const literal = source.match(/^\/([\s\S]*)\/([a-z]*)$/i);
    if (literal) {
      const seen = new Set();
      let flags = '';
      for (const ch of literal[2]) {
        const lower = ch.toLowerCase();
        if (VALID_REGEX_FLAGS.has(lower) && !seen.has(lower)) {
          seen.add(lower);
          flags += lower;
        }
      }
      // Unicode sets (v) and unicode (u) are mutually exclusive; prefer v only if supported by this runtime.
      if (flags.includes('u') && flags.includes('v')) {
        try { new RegExp('', 'v'); flags = flags.replace('u', ''); }
        catch { flags = flags.replace('v', ''); }
      } else if (flags.includes('v')) {
        try { new RegExp('', 'v'); }
        catch { flags = flags.replace('v', 'u'); }
      }
      cached = new RegExp(literal[1], flags);
    } else {
      cached = new RegExp(source);
    }
    if (compiledRegexCache.size >= 512) compiledRegexCache.delete(compiledRegexCache.keys().next().value);
    compiledRegexCache.set(source, cached);
  }
  cached.lastIndex = 0;
  return cached;
}
function macros(value, snapshot, escaped = false) {
  return value.replace(/\{\{(char|user|newline|noop)\}\}/gi, (_, key) => {
    const text = ({ char: snapshot.character?.name || '角色', user: snapshot.persona?.name || '我', newline:'\n', noop:'' })[key.toLowerCase()];
    return escaped ? text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : text;
  });
}
export function compileRuleRegex(rule, snapshot = {}) {
  return compileRegex(rule.substituteRegex ? macros(rule.findRegex, snapshot, rule.substituteRegex === 2) : rule.findRegex);
}
export function applyPromptRegex(rawText, rules, { placement = 2, depth = 0, snapshot = {} } = {}) {
  let text = String(rawText ?? '');
  if (!text || !Array.isArray(rules) || !rules.length) return text;
  for (const rule of normalizeRegexRules(rules)) {
    if (!isPromptRule(rule, placement, depth)) continue;
    if (!rule.findRegex) continue;
    try {
      const regex = compileRuleRegex(rule, snapshot);
      const template = String(rule.replaceString ?? '');
      text = text.replace(regex, (...args) => {
        const groups = typeof args.at(-1) === 'object' ? args.at(-1) : null;
        const captures = args.slice(0, groups ? -3 : -2);
        const replaced = template.replace(/\{\{match\}\}/gi, '$0').replace(/\$\$|\$(\d+)|\$<([^>]+)>|\$&/g, (token, num, name) => {
          if (token === '$$') return '$';
          let capture = String(name ? groups?.[name] ?? '' : captures[token === '$&' ? 0 : Number(num)] ?? '');
          for (const trim of rule.trimStrings) {
            if (!trim) continue;
            const needle = macros(trim, snapshot);
            if (needle) capture = capture.replaceAll(needle, '');
          }
          return capture;
        });
        return macros(replaced, snapshot);
      });
    } catch {
      // Skip malformed regex without breaking prompt assembly
    }
  }
  return text;
}
function sliceSegments(parts, start, end) {
  let offset = 0;
  return parts.flatMap(part => {
    const left = Math.max(0, start - offset), right = Math.min(part.text.length, end - offset); offset += part.text.length;
    return right > left ? [{ ...part, text: part.text.slice(left, right) }] : [];
  });
}
function visiblePartChars(parts) {
  let total = 0;
  for (const p of parts || []) {
    if (!p?.text) continue;
    if (p.card) { total += p.text.length; continue; }
    if (p.html) {
      if (/<img\b/i.test(p.text)) total += 10;
      const plain = p.text
        .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
        .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
        .replace(/<[^>]*>/g, '')
        .trim();
      total += plain.length;
    } else {
      total += p.text.trim().length;
    }
  }
  return total;
}
function compactParts(list) {
  return list.reduce((out, part) => {
    if (!part.text) return out;
    const last = out.at(-1);
    if (last?.html === part.html && last?.card === part.card) last.text += part.text;
    else out.push({ ...part });
    return out;
  }, []);
}
function extractPostTitleSource(sourceContent) {
  if (typeof sourceContent !== 'string' || !sourceContent.includes('<shunxi-title>')) return '';
  const matches = [...sourceContent.matchAll(/<shunxi-title>\s*([^<]*?)\s*<\/shunxi-title>\s*/gi)];
  if (!matches.length) return '';
  const lastMatch = matches.at(-1);
  const offset = (lastMatch.index ?? 0) + lastMatch[0].length;
  if (lastMatch.index > 0) {
    const beforeTitle = sourceContent.slice(0, lastMatch.index);
    const afterTitle = sourceContent.slice(offset).trim();
    // Avoid slicing off an opening wrapper tag (e.g. <content> before <shunxi-title>) needed by regex rules.
    const opensBefore = beforeTitle.match(/<([a-zA-Z_][\w-]*)\b[^>]*>/g) || [];
    const cutsOpenWrapper = opensBefore.some(tag => {
      const name = tag.match(/^<([a-zA-Z_][\w-]*)/)?.[1];
      if (!name || /^(?:shunxi-title|think|thinking|cot|chain_of_thought|thought|antthinking)$/i.test(name)) return false;
      const closeRe = new RegExp(`<\\/${name}\\s*>`, 'i');
      return !closeRe.test(beforeTitle) && closeRe.test(afterTitle);
    });
    if (!cutsOpenWrapper && afterTitle.length >= 50) return afterTitle;
  }
  return '';
}
export function transformProse(raw, rules = [], snapshot = {}, sourceContent = '', customThinkTags = '') {
  let baseInput = raw;
  const postTitle = extractPostTitleSource(sourceContent || raw);
  if (postTitle && String(raw ?? '').length > postTitle.length) {
    baseInput = postTitle;
  }
  const filtered = stripDefaultFilters(baseInput, customThinkTags), body = extractTitle(filtered, 'prose').content;
  const trace = { input: String(raw ?? '').length, filtered: filtered.length, body: body.length, rules: [] };
  let parts = [{ text: body, html: false }];
  const warnings = [], scripts = [];
  const { pattern: tagPattern, closeTestRe } = getThinkRegexes(customThinkTags);

  const runRuleOnce = (rule, currentParts, regex) => {
    const text = currentParts.map(p => p.text).join('');
    const next = [];
    const ruleWarnings = [];
    const ruleScripts = [];
    let matches = 0;
    let last = 0;

    text.replace(regex, (...args) => {
      matches++;
      const groups = typeof args.at(-1) === 'object' ? args.at(-1) : null;
      const offset = args.at(groups ? -3 : -2), captures = args.slice(0, groups ? -3 : -2);
      next.push(...sliceSegments(currentParts, last, offset));
      const ownScripts = [];
      let blockedScript = false;
      const template = rule.replaceString.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_, attrs, code) => {
        if (/\bsrc\s*=/i.test(attrs) || /\$(?:\d+|<[^>]+>|&)|\{\{match\}\}/i.test(code)) {
          blockedScript = true;
          ruleWarnings.push('正则「' + rule.scriptName + '」的外部脚本或脚本内捕获替换不受支持，请把数据放在 HTML 模板中。');
          return '';
        }
        const script = { id: cardToken(), code };
        ownScripts.push(script);
        ruleScripts.push(script);
        return '<span data-regex-script="' + script.id + '"></span>';
      });

      const unescapedTemplate = template.replace(/\$\$/g, '');
      const usesSubCaptures = /\$(?:[1-9]\d*|<[^>]+>)/.test(unescapedTemplate) && !/\$(?:0|&)|\{\{match\}\}/i.test(unescapedTemplate);
      let anyCaptureNonEmpty = false;

      const replacement = template.replace(/\{\{match\}\}/gi, '$0').replace(/\$\$|\$(\d+)|\$<([^>]+)>|\$&/g, (token, num, name) => {
        if (token === '$$') return '$';
        let capture = String(name ? groups?.[name] ?? '' : captures[token === '$&' ? 0 : Number(num)] ?? '');
        for (const trim of rule.trimStrings) {
          if (!trim) continue;
          const needle = macros(trim, snapshot);
          if (needle) capture = capture.replaceAll(needle, '');
        }
        if (token !== '$&' && token !== '$0' && capture.trim()) anyCaptureNonEmpty = true;
        return capture;
      });

      const emptySubCaptureWipe = usesSubCaptures && !anyCaptureNonEmpty && (
        args[0].length > text.length * 0.35 ||
        (text.trim().length >= 40 && args[0].length >= text.trim().length - 8)
      );
      if ((blockedScript && !replacement.trim()) || emptySubCaptureWipe) {
        if (emptySubCaptureWipe) {
          ruleWarnings.push('正则「' + rule.scriptName + '」的子捕获组为空，已自动保留原文避免清空正文。');
        }
        next.push(...sliceSegments(currentParts, offset, offset + args[0].length));
        last = offset + args[0].length;
        return args[0];
      }

      const html = /<\/?[a-z][\s\S]*?>/i.test(rule.replaceString) || sliceSegments(currentParts, offset, offset + args[0].length).some(p => p.html);
      const inherited = sliceSegments(currentParts, offset, offset + args[0].length).find(p => p.card);
      const card = inherited?.card || (ownScripts.length ? cardToken() : undefined);
      next.push({ text: macros(replacement, snapshot), html, ...(card ? { card, name: inherited?.name || rule.scriptName } : {}) });
      last = offset + args[0].length;
      return args[0];
    });
    next.push(...sliceSegments(currentParts, last, text.length));
    if (next.reduce((n, p) => n + p.text.length, 0) > 2000000) throw new Error('替换结果过长');
    return { parts: compactParts(next), matches, ruleWarnings, ruleScripts };
  };

  for (const rule of normalizeRegexRules(rules)) {
    if (!isDisplayRule(rule)) continue;
    const beforeChars = parts.reduce((n, p) => n + p.text.length, 0);
    const beforeVisible = visiblePartChars(parts);
    const step = { number: trace.rules.length + 1, before: beforeChars, matches: 0 };
    try {
      const expression = rule.substituteRegex ? macros(rule.findRegex, snapshot, rule.substituteRegex === 2) : rule.findRegex;
      const regex = compileRegex(expression);
      let outcome = runRuleOnce(rule, parts, regex);

      if (outcome.matches === 0 && (/\[\^(?:<>|><|<)\][*+]/.test(expression) || /\[\^>\][*+](?=(?:<|\\\/))/.test(expression))) {
        try {
          const relaxedExpr = expression
            .replace(/\[\^(?:<>|><|<)\]\*/g, '[\\s\\S]*?')
            .replace(/\[\^(?:<>|><|<)\]\+/g, '[\\s\\S]+?')
            .replace(/\[\^>\]\*(?=(?:<|\\\/))/g, '[\\s\\S]*?')
            .replace(/\[\^>\]\+(?=(?:<|\\\/))/g, '[\\s\\S]+?');
          const relaxedOutcome = runRuleOnce(rule, parts, compileRegex(relaxedExpr));
          if (relaxedOutcome.matches > 0 && visiblePartChars(relaxedOutcome.parts) > 0) {
            outcome = relaxedOutcome;
          }
        } catch {}
      }

      step.matches = outcome.matches;
      let afterVisible = visiblePartChars(outcome.parts);

      const joinedAfter = outcome.parts.map(p => p.text).join('');
      const hasAfterMedia = /<img\b/i.test(joinedAfter);
      const isCompleteWipe = beforeVisible > 0 && afterVisible === 0 && outcome.ruleScripts.length === 0 && !hasAfterMedia;
      const isNearTotalWipe = beforeVisible >= 120 && afterVisible <= 8 && outcome.ruleScripts.length === 0 && !hasAfterMedia;
      if (isCompleteWipe || isNearTotalWipe) {
        let salvaged = false;
        if (/\[\\s\\S\][*+](?!\?|\$|\/[a-z]*$)/.test(expression)) {
          try {
            const lazyExpr = expression.replace(/(\[\\s\\S\][*+])(?!\?|\$|\/[a-z]*$)/g, '$1?');
            const lazyOutcome = runRuleOnce(rule, parts, compileRegex(lazyExpr));
            if (lazyOutcome.matches > 0 && visiblePartChars(lazyOutcome.parts) > beforeVisible * 0.2) {
              parts = lazyOutcome.parts;
              warnings.push(...lazyOutcome.ruleWarnings);
              scripts.push(...lazyOutcome.ruleScripts);
              salvaged = true;
            }
          } catch {}
        }
        if (!salvaged && isCompleteWipe) {
          const joinedText = parts.map(p => p.text).join('');
          if (closeTestRe.test(joinedText) || /<\/details\s*>/i.test(joinedText)) {
            const closingTagMatch = joinedText.match(new RegExp(`^[\\s\\S]*?(?:<\\/(?:${tagPattern}|details)\\s*>)`, 'iu'));
            if (closingTagMatch && joinedText.slice(closingTagMatch[0].length).trim().length > 0) {
              const stripped = sliceSegments(parts, closingTagMatch[0].length, joinedText.length);
              const compacted = compactParts(stripped);
              if (visiblePartChars(compacted) > 0) {
                parts = compacted;
                salvaged = true;
              }
            }
          }
        }
        if (!salvaged) {
          warnings.push(`正则「${rule.scriptName}」可能导致正文几乎清空（${beforeVisible} → ${afterVisible} 字），已自动跳过以保留原文。`);
        }
      } else {
        parts = outcome.parts;
        warnings.push(...outcome.ruleWarnings);
        scripts.push(...outcome.ruleScripts);
      }
    } catch (error) { warnings.push(`正则「${rule.scriptName}」未应用：${error.message}`); }
    step.after = parts.reduce((n, p) => n + p.text.length, 0);
    trace.rules.push(step);
  }
  return { parts, warnings, scripts, trace };
}
function safeCss(css, context = 'stylesheet', scoped = true) {
  if (css.length > 100000 || /<\/style|expression\s*\(/i.test(css)) throw new Error('美化样式包含不支持的内容');
  const tree = parse(css, { context, parseCustomProperty: true, onParseError: e => { throw e; } });
  walk(tree, node => {
    if (scoped && node.type === 'TypeSelector' && /^(html|body)$/i.test(node.name)) { node.type = 'PseudoClassSelector'; node.name = 'scope'; node.children = null; }
    if (scoped && node.type === 'PseudoClassSelector' && node.name === 'root') node.name = 'scope';
    if (node.type === 'Raw' || node.type === 'Atrule' && node.name.toLowerCase() === 'import') throw new Error('不支持的样式语法或外部样式导入');
    if (node.type === 'Url' && !/^https?:\/\//i.test(node.value) && !/^data:(?:image|font)\/[\w.+-]+;base64,/i.test(node.value)) throw new Error('样式图片／字体需要 HTTP(S) 直链');
  });
  const result = generate(tree); if (/<\/style/i.test(result)) throw new Error('不支持的样式结束标记'); return result;
}
function cleanMarkup(joined, warnings, scoped) {
  const styles = [];
  const input = joined.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_, css) => {
    try { styles.push(safeCss(css, 'stylesheet', scoped)); } catch(error) { warnings.push(error.message); } return '';
  });
  const content = sanitizeHtml(input, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'details', 'summary', 'del', 'template'],
    allowedAttributes: { '*': ['class','id','style','title','aria-*','data-*'], img: ['src','alt','width','height','loading','referrerpolicy'], details:['open'], td:['colspan','rowspan'], th:['colspan','rowspan'] },
    nonTextTags: ['script','style','textarea','option','title'],
    allowedSchemes: ['https','http'], allowProtocolRelative: false, parseStyleAttributes: false,
    transformTags: { '*': (tagName, attrs) => {
      if (attrs.style) { try { attrs.style = safeCss(attrs.style, 'declarationList', scoped); } catch(error) { delete attrs.style; warnings.push(error.message); } }
      return { tagName, attribs: tagName === 'img' ? { ...attrs, loading:'lazy', referrerpolicy:'no-referrer' } : attrs };
    } },
  });
  return {content, css:styles.join('\n')};
}
export function renderRegexProse(raw, rules, snapshot, chapter = 1, nonce = cardToken(), sourceContent = '', customThinkTags = '') {
  const { parts, warnings, scripts, trace } = transformProse(raw, rules, snapshot, sourceContent, customThinkTags);
  const prose = text => text.split(/\n\s*\n/).filter(p => p.trim()).map(p => '<p class="paragraph">' + renderProseInline(p) + '</p>').join('');
  if (!parts.some(part => part.html)) return {html:parts.map(part => prose(part.text)).join(''),warnings,cards:0,trace};
  const unfence = text => text.replace(/^\s*\x60\x60\x60(?:html)?\s*\n?|\n?\x60\x60\x60\s*$/gi, '');
  const fragments = [], cards = [];
  for (let i=0;i<parts.length;i++) {
    const part = parts[i];
    if (!part.card) { fragments.push(part.html ? unfence(part.text) : prose(part.text)); continue; }
    let text = part.text;
    while (parts[i+1]?.card === part.card) text += parts[++i].text;
    const cleaned = cleanMarkup(unfence(text), warnings, false);
    cards.push({id:part.card, html:cardFrame(cleaned.content, cleaned.css, scripts, nonce, part.card, part.name)});
    fragments.push('<span data-regex-frame="' + part.card + '"></span>');
  }
  const key = 'regex-' + chapter + '-1';
  const cleaned = cleanMarkup(fragments.join(''), warnings, true);
  let content = cleaned.content;
  for (const card of cards) content = content.replace('<span data-regex-frame="' + card.id + '"></span>', () => card.html);
  if (cards.length === 0 && !content.replace(/<[^>]*>/g, '').trim() && !/<img\b/i.test(content)) {
    const fallbackHtml = parts.map(p => prose(p.text.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '').replace(/<[^>]*>/g, ''))).join('');
    if (fallbackHtml.trim()) return { html: fallbackHtml, warnings: [...new Set(warnings)], cards: 0, trace };
  }
  const html = '<div class="preset-markup" data-regex-block="' + key + '">' + (cleaned.css ? '<style>@scope ([data-regex-block="' + key + '"]) { ' + cleaned.css + ' }</style>' : '') + content + '</div>';
  return {html, warnings:[...new Set(warnings)], cards:cards.length,trace};
}
