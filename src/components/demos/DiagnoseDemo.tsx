/**
 * 第 3 章的「诊断实验台」：往一个示例包里注入不同的损坏方式，再用真实解析器
 * 与解密实现判断「为什么会失败、错在哪里」。
 *
 * 这一章的重点不是把解密算法背下来，而是练出一套排查顺序：
 *   先看它像不像 wxapkg（魔数 + 结束标记）→ 再判断是否加密 → 最后才怀疑密钥。
 *
 * 所有损坏都在本地内存里完成，不涉及任何网络或真实文件。
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DemoFrame, formatBytes } from './DemoFrame';
import { buildWxapkg } from '../../lib/wxapkg-builder';
import { looksLikeWxapkg, parseWxapkg, WxapkgFormatError } from '../../lib/wxapkg';
import { decryptWxapkg, encryptWxapkg, WxapkgCryptoError } from '../../lib/wxapkg-crypto';
import { DEMO_APPID, DEMO_FILES } from '../../data/demo-package';

const encoder = new TextEncoder();

/** 合法的示例包（明文） */
function buildPackage(): Uint8Array {
  return buildWxapkg(
    DEMO_FILES.map((f) => ({ name: f.name, content: encoder.encode(f.content) })),
  );
}

/**
 * 加密器对输入的要求是「至少 1025 字节」，而真实微信加密时
 * 会把明文的第 1024 位当作填充位丢弃。
 *
 * 因此：加密的输入 = 合法包在第 1023 位插入一个占位字节；
 * 解密时这个占位字节被丢弃，正好还原成合法包。
 * （直接加密原包会让解密结果缺一个字节，文件表错位——这正是本章要讲的问题。）
 */
function buildCipherInput(pkg: Uint8Array): Uint8Array {
  // 该算法要求输入至少 1025 字节；示例包约 11 KB，满足条件
  if (pkg.length < 1025) {
    throw new Error('示例包太短，无法演示加密流程');
  }

  const padded = new Uint8Array(pkg.length + 1);
  padded.set(pkg.subarray(0, 1023), 0);
  padded[1023] = 0xff; // 占位，解密时被丢弃
  padded.set(pkg.subarray(1023), 1024);
  return padded;
}

type CaseId =
  | 'ok'
  | 'magic'
  | 'endmark'
  | 'truncate'
  | 'encrypted'
  | 'wrong-key';

interface CaseDef {
  id: CaseId;
  label: string;
  /** 这个案例在现实中对应什么 */
  story: string;
  /** 读者在动手前可以先猜的 verdict */
  expect: string;
}

const CASES: CaseDef[] = [
  {
    id: 'ok',
    label: '完好的明文包',
    story: '从缓存目录里直接拿到的正常包。',
    expect: '应当解析成功，文件表与内容都可用。',
  },
  {
    id: 'magic',
    label: '首字节被改',
    story: '文件被其他程序「保存」过一次，或复制时损坏了开头。',
    expect: '第一个字节不是 0xBE，解析器应当直接拒绝。',
  },
  {
    id: 'endmark',
    label: '结束标记被改',
    story: '头部 0xBE 还在，但偏移 13 / 17 处的 0xED 不见了。',
    expect: '无法判断头部布局，解析失败。',
  },
  {
    id: 'truncate',
    label: '数据被截断',
    story: '下载没传完，或传输时被截成一半。',
    expect: '文件表的偏移会越界，解析报错。',
  },
  {
    id: 'encrypted',
    label: '加密包 + 正确 AppID',
    story: '微信落盘的加密文件，用 AppID 解密后再解析。',
    expect: '解密后应当恢复成可解析的明文。',
  },
  {
    id: 'wrong-key',
    label: '加密包 + 错误 AppID',
    story: '猜错了小程序的 AppID。',
    expect: '解密不报错，但结果不再像 wxapkg——这正是容易误判的地方。',
  },
];

interface CaseReport {
  looksLike: boolean;
  parseOk: boolean;
  parseError?: string;
  fileCount?: number;
  notes: string[];
}

