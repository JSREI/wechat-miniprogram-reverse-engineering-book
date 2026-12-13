/**
 * 教材里所有「抓包样本」的唯一数据源。
 *
 * 值为本仓库示例签名算法（与示例小程序 utils/crypto.js 等价）对样本输入的
 * 真实计算结果，由 src/lib/__tests__/samples.test.ts 校验。正文中的数字也
 * 必须与这里一致，改算法时请同步更新。
 */
import { demoSign, hashLike, xorMix, DEMO_SECRET, DEMO_XOR_KEY } from '../lib/mock-runtime';

export interface SampleRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
  sign: string;
}

function buildSample(
  method: string,
  path: string,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
): SampleRequest {
  const sign = demoSign(body);
  return {
    method,
    path,
    body,
    sign,
    headers: {
      'content-type': 'application/json',
      'x-sign': sign,
      'x-ts': String(body.ts),
      ...extraHeaders,
    },
  };
}

export const SAMPLE_MENU = buildSample(
  'POST',
  '/miniapp/v1/shop/menu',
  { shopId: 10086, ts: 1716982500777, nonce: 'k3j9d2x1' },
  { 'x-nonce': 'k3j9d2x1' },
);

export const SAMPLE_MENU_SIGN = SAMPLE_MENU.sign;

export const SAMPLE_MENU_BODY = SAMPLE_MENU.body as {
  shopId: number;
  ts: number;
  nonce: string;
};

/** 首页轮播：签名用「手工拼接」的查询串，而不是 sortedQuery */
export const SAMPLE_BANNER_TS = 1716982400123;
export const SAMPLE_BANNER_SIGN = hashLike(
  xorMix(`page=1&size=3&ts=${SAMPLE_BANNER_TS}&key=${DEMO_SECRET}`, DEMO_XOR_KEY),
);

/** 菜单请求的规范化串，正文与演示共用 */
export function menuRawString(): string {
  return `nonce=k3j9d2x1&shopId=10086&ts=1716982500777&key=${DEMO_SECRET}`;
}

export const SAMPLE_MIXED = xorMix(menuRawString(), DEMO_XOR_KEY);
export const SAMPLE_HASHED = hashLike(SAMPLE_MIXED);
