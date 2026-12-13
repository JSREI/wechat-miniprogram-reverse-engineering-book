/**
 * 一个「手工拼出来」的最小 WebAssembly 模块 —— 教学用。
 *
 * 很多入门资料讲到 WASM 就停在「打不开、看不懂、只能黑盒」。其实一个
 * 最小可用的 .wasm 只是几段二进制拼起来的：魔数 + 版本 + 若干段（section）。
 * 本模块把这件事写成了代码：用 TypeScript 组装出真实的 wasm 字节，浏览器
 * 和 Node 都能直接 `WebAssembly.instantiate` 运行。
 *
 * 导出的函数 `sign_u32(ptr, len)` 读取内存 `[ptr, ptr+len)` 范围内的字节，
 * 按 FNV-1a 计算一个 32 位整数。对应的 JS 参考实现是 `fnv1aU32`——两者必须
 * 逐位一致，这正是「黑盒调用 WASM」时用来验证的基准。
 *
 * 二进制布局（与真实 wasm 完全一致）：
 *   00 61 73 6d                        魔数 "\0asm"
 *   01 00 00 00                        版本 1
 *   01 <type>     函数类型： (i32,i32)->i32
 *   03 <function> 函数索引： 声明有 1 个函数
 *   05 <memory>   内存： 1 页（64KiB）
 *   07 <export>   导出： sign_u32（函数）、mem（内存）
 *   0a <code>     代码： FNV-1a 循环体
 */

const MAGIC = [0x00, 0x61, 0x73, 0x6d];
const VERSION = [0x01, 0x00, 0x00, 0x00];

const I32 = 0x7f; // value type i32
const EMPTY_BLOCK = 0x40; // blocktype 空

// ---- 指令 opcode（只用到这十几个） ----
const OP = {
  block: 0x02,
  loop: 0x03,
  end: 0x0b,
  br: 0x0c,
  brIf: 0x0d,
  localGet: 0x20,
  localSet: 0x21,
  i32Load8U: 0x2d,
  i32Const: 0x41,
  i32Add: 0x6a,
  i32Mul: 0x6c,
  i32Xor: 0x73,
  i32GeU: 0x4f,
} as const;

/** 无符号 LEB128 编码（section 长度、向量长度都用它） */
function uleb(value: number): number[] {
  const out: number[] = [];
  do {
    let byte = value & 0x7f;
    value >>>= 7;
    if (value !== 0) byte |= 0x80;
    out.push(byte);
  } while (value !== 0);
  return out;
}

/** 有符号 LEB128 编码（i32.const 立即数用它） */
function sleb(value: number): number[] {
  const out: number[] = [];
  let more = true;
  while (more) {
    let byte = value & 0x7f;
    // 算术右移，保留符号位
    value >>= 7;
    const signBit = (byte & 0x40) !== 0;
    if ((value === 0 && !signBit) || (value === -1 && signBit)) {
      more = false;
    } else {
      byte |= 0x80;
    }
    out.push(byte);
  }
  return out;
}

function vec(items: number[][]): number[] {
  return [...uleb(items.length), ...items.flat()];
}

/** 一个 section：id + 长度 + 内容 */
function section(id: number, payload: number[]): number[] {
  return [id, ...uleb(payload.length), ...payload];
}

/** 收集本地变量：两组共 2 个 i32（h、i） */
function localDecl(count: number, type: number): number[] {
  return [count, type];
}

/**
 * 函数体：
 *   (func (param $ptr i32) (param $len i32) (result i32)
 *     (local $h i32) (local $i i32)
 *     (local.set $h (i32.const 0x811c9dc5))
 *     (local.set $i (i32.const 0))
 *     (block
 *       (loop
 *         (br_if 1 (i32.ge_u (local.get $i) (local.get $len)))
 *         (local.set $h
 *           (i32.mul
 *             (i32.xor (local.get $h) (i32.load8_u (i32.add (local.get $ptr) (local.get $i)))))
 *             (i32.const 0x01000193))
 *         (local.set $i (i32.add (local.get $i) (i32.const 1)))
 *         (br 0)
 *       )
 *     )
 *     (local.get $h)
 *   )
 */
function signFunctionBody(): number[] {
  const code: number[] = [];

  // h = 0x811c9dc5
  code.push(OP.i32Const, ...sleb(0x811c9dc5));
  code.push(OP.localSet, 2);
  // i = 0
  code.push(OP.i32Const, 0);
  code.push(OP.localSet, 3);

  // block
  code.push(OP.block, EMPTY_BLOCK);
  // loop
  code.push(OP.loop, EMPTY_BLOCK);
  //   if (i >= len) break
  code.push(OP.localGet, 3);
  code.push(OP.localGet, 1);
  code.push(OP.i32GeU);
  code.push(OP.brIf, 1);
  //   h = (h ^ load8_u(ptr + i)) * prime
  code.push(OP.localGet, 0);
  code.push(OP.localGet, 3);
  code.push(OP.i32Add);
  code.push(OP.i32Load8U, 0x00, 0x00); // align=1, offset=0
  code.push(OP.localGet, 2);
  code.push(OP.i32Xor);
  code.push(OP.i32Const, ...sleb(0x01000193));
  code.push(OP.i32Mul);
  code.push(OP.localSet, 2);
  //   i = i + 1
  code.push(OP.localGet, 3);
  code.push(OP.i32Const, 1);
  code.push(OP.i32Add);
  code.push(OP.localSet, 3);
  // br 0 (continue)
  code.push(OP.br, 0);
  code.push(OP.end); // loop
  code.push(OP.end); // block
  // return h
  code.push(OP.localGet, 2);
  code.push(OP.end); // function

  return code;
}

