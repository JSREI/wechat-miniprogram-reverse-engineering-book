import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CodeBlock } from './CodeBlock';
import type { ReactNode } from 'react';
import { createIdAllocator } from '../lib/slug';

interface CodeElementProps {
  className?: string;
  children?: ReactNode;
}

/** 把任意 React 子节点拼成纯文本 */
function toText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (typeof node === 'object' && 'props' in node) {
    return toText((node as { props: { children?: ReactNode } }).props.children);
  }
  return '';
}

export { slugify } from '../lib/slug';

type CalloutKind = 'info' | 'warning' | 'danger' | 'tip';

function Callout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  const icons: Record<CalloutKind, string> = { info: 'ℹ', warning: '⚠', danger: '⛔', tip: '✓' };
  return (
    <div className="callout" data-kind={kind}>
      <span className="callout-icon" aria-hidden>
        {icons[kind]}
      </span>
      <div className="callout-body">{children}</div>
    </div>
  );
}

function normalizeKind(raw: string | undefined): CalloutKind {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'warning':
    case 'warn':
      return 'warning';
    case 'danger':
    case 'error':
      return 'danger';
    case 'tip':
    case 'success':
    case 'ok':
      return 'tip';
    default:
      return 'info';
  }
}

function inferCalloutKind(text: string): CalloutKind {
  const head = text.trimStart();
  if (head.startsWith('⚠') || head.startsWith('警告') || head.startsWith('注意')) return 'warning';
  if (head.startsWith('⛔') || head.startsWith('不要') || head.startsWith('禁止')) return 'danger';
  if (head.startsWith('✓') || head.startsWith('建议') || head.startsWith('提示')) return 'tip';
  return 'info';
}

/**
 * 解析章节正文：支持 `::: kind ... :::` 提示块语法。
 * 返回若干片段，文本片段交给 ReactMarkdown，提示块直接渲染成 Callout。
 */
type Segment = { type: 'markdown'; content: string } | { type: 'callout'; kind: CalloutKind; content: string };

function parseSegments(source: string, stripLeadingH1: boolean): Segment[] {
  const lines = source.split('\n');
  const segments: Segment[] = [];
  let pending: string[] = [];
  let inCallout: { kind: CalloutKind; lines: string[] } | null = null;
  let inFence = false;
  let skippedH1 = !stripLeadingH1;

  const flush = () => {
    if (pending.length > 0) {
      segments.push({ type: 'markdown', content: pending.join('\n') });
      pending = [];
    }
  };

  for (const line of lines) {
    if (!inCallout && line.trim().startsWith('```')) {
      inFence = !inFence;
    }

    if (!inFence) {
      const open = /^:::\s*(.*)$/.exec(line.trim());
      if (open && !inCallout) {
        flush();
        inCallout = { kind: normalizeKind(open[1]), lines: [] };
        continue;
      }
      if (inCallout && line.trim() === ':::') {
        segments.push({
          type: 'callout',
          kind: inCallout.kind,
          content: inCallout.lines.join('\n'),
        });
        inCallout = null;
        continue;
      }
    }

    if (inCallout) {
      inCallout.lines.push(line);
      continue;
    }

    // 正文自带的 H1 与页面标题重复，跳过第一个
    if (!skippedH1 && /^#\s/.test(line)) {
      skippedH1 = true;
      continue;
    }

    pending.push(line);
  }

  // 未闭合的提示块按普通文本处理
  if (inCallout) {
    pending.push(':::', ...inCallout.lines);
  }
  flush();
  return segments;
}

function MarkdownBody({ content, allocateId }: { content: string; allocateId: (text: string) => string }) {
  const components: Components = {
    pre({ children }) {
      const child = Array.isArray(children) ? children[0] : children;
      if (!child || typeof child !== 'object' || !('props' in child)) {
        return <pre>{children}</pre>;
      }
      const props = (child as { props: CodeElementProps }).props;
      const className = props.className ?? '';
      const langMatch = /language-(\w+)/.exec(className);
      return <CodeBlock code={toText(props.children)} language={langMatch?.[1] ?? 'text'} />;
    },
    code({ className, children }) {
      return <code className={className}>{children}</code>;
    },
    table({ children }) {
      return (
        <div className="table-scroll">
          <table>{children}</table>
        </div>
      );
    },
    blockquote({ children }) {
      return <Callout kind={inferCalloutKind(toText(children))}>{children}</Callout>;
    },
    h2({ children }) {
      return <h2 id={allocateId(toText(children))}>{children}</h2>;
    },
    h3({ children }) {
      return <h3 id={allocateId(toText(children))}>{children}</h3>;
    },
  };

  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  );
}

export function Markdown({
  source,
  stripLeadingH1 = true,
}: {
  source: string;
  stripLeadingH1?: boolean;
}) {
  const segments = parseSegments(source, stripLeadingH1);
  // 每个渲染片段共享同一个 id 分配器，保证同一篇章里的同名标题不会撞 id
  const allocateId = createIdAllocator();

  return (
    <div className="prose">
      {segments.map((segment, i) =>
        segment.type === 'markdown' ? (
          <MarkdownBody key={i} content={segment.content} allocateId={allocateId} />
        ) : (
          <Callout key={i} kind={segment.kind}>
            <MarkdownBody content={segment.content} allocateId={allocateId} />
          </Callout>
        ),
      )}
    </div>
  );
}
