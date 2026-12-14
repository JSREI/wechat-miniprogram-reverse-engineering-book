import { useEffect, useMemo, useRef, useState, type JSX, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CHAPTERS } from '../content/chapters';
import { highlightRanges, searchChapters, tokenize, type SearchHit } from '../lib/search';
import { IconSearch } from './icons';

/**
 * 全站搜索框（顶部栏 / 移动端抽屉）。
 *
 * 输入即搜（本地索引，无需网络），多关键词按 AND 匹配，结果按相关度排序，
 * 回车选中当前项，点击结果跳到对应章节的对应小节（`/ch/:slug#:sectionId`）。
 *
 * 两种形态的键盘行为不同：顶部栏始终可用；移动端抽屉在侧栏里，输入框
 * 按 Esc 时先清空内容，再按一次才关掉整个抽屉。
 */
export function SearchBox({
  variant = 'topbar',
  onNavigate,
}: {
  variant?: 'topbar' | 'drawer';
  /** 移动端抽屉里使用时，跳转后需要顺带关闭抽屉 */
  onNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // 用 ref 同步跟踪「是否展开」：失焦判断要读最新值，不能读闭包里的旧 state
  const openRef = useRef(false);

  /** 收起并清空输入 */
  const close = () => {
    openRef.current = false;
    setOpen(false);
    setQuery('');
  };
  const show = () => {
    openRef.current = true;
    setOpen(true);
  };

  // 从别处（侧栏、上一页/下一章）导航离开时，清掉还开着的搜索结果，
  // 否则旧的命中列表会挂在新的页面上（键盘焦点仍在输入框里时）
  useEffect(() => {
    close();
    inputRef.current?.blur();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.hash]);

  const hits = useMemo(() => (open ? searchChapters(query) : []), [query, open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  // 点击搜索框以外的任何地方就收起。
  // （正常用户在输入框里打字时焦点在输入内，blur 也会收起；这里兜住
  // 程序化设置输入值、焦点不在框内的情形，让行为始终一致。）
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 输入框失焦（点了侧栏、正文等）时收起。
  // 注意 React 在 blur 后会重新聚焦触发它的那个元素（如侧栏链接），
  // 所以不能只看 activeElement，要等这一轮结束后读 openRef。
  const onBlur = () => {
    window.setTimeout(() => {
      if (openRef.current) close();
    }, 0);
  };

  // 快捷键：⌘K / Ctrl+K 聚焦搜索框；Esc 收起
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        show();
      }
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const go = (hit: SearchHit) => {
    close();
    inputRef.current?.blur();
    onNavigate?.();
    navigate(`/ch/${hit.chapter.slug}${hit.sectionId ? `#${hit.sectionId}` : ''}`);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, hits.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && hits[active]) {
      e.preventDefault();
      go(hits[active]);
    } else if (e.key === 'Escape') {
      // 抽屉里优先清空输入，清空后再 Esc 交给外层 / 全局处理
      if (variant === 'drawer' && query !== '') {
        e.preventDefault();
        setQuery('');
        close();
      } else {
        close();
        inputRef.current?.blur();
      }
    }
  };

  const tokens = tokenize(query);

  return (
    <div className={`search-box${variant === 'drawer' ? ' drawer' : ''}`} ref={boxRef}>
      <span className="search-icon" aria-hidden>
        <IconSearch width={15} height={15} />
      </span>
      <input
        ref={inputRef}
        className="search-input"
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          show();
        }}
        onFocus={() => show()}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        placeholder="搜索正文、参数名…"
        aria-label="搜索教程正文"
        role="combobox"
        aria-expanded={open && query.trim() !== ''}
        aria-controls="search-results-list"
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
      />
      {variant === 'topbar' && (
        <span className="search-kbd" aria-hidden>
          ⌘K
        </span>
      )}

      {open && query.trim() !== '' && (
        <div className="search-results" role="listbox" id="search-results-list" aria-label="搜索结果">
          {hits.length === 0 ? (
            <div className="search-empty">
              没有找到{tokens.length > 1 ? '同时包含' : '包含'}「
              {tokens.join('」和「')}」的内容
            </div>
          ) : (
            hits.map((hit, i) => (
              <button
                key={`${hit.chapter.slug}-${hit.sectionId ?? ''}-${i}`}
                type="button"
                role="option"
                aria-selected={i === active}
                className={`search-hit${i === active ? ' active' : ''}`}
                onMouseEnter={() => setActive(i)}
                // 结果按钮是鼠标点击目标；阻止它抢走输入框焦点，避免在点击前触发 onBlur 收起
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(hit)}
              >
                <span className="search-hit-meta">
                  <span className="search-hit-chapter">
                    {String(chapterIndex(hit.chapter.slug)).padStart(2, '0')} · {hit.chapter.title}
                  </span>
                  {hit.section && <span className="search-hit-section">§ {hit.section}</span>}
                </span>
                <span className="search-hit-snippet">{highlight(hit.snippet, tokens)}</span>
              </button>
            ))
          )}
          <div className="search-foot">
            共 {hits.length} 条 · ↑↓ 选择 · Enter 跳转 · Esc 关闭
          </div>
        </div>
      )}
    </div>
  );
}

function chapterIndex(slug: string): number {
  return CHAPTERS.findIndex((c) => c.slug === slug) + 1;
}

/** 把命中词高亮成 <mark>；重叠区间已由 highlightRanges 合并 */
function highlight(text: string, tokens: string[]): ReactNode {
  if (tokens.length === 0) return text;
  const ranges = highlightRanges(text, tokens.join(' '));
  if (ranges.length === 0) return text;

  const parts: Array<string | JSX.Element> = [];
  let cursor = 0;
  let key = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(<mark key={key++}>{text.slice(start, end)}</mark>);
    cursor = end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}
