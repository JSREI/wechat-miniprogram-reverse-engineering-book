import { useState } from 'react';
import { Highlight } from 'prism-react-renderer';
import type { PrismTheme } from 'prism-react-renderer';

const darkTheme: PrismTheme = {
  plain: { color: '#ece4da', backgroundColor: 'transparent' },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: '#7d7066', fontStyle: 'italic' } },
    { types: ['keyword', 'selector', 'important', 'atrule'], style: { color: '#f0a878', fontWeight: '600' } },
    { types: ['string', 'char', 'attr-value', 'regex'], style: { color: '#9fd8a8' } },
    { types: ['function', 'class-name'], style: { color: '#8ec5e8' } },
    { types: ['number', 'boolean', 'constant', 'symbol'], style: { color: '#e5c07b' } },
    { types: ['operator', 'punctuation'], style: { color: '#b0a094' } },
    { types: ['property', 'variable', 'attr-name'], style: { color: '#c4b0e8' } },
    { types: ['tag'], style: { color: '#f0a878' } },
  ],
};

const LANGUAGE_LABELS: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  jsx: 'JSX',
  json: 'JSON',
  bash: 'Shell',
  sh: 'Shell',
  shell: 'Shell',
  text: 'Text',
  http: 'HTTP',
  wxml: 'WXML',
  wxss: 'WXSS',
  html: 'HTML',
  css: 'CSS',
  go: 'Go',
  python: 'Python',
  java: 'Java',
  yaml: 'YAML',
  diff: 'Diff',
  sql: 'SQL',
};

const VALID_LANGS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'json', 'bash', 'shell', 'text', 'http',
  'html', 'css', 'go', 'python', 'java', 'yaml', 'diff', 'sql',
]);

export function normalizeLanguage(lang: string | undefined): string {
  if (!lang) return 'text';
  const lower = lang.toLowerCase();
  if (lower === 'sh' || lower === 'zsh') return 'bash';
  if (lower === 'yml') return 'yaml';
  if (lower === 'wxml') return 'html';
  if (lower === 'wxss') return 'css';
  if (lower === 'txt') return 'text';
  if (lower === 'py') return 'python';
  return VALID_LANGS.has(lower) ? lower : 'text';
}

interface CodeBlockProps {
  code: string;
  language?: string;
  /** 顶部显示的语言名，默认由 language 推导 */
  label?: string;
  /** 顶部显示文件名（优先于 label） */
  filename?: string;
  copyable?: boolean;
  /** 固定最大高度，超出后滚动 */
  maxHeight?: number;
  /** 是否强制使用暗色背景（代码区默认暗色） */
  dark?: boolean;
}

export function CodeBlock({
  code,
  language,
  label,
  filename,
  copyable = true,
  maxHeight,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lang = normalizeLanguage(language);
  // 代码区在亮暗两种主题下都使用深色背景（--bg-code），因此统一使用深色语法配色
  const prismTheme = darkTheme;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* 剪贴板不可用时静默忽略 */
    }
  };

  const title = filename ?? label ?? LANGUAGE_LABELS[lang] ?? lang;

  return (
    <div className="code-block">
      <div className="code-block-head">
        <span className="code-lang">{title}</span>
        {copyable && (
          <button className="code-copy" onClick={handleCopy} type="button" aria-label="复制代码">
            {copied ? '已复制' : '复制'}
          </button>
        )}
      </div>
      <Highlight theme={prismTheme} code={code.replace(/\n$/, '')} language={lang}>
        {({ className, style, tokens, getLineProps, getTokenProps }) => (
          <pre
            className={className}
            style={{ ...style, maxHeight, overflowY: maxHeight ? 'auto' : undefined }}
          >
            <code>
              {tokens.map((line, i) => {
                const lineProps = getLineProps({ line });
                return (
                  <div key={i} {...lineProps}>
                    {line.map((token, key) => (
                      <span key={key} {...getTokenProps({ token })} />
                    ))}
                  </div>
                );
              })}
            </code>
          </pre>
        )}
      </Highlight>
    </div>
  );
}
