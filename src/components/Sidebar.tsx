import { Link, NavLink } from 'react-router-dom';
import { CHAPTERS, parts } from '../content/chapters';
import { useProgress } from '../lib/use-progress';
import { IconBook, IconClose } from './icons';
import { SearchBox } from './SearchBox';

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { isDone } = useProgress();
  const groups = parts();

  return (
    <>
      <div className="sidebar-head">
        <Link className="brand" to="/" onClick={onNavigate} style={{ textDecoration: 'none' }}>
          <span className="brand-mark">wx</span>
          <span className="brand-text">
            <span className="brand-title">小程序逆向入门</span>
            <span className="brand-sub">从 wxapkg 到签名复现</span>
          </span>
        </Link>
      </div>

      <div className="sidebar-search">
        <SearchBox variant="drawer" onNavigate={onNavigate} />
      </div>
      <nav className="sidebar-nav">
        {groups.map((group) => (
          <div key={group.part}>
            <div className="nav-part">{group.part}</div>
            {group.chapters.map((chapter) => {
              const index = CHAPTERS.findIndex((c) => c.slug === chapter.slug) + 1;
              const done = isDone(chapter.slug);
              return (
                <NavLink
                  key={chapter.slug}
                  to={`/ch/${chapter.slug}`}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                  onClick={onNavigate}
                >
                  <span className="nav-index">{String(index).padStart(2, '0')}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>{chapter.title}</span>
                  {done && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="2.2" strokeLinecap="round">
                      <path d="M5 12.5l4.5 4.5L19 7" />
                    </svg>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-foot">
        <div className="row" style={{ gap: 6, marginBottom: 4 }}>
          <IconBook width={13} height={13} />
          <span>
            共 {CHAPTERS.length} 章 · {CHAPTERS.reduce((n, c) => n + (c.demoIds?.length ?? 0), 0)} 个内置演示
          </span>
        </div>
        <div style={{ fontSize: 11, lineHeight: 1.5 }}>
          JSREI · 仅用于授权范围内的学习与研究
        </div>
      </div>
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="sidebar">
      <SidebarBody />
    </aside>
  );
}

/** 移动端抽屉式导航 */
export function MobileSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="mobile-drawer" role="dialog" aria-modal="true" onClick={onClose}>
      <aside className="sidebar" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn" style={{ position: 'absolute', right: 10, top: 10 }} onClick={onClose} aria-label="关闭菜单">
          <IconClose />
        </button>
        <SidebarBody onNavigate={onClose} />
      </aside>
    </div>
  );
}
