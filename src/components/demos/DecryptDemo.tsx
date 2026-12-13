import { useCallback, useMemo, useState } from 'react';
import { DemoFrame, formatBytes, Segmented } from './DemoFrame';
import { buildWxapkg } from '../../lib/wxapkg-builder';
import { decryptWxapkg, encryptWxapkg, getXorKey, WxapkgCryptoError } from '../../lib/wxapkg-crypto';
import { looksLikeWxapkg } from '../../lib/wxapkg';
import { DEMO_FILES, DEMO_APPID } from '../../data/demo-package';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function buildPlain(): Uint8Array {
  // 示例包内容不足 1025 字节时补一段重复内容（只要能加密就行）
  let bytes = buildWxapkg(
    DEMO_FILES.map((f) => ({ name: f.name, content: encoder.encode(f.content) })),
  );
  if (bytes.length < 1025) {
    const target = 1025 + 64;
    const extra = target - bytes.length;
    const arr = new Uint8Array(target);
    arr.set(bytes, 0);
    for (let i = 0; i < extra; i++) arr[bytes.length + i] = 0x41;
    bytes = arr;
  }
  return bytes;
}

type Step = 'encrypt' | 'decrypt';

export function DecryptDemo() {
  const [appid, setAppid] = useState(DEMO_APPID);
  const [showPlain, setShowPlain] = useState(true);
  const [step, setStep] = useState<Step>('encrypt');

  const plain = useMemo(buildPlain, []);

  const [encrypted, setEncrypted] = useState<Uint8Array | null>(null);
  const [decrypted, setDecrypted] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wxidValid = /^wx[0-9a-fA-F]{16}$/.test(appid);

  const run = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (step === 'encrypt') {
        const enc = await encryptWxapkg(plain, appid);
        setEncrypted(enc);
        setDecrypted(null);
      } else {
        const enc = encrypted ?? (await encryptWxapkg(plain, appid));
        setEncrypted(enc);
        const dec = await decryptWxapkg(enc, appid);
        setDecrypted(dec);
      }
    } catch (err) {
      setDecrypted(null);
      setError(err instanceof WxapkgCryptoError ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [appid, encrypted, plain, step]);

  const decryptedLooksValid = decrypted ? looksLikeWxapkg(decrypted) : false;

  const hexPreview = (bytes: Uint8Array | null, count = 24) =>
    bytes
      ? Array.from(bytes.subarray(0, count))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(' ')
      : '—';

  return (
    <DemoFrame
      title="加密与解密：AES-CBC + XOR"
      badge="可操作"
      note="加密用的是同一套算法的逆过程（前 6 字节随机、前 1024 字节 AES-CBC、其余 XOR）。改用错误 AppID 解密，会得到不像 wxapkg 的字节。"
      toolbar={
        <Segmented
          value={step}
          onChange={(v) => {
            setStep(v);
            setDecrypted(null);
            setError(null);
          }}
          options={[
            { value: 'encrypt', label: '模拟微信落盘（加密）' },
            { value: 'decrypt', label: '模拟解包工具（解密）' },
          ]}
        />
      }
    >
      <div className="decrypt-form">
        <div className="field" style={{ flex: 1 }}>
          <label className="field-label" htmlFor="appid-input">
            AppID（同时是解密密钥）
          </label>
          <input
            id="appid-input"
            className={`input${wxidValid ? '' : ' invalid'}`}
            value={appid}
            onChange={(e) => setAppid(e.target.value.trim())}
            spellCheck={false}
            autoComplete="off"
          />
          <span className="input-hint">
            格式：wx + 16 位十六进制；XOR 密钥 = 倒数第二个字符，当前为 0x
            {getXorKey(appid).toString(16).padStart(2, '0')}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={run}
          disabled={!wxidValid || busy}
        >
          {busy ? '处理中…' : step === 'encrypt' ? '加密' : '解密'}
        </button>
      </div>

      {error && <div className="status err" style={{ marginTop: 12 }}>{error}</div>}

      <div className="decrypt-grid">
        <BytePanel
          title="明文 wxapkg"
          bytes={plain}
          preview={hexPreview(plain)}
          note={`首字节 0x${plain[0].toString(16)} · 偏移 13 处 0x${plain[13].toString(16)}`}
        />
        <BytePanel
          title="加密后的 wxapkg"
          bytes={encrypted}
          preview={hexPreview(encrypted)}
          note={encrypted ? '首 6 字节为随机噪声，不再以 0xBE 开头' : '尚未加密'}
          tone="cipher"
        />
        <BytePanel
          title={decrypted ? '解密结果' : '解密结果（未运行）'}
          bytes={decrypted}
          preview={hexPreview(decrypted)}
          note={
            decrypted
              ? decryptedLooksValid
                ? '首字节恢复为 0xBE，可正常解析 ✓'
                : '结构不像 wxapkg —— 检查 AppID 是否正确'
              : step === 'decrypt'
                ? '点击「解密」运行'
                : '先切换到「解密」标签'
          }
          tone={decrypted && !decryptedLooksValid ? 'err' : 'ok'}
        />
      </div>

      <div className="decrypt-params">
        <ParamCell label="PBKDF2 iterations" value="1000" />
        <ParamCell label="salt" value="saltiest" />
        <ParamCell label="IV" value="the iv: 16 bytes" />
        <ParamCell label="AES 密文区间" value="[6, 1030)" />
        <ParamCell label="XOR 起点" value="1030" />
        <ParamCell label="保留前缀" value="1023 字节" />
      </div>

      {decrypted && (
        <div className="rw-toggle">
          <label className="row" style={{ cursor: 'pointer', fontSize: 13 }}>
            <input
              type="checkbox"
              checked={showPlain}
              onChange={(e) => setShowPlain(e.target.checked)}
            />
            显示解密后的可读内容
          </label>
          {showPlain && (
            <div className="scroll-panel" style={{ maxHeight: 220, marginTop: 10 }}>
              <pre className="code-plain">
                {decoder.decode(decrypted.subarray(0, Math.min(decrypted.length, 400)))}
                {decrypted.length > 400 ? '\n…' : ''}
              </pre>
            </div>
          )}
        </div>
      )}
    </DemoFrame>
  );
}

function BytePanel({
  title,
  bytes,
  preview,
  note,
  tone,
}: {
  title: string;
  bytes: Uint8Array | null;
  preview: string;
  note: string;
  tone?: 'ok' | 'err' | 'cipher';
}) {
  return (
    <div className={`byte-panel-sm${tone ? ` ${tone}` : ''}`}>
      <div className="byte-panel-sm-head">
        <span>{title}</span>
        <span className="byte-panel-sm-size">{bytes ? formatBytes(bytes.length) : '—'}</span>
      </div>
      <div className="byte-panel-sm-body">{preview}</div>
      <div className="byte-panel-sm-note">{note}</div>
    </div>
  );
}

function ParamCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="param-cell">
      <span className="param-label">{label}</span>
      <span className="param-value">{value}</span>
    </div>
  );
}
