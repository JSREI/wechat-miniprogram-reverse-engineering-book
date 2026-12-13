import { useEffect, useMemo, useState } from 'react';
import { DemoFrame, Segmented } from './DemoFrame';
import { CodeBlock } from '../CodeBlock';
import {
  buildSignWasm,
  callWasmSign,
  fnv1aU32,
  listWasmSections,
} from '../../lib/wasm-module';

/**
 * 第 8 章：进阶演示。
 *
 * - 「WASM」标签页加载一个**真实**的 .wasm（由 src/lib/wasm-module.ts 在
 *   浏览器里手工组装），展示它的段结构、十六进制，并真的调用导出函数；
 * - 「JSVMP」标签页展示虚拟机外壳的典型形态。
 */

type Mode = 'wasm' | 'vmp';

const VMP_SNIPPET = `// 一段典型的 JSVMP 外壳（简化）
var pc = 0, stack = [], ops = [/* 长数组 */];
while (true) {
  switch (ops[pc++]) {
    case 0: stack.push(stack.pop() + stack.pop()); break;
    case 1: stack.push(stack.pop() * stack.pop()); break;
    case 2: { var k = stack.pop(); stack.push(stack.pop() ^ k); break; }
    case 3: /* ... 还有几十个 case ... */ break;
    case 255: return stack.pop();
  }
}`;

const WRAPPER_SNIPPET = `// 小程序里常见的 WASM wrapper 结构
const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, /* ... */]);
const { instance } = await WebAssembly.instantiate(wasmBytes);

function signWasm(payload) {
  // 1. 把 JS 对象折叠成一个字符串
  const raw = String(payload.ts) + ":" + String(payload.shopId);
  // 2. 转成 UTF-8 字节，写进 WASM 的内存
  const input = new TextEncoder().encode(raw);
  new Uint8Array(instance.exports.mem.buffer, 64, input.length).set(input);
  // 3. WASM 的导出函数读取那段字节，返回 u32
  return instance.exports.sign_u32(64, input.length) >>> 0;
}`;

const JUDGEMENT = [
  { clue: '解包目录里有 .wasm 文件', answer: '黑盒', why: '先确认它是否参与签名，再决定要不要反汇编。' },
  { clue: 'JS 里出现 WebAssembly.instantiate', answer: '黑盒', why: '找到 wrapper，记录输入输出即可。' },
  { clue: '出现巨大 while + switch', answer: '黑盒 → 白盒', why: '先用日志跑一遍看行为，必要时再逐条翻译。' },
  { clue: '请求里有 32 位十六进制 fp 字段', answer: '先判断必需性', why: '可能只是上报，不需要复刻。' },
];

const WASM_BYTES = buildSignWasm();

