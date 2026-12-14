import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { OutlineItem } from '../lib/outline';

/**
 * 章节页的「本章大纲」：桌面端显示在正文右侧，窄屏下折叠成一条可展开的列表。
 *
 * 滚动时高亮当前阅读到的小节，点击可跳转（通过 hash 定位，配合 CSS 里的
 * scroll-margin-top 避免被顶部栏遮住）。
 */
export function ChapterOutline({ items }: { items: OutlineItem[] }) {
  const navigate = useNavigate();
  const { slug = '' } = useParams();
  const { hash } = useLocation();
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (items.length === 0) return;

    const onScroll = () => {
      // 以视口上方约 120px 为「当前阅读线」，取最后一个越过的标题
      const line = 140;
      let current: string | null = items[0].id;
      const anchors = items
        .map((item) => {
          const el = document.getElementById(item.id);
          return el ? { id: item.id, top: el.getBoundingClientRect().top } : null;
        })
        .filter((a): a is { id: string; top: number } => a !== null);

      for (const a of anchors) {
        if (a.top <= line) current = a.id;
      }
      setActiveId(current);

      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - doc.clientHeight;
      setProgress(scrollable > 0 ? Math.min(100, (doc.scrollTop / scrollable) * 100) : 0);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [items]);

  // 让当前项在列表里可见（列表自身可滚动时）
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  if (items.length === 0) return null;

  return (
    <aside className="outline">
      <button
        type="button"
        className="outline-toggle"
        onClick={() => setMobileOpen((v) => !v)}
        aria-expanded={mobileOpen}
      >
        <span>本章大纲</span>
        <span className="outline-toggle-meta">
          {items.length} 节 · {mobileOpen ? '收起' : '展开'}
        </span>
      </button>

      <div className="outline-inner" data-open={mobileOpen}>
        <div className="outline-progress" title="本章阅读进度">
          <span style={{ width: `${progress}%` }} />
        </div>
        <ul className="outline-list">
          {items.map((item) => (
            <li key={item.id} data-level={item.level}>
              <a
                ref={item.id === activeId ? activeRef : undefined}
                href={`#${item.id}`}
                className={item.id === activeId ? 'active' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setMobileOpen(false);
                  // 点击本身就是一次导航：把当前小节写进 URL，方便分享/回退。
                  // 同一小节重复点击时路由不会再变化，直接手动滚动。
                  const next = `/ch/${slug}#${encodeURIComponent(item.id)}`;
                  if (hash === `#${encodeURIComponent(item.id)}`) {
                    document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    setActiveId(item.id);
                  } else {
                    navigate(next);
                  }
                }}
              >
                {item.text}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
