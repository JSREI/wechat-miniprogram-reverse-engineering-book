import { useEffect, useMemo, useState } from 'react';
import { DemoFrame, formatBytes, Segmented } from './DemoFrame';
import { DEMO_FILES } from '../../data/demo-package';
import { beautify, kindFromFileName } from '../../lib/beautify';
import { CodeBlock } from '../CodeBlock';

type Mode = 'beautify' | 'raw';

export function UnpackDemo() {
  const [selected, setSelected] = useState(
    DEMO_FILES.find((f) => f.name === 'app-service.js')?.name ?? DEMO_FILES[0].name,
  );
  const [mode, setMode] = useState<Mode>('beautify');
  const [output, setOutput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = DEMO_FILES.find((f) => f.name === selected) ?? DEMO_FILES[0];
  const kind = kindFromFileName(current.name);

  useEffect(() => {
    let cancelled = false;
    setOutput(null);
    setError(null);

    if (mode === 'raw' || !kind) {
      return;
    }

    setBusy(true);
    beautify(current.content, kind)
      .then((result) => {
        if (cancelled) return;
        setOutput(result.output);
        if (!result.ok) setError(result.error ?? '格式化失败');
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(String(err));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [current, kind, mode]);

  const treeRows = useMemo(() => {
    return [...DEMO_FILES].sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const lineCount = (s: string) => s.split('\n').length;

  return (
    <DemoFrame
      title="解包后的目录树与代码美化"
      badge="可操作"
      note={
        kind
          ? `当前文件 ${formatBytes(current.content.length)}，原始 ${lineCount(current.content)} 行，就地美化使用 Prettier standalone。`
          : '该文件类型不参与美化，右栏直接显示原内容。'
      }
    toolbar={
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'beautify', label: '美化后' },
          { value: 'raw', label: '原始' },
        ]}
      />
    }
    >
      <div className="split">
        <div>
          <div className="icon-panel-head">
            <span>解包目录</span>
            <span>{DEMO_FILES.length} 个文件</span>
          </div>
          <div className="tree">
            {treeRows.map((file) => {
              const isJs = kindFromFileName(file.name) !== null;
              return (
                <div
                  key={file.name}
                  className={`tree-row${file.name === selected ? ' active' : ''}`}
                  onClick={() => setSelected(file.name)}
                >
                  <span className="tree-icon" aria-hidden>
                    {isJs ? 'ƒ' : '·'}
                  </span>
                  <span>{file.name}</span>
                  <span className="tree-size">{formatBytes(file.content.length)}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="split-divider">
          <div className="icon-panel-head">
            <span>{current.name}</span>
            <span>{busy ? '格式化中…' : mode === 'beautify' ? 'beautified' : 'raw'}</span>
          </div>
          {error && <div className="status warn" style={{ margin: 10 }}>{error}</div>}
          <div style={{ maxHeight: 420, overflow: 'auto', padding: '12px 14px' }}>
            {mode === 'beautify' && output !== null ? (
              <CodeBlock
                code={output}
                language={kind ?? 'text'}
                filename={current.name}
                copyable={false}
                maxHeight={380}
              />
            ) : (
              <CodeBlock
                code={current.content}
                language={kind ?? 'text'}
                filename={current.name}
                copyable={false}
                maxHeight={380}
              />
            )}
          </div>
        </div>
      </div>
    </DemoFrame>
  );
}