export function WasmDemo() {
  const [mode, setMode] = useState<Mode>('wasm');
  const [input, setInput] = useState('1716982500777:10086');
  const [wasmValue, setWasmValue] = useState<number | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const sections = useMemo(() => listWasmSections(WASM_BYTES), []);
  const hex = useMemo(() => formatHex(WASM_BYTES, 160), []);

  // 真正在浏览器里实例化这份二进制
  useEffect(() => {
    let cancelled = false;
    WebAssembly.instantiate(WASM_BYTES)
      .then(({ instance }) => {
        if (cancelled) return;
        instanceRef = instance;
        setStatus('ready');
        setWasmValue(callWasmSign(instance, input));
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
    // 只在挂载时实例化一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runCall = (value: string) => {
    setInput(value);
    if (instanceRef) {
      try {
        setWasmValue(callWasmSign(instanceRef, value));
      } catch {
        setWasmValue(null);
      }
    }
  };

  const jsValue = fnv1aU32(input);
  const wasmHex = wasmValue !== null ? wasmValue.toString(16).toUpperCase().padStart(8, '0') : '—';
  const jsHex = jsValue.toString(16).toUpperCase().padStart(8, '0');
  const agree = wasmValue !== null && wasmValue === jsValue;

  return (
    <DemoFrame
      title="遇到 WASM / VMP：先判断该用黑盒还是白盒"
      badge="可操作"
      note="「WASM」标签页里的二进制由站内代码现场组装，是真正能在浏览器里运行的模块：下面展示它的段结构、字节，并真的调用导出函数。"
      toolbar={
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'wasm', label: 'WASM 黑盒' },
            { value: 'vmp', label: 'JSVMP 外壳' },
          ]}
        />
      }
    >
      {mode === 'wasm' ? (
        <div className="advanced-wasm">
          <div className="advanced-split">
            <div>
              <div className="icon-panel-head">
                <span>真实 .wasm 的段结构</span>
                <span>{WASM_BYTES.length} B</span>
              </div>
              <div className="wasm-sections">
                {sections.map((s) => (
                  <div className="wasm-section" key={s.offset}>
                    <span className="wasm-section-id">#{s.id}</span>
                    <span className="wasm-section-name">{s.name}</span>
                    <span className="wasm-section-size">{s.size} B</span>
                  </div>
                ))}
              </div>
              <pre className="wasm-hex">{hex}</pre>
              <p className="advanced-note">
                一个最小可用的 wasm 就是这几段拼起来。入门阶段不必通读；
                <code>wasm2wat</code> 或 Ghidra 只是帮你把字节还原成上面这种结构。
              </p>
            </div>
            <div>
              <div className="icon-panel-head">
                <span>黑盒调用（真的在跑）</span>
                <span className="status-pill" data-state={status}>
                  {status === 'ready' ? '已实例化' : status === 'error' ? '实例化失败' : '实例化中…'}
                </span>
              </div>
              <div className="field" style={{ padding: 12 }}>
                <label className="field-label" htmlFor="wasm-input">
                  写进内存、交给 sign_u32 的字符串
                </label>
                <input
                  id="wasm-input"
                  className="input"
                  value={input}
                  onChange={(e) => runCall(e.target.value)}
                  spellCheck={false}
                />
                <span className="input-hint">
                  先 TextEncoder 成 UTF-8 字节，再读入 wasm 内存。
                </span>
              </div>
              <div className="wasm-compare">
                <div className={`wasm-result ${agree ? 'ok' : 'warn'}`}>
                  <span className="wasm-result-label">wasm 返回</span>
                  <span className="wasm-result-value">{wasmHex}</span>
                </div>
                <div className="wasm-result">
                  <span className="wasm-result-label">JS 参考实现</span>
                  <span className="wasm-result-value">{jsHex}</span>
                </div>
              </div>
              <div className={`status ${agree ? 'ok' : 'warn'}`} style={{ margin: '8px 12px 12px' }}>
                {agree ? '黑盒调用与参考实现逐位一致 ✓' : '尚未拉到结果或不一致'}
              </div>
            </div>
          </div>

          <div className="icon-panel-head" style={{ borderTop: '1px solid var(--border)' }}>
            <span>wrapper 长什么样</span>
          </div>
          <CodeBlock code={WRAPPER_SNIPPET} language="js" copyable={false} maxHeight={240} />
          <p className="advanced-note">
            黑盒策略只需要这一段：把 payload 拼成 wrapper 期望的字符串，写进内存、调用导出函数，
            看返回值和抓包的签名是否一致。一致，就锁定来源，不必通读二进制。
          </p>
        </div>
      ) : (
        <div>
          <CodeBlock code={VMP_SNIPPET} language="js" copyable={false} maxHeight={260} />
          <p className="advanced-note">
            白盒策略要逐条读懂 case，通常只在必须修改逻辑时才做。黑盒策略只需找到 VM 的入口与出口。
          </p>
        </div>
      )}

      <div className="judgement">
        <div className="icon-panel-head" style={{ borderTop: '1px solid var(--border)' }}>
          <span>判断清单</span>
        </div>
        <div className="judgement-table">
          {JUDGEMENT.map((row) => (
            <div className="judgement-row" key={row.clue}>
              <span className="judgement-clue">{row.clue}</span>
              <span className="judgement-answer">{row.answer}</span>
              <span className="judgement-why">{row.why}</span>
            </div>
          ))}
        </div>
      </div>
    </DemoFrame>
  );
}

// 实例化后缓存一份，供输入框回调使用（避免把 instance 塞进 state 反复渲染）
let instanceRef: WebAssembly.Instance | null = null;

function formatHex(bytes: Uint8Array, limit: number): string {
  const rows: string[] = [];
  const len = Math.min(bytes.length, limit);
  for (let base = 0; base < len; base += 16) {
    const row = Array.from(bytes.subarray(base, Math.min(base + 16, len))).map((b) =>
      b.toString(16).padStart(2, '0'),
    );
    rows.push(`${base.toString(16).padStart(6, '0')}  ${row.join(' ')}`);
  }
  return rows.join('\n');
}
