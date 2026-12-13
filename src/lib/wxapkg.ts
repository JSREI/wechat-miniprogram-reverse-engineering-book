/**
 * wxapkg 文件格式解析器 —— 纯 TypeScript 实现，浏览器与 Node 通用。
 *
 * wxapkg 是微信小程序的打包格式。一个包由三段组成：
 *
 *   ┌──────────────┬──────────────┬──────────────────────┬──────────────┐
 *   │ 头部 14 字节 │ 索引段        │ 索引段结束标记 0xED  │ 数据段        │
 *   │ 0xBE + 字段  │ fileCount +  │                      │ 文件内容       │
 *   │              │ 文件表        │                      │              │
 *   └──────────────┴──────────────┴──────────────────────┴──────────────┘
 *
 * 每条文件表记录是：
 *   nameLen(u32) + name(nameLen 字节) + offset(u32) + size(u32)
 *
 * 其中 offset 是「相对整个文件」的绝对偏移——这一点在解包时最容易被忽略。
 *
 * 实现同时兼容两种常见变体：
 *   - 标准版（头部 14 字节）：0xBE, info1(u32), indexLen(u32), bodyLen(u32), 0xED
 *   - 旧版（头部 18 字节）：0xBE, info1(u32), info2(u32), indexLen(u32), bodyLen(u32), 0xED
 */

export interface WxapkgHeader {
  /** 头部魔数，正常应为 0xBE */
  firstMark: number;
  /** 索引段结束处的标记，正常应为 0xED */
  lastMark: number;
  /** 头部声明的索引段长度（含 fileCount 字段，不含头部本身） */
  indexLength: number;
  /** 头部声明的数据段长度 */
  bodyLength: number;
  /** 实际解析出的文件数量 */
  fileCount: number;
  /** 头部占用的字节数 */
  headerSize: number;
  /** 兼容的格式变体 */
  variant: 'standard' | 'legacy';
}

export interface WxapkgEntry {
  /** 包内相对路径，例如 `pages/index/index.js` */
  name: string;
  /** 数据段内的绝对起始偏移 */
  offset: number;
  /** 文件长度 */
  size: number;
}

export interface WxapkgParseResult {
  header: WxapkgHeader;
  entries: WxapkgEntry[];
  /** 文件内容读取器：按索引取出某个文件的原始字节 */
  readFile: (entry: WxapkgEntry) => Uint8Array;
}

export class WxapkgFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WxapkgFormatError';
  }
}

const MAX_FILE_COUNT = 200_000;
const MAX_NAME_LENGTH = 4096;

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] << 24) |
    (bytes[offset + 1] << 16) |
    (bytes[offset + 2] << 8) |
    bytes[offset + 3]
  ) >>> 0;
}

function readUint8(bytes: Uint8Array, offset: number): number {
  return bytes[offset];
}

/** 判断字节流是否像未加密的 wxapkg（魔数与标记同时命中） */
export function looksLikeWxapkg(bytes: Uint8Array): boolean {
  if (bytes.length < 14) return false;
  if (readUint8(bytes, 0) !== 0xbe) return false;
  // 标准版标记在偏移 13，旧版在偏移 17
  return readUint8(bytes, 13) === 0xed || readUint8(bytes, 17) === 0xed;
}

interface CandidateLayout {
  variant: 'standard' | 'legacy';
  headerSize: number;
  indexLength: number;
  bodyLength: number;
  lastMark: number;
}

/**
 * wxapkg 存在两种头部布局，两者都需尝试，选出结构自洽的一种。
 *
 * 标准版（微信 8.x 起的常见格式，头部 14 字节）：
 *   [0]      0xBE
 *   [1..4]   info1（标记位，通常为 1）
 *   [5..8]   indexLength —— 索引区长度（含 fileCount 字段）
 *   [9..12]  bodyLength  —— 数据段长度
 *   [13]     0xED
 *   [14..]   fileCount(u32) + 索引记录
 *
 * 旧版（早期格式，头部 18 字节）：
 *   [0] 0xBE, [1..4] info1=1, [5..8] info2=1,
 *   [9..12] indexLength, [13..16] bodyLength, [17] 0xED, [18..] fileCount + 记录
 */
function candidateLayouts(bytes: Uint8Array): CandidateLayout[] {
  const layouts: CandidateLayout[] = [];

  if (readUint8(bytes, 17) === 0xed) {
    layouts.push({
      variant: 'legacy',
      headerSize: 18,
      indexLength: readUint32(bytes, 9),
      bodyLength: readUint32(bytes, 13),
      lastMark: readUint8(bytes, 17),
    });
  }

  if (readUint8(bytes, 13) === 0xed) {
    layouts.push({
      variant: 'standard',
      headerSize: 14,
      indexLength: readUint32(bytes, 5),
      bodyLength: readUint32(bytes, 9),
      lastMark: readUint8(bytes, 13),
    });
  }

  return layouts;
}

