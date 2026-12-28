import { el, button } from './ui-dom.js?v=1.4.19';
import { filterStories, modeLabel, stripHtmlForSearch } from './model.js?v=1.4.19';

const PAGE_SIZE = 30;

function formatRelativeDate(timestamp) {
  const value = Number(timestamp) || 0;
  if (!value) return '';
  const diff = Date.now() - value;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.max(1, Math.floor(diff / 60_000))} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function storyModeSummary(story) {
  const chapters = story.chapters || [];
  const modes = new Set(chapters.map(ch => ch.mode || story.mode));
  if (!modes.size) modes.add(story.mode);
  const modeText = modes.size > 1 ? '混合' : modeLabel([...modes][0]);
  const countText = story.mode === 'html' && chapters.length <= 1 ? '独立作品' : `${chapters.length} 节`;
  return `${countText} · ${modeText}`;
}

function findSnippet(story, query) {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return '';
  const terms = needle.split(/\s+/).filter(Boolean);
  if (!terms.length) return '';
  const fields = [
    ...((story.chapters || []).map((ch, idx) => {
      const chMode = ch.mode || story.mode;
      const body = chMode === 'html' ? stripHtmlForSearch(ch.content) : String(ch.content || '');
      return {
        label: `第${idx + 1}节`,
        text: String(ch.subtitle || '') + ' ' + String(ch.instruction || '') + ' ' + body,
      };
    })),
    { label: '设定', text: String(story.prompt || '') },
  ];
  for (const field of fields) {
    const clean = field.text.replace(/\s+/g, ' ').trim();
    const lower = clean.toLocaleLowerCase();
    for (const term of terms) {
      const idx = lower.indexOf(term);
      if (idx >= 0) {
        const start = Math.max(0, idx - 18);
        const end = Math.min(clean.length, idx + term.length + 34);
        const prefix = start > 0 ? '…' : '';
        const suffix = end < clean.length ? '…' : '';
        return `${field.label}：${prefix}${clean.slice(start, end)}${suffix}`;
      }
    }
  }
  return '';
}

