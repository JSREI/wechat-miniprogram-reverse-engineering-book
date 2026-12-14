/**
 * 章节内容注册表。
 *
 * 教材正文用 markdown 编写，放在 src/content/chapters/*.md，
 * 由 Vite 的 `?raw` 导入打包进站点。每个章节可以关联若干交互组件（demoIds）。
 */

import type { ComponentType } from 'react';

export interface ChapterMeta {
  slug: string;
  /** 所属部分，例如「第一部分：认识小程序」 */
  part: string;
  title: string;
  subtitle: string;
  /** 预计阅读时间（分钟） */
  minutes: number;
  /** 相对上一章的难度变化，0-3 */
  level: 0 | 1 | 2 | 3;
  /** 章节简介，用于目录卡片 */
  summary: string;
  /** 关联的互动演示组件 id；一章需要多个演示时按顺序排列 */
  demoIds?: string[];
}

export const CHAPTERS: ChapterMeta[] = [
  {
    slug: 'intro',
    part: '第一部分 · 认识小程序',
    title: '为什么要学小程序逆向',
    subtitle: '从「能装进手机的小网页」讲起',
    minutes: 8,
    level: 0,
    summary:
      '小程序是什么、它和普通网页的差异、逆向小程序能解决什么问题，以及本书的学习路线与免责声明。',
    demoIds: ['anatomy'],
  },
  {
    slug: 'wxapkg-format',
    part: '第一部分 · 认识小程序',
    title: 'wxapkg 包格式详解',
    subtitle: '一个二进制文件里装下了整个小程序',
    minutes: 14,
    level: 1,
    summary:
      '从字节层面拆解 wxapkg：头部魔数、索引表、数据段，并用浏览器自带的解析器现场解析一个真实结构的包。',
    demoIds: ['parse'],
  },
  {
    slug: 'locate-and-decrypt',
    part: '第二部分 · 拿到源码',
    title: '在电脑上找到并解密小程序包',
    subtitle: '微信把小程序存在哪里',
    minutes: 12,
    level: 1,
    summary:
      'Windows / macOS 下小程序缓存目录的位置，加密 wxapkg 的 AES + XOR 混合结构，以及如何根据报错判断文件到底坏在哪里。',
    demoIds: ['decrypt', 'diagnose'],
  },
  {
    slug: 'unpack-and-beautify',
    part: '第二部分 · 拿到源码',
    title: '解包与代码美化',
    subtitle: '从一堆拼接文件到可读的目录树',
    minutes: 10,
    level: 1,
    summary:
      '解包后的目录结构应该长什么样、app-service.js 为什么是单行、如何用 Prettier 恢复可读性，并在在线工具里亲手操作。',
    demoIds: ['unpack'],
  },
  {
    slug: 'network-analysis',
    part: '第三部分 · 分析与复现',
    title: '抓包：看清小程序发了什么请求',
    subtitle: 'Charles / mitmproxy 与 SSL Pinning',
    minutes: 16,
    level: 2,
    summary:
      '配置代理抓取小程序流量、处理证书校验、给请求分类，并从一次登录请求里找出关键字段。',
    demoIds: ['capture'],
  },
  {
    slug: 'find-signature',
    part: '第三部分 · 分析与复现',
    title: '定位签名与加密参数',
    subtitle: '在几 MB 的代码里找到那一行',
    minutes: 18,
    level: 2,
    summary:
      '全局搜索、断点调试、hook 请求函数三板斧；跟着一个示例请求，从 x-sign 追到 crypto.js 里的 seed 与 XOR 表。',
    demoIds: ['hunt'],
  },
  {
    slug: 'replay',
    part: '第三部分 · 分析与复现',
    title: '复现请求：从算法到脚本',
    subtitle: '把找出来的算法还原成 TypeScript',
    minutes: 12,
    level: 2,
    summary:
      '用 pure 函数重写签名算法，处理时间戳与 nonce，验证签名与抓包结果一致，再完成两道互动练习。',
    demoIds: ['replay'],
  },
  {
    slug: 'harder-cases',
    part: '第四部分 · 进阶',
    title: '进阶：WASM、VMP 与风控',
    subtitle: '当算法不在 JS 里时',
    minutes: 14,
    level: 2,
    summary:
      'WASM 模块的识别与调用、JSVMP 虚拟机保护的思路、设备指纹与风控参数，以及哪些方向值得继续深入。',
    demoIds: ['wasm'],
  },
  {
    slug: 'ethics-and-law',
    part: '第四部分 · 进阶',
    title: '边界：合法、合规与负责任的研究',
    subtitle: '技术之外同样重要的一课',
    minutes: 8,
    level: 0,
    summary:
      '授权范围、个人信息保护、避让真实用户数据、报告安全问题，以及本书示例数据的来源说明。',
  },
  {
    slug: 'troubleshooting',
    part: '第五部分 · 附录',
    title: '排错速查：常见问题与实战清单',
    subtitle: '出错时，先查这一页',
    minutes: 10,
    level: 0,
    summary:
      '把实战里最常见的失败集中成表：找不到包、解密不对、搜不到字段、签名对不上、抓包没流量，以及如何整理一个能被回答的提问。',
  },
];

export function findChapter(slug: string): ChapterMeta | undefined {
  return CHAPTERS.find((c) => c.slug === slug);
}

/**
 * 从路由路径里取出章节 slug。
 * 章节 slug 可能带连字符（wxapkg-format、locate-and-decrypt），
 * 所以不能只匹配 \w+；末尾的斜杠与更深的子路径也会被正确处理。
 */
export function chapterSlugFromPath(pathname: string): string | null {
  const match = /^\/ch\/([^/]+)/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

export function chapterNeighbors(slug: string): {
  prev?: ChapterMeta;
  next?: ChapterMeta;
} {
  const index = CHAPTERS.findIndex((c) => c.slug === slug);
  if (index < 0) return {};
  return {
    prev: index > 0 ? CHAPTERS[index - 1] : undefined,
    next: index < CHAPTERS.length - 1 ? CHAPTERS[index + 1] : undefined,
  };
}

export function parts(): { part: string; chapters: ChapterMeta[] }[] {
  const groups: { part: string; chapters: ChapterMeta[] }[] = [];
  for (const chapter of CHAPTERS) {
    const last = groups[groups.length - 1];
    if (last && last.part === chapter.part) {
      last.chapters.push(chapter);
    } else {
      groups.push({ part: chapter.part, chapters: [chapter] });
    }
  }
  return groups;
}

export type DemoRegistry = Record<string, ComponentType>;