/**
 * 解析 wxapkg 字节流。
 *
 * @throws WxapkgFormatError 当字节流不是合法的 wxapkg 时
 */
export function parseWxapkg(bytes: Uint8Array): WxapkgParseResult {
  if (bytes.length < 18) {
    throw new WxapkgFormatError('文件过短，不足以包含 wxapkg 头部');
  }
  if (readUint8(bytes, 0) !== 0xbe) {
    throw new WxapkgFormatError('魔数不是 0xBE，可能不是 wxapkg 文件');
  }

  const layouts = candidateLayouts(bytes);
  if (layouts.length === 0) {
    throw new WxapkgFormatError(
      '未在偏移 13 或 17 找到 0xED 标记，文件可能已加密或已损坏',
    );
  }

  let lastError: WxapkgFormatError | null = null;

  for (const layout of layouts) {
    try {
      const result = tryParseWithLayout(bytes, layout);
      return result;
    } catch (err) {
      if (err instanceof WxapkgFormatError) {
        lastError = err;
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new WxapkgFormatError('无法解析 wxapkg 文件');
}

function tryParseWithLayout(
  bytes: Uint8Array,
  layout: CandidateLayout,
): WxapkgParseResult {
  let cursor = layout.headerSize;

  const fileCount = readUint32(bytes, cursor);
  cursor += 4;

  if (fileCount > MAX_FILE_COUNT) {
    throw new WxapkgFormatError(`文件数量 ${fileCount} 超过上限 ${MAX_FILE_COUNT}`);
  }

  // 索引区从 fileCount 字段开始，长度由头部声明（含 fileCount 字段本身）
  const indexEnd = layout.headerSize + layout.indexLength;

  const entries: WxapkgEntry[] = [];
  const seenNames = new Set<string>();

  // 一个合法的 wxapkg 至少应包含一个文件；
  // 且索引区长度必须大于 4（fileCount 字段本身）
  if (fileCount === 0 || layout.indexLength < 4) {
    throw new WxapkgFormatError('文件数量为 0 或索引区长度不合法');
  }

  for (let i = 0; i < fileCount; i++) {
    if (cursor + 4 > indexEnd + 8) {
      throw new WxapkgFormatError('索引区截断：读取文件名长度时越界');
    }
    const nameLength = readUint32(bytes, cursor);
    cursor += 4;

    if (nameLength === 0 || nameLength > MAX_NAME_LENGTH) {
      throw new WxapkgFormatError(`文件名长度 ${nameLength} 不合法`);
    }
    if (cursor + nameLength + 8 > bytes.length) {
      throw new WxapkgFormatError('索引区截断：读取文件名时越界');
    }

    const name = decodeUtf8(bytes, cursor, nameLength);
    cursor += nameLength;

    const offset = readUint32(bytes, cursor);
    cursor += 4;
    const size = readUint32(bytes, cursor);
    cursor += 4;

    if (offset < layout.headerSize || offset + size > bytes.length) {
      throw new WxapkgFormatError(
        `文件 ${name} 的数据区间 [${offset}, ${offset + size}) 越界`,
      );
    }
    if (seenNames.has(name)) {
      throw new WxapkgFormatError(`文件名重复：${name}`);
    }
    seenNames.add(name);

    entries.push({ name, offset, size });
  }

  // 结构自洽性校验：索引区应恰好在 cursor 附近结束
  if (Math.abs(cursor - indexEnd) > 8) {
    throw new WxapkgFormatError(
      `索引区长度与头部声明不符（实际 ${cursor - layout.headerSize}，声明 ${layout.indexLength}）`,
    );
  }

  const header: WxapkgHeader = {
    firstMark: 0xbe,
    lastMark: layout.lastMark,
    indexLength: layout.indexLength,
    bodyLength: layout.bodyLength,
    fileCount,
    headerSize: layout.headerSize,
    variant: layout.variant,
  };

  return {
    header,
    entries,
    readFile: (entry) => bytes.slice(entry.offset, entry.offset + entry.size),
  };
}

const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

function decodeUtf8(bytes: Uint8Array, offset: number, length: number): string {
  return utf8Decoder.decode(bytes.subarray(offset, offset + length));
}

/** 把包内路径整理成安全的相对路径，防止目录穿越 */
export function sanitizeEntryName(name: string): string {
  return name
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment !== '' && segment !== '.' && segment !== '..')
    .join('/');
}