/**
 * 组装出完整的 wasm 字节流。
 *
 * 返回类型显式写成 `Uint8Array<ArrayBuffer>`：TS 5.7+ 把 TypedArray 按底层
 * 缓冲区类型做了泛型，`WebAssembly.instantiate` 的 `BufferSource` 重载只接受
 * `ArrayBuffer` 版本——若标成 `Uint8Array`（即 `ArrayBufferLike`），编译器会
 * 落到 `Module` 重载上并报「Instance 上没有 instance」的误导性错误。
 */
export function buildSignWasm(): Uint8Array<ArrayBuffer> {
  // type section：一个函数类型 (i32, i32) -> i32
  const typeSection = section(1, vec([[0x60, 0x02, I32, I32, 0x01, I32]]));
  // function section：函数 0 使用类型 0
  const functionSection = section(3, vec([[0x00]]));
  // memory section：1 页，无上限
  const memorySection = section(5, vec([[0x00, ...uleb(1)]]));

  // export section：sign_u32 -> func 0，mem -> memory 0
  const exportSign = [
    ...uleb('sign_u32'.length),
    ...[...'sign_u32'].map((c) => c.charCodeAt(0)),
    0x00, // kind: func
    0x00, // index
  ];
  const exportMem = [
    ...uleb('mem'.length),
    ...[...'mem'].map((c) => c.charCodeAt(0)),
    0x02, // kind: memory
    0x00, // index
  ];
  const exportSection = section(7, vec([exportSign, exportMem]));

  // code section：一个函数体
  const locals = vec([localDecl(2, I32)]); // 2 个局部 i32
  const body = [...locals, ...signFunctionBody()];
  const codeEntry = [...uleb(body.length), ...body];
  const codeSection = section(10, vec([codeEntry]));

  return Uint8Array.from([
    ...MAGIC,
    ...VERSION,
    ...typeSection,
    ...functionSection,
    ...memorySection,
    ...exportSection,
    ...codeSection,
  ]);
}

const SECTION_NAMES: Record<number, string> = {
  0: 'custom',
  1: 'type',
  2: 'import',
  3: 'function',
  4: 'table',
  5: 'memory',
  6: 'global',
  7: 'export',
  8: 'start',
  9: 'element',
  10: 'code',
  11: 'data',
  12: 'data_count',
};

export interface WasmSection {
  id: number;
  name: string;
  /** 该段在文件中的起始偏移（含 id 字节） */
  offset: number;
  /** 该段内容（不含 id 和长度字段）的字节数 */
  size: number;
}

/**
 * 扫描 wasm 的段结构。只读取「id + LEB 长度」，不做语义解析，
 * 足以在演示里画出「这个二进制由哪几段组成」。
 */
export function listWasmSections(bytes: Uint8Array): WasmSection[] {
  const result: WasmSection[] = [];
  let cursor = 8; // 跳过魔数 + 版本

  const readUleb = (): number => {
    let result = 0;
    let shift = 0;
    while (true) {
      const byte = bytes[cursor++];
      result |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) break;
      shift += 7;
    }
    return result;
  };

  while (cursor < bytes.length) {
    const start = cursor;
    const id = bytes[cursor++];
    const size = readUleb();
    result.push({
      id,
      name: SECTION_NAMES[id] ?? `unknown(${id})`,
      offset: start,
      size,
    });
    cursor += size;
  }
  return result;
}

/**
 * JavaScript 侧的参考实现：与 wasm 里的 FNV-1a 循环逐位一致。
 *
 * 注意：wasm 读取的是 UTF-8 **字节**，所以这里也必须先 `TextEncoder` 编码，
 * 不能直接用 `charCodeAt`——后者按 UTF-16 码元处理，遇到中文就会对不上。
 * （这个差异本身就是一个很好的教学点：字节视角 vs 字符视角。）
 */
export function fnv1aU32(input: string): number {
  const bytes = new TextEncoder().encode(input);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 把字符串的 UTF-8 字节写进实例内存的指定偏移，返回写入长度 */
export function writeUtf8(
  memory: WebAssembly.Memory,
  ptr: number,
  input: string,
): number {
  const bytes = new TextEncoder().encode(input);
  new Uint8Array(memory.buffer, ptr, bytes.length).set(bytes);
  return bytes.length;
}

/**
 * 真正调用 wasm 导出的 `sign_u32`：把字符串写进内存，再把 (ptr, len) 交给
 * 导出函数。返回 32 位无符号整数。
 */
export function callWasmSign(
  instance: WebAssembly.Instance,
  input: string,
): number {
  const exports = instance.exports as {
    sign_u32: (ptr: number, len: number) => number;
    mem: WebAssembly.Memory;
  };
  const ptr = 64; // 留出低地址，避免覆盖 0 区（演示无妨）
  const len = writeUtf8(exports.mem, ptr, input);
  return exports.sign_u32(ptr, len) >>> 0;
}
