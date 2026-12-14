import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CHAPTERS, parts } from '../content/chapters';
import { useProgress } from '../lib/use-progress';
import { GLOSSARY } from '../data/glossary';
import { buildWxapkg } from '../lib/wxapkg-builder';
import { parseWxapkg } from '../lib/wxapkg';
import { DEMO_FILES } from '../data/demo-package';
import {
  IconArrowRight,
  IconBox,
  IconCheck,
  IconCode,
  IconKey,
  IconNetwork,
  IconShield,
  IconLayers,
} from '../components/icons';

const encoder = new TextEncoder();

export function HomePage() {
  const { isDone, count } = useProgress();
  const doneCount = count(CHAPTERS.length);
  const percent = Math.round((doneCount / CHAPTERS.length) * 100);

  const totalMinutes = CHAPTERS.reduce((sum, c) => sum + c.minutes, 0);

  const byteStats = useMemo(() => {
    const bytes = buildWxapkg(
      DEMO_FILES.map((f) => ({ name: f.name, content: encoder.encode(f.content) })),
    );
    const parsed = parseWxapkg(bytes);
    return {
      size: bytes.length,
      header: 14,
      index: parsed.header.indexLength,
      body: bytes.length - 14 - parsed.header.indexLength,
      files: parsed.header.fileCount,
      bytes,
    };
  }, []);

  return (
    <div className="home">
      <div className="hero-grid">
        <div>
          <div className="hero-eyebrow">
            <span className="hero-dot" />
            JSREI · 逆向工程学习站
          </div>
          <h1>
            小程序的代码，<br />
            藏在<em>一个二进制文件</em>里
          </h1>
          <p className="hero-lede">
            从认识 <code className="hero-code">wxapkg</code> 的第一个字节，到复现一个真实请求的签名。
            从解析到复现的完整主线，每一步都有可以在浏览器里直接操作的演示，不需要提前装任何工具。
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" to="/ch/intro">
              从第一章开始
              <IconArrowRight width={15} height={15} />
            </Link>
            <Link className="btn btn-secondary" to="/ch/wxapkg-format">
              直接看 wxapkg 格式
            </Link>
          </div>
          <div className="hero-stats">
            <HeroStat value={String(CHAPTERS.length)} label="章完整教程" />
            <HeroStat value={`${totalMinutes}`} suffix="min" label="预计总阅读" />
            <HeroStat value={String(CHAPTERS.reduce((n, c) => n + (c.demoIds?.length ?? 0), 0))} label="个交互演示" />
            <HeroStat value={`${percent}%`} label="你的进度" />
          </div>
        </div>

        <div className="byte-panel">
          <div className="byte-panel-head">
            <span className="byte-panel-title">
              <IconBox width={14} height={14} />
              示例 wxapkg · 字节剖面
            </span>
            <span className="chip chip-sm">
              {byteStats.files} 文件 · {(byteStats.size / 1024).toFixed(0)} KB
            </span>
          </div>
          <ByteGrid bytes={byteStats.bytes} header={byteStats.header} index={byteStats.index} />
          <div className="byte-panel-foot">
            <div className="byte-legend">
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--danger-soft)', border: '1px solid var(--danger)' }} />
                头部 14B
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--warning-soft)', border: '1px solid var(--warning)' }} />
                索引 {byteStats.index}B
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--info-soft)', border: '1px solid var(--info)' }} />
                数据 {byteStats.body}B
              </span>
            </div>
            <span style={{ color: 'var(--fg-faint)' }}>
              真正的解析演示在第 2 章 · 点击任意字节可暂停高亮
            </span>
          </div>
        </div>
      </div>

      <div className="home-parts">
        <div className="home-parts-head">
          <h2>课程目录</h2>
          <div style={{ fontSize: 13, color: 'var(--fg-faint)' }}>
            {doneCount > 0 ? (
              <span className="done-badge">
                <IconCheck width={13} height={13} /> 已读完 {doneCount} / {CHAPTERS.length} 章
              </span>
            ) : (
              <span>建议按顺序阅读</span>
            )}
          </div>
        </div>

        {parts().map((group) => (
          <div className="part-block" key={group.part}>
            <div className="part-title">{group.part}</div>
            <div className="chapter-cards">
              {group.chapters.map((chapter) => {
                const index = CHAPTERS.findIndex((c) => c.slug === chapter.slug) + 1;
                const isFirst = index === 1 && doneCount === 0;
                return (
                  <Link
                    key={chapter.slug}
                    to={`/ch/${chapter.slug}`}
                    className={`chapter-card${isFirst ? ' highlight' : ''}`}
                  >
                    <div className="chapter-card-top">
                      <span className="chapter-card-index">
                        {String(index).padStart(2, '0')}
                      </span>
                      <CardIcon slug={chapter.slug} />
                      {isDone(chapter.slug) && (
                        <span className="done-badge" style={{ marginLeft: 'auto' }}>
                          <IconCheck width={12} height={12} /> 已读
                        </span>
                      )}
                    </div>
                    <h3>{chapter.title}</h3>
                    <div className="chapter-card-sub">{chapter.subtitle}</div>
                    <p className="chapter-card-summary">{chapter.summary}</p>
                    <div className="chapter-card-foot">
                      <span>{chapter.minutes} 分钟</span>
                      <span className="dot" />
                      <span className="row" style={{ gap: 3 }}>
                        {Array.from({ length: chapter.level + 1 }).map((_, i) => (
                          <span key={i} className="level-pip" />
                        ))}
                      </span>
                      {(chapter.demoIds?.length ?? 0) > 0 && (
                        <span style={{ marginLeft: 'auto', color: 'var(--accent-strong)' }}>含演示</span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <GlossaryPanel />

      <div className="home-foot">
        <span>
          本课程所有示例（AppID、域名、密钥、抓包记录）均为虚构数据，仅用于授权范围内的学习与研究。
        </span>
        <span>JSREI · MIT License</span>
      </div>
    </div>
  );
}

function HeroStat({ value, suffix, label }: { value: string; suffix?: string; label: string }) {
  return (
    <div className="hero-stat">
      <div className="hero-stat-value">
        {value}
        {suffix && <span>{suffix}</span>}
      </div>
      <div className="hero-stat-label">{label}</div>
    </div>
  );
}

/**
 * 术语速查：入门读者最容易卡住的词。每个词都深链到讲它的那一章，
 * 与顶部搜索互补——速查解决「不知道叫什么」，搜索解决「忘了在哪」。
 */
function GlossaryPanel() {
  const items = useMemo(
    () =>
      GLOSSARY.map((g) => ({
        ...g,
        chapterIndex: CHAPTERS.findIndex((c) => c.slug === g.chapter) + 1,
        chapterTitle: CHAPTERS.find((c) => c.slug === g.chapter)?.title ?? g.chapter,
      })),
    [],
  );

  return (
    <section className="glossary">
      <div className="glossary-head">
        <h2>术语速查</h2>
        <p>
          {items.length} 个词，第一次读不懂时先来这里；想找某句话在哪一章，用顶部搜索。
        </p>
      </div>
      <div className="glossary-grid">
        {items.map((item) => (
          <Link key={item.term} className="glossary-card" to={`/ch/${item.chapter}`}>
            <span className="glossary-name">{item.term}</span>
            <p className="glossary-brief">{item.brief}</p>
            <span className="glossary-ref">
              第 {String(item.chapterIndex).padStart(2, '0')} 章 · {item.chapterTitle}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function CardIcon({ slug }: { slug: string }) {
  const common = { width: 15, height: 15, opacity: 0.65 } as const;
  switch (slug) {
    case 'intro':
      return <IconBox {...common} />;
    case 'wxapkg-format':
      return <IconLayers {...common} />;
    case 'locate-and-decrypt':
      return <IconKey {...common} />;
    case 'unpack-and-beautify':
      return <IconCode {...common} />;
    case 'network-analysis':
      return <IconNetwork {...common} />;
    case 'find-signature':
      return <IconKey {...common} />;
    case 'replay':
      return <IconCode {...common} />;
    case 'harder-cases':
      return <IconLayers {...common} />;
    case 'ethics-and-law':
      return <IconShield {...common} />;
    default:
      return <IconBox {...common} />;
  }
}

/** 首页的字节网格：用一个明显的分区展示 wxapkg 的三段结构 */
function ByteGrid({ bytes, header, index }: { bytes: Uint8Array; header: number; index: number }) {
  const [hot, setHot] = useState<number | null>(null);
  // 点击后锁定高亮（「暂停」），再次点击同一字节或点击别处即解除
  const [pinned, setPinned] = useState<number | null>(null);
  const cells = Array.from({ length: 64 }, (_, i) => {
    const zone = i < header ? 'header' : i < header + Math.min(index, 30) ? 'index' : 'body';
    return zone;
  });
  const preview = bytes.subarray(0, 64);
  const active = pinned ?? hot;

  return (
    <div className="byte-grid">
      {cells.map((zone, i) => (
        <button
          type="button"
          key={i}
          className={`byte-cell${active === i ? ' hot' : ''}`}
          data-zone={zone}
          aria-pressed={pinned === i}
          onMouseEnter={() => setHot(i)}
          onMouseLeave={() => setHot(null)}
          onClick={() => setPinned((p) => (p === i ? null : i))}
          title={`偏移 0x${String(i).padStart(2, '0')} = 0x${
            preview[i] !== undefined ? preview[i].toString(16).padStart(2, '0') : '??'
          }`}
        >
          {preview[i] !== undefined ? preview[i].toString(16).padStart(2, '0') : '··'}
        </button>
      ))}
    </div>
  );
}