function headRoom(bytes: Uint8Array, offset: number, length = 16): string {
  return Array.from(bytes.slice(offset, offset + length))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');
}


export function DiagnoseDemo() {
  const [caseId, setCaseId] = useState<CaseId>('ok');
  const [appid, setAppid] = useState(DEMO_APPID);

  // plain 是读者关心的「正常包」；加密用的是它插入填充位后的形式
  const pkg = useMemo(buildPackage, []);
  const cipherInput = useMemo(() => buildCipherInput(pkg), [pkg]);
  // 改动后的头部样本：magic / endmark / truncate 展示改动结果，ok 展示原样
  const mutatedHead = useMemo(() => {
    if (caseId === 'magic') {
      const b = pkg.slice();
      b[0] = 0x42;
      return b;
    }
    if (caseId === 'endmark') {
      const b = pkg.slice();
      b[13] = 0x00;
      return b;
    }
    return pkg;
  }, [pkg, caseId]);
  const current = CASES.find((c) => c.id === caseId)!;

  const report = useMemo<CaseReport | null>(() => {
    const notes: string[] = [];
    let bytes: Uint8Array;
    let encryptedSource = false;

    switch (caseId) {
      case 'ok':
        bytes = pkg;
        break;
      case 'magic': {
        bytes = pkg.slice();
        bytes[0] = 0x42;
        notes.push(`第 0 字节已改为 0x42（原值 0xBE）：${headRoom(bytes, 0)}`);
        break;
      }
      case 'endmark': {
        bytes = pkg.slice();
        bytes[13] = 0x00;
        notes.push(`偏移 13 的结束标记已改为 0x00：${headRoom(bytes, 8)}`);
        break;
      }
      case 'truncate': {
        // 只保留头部与索引区的前半段：文件内容几乎全部丢失
        const keep = Math.floor(pkg.length / 2);
        bytes = pkg.slice(0, keep);
        notes.push(`原始 ${formatBytes(pkg.length)}，现在只剩 ${formatBytes(keep)}`);
        break;
      }
      case 'encrypted':
      case 'wrong-key': {
        // 加密是异步的，真正的结果在下面的 cryptoReport 状态里渲染
        encryptedSource = true;
        bytes = pkg;
        break;
      }
    }

    if (encryptedSource) return null; // 交给下面的异步分支处理

    return inspect(bytes, notes);
  }, [caseId, pkg]);

  // 加密类案例的异步结果
  const [cryptoReport, setCryptoReport] = useState<CaseReport | null>(null);
  const [busy, setBusy] = useState(false);

  const runCrypto = useCallback(
    async (key: string, cancelled: () => boolean) => {
      setBusy(true);
      try {
        const enc = await encryptWxapkg(cipherInput, DEMO_APPID);
        const notes = [
          `加密后前 6 字节是随机噪声：${headRoom(enc, 0, 6)}`,
          `原包 ${formatBytes(pkg.length)} → 加密 ${formatBytes(enc.length)}`,
        ];
        const dec = await decryptWxapkg(enc, key).catch((err: unknown) => {
          notes.push(`解密抛错：${err instanceof WxapkgCryptoError ? err.message : String(err)}`);
          return null;
        });
        if (cancelled()) return;
        if (!dec) {
          setCryptoReport({ looksLike: false, parseOk: false, notes });
          return;
        }
        notes.push(
          `解密后首字节 0x${dec[0].toString(16).padStart(2, '0')}；` +
            `看起来是 wxapkg？${looksLikeWxapkg(dec) ? '是' : '否'}`,
        );
        setCryptoReport(inspect(dec, notes));
      } finally {
        if (!cancelled()) setBusy(false);
      }
    },
    [cipherInput, pkg],
  );

  // 加密类案例：切换案例或修改 AppID 时重新跑一遍
  const needsCrypto = caseId === 'encrypted' || caseId === 'wrong-key';
  const cryptoKey = caseId === 'encrypted' ? appid : 'wx0000000000000000';

  useEffect(() => {
    if (!needsCrypto) {
      setCryptoReport(null);
      return;
    }
    let alive = true;
    setCryptoReport(null);
    void runCrypto(cryptoKey, () => !alive);
    return () => {
      alive = false;
    };
  }, [needsCrypto, cryptoKey, runCrypto]);

  const shown = needsCrypto ? cryptoReport : report;
  const verdict = shown ? (shown.looksLike && shown.parseOk ? 'ok' : 'err') : 'idle';

  const headBytes = needsCrypto ? null : mutatedHead;

  return (
    <DemoFrame
      title="诊断实验台：这个包里到底出了什么问题"
      badge="可操作"
      note="每一步都用站点里真实运行的解析器与解密实现来判断，结果与你自己写脚本时看到的一致。"
      toolbar={
        needsCrypto ? (
          <div className="row" style={{ gap: 8 }}>
            <span className="field-label">尝试用 AppID</span>
            <input
              className={`input ${/^wx[0-9a-fA-F]{16}$/.test(appid) ? '' : 'invalid'}`}
              style={{ width: 210, height: 32 }}
              value={appid}
              onChange={(e) => setAppid(e.target.value)}
              spellCheck={false}
            />
          </div>
        ) : null
      }
    >
      <div className="diagnose">
        <div className="diagnose-cases">
          {CASES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`diagnose-case${c.id === caseId ? ' on' : ''}`}
              onClick={() => setCaseId(c.id)}
            >
              <span>{c.label}</span>
            </button>
          ))}
        </div>

        <div className="diagnose-main">
          <div className="diagnose-story">
            <div>
              <span className="field-label">现实里对应</span>
              <p>{current.story}</p>
            </div>
            <div>
              <span className="field-label">动手前先猜</span>
              <p className="faint">{current.expect}</p>
            </div>
          </div>

          {headBytes && (
            <div className="diagnose-head">
              <span className="field-label">头部样本（前 16 字节）</span>
              <code>{headRoom(headBytes, 0)}</code>
            </div>
          )}

          {busy ? (
            <div className="status idle">正在加密 / 解密…</div>
          ) : shown ? (
            <>
              <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                <span className={`status ${shown.looksLike ? 'ok' : 'err'}`}>
                  看起来像 wxapkg：{shown.looksLike ? '是' : '否'}
                </span>
                <span className={`status ${shown.parseOk ? 'ok' : 'err'}`}>
                  解析：{shown.parseOk ? `成功，${shown.fileCount} 个文件` : '失败'}
                </span>
              </div>

              {shown.parseError && (
                <div className="status err" style={{ marginTop: 10, whiteSpace: 'normal' }}>
                  解析器原话：{shown.parseError}
                </div>
              )}

              <ul className="diagnose-notes">
                {shown.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>

              <div className={`diagnose-verdict ${verdict}`}>
                {verdict === 'ok'
                  ? '结论：这是一个可用的包。'
                  : '结论：按这个顺序排查——先看魔数与结束标记，再判断是否加密，最后才怀疑密钥。'}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </DemoFrame>
  );
}

/** 用真实解析器做一次「像不像 / 能不能解析」的判断 */
function inspect(bytes: Uint8Array, notes: string[]): CaseReport {
  const looksLike = looksLikeWxapkg(bytes);
  try {
    const parsed = parseWxapkg(bytes);
    notes.push(
      `解析成功：变体 ${parsed.header.variant}，头部 ${parsed.header.headerSize}B，` +
        `索引 ${parsed.header.indexLength}B，数据 ${parsed.header.bodyLength}B`,
    );
    return { looksLike, parseOk: true, fileCount: parsed.entries.length, notes };
  } catch (err) {
    const parseError = err instanceof WxapkgFormatError ? err.message : String(err);
    notes.push(`解析失败：${parseError}`);
    return { looksLike, parseOk: false, parseError, notes };
  }
}
