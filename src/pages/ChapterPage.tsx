import { useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { CHAPTERS, chapterNeighbors, findChapter } from '../content/chapters';
import { chapterSource } from '../content/registry';
import { ChapterOutline } from '../components/ChapterOutline';
import { Markdown } from '../components/Markdown';
import { DEMOS } from '../components/demos';
import { extractOutline } from '../lib/outline';
import { useProgress } from '../lib/use-progress';

export function ChapterPage() {
  const { slug = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const meta = findChapter(slug);
  const source = chapterSource(slug);
  const { isDone, markDone, unmarkDone } = useProgress();

  const outline = useMemo(() => (source ? extractOutline(source) : []), [source]);

  // 支持从搜索结果 / 外链带 hash 直接跳到某一小节。
  // 用 rAF 等 Markdown 完成首次布局后再定位，比固定延时更可靠；
  // 若目标 id 尚未出现（路由切换时本组件已持有 location.hash），再补一次。
  useEffect(() => {
    const hash = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (!hash) return;

    let cancelled = false;
    const scroll = (prevFound: boolean): boolean => {
      const target = document.getElementById(hash);
      if (!target) return false;
      target.scrollIntoView({ block: 'start', behavior: prevFound ? 'smooth' : 'auto' });
      return true;
    };

    const first = window.requestAnimationFrame(() => {
      if (cancelled || scroll(false)) return;
      const id = window.setTimeout(() => {
        if (!cancelled) scroll(true);
      }, 120);
      timers.push(id);
    });
    const timers: number[] = [first];

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      window.cancelAnimationFrame(first);
    };
  }, [location.hash, slug]);

  if (!meta || !source) {
    return (
      <div className="chapter container">
        <h1>这一章还没有内容</h1>
        <p className="muted">
          <Link to="/">返回目录</Link>
        </p>
      </div>
    );
  }

  const index = CHAPTERS.findIndex((c) => c.slug === slug) + 1;
  const done = isDone(slug);
  const neighbors = chapterNeighbors(slug);
  // 一章可以挂多个演示，按 demoIds 的顺序依次渲染
  const demos = (meta.demoIds ?? [])
    .map((id) => DEMOS[id])
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="chapter">
      <div className="container chapter-grid">
        <div className="chapter-main">
          {outline.length > 0 && (
            <details className="outline-mobile">
              <summary>本章大纲 · {outline.length} 节</summary>
              <ol>
                {outline.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
                        const next = `/ch/${slug}#${encodeURIComponent(item.id)}`;
                        if (location.hash === `#${encodeURIComponent(item.id)}`) {
                          document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        } else {
                          navigate(next);
                        }
                      }}
                    >
                      {item.text}
                    </a>
                  </li>
                ))}
              </ol>
            </details>
          )}

          <header className="chapter-head">
            <div className="breadcrumb">
              <Link to="/">目录</Link>
              <span>/</span>
              <span>{meta.part}</span>
            </div>
            <div className="row" style={{ gap: 10, marginBottom: 8 }}>
              <span className="chip">{meta.part.split('·')[0].trim()}</span>
              <span className="faint mono-sm">
                第 {String(index).padStart(2, '0')} 章 / {CHAPTERS.length}
              </span>
            </div>
            <h1 className="chapter-title">{meta.title}</h1>
            <p className="muted" style={{ marginTop: 6, fontSize: '1.02rem' }}>
              {meta.subtitle}
            </p>
            <div className="chapter-meta">
              <span>约 {meta.minutes} 分钟</span>
              <span className="dot" />
              <span>
                难度 {'●'.repeat(meta.level + 1)}
                {'○'.repeat(Math.max(0, 3 - meta.level))}
              </span>
              {demos.length > 0 && (
                <>
                  <span className="dot" />
                  <span style={{ color: 'var(--accent-strong)' }}>
                    含 {demos.length} 个互动演示
                  </span>
                </>
              )}
              <button
                type="button"
                className={`btn btn-sm ${done ? 'btn-secondary' : 'btn-primary'}`}
                style={{ marginLeft: 'auto' }}
                onClick={() => (done ? unmarkDone(slug) : markDone(slug))}
              >
                {done ? '✓ 已读完' : '标记为已读'}
              </button>
            </div>
          </header>

          <Markdown source={source} />

          {demos.map((Demo, i) => (
            <Demo key={i} />
          ))}

          <div className="end-mark" aria-hidden>
            <span />
            <em>本章完</em>
            <span />
          </div>

          <nav className="chapter-nav" aria-label="章节导航">
            {neighbors.prev ? (
              <Link className="chapter-nav-card" to={`/ch/${neighbors.prev.slug}`}>
                <div className="chapter-nav-label">← 上一章</div>
                <div className="chapter-nav-title">{neighbors.prev.title}</div>
              </Link>
            ) : (
              <span />
            )}
            {neighbors.next ? (
              <Link className="chapter-nav-card next" to={`/ch/${neighbors.next.slug}`}>
                <div className="chapter-nav-label">下一章 →</div>
                <div className="chapter-nav-title">{neighbors.next.title}</div>
              </Link>
            ) : (
              <Link className="chapter-nav-card next" to="/">
                <div className="chapter-nav-label">回到 →</div>
                <div className="chapter-nav-title">课程目录</div>
              </Link>
            )}
          </nav>
        </div>

        <aside className="chapter-side">
          <ChapterOutline items={outline} />
        </aside>
      </div>
    </div>
  );
}
