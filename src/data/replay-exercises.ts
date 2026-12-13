/**
 * 互动练习：请求重放与签名定位。
 *
 * 这些题目都取材于本仓库内置的「晨光咖啡」示例小程序：
 * 读者先阅读解包出来的 utils/crypto.js，再判断一个请求的签名（x-sign）是怎么算出来的。
 *
 * 练习里的签名值直接引用 src/data/samples.ts —— 那是教材所有抓包样本的唯一数据源，
 * 由 unit test 保证与示例算法一致。
 */

import { SAMPLE_BANNER_SIGN, SAMPLE_MENU_SIGN } from './samples';

export interface RequestCapture {
  method: string;
  path: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface ReplayExercise {
  id: string;
  title: string;
  /** 题目背景说明（markdown 风格纯文本） */
  brief: string;
  capture: RequestCapture;
  /** 服务端记录的期望签名 */
  expectedSign: string;
  /** 生成签名的参数（与示例代码一致） */
  payloadForSign: Record<string, unknown>;
  /** 正确答案 */
  secret: string;
  xorKey: number[];
  hint: string;
}

export const REPLAY_EXERCISES: ReplayExercise[] = [
  {
    id: 'banner',
    title: '首页轮播图接口',
    brief:
      'GET /v1/home/banner 的查询参数是 page=1&size=3&ts=时间戳。代码里先 join("&") 拼成字符串，再与 secret 拼接后做 XOR + FNV 哈希，最后转大写。',
    capture: {
      method: 'GET',
      path: '/v1/home/banner?page=1&size=3&ts=1716982400123',
      headers: {
        'x-sign': SAMPLE_BANNER_SIGN,
        'x-ts': '1716982400123',
      },
    },
    expectedSign: SAMPLE_BANNER_SIGN,
    payloadForSign: { page: 1, size: 3, ts: 1716982400123 },
    secret: 'coffee-demo-secret-2024',
    xorKey: [0x63, 0x6f, 0x66, 0x66, 0x65, 0x65],
    hint: '注意 join 的顺序是「手工拼接」，不是 sortedQuery —— 签名函数里的 sortedQuery 只在 POST body 时用。',
  },
  {
    id: 'menu',
    title: '菜单列表接口',
    brief:
      'POST /v1/shop/menu 的 body 含 shopId、ts、nonce。sign 内部使用 sortedQuery 先按 key 排序，再拼接 seed。',
    capture: {
      method: 'POST',
      path: '/v1/shop/menu',
      headers: {
        'content-type': 'application/json',
        'x-sign': SAMPLE_MENU_SIGN,
        'x-ts': '1716982500777',
        'x-nonce': 'k3j9d2x1',
      },
      body: { shopId: 10086, ts: 1716982500777, nonce: 'k3j9d2x1' },
    },
    expectedSign: SAMPLE_MENU_SIGN,
    payloadForSign: { shopId: 10086, ts: 1716982500777, nonce: 'k3j9d2x1' },
    secret: 'coffee-demo-secret-2024',
    xorKey: [0x63, 0x6f, 0x66, 0x66, 0x65, 0x65],
    hint: 'key 按字典序排列：nonce < shopId < ts。',
  },
];

/** 核对读者填写的 secret 是否为正确密钥 */
export function checkExerciseAnswer(
  exercise: ReplayExercise,
  answer: { secret: string; xorKey?: number[] },
): { ok: boolean; message: string } {
  const secretOk = answer.secret.trim() === exercise.secret;
  if (!secretOk) {
    return { ok: false, message: '密钥不正确，再读一遍 crypto.js 里 __SECRET 的定义。' };
  }
  return { ok: true, message: '密钥正确！可以继续计算签名或直接用工具重放。' };
}
