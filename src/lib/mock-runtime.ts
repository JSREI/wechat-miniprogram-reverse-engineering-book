/**
 * 在浏览器里模拟一个极简的微信小程序运行时，用于对照教材中的源码与请求。
 *
 * 这是教学演示：真实的小程序运行时（WAService/WAWebview）远比这个复杂，
 * 但 RequestSignerDemo 需要的部分——`wx.request` 的参数、header 的生成时机——
 * 与真实环境的行为一致。
 */

import { DEMO_FILES } from '../data/demo-package';

const API_BASE = 'https://api.example-coffee.com/miniapp';

interface MockRequest {
  url: string;
  method: string;
  header: Record<string, string>;
  data?: unknown;
  timestamp: number;
}

/**
 * 把 demo 里的 utils/crypto.js 当作纯数据读出来，用演示性的算法复刻
 * （而不是 eval 源码——教学站点不应该执行用户/内置的任意 JS）。
 */
export function hashLike(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return ('00000000' + h.toString(16)).slice(-8).toUpperCase();
}

export const DEMO_SECRET = 'coffee-demo-secret-2024';
export const DEMO_XOR_KEY = [0x63, 0x6f, 0x66, 0x66, 0x65, 0x65];

export function xorMix(str: string, key: number[]): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    out += String.fromCharCode(str.charCodeAt(i) ^ key[i % key.length]);
  }
  return out;
}

export function sortedQuery(obj: Record<string, unknown>): string {
  return Object.keys(obj)
    .sort()
    .filter((k) => obj[k] !== undefined && obj[k] !== null)
    .map((k) => `${k}=${typeof obj[k] === 'object' ? JSON.stringify(obj[k]) : obj[k]}`)
    .join('&');
}

export function demoSign(payload: Record<string, unknown>): string {
  const raw = sortedQuery(payload) + '&key=' + DEMO_SECRET;
  return hashLike(xorMix(raw, DEMO_XOR_KEY));
}

/** 模拟用户点击「加载菜单」时，小程序内部发出的请求 */
export function buildMenuRequest(now = Date.now()): MockRequest {
  const body = { shopId: 10086, ts: now, nonce: 'k3j9d2x1' };
  const ts = now;
  return {
    url: API_BASE + '/v1/shop/menu',
    method: 'POST',
    timestamp: ts,
    data: body,
    header: {
      'content-type': 'application/json',
      'x-sign': demoSign(body),
      'x-ts': String(ts),
      'x-nonce': body.nonce,
    },
  };
}

/** 模拟首页轮播图请求 */
export function buildBannerRequest(now = Date.now()): MockRequest {
  const params = { page: 1, size: 3, ts: now };
  const qs = Object.keys(params)
    .map((k) => `${k}=${params[k as keyof typeof params]}`)
    .join('&');
  const signRaw = `page=1&size=3&ts=${now}&key=${DEMO_SECRET}`;
  return {
    url: API_BASE + '/v1/home/banner?' + qs,
    method: 'GET',
    timestamp: now,
    header: {
      'x-sign': hashLike(xorMix(signRaw, DEMO_XOR_KEY)),
      'x-ts': String(now),
    },
  };
}

/** 从 demo 文件里取出 utils/crypto.js 的源码，供高亮展示 */
export const DEMO_CRYPTO_SOURCE =
  DEMO_FILES.find((f) => f.name === 'utils/crypto.js')?.content ?? '';

export const DEMO_APP_SERVICE_SAMPLE =
  DEMO_FILES.find((f) => f.name === 'app-service.js')?.content ?? '';
