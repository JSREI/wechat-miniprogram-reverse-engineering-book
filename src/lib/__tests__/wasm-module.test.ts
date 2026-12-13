import { describe, expect, it } from 'vitest';
import {
  buildSignWasm,
  callWasmSign,
  fnv1aU32,
  listWasmSections,
  writeUtf8,
} from '../wasm-module';

describe('hand-built wasm module', () => {
  it('assembles a well-formed wasm binary', () => {
    const bytes = buildSignWasm();
    // 魔数 "\0asm" + 版本 1
    expect(Array.from(bytes.subarray(0, 8))).toEqual([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ]);
  });

  it('lists the expected sections', () => {
    const sections = listWasmSections(buildSignWasm());
    expect(sections.map((s) => s.name)).toEqual([
      'type',
      'function',
      'memory',
      'export',
      'code',
    ]);
    // 段偏移必须落在文件范围内
    for (const s of sections) {
      expect(s.offset + 1 + s.size).toBeLessThanOrEqual(buildSignWasm().length);
    }
  });

  it('instantiates and exports sign_u32 + mem', async () => {
    const { instance } = await WebAssembly.instantiate(buildSignWasm());
    const exports = instance.exports as Record<string, unknown>;
    expect(typeof exports.sign_u32).toBe('function');
    expect(exports.mem).toBeInstanceOf(WebAssembly.Memory);
  });

  it('wasm output matches the JS reference for many inputs', async () => {
    const { instance } = await WebAssembly.instantiate(buildSignWasm());
    const inputs = [
      '',
      'a',
      '1716982500777:10086',
      'nonce=k3j9d2x1&shopId=10086&ts=1716982500777&key=coffee-demo-secret-2024',
      '中文输入也应该逐字节一致',
      'x'.repeat(1000),
    ];
    for (const input of inputs) {
      expect(callWasmSign(instance, input)).toBe(fnv1aU32(input));
    }
  });

  it('writeUtf8 lays bytes into memory at the given offset', async () => {
    const { instance } = await WebAssembly.instantiate(buildSignWasm());
    const mem = (instance.exports as { mem: WebAssembly.Memory }).mem;
    const len = writeUtf8(mem, 100, 'abc');
    expect(len).toBe(3);
    expect(Array.from(new Uint8Array(mem.buffer, 100, 3))).toEqual([0x61, 0x62, 0x63]);
  });

  it('produces a deterministic known value', async () => {
    const { instance } = await WebAssembly.instantiate(buildSignWasm());
    // FNV-1a 的已知向量：空串 -> 0x811c9dc5
    expect(callWasmSign(instance, '')).toBe(0x811c9dc5);
    // "a"（UTF-8 单字节 0x61）-> 0xe40c292c
    expect(callWasmSign(instance, 'a')).toBe(0xe40c292c);
  });
});
