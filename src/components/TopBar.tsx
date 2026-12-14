import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useProgress } from '../lib/use-progress';
import { useTheme } from '../lib/theme';
import { CHAPTERS, chapterSlugFromPath, findChapter } from '../content/chapters';
import { IconMenu, IconMoon, IconSun } from './icons';
import { MobileSidebar } from './Sidebar';
import { SearchBox } from './SearchBox';

export function TopBar() {
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const { count, isDone } = useProgress();
  const [mobileOpen, setMobileOpen] = useState(false);

  // 章节 slug 里带连字符（wxapkg-format 等），不能用 \w+，否则多数章节认不出来
  const slug = chapterSlugFromPath(pathname);
  const chapter = slug ? findChapter(slug) : undefined;
  const doneCount = count(CHAPTERS.length);
  // 进度环：当前路径所在章节整体完成度
  let percent = Math.round((doneCount / CHAPTERS.length) * 100);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <>
      <div className="topbar">
        <button
          className="icon-btn mobile-nav-btn"
          onClick={() => setMobileOpen(true)}
          aria-label="打开目录"
          type="button"
        >
          <IconMenu />
        </button>

        <div className="topbar-title">
          {chapter ? (
            <>
              <span className="faint">{chapter.part} / </span>
              <strong>{chapter.title}</strong>
              {isDone(chapter.slug) && (
                <span className="chip chip-sm" style={{ marginLeft: 8 }}>已读</span>
              )}
            </>
          ) : (
            <>
              <strong>微信小程序逆向入门</strong>
              <span className="faint"> · 从 wxapkg 到签名复现</span>
            </>
          )}
        </div>

        {chapter && (
          <Link className="btn btn-ghost btn-sm" to="/" style={{ flexShrink: 0 }}>
            目录
          </Link>
        )}

        <SearchBox />

        <div className="progress-pill" title="本机记录的已读章节">
          <span className="progress-ring" style={{ ['--p' as string]: percent }} />
          <span>{percent}%</span>
        </div>

        <button className="icon-btn" onClick={toggle} aria-label="切换主题" type="button" title="切换亮/暗色">
          {theme === 'dark' ? <IconSun /> : <IconMoon />}
        </button>
      </div>

      <MobileSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
