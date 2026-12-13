import { useState } from 'react';
import { DemoFrame } from './DemoFrame';
import { CodeBlock } from '../CodeBlock';
import { DEMO_CRYPTO_SOURCE, demoSign, sortedQuery } from '../../lib/mock-runtime';
import { DEMO_XOR_KEY, xorMix, DEMO_SECRET } from '../../lib/mock-runtime';
import { SAMPLE_MENU_BODY, SAMPLE_MENU_SIGN } from '../../data/samples';

/**
 * 第 6 章：把「抓包 → 源码 → 算法」三方对齐。
 */

const SAMPLE_BODY = SAMPLE_MENU_BODY;
const SAMPLE_SIGN = SAMPLE_MENU_SIGN;

export function HuntDemo() {
  const [payload, setPayload] = useState(JSON.stringify(SAMPLE_BODY, null, 0));
  const [showSource, setShowSource] = useState(true);

  let parsed: Record<string, unknown> | null = null;
  let parseError: string | null = null;
  try {
    parsed = JSON.parse(payload) as Record<string, unknown>;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('JSON 顶层必须是对象');
    }
  } catch (err) {
    parseError = err instanceof Error ? err.message : String(err);
  }

  const sign = parsed ? demoSign(parsed) : null;
  const matches = sign === SAMPLE_SIGN;

  return (
    <DemoFrame
      title="三方对齐：抓包样本 · 源码 · 验证结果"
      badge="可操作"
      note="左侧是抓到的请求体，中间是解包得到的方法签名，右侧是当前输入算出的 x-sign。修改任意字段，观察结果是否仍匹配抓包样本。"
    toolbar={
      <button
        className="btn btn-secondary btn-sm"
        type="button"
        onClick={() => setPayload(JSON.stringify(SAMPLE_BODY))}
      >
        恢复样本
      </button>
    }
    >
      <div className="hunt-grid">
        <div>
          <div className="icon-panel-head">
            <span>抓包 body</span>
            <span>{SAMPLE_SIGN}</span>
          </div>
          <div className="scroll-panel" style={{ maxHeight: 200, background: 'var(--bg)' }}>
            <pre className="code-plain" style={{ color: 'var(--fg)' }}>
              {`POST /v1/shop/menu
x-sign: ${SAMPLE_SIGN}
x-ts: 1716982500777

{ shopId: 10086,
  ts: 1716982500777,
  nonce: "k3j9d2x1" }`}
            </pre>
          </div>
          <div style={{ padding: '10px 0 0' }}>
            <div className="field">
              <span className="field-label">
                当前请求体（可编辑）
              </span>
              <textarea
                className={`input textarea-lg${parseError ? ' invalid' : ''}`}
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                spellCheck={false}
              />
              {parseError && <span className="input-hint" style={{ color: 'var(--danger)' }}>{parseError}</span>}
            </div>
          </div>
        </div>

        <div>
          <div className="icon-panel-head">
            <span>utils/crypto.js</span>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={() => setShowSource((v) => !v)}
              style={{ padding: '0 6px', height: 22, fontSize: 11 }}
            >
              {showSource ? '收起' : '展开'}
            </button>
          </div>
          {showSource ? (
            <CodeBlock
              code={DEMO_CRYPTO_SOURCE}
              language="js"
              copyable={false}
              maxHeight={330}
            />
          ) : (
            <div className="scroll-panel" style={{ maxHeight: 330, padding: 14, color: 'var(--fg-faint)', fontSize: 12 }}>
              源码已收起
            </div>
          )}
        </div>
      </div>

      <div className="hunt-verify">
        <div className="hunt-step">
          <span className="hunt-step-n">1</span>
          <span className="hunt-step-k">sortedQuery(payload)</span>
          <code>{parsed ? sortedQuery(parsed) : '—'}</code>
        </div>
        <div className="hunt-step">
          <span className="hunt-step-n">2</span>
          <span className="hunt-step-k">mix(raw + "&key=" + SECRET)</span>
          <code className="truncate">{parsed ? xorMix(sortedQuery(parsed) + '&key=' + DEMO_SECRET, DEMO_XOR_KEY) : '—'}</code>
        </div>
        <div className="hunt-step">
          <span className="hunt-step-n">3</span>
          <span className="hunt-step-k">hashLike(mixed).toUpperCase()</span>
          <strong>{sign ?? '—'}</strong>
        </div>
        <div className={`hunt-result ${sign ? (matches ? 'ok' : 'err') : 'idle'}`}>
          {sign === null
            ? '输入不是合法 JSON'
            : matches
              ? '✓ 与抓包样本一致'
              : '✗ 与抓包样本不一致（修改过字段）'}
        </div>
      </div>
    </DemoFrame>
  );
}
