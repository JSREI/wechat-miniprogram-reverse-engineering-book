/**
 * wxapkg 的加解密实现（与常见的 wxapkg 解密工具保持同一算法）。
 *
 * 移动端 / 桌面端微信在硬盘上保存的 `.wxapkg` 往往是加密的。社区公开的
 * 解密算法（例如 Go 版 wxapkg 工具）是这样的：
 *
 *   1. 用小程序 AppID（形如 wxXXXXXXXXXXXX）作为密码，
 *      PBKDF2-HMAC-SHA1，salt = "saltiest"，迭代 1000 次，导出 32 字节 AES 密钥；
 *   2. 文件偏移 6 开始的 1024 字节用 AES-CBC 解密，IV = "the iv: 16 bytes"，
 *      **不加/不做 PKCS#7 padding**（这是与 WebCrypto 的关键差异）；
 *   3. 从偏移 1030 开始剩余所有字节，用 XOR 解密，密钥为 AppID 倒数第二个字符。
 *
 * 解密后取前 1023 字节 + 后半段，就是标准的明文 wxapkg。
 *
 * 注意：这里用 @noble/ciphers 实现 raw CBC，是因为浏览器自带的 WebCrypto
 * AES-CBC 会强制加 PKCS#7 填充，无法得到与真实文件一致的结果。
 */

import { cbc } from '@noble/ciphers/aes.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha1 } from '@noble/hashes/legacy.js';

const SALT = new TextEncoder().encode('saltiest');
const IV_BYTES = new TextEncoder().encode('the iv: 16 bytes');
const CIPHER_PREFIX = 6; // 加密文件头部噪声长度
const PLAINTEXT_HEADER_BYTES = 1024; // 参与 AES 的密文长度
const PLAINTEXT_KEEP_BYTES = 1023; // 解密结果保留的前缀长度
const DERIVE_ITERATIONS = 1000;
const DERIVE_KEY_LENGTH = 32;

export class WxapkgCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WxapkgCryptoError';
  }
}

function assertWxid(wxid: string): void {
  if (!/^wx[0-9a-fA-F]{16}$/.test(wxid)) {
    throw new WxapkgCryptoError(
      'AppID 不合法，应形如 wx0123456789abcdef（wx + 16 位十六进制）',
    );
  }
}

/** 解密时 XOR 用的密钥：AppID 倒数第二个字符的字节值 */
export function getXorKey(wxid: string): number {
  if (wxid.length < 2) return 0x66;
  return wxid.charCodeAt(wxid.length - 2) & 0xff;
}

function deriveAesKey(wxid: string): Uint8Array {
  return pbkdf2(sha1, new TextEncoder().encode(wxid), SALT, {
    c: DERIVE_ITERATIONS,
    dkLen: DERIVE_KEY_LENGTH,
  });
}

function xorBytes(bytes: Uint8Array, key: number): Uint8Array {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ key;
  }
  return out;
}

/** 解密 wxapkg。返回明文字节；参数不合法时抛出 WxapkgCryptoError。 */
export async function decryptWxapkg(
  data: Uint8Array,
  wxid: string,
): Promise<Uint8Array> {
  assertWxid(wxid);

  const minLength = CIPHER_PREFIX + PLAINTEXT_HEADER_BYTES;
  if (data.length <= minLength) {
    throw new WxapkgCryptoError('文件太短，不像加密后的 wxapkg');
  }

  const key = deriveAesKey(wxid);
  const aes = cbc(key, IV_BYTES, { disablePadding: true });

  let aesBlock: Uint8Array;
  try {
    aesBlock = aes.decrypt(data.subarray(CIPHER_PREFIX, CIPHER_PREFIX + PLAINTEXT_HEADER_BYTES));
  } catch {
    throw new WxapkgCryptoError('AES 解密失败，请检查 AppID 是否正确');
  }

  const tail = xorBytes(
    data.subarray(CIPHER_PREFIX + PLAINTEXT_HEADER_BYTES),
    getXorKey(wxid),
  );

  const plain = new Uint8Array(PLAINTEXT_KEEP_BYTES + tail.length);
  plain.set(aesBlock.subarray(0, PLAINTEXT_KEEP_BYTES), 0);
  plain.set(tail, PLAINTEXT_KEEP_BYTES);
  return plain;
}

/**
 * 按同一算法加密一个明文 wxapkg —— 仅供本地测试与教学演示使用。
 * 结果的前 6 字节是随机噪声，其余与真实微信加密文件结构一致。
 */
export async function encryptWxapkg(
  data: Uint8Array,
  wxid: string,
): Promise<Uint8Array> {
  assertWxid(wxid);

  if (data.length < PLAINTEXT_HEADER_BYTES + 1) {
    throw new WxapkgCryptoError('明文太短，无法按该算法加密（至少需要 1025 字节）');
  }

  const key = deriveAesKey(wxid);
  const aes = cbc(key, IV_BYTES, { disablePadding: true });

  // 加密块 = 前 1023 字节 + 1 个随机填充字节（解密时被丢弃）
  const plainBlock = new Uint8Array(PLAINTEXT_HEADER_BYTES);
  plainBlock.set(data.subarray(0, PLAINTEXT_KEEP_BYTES), 0);
  plainBlock[PLAINTEXT_KEEP_BYTES] = randomByte();

  const cipherBlock = aes.encrypt(plainBlock);
  const prefix = randomBytes(CIPHER_PREFIX);
  const tail = xorBytes(data.subarray(PLAINTEXT_HEADER_BYTES), getXorKey(wxid));

  const out = new Uint8Array(CIPHER_PREFIX + cipherBlock.length + tail.length);
  out.set(prefix, 0);
  out.set(cipherBlock, CIPHER_PREFIX);
  out.set(tail, CIPHER_PREFIX + cipherBlock.length);
  return out;
}

/** 加解密共用的参数，章节正文里会引用 */
export const CRYPTO_CONSTANTS = {
  salt: 'saltiest',
  iv: 'the iv: 16 bytes',
  iterations: DERIVE_ITERATIONS,
  keyLength: DERIVE_KEY_LENGTH,
  cipherPrefix: CIPHER_PREFIX,
  aesBlockBytes: PLAINTEXT_HEADER_BYTES,
  keptPrefixBytes: PLAINTEXT_KEEP_BYTES,
};

function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < length; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  return buf;
}

function randomByte(): number {
  return randomBytes(1)[0];
}