export function buildLibraryPage({
  state,
  filters,
  setFilters,
  categories,
  libraryFilterRow,
  onChooseCategory,
  onOpenStory,
  onOrganizeStory,
  onAddCategory,
  onManageCategories,
}) {
  const savedStories = state.stories.filter(s => s.saved);
  const tags = [...new Set(savedStories.flatMap(s => s.tags))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const characters = [...new Set(savedStories.map(s => String(s.snapshot?.character?.name || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));

  const list = el('div', { class: 'story-list' });
  const summaryBar = el('div', { class: 'library-summary' });
  const pager = el('div', { class: 'library-pager' });
  let searchTimer = null;
  const cancelPendingSearch = () => {
    clearTimeout(searchTimer);
    searchTimer = null;
  };

  const hasActiveFilters = () =>
    Boolean(
      filters.query.trim()
      || (filters.category && filters.category !== 'all' && !(filters.category === 'uncategorized' && !state.categories.length))
      || filters.tag
      || (filters.mode && filters.mode !== 'all')
      || filters.character
      || (filters.sort && filters.sort !== 'updated_desc')
    );

  const renderList = () => {
    const matched = filterStories(state, {
      category: filters.category,
      tag: filters.tag,
      query: filters.query,
      mode: filters.mode,
      character: filters.character,
      sort: filters.sort,
    });
    const limit = Math.max(PAGE_SIZE, filters.visibleLimit || PAGE_SIZE);
    const visible = matched.slice(0, limit);

    summaryBar.replaceChildren(
      el('span', { class: 'muted' },
        matched.length === savedStories.length
          ? `共 ${savedStories.length} 篇番外`
          : `筛选出 ${matched.length} / ${savedStories.length} 篇番外`
      ),
      hasActiveFilters()
        ? button('清空筛选', () => {
            cancelPendingSearch();
            setFilters({
              category: state.categories.length ? 'all' : 'uncategorized',
              tag: '',
              query: '',
              mode: 'all',
              character: '',
              sort: 'updated_desc',
              visibleLimit: PAGE_SIZE,
            }, { rerender: true });
          }, { class: 'text-button' })
        : null
    );

    if (!matched.length) {
      list.replaceChildren(el('div', { class: 'empty-state' },
        el('h2', {}, '这里还没有匹配的故事'),
        el('p', {}, '试试更换关键词、分类、标签、体裁或角色筛选，或生成新的番外。')
      ));
      pager.replaceChildren();
      return;
    }

    const activeQuery = filters.query.trim();
    const rows = visible.map(story => {
      const charName = String(story.snapshot?.character?.name || '').trim();
      const catNames = story.categoryIds.map(key => state.categories.find(c => c.id === key)?.name).filter(Boolean).join(' / ') || '未分类';
      const metaParts = [storyModeSummary(story), charName, formatRelativeDate(story.updatedAt)].filter(Boolean);
      const snippet = activeQuery ? findSnippet(story, activeQuery) : '';
      return el('article', { class: 'story-row' },
        button(story.title, () => onOpenStory(story), { class: 'story-title' }),
        el('span', { class: 'story-meta' }, metaParts.join(' · ')),
        el('span', { class: 'story-categories' }, catNames),
        el('span', { class: 'story-tags' }, story.tags.slice(0, 4).join(' · ')),
        snippet ? el('p', { class: 'story-snippet' }, snippet) : null,
        button('⋯', () => onOrganizeStory(story), { 'aria-label': `整理${story.title}`, class: 'icon-button' })
      );
    });
    list.replaceChildren(...rows);

    if (matched.length > visible.length) {
      const remaining = matched.length - visible.length;
      pager.replaceChildren(
        button(`加载更多（剩余 ${remaining} 篇）`, () => {
          setFilters({ visibleLimit: limit + PAGE_SIZE });
          renderList();
        }, { class: 'outline' }),
        remaining > PAGE_SIZE
          ? button('显示全部', () => {
              setFilters({ visibleLimit: matched.length });
              renderList();
            }, { class: 'text-button' })
          : null
      );
    } else if (matched.length > PAGE_SIZE) {
      pager.replaceChildren(el('small', { class: 'muted' }, `已显示全部 ${matched.length} 篇`));
    } else {
      pager.replaceChildren();
    }
  };

  const search = el('input', {
    type: 'search',
    placeholder: '搜索标题、角色、标签、设定或正文片段（空格分隔多词）',
    value: filters.query,
    'aria-label': '搜索番外',
    onInput: e => {
      const value = e.target.value;
      cancelPendingSearch();
      searchTimer = setTimeout(() => {
        searchTimer = null;
        if (!list.isConnected && typeof globalThis.document !== 'undefined' && typeof list.isConnected === 'boolean') return;
        setFilters({ query: value, visibleLimit: PAGE_SIZE });
        renderList();
      }, 120);
    },
  });

  const modeSelect = el('select', {
    'aria-label': '按体裁筛选',
    onChange: e => { setFilters({ mode: e.target.value, visibleLimit: PAGE_SIZE }); renderList(); },
  },
    el('option', { value: 'all', selected: (filters.mode || 'all') === 'all' }, '全部体裁'),
    el('option', { value: 'prose', selected: filters.mode === 'prose' }, '正文小说'),
    el('option', { value: 'phone', selected: filters.mode === 'phone' }, '手机聊天'),
    el('option', { value: 'html', selected: filters.mode === 'html' }, 'HTML 作品'),
    el('option', { value: 'mixed', selected: filters.mode === 'mixed' }, '混合章节')
  );

  const charSelect = el('select', {
    'aria-label': '按角色筛选',
    disabled: !characters.length,
    onChange: e => { setFilters({ character: e.target.value, visibleLimit: PAGE_SIZE }); renderList(); },
  },
    el('option', { value: '', selected: !filters.character }, characters.length ? '全部角色' : '无角色记录'),
    ...characters.map(name => el('option', { value: name, selected: filters.character === name }, name))
  );

  const sortSelect = el('select', {
    'aria-label': '排序方式',
    onChange: e => { setFilters({ sort: e.target.value }); renderList(); },
  },
    el('option', { value: 'updated_desc', selected: (filters.sort || 'updated_desc') === 'updated_desc' }, '最近更新'),
    el('option', { value: 'updated_asc', selected: filters.sort === 'updated_asc' }, '最早更新'),
    el('option', { value: 'chapters_desc', selected: filters.sort === 'chapters_desc' }, '章节最多'),
    el('option', { value: 'chapters_asc', selected: filters.sort === 'chapters_asc' }, '章节最少'),
    el('option', { value: 'title_asc', selected: filters.sort === 'title_asc' }, '标题排序')
  );

  const controlsBar = el('div', { class: 'library-controls' },
    search,
    el('div', { class: 'library-selects' }, modeSelect, charSelect, sortSelect)
  );

  renderList();

  return el('section', { class: 'page library-main' },
    el('div', { class: 'page-heading' },
      el('h1', {}, '故事收藏'),
      el('div', { class: 'library-tools' }, button('＋ 新建分类', onAddCategory), button('管理分类', onManageCategories))
    ),
    controlsBar,
    libraryFilterRow('分类', categories.map(c => button(c.name, () => { cancelPendingSearch(); onChooseCategory(c.id); }, { 'aria-pressed': filters.category === c.id, class: filters.category === c.id ? 'active' : '' })), 'category-filter'),
    tags.length
      ? libraryFilterRow('标签', [{ value: '', name: '全部' }, ...tags.map(t => ({ value: t, name: t }))].map(t => button(t.name, () => {
          cancelPendingSearch();
          setFilters({ tag: t.value, visibleLimit: PAGE_SIZE }, { rerender: true });
        }, { 'aria-pressed': filters.tag === t.value, class: filters.tag === t.value ? 'active' : '' })), 'tag-filter')
      : null,
    summaryBar,
    list,
    pager
  );
}
