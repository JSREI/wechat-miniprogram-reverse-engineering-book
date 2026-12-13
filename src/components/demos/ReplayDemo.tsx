import { useState } from 'react';
import { DemoFrame } from './DemoFrame';
import { REPLAY_EXERCISES, checkExerciseAnswer } from '../../data/replay-exercises';
import { demoSign } from '../../lib/mock-runtime';
import { SAMPLE_MENU_BODY, SAMPLE_MENU_SIGN } from '../../data/samples';

/**
 * 第 7 章：互动练习 + 参数化签名演示。
 */

export function ReplayDemo() {
  return (
    <div className="replay-demos">
      <BreakevenDemo />
      <ExercisePanel />
    </div>
  );
}

/** 计算演示：给定 body，现场算签名并与抓包对照 */
function BreakevenDemo() {
  const [shopId, setShopId] = useState(SAMPLE_MENU_BODY.shopId);
  const [ts, setTs] = useState(SAMPLE_MENU_BODY.ts);
  const [nonce, setNonce] = useState(SAMPLE_MENU_BODY.nonce);

  const body = { shopId, ts, nonce };
  const sign = demoSign(body);
  const matches = sign === SAMPLE_MENU_SIGN;

  return (
    <DemoFrame
      title="现场算签名：用当前时间替换样本 ts 会怎样"
      badge="可操作"
      note="把 ts 换成「现在」后签名不再等于抓包样本（证明 ts 参与签名）；恢复成 1716982500777 时又完全一致。"
      toolbar={
        <button
          className="btn btn-secondary btn-sm"
          type="button"
          onClick={() => {
            setShopId(SAMPLE_MENU_BODY.shopId);
            setTs(SAMPLE_MENU_BODY.ts);
            setNonce(SAMPLE_MENU_BODY.nonce);
          }}
        >
          恢复样本
        </button>
      }
    >
      <div className="replay-grid">
        <div className="field">
          <span className="field-label">shopId</span>
          <input className="input" type="number" value={shopId} onChange={(e) => setShopId(Number(e.target.value))} />
        </div>
        <div className="field">
          <span className="field-label">ts</span>
          <div className="row">
            <input className="input" type="number" value={ts} onChange={(e) => setTs(Number(e.target.value))} />
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => setTs(Date.now())}>
              现在
            </button>
          </div>
        </div>
        <div className="field">
          <span className="field-label">nonce</span>
          <input className="input" value={nonce} onChange={(e) => setNonce(e.target.value)} spellCheck={false} />
        </div>
      </div>

      <div className="replay-result">
        <div className="replay-kv">
          <span>sign(body)</span>
          <strong>{sign}</strong>
        </div>
        <div className="replay-kv">
          <span>抓包样本</span>
          <code>{SAMPLE_MENU_SIGN}</code>
        </div>
        <div className={`status ${matches ? 'ok' : 'warn'}`} style={{ marginLeft: 'auto' }}>
          {matches ? '一致 ✓' : '不一致（预期）'}
        </div>
      </div>
    </DemoFrame>
  );
}

/** 互动练习：填出密钥 */
function ExercisePanel() {
  const [selected, setSelected] = useState(REPLAY_EXERCISES[0].id);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [revealed, setRevealed] = useState(false);

  const exercise = REPLAY_EXERCISES.find((e) => e.id === selected) ?? REPLAY_EXERCISES[0];

  const submit = () => {
    setFeedback(checkExerciseAnswer(exercise, { secret: answer }));
  };

  return (
    <DemoFrame
      title="练习：从 crypto.js 里找出密钥"
      badge="练习"
      note="密钥就在第 6 章展示的 utils/crypto.js 里。答对后，下方会解锁「完整请求」的生成演示。"
    >
      <div className="exercise">
        <div className="seg" style={{ alignSelf: 'flex-start' }}>
          {REPLAY_EXERCISES.map((e) => (
            <button
              key={e.id}
              type="button"
              className={e.id === selected ? 'on' : undefined}
              onClick={() => {
                setSelected(e.id);
                setFeedback(null);
                setAnswer('');
                setRevealed(false);
              }}
            >
              {e.title}
            </button>
          ))}
        </div>

        <div className="exercise-capture">
          <div className="icon-panel-head">
            <span>{exercise.capture.method} {exercise.capture.path}</span>
            <span>x-sign: {exercise.expectedSign}</span>
          </div>
          <pre className="code-plain">
{`${exercise.capture.method} ${exercise.capture.path}
${Object.entries(exercise.capture.headers)
  .map(([k, v]) => `${k}: ${v}`)
  .join('\n')}${exercise.capture.body ? '\n\n' + JSON.stringify(exercise.capture.body) : ''}`}
          </pre>
        </div>

        <p className="exercise-brief">{exercise.brief}</p>

        <div className="exercise-form">
          <div className="field" style={{ flex: 1 }}>
            <label className="field-label" htmlFor="secret-input">密钥（__SECRET）</label>
            <input
              id="secret-input"
              className="input"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value);
                setFeedback(null);
              }}
              placeholder="从 crypto.js 里抄过来"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <button className="btn btn-primary" type="button" onClick={submit} disabled={answer.trim() === ''}>
            校验
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setRevealed(true)}>
            提示
          </button>
        </div>

        {feedback && (
          <div className={`hunt-result ${feedback.ok ? 'ok' : 'err'}`} style={{ marginTop: 10, borderRadius: 6 }}>
            {feedback.ok ? '✓ ' : '✗ '}
            {feedback.message}
          </div>
        )}

        {revealed && (
          <div className="callout" data-kind="tip" style={{ marginTop: 10 }}>
            <span className="callout-icon">✓</span>
            <div className="callout-body">
              <p>{exercise.hint}</p>
            </div>
          </div>
        )}
      </div>
    </DemoFrame>
  );
}
