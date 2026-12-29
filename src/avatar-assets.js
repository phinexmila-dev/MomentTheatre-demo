import { sha256 } from './sync-integrity.js?v=1.4.21';

// Storage/transport boundary only. Readers and legacy checksums still see the
// original complete appearance, so old chapter snapshots never change style.
const hashes = new Map();
export function avatarHash(url) {
  if (!hashes.has(url)) {
    if (hashes.size >= 512) hashes.delete(hashes.keys().next().value);
    hashes.set(url, sha256(url));
  }
  return hashes.get(url);
}

const CONTAINER_KEYS = new Set([
  '', 'state', 'syncMeta', 'base', 'recovery', 'settings', 'stories', 'chapters', 'swipes',
  'phoneAppearance', 'stickers', 'stickerSnapshot', 'stickerDraft', 'stickerBatchDraft', 'items', 'item',
]);

function nextContext(context, key) {
  if (key === 'phoneAppearance') return 'phoneAppearance';
  if (['stickers', 'stickerSnapshot', 'stickerDraft', 'stickerBatchDraft'].includes(key) || context === 'sticker') return 'sticker';
  return '';
}

function visit(value, transform, context = '') {
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map(item => {
      const next = visit(item, transform, context);
      if (next !== item) changed = true;
      return next;
    });
    return changed ? out : value;
  }
  if (!value || typeof value !== 'object') return value;
  let changed = false;
  const entries = Object.entries(value).map(([key, item]) => {
    const isTarget = (context === 'phoneAppearance' && ['userAvatar', 'charAvatar'].includes(key)) || (context === 'sticker' && key === 'url');
    if (isTarget) {
      const next = transform(item);
      if (next !== item) changed = true;
      return [key, next];
    }
    if (!context && !CONTAINER_KEYS.has(key)) return [key, item];
    const next = visit(item, transform, nextContext(context, key));
    if (next !== item) changed = true;
    return [key, next];
  });
  return changed ? Object.fromEntries(entries) : value;
}

function scan(value, onTarget, context = '') {
  if (Array.isArray(value)) {
    for (const item of value) scan(item, onTarget, context);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, item] of Object.entries(value)) {
    const isTarget = (context === 'phoneAppearance' && ['userAvatar', 'charAvatar'].includes(key)) || (context === 'sticker' && key === 'url');
    if (isTarget) onTarget(item);
    else if (context || CONTAINER_KEYS.has(key)) scan(item, onTarget, nextContext(context, key));
  }
}

export function packAvatars(value, { knownHashes = null, knownUrls = null } = {}) {
  const assets = new Map(), seen = new Map();
  const data = visit(value, url => {
    if (typeof url !== 'string' || !url.startsWith('data:image/')) return url;
    const hash = seen.get(url) || knownUrls?.get(url) || avatarHash(url); seen.set(url, hash);
    if (knownHashes && !knownHashes.has(hash)) return url;
    assets.set(hash, url); return { avatar: hash };
  });
  return { data, assets };
}
export function avatarReferences(value) {
  const refs = new Set();
  scan(value, item => {
    if (item && typeof item === 'object') {
      if (Object.keys(item).length !== 1 || !/^[a-f0-9]{64}$/.test(item.avatar)) throw new Error('头像引用损坏，原资料未覆盖。');
      refs.add(item.avatar);
    }
  });
  return refs;
}
export function unpackAvatars(value, assets, { allowMissing = false, verifiedHashes = [] } = {}) {
  const verified = new Set(verifiedHashes);
  return visit(value, item => {
    if (!item || typeof item !== 'object') return item;
    const url = assets.get(item.avatar);
    if (typeof url !== 'string' || (!verified.has(item.avatar) && avatarHash(url) !== item.avatar)) {
      if (allowMissing) return '';
      throw new Error('头像文件缺失或校验失败，原资料未覆盖。');
    }
    verified.add(item.avatar);
    return url;
  });
}
