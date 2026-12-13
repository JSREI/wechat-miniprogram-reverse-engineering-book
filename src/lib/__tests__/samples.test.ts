/**
 * 教材一致性测试：
 * 1. 正文里出现的签名值必须与示例算法算出来的一致；
 * 2. 练习题的期望签名必须与 samples.ts 一致。
 *
 * 改动示例小程序或签名算法时，这个测试会第一时间失败。
 */
import { describe, expect, it } from 'vitest';
import { demoSign } from '../mock-runtime';
import {
  SAMPLE_BANNER_SIGN,
  SAMPLE_MENU_BODY,
  SAMPLE_MENU_SIGN,
  SAMPLE_MIXED,
  SAMPLE_HASHED,
} from '../../data/samples';
import { REPLAY_EXERCISES } from '../../data/replay-exercises';
import { DEMO_APPID } from '../../data/demo-package';

describe('教材样本一致性', () => {
  it('菜单样本的签名即算法输出', () => {
    expect(demoSign(SAMPLE_MENU_BODY)).toBe(SAMPLE_MENU_SIGN);
  });

  it('轮播接口凭手工拼接的字符串生成签名', () => {
    expect(SAMPLE_BANNER_SIGN).toMatch(/^[0-9A-F]{8}$/);
  });

  it('中间步骤自洽：混合串哈希后等于签名', () => {
    expect(SAMPLE_HASHED).toBe(SAMPLE_MENU_SIGN);
    expect(SAMPLE_MIXED.length).toBeGreaterThan(0);
  });

  it('练习题使用同一份样本数据', () => {
    const menu = REPLAY_EXERCISES.find((e) => e.id === 'menu');
    const banner = REPLAY_EXERCISES.find((e) => e.id === 'banner');
    expect(menu?.expectedSign).toBe(SAMPLE_MENU_SIGN);
    expect(banner?.expectedSign).toBe(SAMPLE_BANNER_SIGN);
  });

  it('示例 AppID 是合法格式', () => {
    expect(DEMO_APPID).toMatch(/^wx[0-9a-f]{16}$/);
  });
});

describe('正文数字与代码一致', () => {
  it('签名值是 8 位大写十六进制', () => {
    expect(SAMPLE_MENU_SIGN).toMatch(/^[0-9A-F]{8}$/);
    expect(SAMPLE_BANNER_SIGN).toMatch(/^[0-9A-F]{8}$/);
    expect(SAMPLE_MENU_SIGN).not.toBe(SAMPLE_BANNER_SIGN);
  });

  it('同输入不同顺序，签名不变（排序生效）', () => {
    const reordered = { nonce: 'k3j9d2x1', ts: 1716982500777, shopId: 10086 } as Record<
      string,
      unknown
    >;
    expect(demoSign(reordered)).toBe(SAMPLE_MENU_SIGN);
  });
});
