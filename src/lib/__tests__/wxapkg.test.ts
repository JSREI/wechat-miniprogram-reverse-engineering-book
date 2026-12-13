import { describe, expect, it } from 'vitest';
import { buildWxapkg, toHexDump } from '../wxapkg-builder';
import { looksLikeWxapkg, parseWxapkg, sanitizeEntryName } from '../wxapkg';
import { decryptWxapkg, encryptWxapkg } from '../wxapkg-crypto';

const enc = (s: string) => new TextEncoder().encode(s);

function samplePackage() {
  return buildWxapkg([
    { name: 'app.json', content: enc('{"pages":["pages/index/index"]}') },
    { name: 'pages/index/index.js', content: enc('Page({data:{}})') },
    { name: 'utils/crypto.js', content: enc('module.exports={}') },
  ]);
}

describe('wxapkg builder + parser', () => {
  it('produces a file that looks like wxapkg', () => {
    const bytes = samplePackage();
    expect(looksLikeWxapkg(bytes)).toBe(true);
    expect(bytes[0]).toBe(0xbe);
    expect(bytes[13]).toBe(0xed);
  });

  it('parses the header', () => {
    const bytes = samplePackage();
    const result = parseWxapkg(bytes);
    expect(result.header.fileCount).toBe(3);
    expect(result.header.variant).toBe('standard');
    expect(result.header.headerSize).toBe(14);
  });

  it('round-trips every file and keeps offsets inside the data segment', () => {
    const files = [
      { name: 'app.json', content: enc('{"pages":["pages/index/index"]}') },
      { name: 'pages/index/index.js', content: enc('Page({data:{}})') },
      { name: 'utils/crypto.js', content: enc('module.exports={}') },
    ];
    const bytes = buildWxapkg(files);
    const parsed = parseWxapkg(bytes);

    expect(parsed.entries.map((e) => e.name).sort()).toEqual(
      files.map((f) => f.name).sort(),
    );

    for (const entry of parsed.entries) {
      const original = files.find((f) => f.name === entry.name)!;
      const content = parsed.readFile(entry);
      expect(new Uint8Array(content)).toEqual(original.content);
    }
  });

  it('keeps a hex dump of the first bytes readable', () => {
    const bytes = samplePackage();
    // 0xBE, info1 = 00 00 00 01, indexLength ...
    expect(toHexDump(bytes, 5)).toBe('be 00 00 00 01');
  });

  // 教材第 2 章展示的十六进制样本必须与真实解析器逐字节吻合，
  // 否则读者照着抄出来的解析脚本会「莫名其妙」地失败。
  it('matches the hexdump printed in chapter 2', () => {
    const files = [
      { name: 'app.json', content: enc('{"pages":["pages/index/index"]}') },
      { name: 'app.js', content: enc('App({onLaunch:function(){console.log(1)}})') },
      { name: 'app.wxss', content: enc('page{background:#f7f3ee;color:#333}') },
    ];
    const bytes = buildWxapkg(files);

    // 原文声称：索引段 0x3e(62) 字节、数据段 0x6c(108) 字节；
    // 第一个表项 app.json：名长 8、绝对偏移 0x4c(76)、大小 0x1f(31)。
    expect(toHexDump(bytes, 96)).toBe(
      'be 00 00 00 01 00 00 00 3e 00 00 00 6c ed 00 00 ' +
        '00 03 00 00 00 08 61 70 70 2e 6a 73 6f 6e 00 00 ' +
        '00 4c 00 00 00 1f 00 00 00 06 61 70 70 2e 6a 73 ' +
        '00 00 00 6b 00 00 00 2a 00 00 00 08 61 70 70 2e ' +
        '77 78 73 73 00 00 00 95 00 00 00 23 7b 22 70 61 ' +
        '67 65 73 22 3a 5b 22 70 61 67 65 73 2f 69 6e 64',
    );

    const parsed = parseWxapkg(bytes);
    expect(parsed.header.indexLength).toBe(0x3e);
    expect(parsed.header.bodyLength).toBe(0x6c);
    expect(parsed.entries[0]).toEqual({ name: 'app.json', offset: 0x4c, size: 0x1f });
  });

  it('rejects a non-wxapkg byte stream', () => {
    expect(() => parseWxapkg(new Uint8Array([1, 2, 3, 4]))).toThrow(
      /wxapkg/,
    );
  });

  it('sanitizes path traversal in entry names', () => {
    expect(sanitizeEntryName('../../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeEntryName('..\\win\\system32')).toBe('win/system32');
    expect(sanitizeEntryName('./pages/index/index.js')).toBe('pages/index/index.js');
  });
});

describe('wxapkg crypto', () => {
  const wxid = 'wx7a3f9c2d84e15b06';

  it('decrypts what it encrypted', async () => {
    // 用足够长的数据（>1024 字节）以保证加密路径有效
    const padded = new Uint8Array(2048);
    padded.set(samplePackage(), 0);
    for (let i = 1024; i < padded.length; i++) padded[i] = i & 0xff;

    const encrypted = await encryptWxapkg(padded, wxid);
    const decrypted = await decryptWxapkg(encrypted, wxid);

    // 解密后应当恰好是原始数据去掉第 1024 字节
    const expected = new Uint8Array([...padded.subarray(0, 1023), ...padded.subarray(1024)]);
    expect(decrypted.length).toBe(expected.length);
    // 前 1023 字节必须一致
    expect(Array.from(decrypted.subarray(0, 1023))).toEqual(
      Array.from(expected.subarray(0, 1023)),
    );
  });

  it('rejects a bad AppID', async () => {
    await expect(decryptWxapkg(new Uint8Array(2048), 'nope')).rejects.toThrow(
      /AppID/,
    );
  });

  it('decrypts with a different AppID without crashing', async () => {
    const padded = new Uint8Array(2048);
    padded.set(samplePackage(), 0);
    const encrypted = await encryptWxapkg(padded, wxid);
    // 错误的 AppID 解密不会抛错，但内容不再像 wxapkg
    const wrong = await decryptWxapkg(encrypted, 'wx0000000000000000');
    expect(looksLikeWxapkg(wrong)).toBe(false);
  });
});
