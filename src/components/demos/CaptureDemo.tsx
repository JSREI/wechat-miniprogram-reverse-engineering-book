import { useState } from 'react';
import { DemoFrame } from './DemoFrame';
import { demoSign } from '../../lib/mock-runtime';

/**
 * 第 5 章：抓包演示。
 *
 * 让读者拖动/切换字段，观察哪些字段会改变签名——这正是「改字段 → 再发」
 * 这个实验的交互版。
 */

const SCENARIOS = [
  {
    id: 'menu',
    short: '菜单接口',
    path: '/v1/shop/menu',
    method: 'POST',
    build: (ts: number) => ({ shopId: 10086, ts, nonce: 'k3j9d2x1' }),
  },
  {
    id: 'order',
    short: '下单接口',
    path: '/v1/order/submit',
    method: 'POST',
    build: (ts: number) => ({ payload: { items: 2, total: 36 }, ts, version: '3.2.1' }),
  },
];

export function CaptureDemo() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const [ts, setTs] = useState(1716982500777);
  const [shopId, setShopId] = useState(10086);
  const [nonce, setNonce] = useState('k3j9d2x1');
  const [touched, setTouched] = useState<Set<string>>(new Set());

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];
  const body = scenario.build(ts);
  if (scenario.id === 'menu') {
    Object.assign(body, { shopId, nonce });
  }
  const sign = demoSign(body);

  const mark = (field: string) => {
    setTouched((prev) => {
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  };

  return (
    <DemoFrame
      title="改动字段，观察签名如何变化"
      badge="可操作"
      note="所有字段都参与签名：ts、业务字段、nonce 任一改变，x-sign 都会重算。调整下方控件试试。"
    >
      <div className="capture-layout">
        <div className="capture-controls">
          <div className="field">
            <span className="field-label">接口</span>
            <div className="seg" style={{ alignSelf: 'flex-start' }}>
              {SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={s.id === scenarioId ? 'on' : undefined}
                  onClick={() => {
                    setScenarioId(s.id);
                    setTouched(new Set());
                  }}
                >
                  {s.short}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">
              ts <span className="faint">（时间戳，参与签名）</span>
            </span>
            <div className="row">
              <button
                className="btn btn-secondary btn-sm"
                type="button"
                onClick={() => {
                  setTs((v) => v - 1000);
                  mark('ts');
                }}
              >
                −1s
              </button>
              <span className="mono-pill">{ts}</span>
              <button
                className="btn btn-secondary btn-sm"
                type="button"
                onClick={() => {
                  setTs(Date.now());
                  mark('ts');
                }}
              >
                现在
              </button>
            </div>
          </div>

          {scenario.id === 'menu' && (
            <div className="field">
              <span className="field-label">
                shopId <span className="faint">（业务字段）</span>
              </span>
              <div className="row">
                <input
                  className="input"
                  type="number"
                  value={shopId}
                  onChange={(e) => {
                    setShopId(Number(e.target.value));
                    mark('shopId');
                  }}
                />
              </div>
            </div>
          )}

          {scenario.id === 'menu' && (
            <div className="field">
              <span className="field-label">
                nonce <span className="faint">（随机串）</span>
              </span>
              <div className="row">
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={() => {
                    setNonce(Math.random().toString(36).slice(2, 10));
                    mark('nonce');
                  }}
                >
                  重新生成
                </button>
                <span className="mono-pill">{nonce}</span>
              </div>
            </div>
          )}

          <div className="capture-touched">
            {touched.size === 0 ? (
              <span className="faint" style={{ fontSize: 12 }}>
                还没有改动过字段
            </span>
            ) : (
              <span className="chip chip-sm">
                已改动 {[...touched].join(' / ')} → 签名已重算
              </span>
            )}
          </div>
        </div>

        <div className="capture-output">
          <div className="icon-panel-head">
            <span>抓包结果</span>
            <span>{sign}</span>
          </div>
          <pre className="code-plain">
{`${scenario.method} ${scenario.path} HTTP/1.1
Host: api.example-coffee.com
Content-Type: application/json
x-sign: ${sign}
x-ts: ${ts}${scenario.id === 'menu' ? `\nx-nonce: ${nonce}` : ''}

${JSON.stringify(body)}`}
          </pre>
          <div className="capture-hint">
            <span className="demo-badge">观察</span> x-sign 上方高亮字段中的任意一个变化，它都会随之改变。
          </div>
        </div>
      </div>
    </DemoFrame>
  );
}
