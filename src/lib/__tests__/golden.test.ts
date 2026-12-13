/**
 * 交叉验证：使用 Go 版 wxapkg 解密工具（社区公开算法）生成的「真实加密样本」，
 * 检验本仓库 TypeScript 实现的解密结果是否与明文逐字节一致。
 *
 * 测试向量：src/lib/__tests__/fixtures/enc.wxapkg / plain.wxapkg
 * 生成方式见 src/lib/__tests__/fixtures/README.md
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decryptWxapkg } from '../wxapkg-crypto';
import { parseWxapkg, looksLikeWxapkg } from '../wxapkg';

const FIXTURE_DIR = new URL('./fixtures/', import.meta.url);

function load(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(name, FIXTURE_DIR)));
}

describe('与 Go 参考实现的一致性', () => {
  const WXID = 'wx7a3f9c2d84e15b06';

  it('解密结果与 Go 生成的明文逐字节一致', async () => {
    const encrypted = load('enc.wxapkg');
    const plain = load('plain.wxapkg');

    expect(looksLikeWxapkg(encrypted)).toBe(false);

    const decrypted = await decryptWxapkg(encrypted, WXID);

    // 算法会丢弃明文的第 1024 个字节
    expect(decrypted.length).toBe(plain.length - 1);
    for (let i = 0; i < decrypted.length; i++) {
      const expected = i < 1024 ? plain[i] : plain[i + 1];
      expect(decrypted[i], `第 ${i} 字节`).toBe(expected);
    }
  });

  it('解密后可以正常解析出文件', async () => {
    const encrypted = load('enc.wxapkg');
    const decrypted = await decryptWxapkg(encrypted, WXID);
    const parsed = parseWxapkg(decrypted);

    expect(parsed.entries.map((e) => e.name)).toEqual([
      'app.json',
      'pages/index/index.js',
      'utils/crypto.js',
    ]);
    const indexJs = new TextDecoder().decode(parsed.readFile(parsed.entries[1]));
    expect(indexJs).toContain('咖啡');
  });
});
