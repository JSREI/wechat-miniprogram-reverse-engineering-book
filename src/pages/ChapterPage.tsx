import { Link, useParams } from 'react-router-dom';
import { CHAPTERS, chapterNeighbors, findChapter } from '../content/chapters';
import { chapterSource } from '../content/registry';
import { Markdown } from '../components/Markdown';
import { DEMOS } from '../components/demos';
import { useProgress } from '../lib/use-progress';

export function ChapterPage() {
  const { slug = '' } = useParams();
  const meta = findChapter(slug);
  const source = chapterSource(slug);
  const { isDone, markDone, unmarkDone } = useProgress();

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
  const Demo = meta.demoId ? DEMOS[meta.demoId] : undefined;

  return (
    <div className="chapter">
      <div className="container">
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
            {Demo && (
              <>
                <span className="dot" />
                <span style={{ color: 'var(--accent-strong)' }}>含互动演示</span>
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

        {Demo && <Demo />}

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
    </div>
  );
}
