/**
 * 构造一个合法的 wxapkg 字节流（用于教学演示与单元测试）。
 *
 * 布局：
 *   [0xBE][indexLength: u32][bodyLength: u32][0xED][fileCount: u32]
 *   [nameLen: u32][name: bytes][offset: u32][size: u32] × fileCount
 *   [file payload × fileCount]
 *
 * 其中 indexLength 是「fileCount 字段 + 全部索引记录」的总长度。
 */

export interface PackInputFile {
  name: string;
  content: Uint8Array;
}

const HEADER_SIZE = 14;
const INDEX_HEADER_SIZE = 4; // fileCount

function u32(value: number): number[] {
  if (value < 0 || value > 0xffffffff) {
    throw new RangeError(`值 ${value} 超出 uint32 范围`);
  }
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

export function buildWxapkg(files: PackInputFile[]): Uint8Array {
  if (files.length === 0) {
    throw new Error('至少需要一个文件');
  }

  const encoder = new TextEncoder();
  const names = files.map((f) => encoder.encode(f.name));

  // 先计算索引区大小与数据段偏移
  let indexLength = INDEX_HEADER_SIZE;
  for (const name of names) {
    indexLength += 4 + name.length + 8;
  }

  let bodyLength = 0;
  const offsets: number[] = [];
  for (const file of files) {
    offsets.push(HEADER_SIZE + indexLength + bodyLength);
    bodyLength += file.content.length;
  }

  const out = new Uint8Array(HEADER_SIZE + indexLength + bodyLength);
  let cursor = 0;

  const write = (bytes: number[] | Uint8Array) => {
    out.set(bytes as ArrayLike<number>, cursor);
    cursor += bytes.length;
  };

  // 头部（标准格式，14 字节）
  write([0xbe]); // 魔数
  write(u32(1)); // info1，标记位
  write(u32(indexLength));
  write(u32(bodyLength));
  write([0xed]); // 索引区结束标记

  // 索引区
  write(u32(files.length));
  files.forEach((file, i) => {
    write(u32(names[i].length));
    write(names[i]);
    write(u32(offsets[i]));
    write(u32(file.content.length));
  });

  // 数据段
  for (const file of files) {
    write(file.content);
  }

  return out;
}

/** 把十六进制字符串转成字节，便于在示例中书写二进制头 */
export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2 !== 0) throw new Error('十六进制字符串长度必须为偶数');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** 以十六进制形式打印字节流的一部分，用于讲「看头部」 */
export function toHexDump(bytes: Uint8Array, limit = 16): string {
  return Array.from(bytes.subarray(0, limit))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');
}
