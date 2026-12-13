import { useMemo, useState, type ReactNode } from 'react';
import { DemoFrame, formatBytes, formatOffset, Segmented } from './DemoFrame';
import { buildWxapkg } from '../../lib/wxapkg-builder';
import { parseWxapkg, WxapkgFormatError, type WxapkgParseResult } from '../../lib/wxapkg';
import { DEMO_FILES } from '../../data/demo-package';

const encoder = new TextEncoder();

/** 每次点击都重新构建一个包：把示例小程序的全部文件打进去 */
function buildDemoPackage(): Uint8Array {
  return buildWxapkg(
    DEMO_FILES.map((f) => ({ name: f.name, content: encoder.encode(f.content) })),
  );
}

interface ByteZone {
  label: string;
  start: number;
  end: number;
  color: string;
}

type ViewMode = 'hex' | 'files';

export function ParseDemo() {
  const [seed, setSeed] = useState(0);
  const [mode, setMode] = useState<ViewMode>('files');
  const [selectedName, setSelectedName] = useState<string>('app.js');

  // 重新生成包（内容固定，因此可以缓存）
  const bytes = useMemo(buildDemoPackage, [seed]);

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: parseWxapkg(bytes) };
    } catch (err) {
      return { ok: false as const, error: err instanceof WxapkgFormatError ? err.message : String(err) };
    }
  }, [bytes]);

  if (!parsed.ok) {
    return (
      <DemoFrame title="解析失败">
        <div className="status err">结构不合法：{parsed.error}</div>
      </DemoFrame>
    );
  }

  const result: WxapkgParseResult = parsed.value;
  const zones: ByteZone[] = [
    { label: '头部 14 字节', start: 0, end: 14, color: 'header' },
    { label: '索引段', start: 14, end: 14 + result.header.indexLength, color: 'index' },
    { label: '数据段', start: 14 + result.header.indexLength, end: bytes.length, color: 'body' },
  ];

  const selected = result.entries.find((e) => e.name === selectedName) ?? result.entries[0];
  const selectedBytes = selected ? result.readFile(selected) : new Uint8Array();
  const selectedText = useMemo(() => {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(selectedBytes);
    } catch {
      return new TextDecoder('utf-8').decode(selectedBytes);
    }
  }, [selectedBytes]);

  const zoneOf = (index: number) =>
    zones.find((z) => index >= z.start && index < z.end)?.color;

  return (
    <DemoFrame
      title="现场解析一个 wxapkg"
      badge="可操作"
      note={`包大小 ${formatBytes(bytes.length)}，共 ${result.entries.length} 个文件。偏移全部为绝对偏移，与真实格式一致。`}
      toolbar={
        <div className="demo-toolbar">
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'files', label: '文件表' },
              { value: 'hex', label: '字节视图' },
            ]}
          />
          <button
            className="btn btn-secondary btn-sm"
            type="button"
            onClick={() => setSeed((s) => s + 1)}
          >
            重新构建
          </button>
        </div>
      }
    >
      <div className="stat-grid">
        <Stat label="魔数" value={formatOffset(result.header.firstMark)} />
        <Stat label="结束标记" value={formatOffset(result.header.lastMark)} />
        <Stat label="格式变体" value={result.header.variant === 'standard' ? '标准 14B' : '旧版 18B'} />
        <Stat label="索引长度" value={String(result.header.indexLength)} />
        <Stat label="数据长度" value={String(result.header.bodyLength)} />
        <Stat label="文件数" value={String(result.header.fileCount)} />
      </div>

      {mode === 'hex' ? (
        <div className="hex-view">
          <div className="hex-zones">
            {zones.map((z) => (
              <span key={z.label} className={`hex-zone ${z.color}`}>
                {z.label}
              </span>
            ))}
          </div>
          <div className="byte-table">
            {renderHexRows(bytes, zoneOf)}
          </div>
          <p className="demo-note" style={{ borderTop: '1px solid var(--border)' }}>
            红色 = 头部，黄色 = 索引段，蓝色 = 数据段。悬停字节可查看偏移。
          </p>
        </div>
      ) : (
        <div className="split">
          <div>
            <div className="icon-panel-head">
              <span>文件表 ({result.entries.length})</span>
              <span>偏移 / 大小</span>
            </div>
            <div className="tree">
              {[...result.entries].sort((a, b) => a.name.localeCompare(b.name)).map((entry) => (
                <div
                  key={entry.name}
                  className={`tree-row${entry.name === selectedName ? ' active' : ''}`}
                  onClick={() => setSelectedName(entry.name)}
                >
                  <span className="tree-icon" aria-hidden>
                    {entry.name.endsWith('.json') ? '⌘' : entry.name.endsWith('.js') ? 'JS' : '·'}
                  </span>
                  <span>{entry.name}</span>
                  <span className="tree-size">
                    {formatOffset(entry.offset)} · {formatBytes(entry.size)}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="split-divider">
            <div className="icon-panel-head">
              <span>{selected?.name ?? '—'}</span>
              <span>
                offset {selected ? formatOffset(selected.offset) : '—'}
              </span>
            </div>
            <div className="scroll-panel">
              <pre className="code-plain">{selectedText}</pre>
            </div>
          </div>
        </div>
      )}
    </DemoFrame>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-card">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

/** 渲染十六进制行，带偏移地址与分区着色 */
function renderHexRows(
  bytes: Uint8Array,
  zoneOf: (index: number) => string | undefined,
  maxBytes = 2048,
  perRow = 16,
): ReactNode {
  const rows: ReactNode[] = [];
  const limit = Math.min(bytes.length, maxBytes);
  for (let base = 0; base < limit; base += perRow) {
    rows.push(
      <div className="byte-row" key={base}>
        <span className="byte-addr">{formatOffset(base)}</span>
        {Array.from({ length: perRow }, (_, i) => {
          const idx = base + i;
          if (idx >= limit) return <span key={i} className="byte-h" />;
          const zone = zoneOf(idx);
          return (
            <span
              key={i}
              className="byte-h"
              data-zone={zone}
              title={`${formatOffset(idx)} = 0x${bytes[idx].toString(16).padStart(2, '0')}`}
            >
              {bytes[idx].toString(16).padStart(2, '0')}
            </span>
          );
        })}
      </div>,
    );
  }
  return <>{rows}</>;
}
