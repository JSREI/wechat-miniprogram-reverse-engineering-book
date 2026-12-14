/**
 * 第 3 章诊断实验台用到的构造逻辑：
 * 加密器的输入必须比合法包多一个「填充字节」，解密时这个字节会被丢弃，
 * 从而原样还原出合法包。
 *
 * 这一条曾经写错过（直接把原包拿去加密），结果是「用正确 AppID 解密」
 * 也解析失败——页面上看起来像「密钥错了」，非常容易误导读者。
 * 所以把它固化成测试。
 */
import { describe, expect, it } from 'vitest';
import { buildWxapkg } from '../wxapkg-builder';
import { encryptWxapkg, decryptWxapkg } from '../wxapkg-crypto';
import { looksLikeWxapkg, parseWxapkg } from '../wxapkg';

const encoder = new TextEncoder();
const APPID = 'wx7a3f9c2d84e15b06';

// 与站点里的示例包规模相当（真实包通常有几 MB；这里只要足够覆盖 1024 字节）
const FILES = [
  { name: 'app.js', content: 'App({onLaunch(){}})' },
  { name: 'app.json', content: '{"pages":["pages/index/index"]}' },
  {
    name: 'app-service.js',
    // 拉长到 >1025 字节，模拟真实 app-service.js 的体量
    content: 'define(1,function(e,t,n){var a="' + 'A'.repeat(1200) + '";});',
  },
  { name: 'pages/index/index.js', content: 'Page({data:{}})' },
  { name: 'utils/crypto.js', content: 'module.exports={sign:function(){return "x"}};' },
];

function buildPackage(): Uint8Array {
  return buildWxapkg(FILES.map((f) => ({ name: f.name, content: encoder.encode(f.content) })));
}

/** 与 DiagnoseDemo 中的构造保持一致 */
function buildCipherInput(pkg: Uint8Array): Uint8Array {
  if (pkg.length < 1025) throw new Error('示例包太短');
  const padded = new Uint8Array(pkg.length + 1);
  padded.set(pkg.subarray(0, 1023), 0);
  padded[1023] = 0xff;
  padded.set(pkg.subarray(1023), 1024);
  return padded;
}

describe('诊断实验台的加密输入构造', () => {
  it('示例包足够长，覆盖到 1024 字节', () => {
    const pkg = buildPackage();
    expect(pkg.length).toBeGreaterThan(1024);
  });

  it('正确 AppID 解密后原样还原出合法包', async () => {
    const pkg = buildPackage();
    const enc = await encryptWxapkg(buildCipherInput(pkg), APPID);
    const dec = await decryptWxapkg(enc, APPID);

    expect(looksLikeWxapkg(dec)).toBe(true);
    expect(new Uint8Array(dec)).toEqual(new Uint8Array(pkg));
    expect(parseWxapkg(dec).entries.length).toBe(FILES.length);
  });

  it('直接加密原包会缺一个字节，这正是要避免的写法', async () => {
    const pkg = buildPackage();
    const enc = await encryptWxapkg(pkg, APPID);
    const dec = await decryptWxapkg(enc, APPID);

    // 解密结果比原包少 1 字节，并且文件表随之错位
    expect(dec.length).toBe(pkg.length - 1);
    expect(() => parseWxapkg(dec)).toThrow();
  });

  it('错误 AppID 解密不报错，但结果不像 wxapkg', async () => {
    const pkg = buildPackage();
    const enc = await encryptWxapkg(buildCipherInput(pkg), APPID);
    const dec = await decryptWxapkg(enc, 'wx0000000000000000');
    expect(looksLikeWxapkg(dec)).toBe(false);
  });
});
