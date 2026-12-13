import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';

import './styles/global.css';
import './styles/shell.css';
import './styles/prose.css';
import './styles/home.css';
import './styles/demo.css';

import { ThemeProvider } from './lib/theme';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { HomePage } from './pages/HomePage';
import { ChapterPage } from './pages/ChapterPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="chapter container" style={{ paddingTop: 80 }}>
      <div className="prose">
        <h1>页面不存在</h1>
        <p>你访问的地址没有对应内容。</p>
        <p>
          <a href="#/">返回课程目录</a>
        </p>
      </div>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <HashRouter>
        <ScrollToTop />
        <div className="shell">
          <Sidebar />
          <div className="main">
            <TopBar />
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/ch/:slug" element={<ChapterPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
        </div>
      </HashRouter>
    </ThemeProvider>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
