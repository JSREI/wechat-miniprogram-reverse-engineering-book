/**
 * 页内大纲：从章节 markdown 里提取 h2/h3 标题，供章节页的「本章大纲」导航使用。
 *
 * 解析规则必须与 Markdown 渲染器保持一致：
 * - 正文第一个 H1 被页面标题取代，直接跳过（不分配 id）；
 * - 代码围栏里的 `##` 不算标题；
 * - 提示块（`::: ... :::`）里的标题**不出现在大纲里**，但渲染器仍会为它分配
 *   一个 id，所以这里也要「静默分配」，否则后续标题的 id 会整体错位；
 * - 标题里的行内标记（`**`、`` ` ``、链接语法）在生成 slug 前去掉。
 */

import { createIdAllocator } from './slug';

export interface OutlineItem {
  /** 标题文本（已去掉行内 markdown 符号） */
  text: string;
  /** 渲染后的标题 id，与 Markdown 组件分配的 id 一一对应 */
  id: string;
  level: 2 | 3;
}

/** 去掉标题里的行内 markdown 标记，得到展示用文本 */
export function headingText(raw: string): string {
  return raw
    .trim()
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .trim();
}

/** 允许最多 3 个前导空格（CommonMark 的 atx 标题缩进规则） */
const HEADING_RE = /^ {0,3}(#{2,3})[ \t]+(.+?)[ \t]*$/;

export function extractOutline(source: string, stripLeadingH1 = true): OutlineItem[] {
  const lines = source.split('\n');
  const items: OutlineItem[] = [];
  // 与 Markdown 组件共用同一套分配规则，id 才一一对应
  const allocate = createIdAllocator();
  let inFence = false;
  let inCallout = false;
  let skippedH1 = !stripLeadingH1;

  for (const line of lines) {
    if (!inCallout && line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const trimmed = line.trim();
    if (!inCallout && /^:::\s*(.*)$/.test(trimmed)) {
      inCallout = true;
      continue;
    }
    if (inCallout) {
      if (trimmed === ':::') {
        inCallout = false;
        continue;
      }
      // 提示块里的标题只分配 id、不进入大纲（渲染器仍然会渲染它们）
      const ignored = HEADING_RE.exec(line);
      if (ignored) allocate(ignored[2]);
      continue;
    }

    if (!skippedH1 && /^ {0,3}#[ \t]/.test(line)) {
      skippedH1 = true;
      continue;
    }

    const match = HEADING_RE.exec(line);
    if (!match) continue;
    items.push({
      text: headingText(match[2]),
      id: allocate(match[2]),
      level: match[1].length === 2 ? 2 : 3,
    });
  }
  return items;
}
