/**
 * 大纲与渲染器的一致性测试。
 *
 * 章节页的右侧大纲、搜索结果深链都依赖「标题 id」。如果大纲解析和
 * Markdown 渲染器的分配规则不一致，点击大纲会跳到错误的位置，而且这种
 * 错误在页面上看起来完全正常，很难靠肉眼发现。
 */
import { describe, expect, it } from 'vitest';
import { extractOutline, headingText } from '../outline';
import { createIdAllocator, slugify } from '../slug';

describe('slugify', () => {
  it('去掉行内标记并保留中英文', () => {
    expect(slugify('**三段结构**：头部')).toBe('三段结构头部');
    expect(slugify('`x-sign` 是怎么算的')).toBe('x-sign-是怎么算的');
  });

  it('全是符号的标题回退到 section', () => {
    expect(createIdAllocator()('***')).toBe('section');
  });

  it('同名标题按出现顺序追加编号', () => {
    const allocate = createIdAllocator();
    expect(allocate('常见问题')).toBe('常见问题');
    expect(allocate('常见问题')).toBe('常见问题-1');
    expect(allocate('常见问题')).toBe('常见问题-2');
  });
});

describe('extractOutline', () => {
  it('跳过正文第一个 H1，只收 h2/h3', () => {
    const md = '# 章节标题\n\n简介\n\n## 第一节\n\n### 细节\n';
    expect(extractOutline(md)).toEqual([
      { text: '第一节', id: '第一节', level: 2 },
      { text: '细节', id: '细节', level: 3 },
    ]);
  });

  it('代码围栏里的 ## 不算标题', () => {
    const md = '## 真标题\n\n```js\n## 这是注释不是标题\n```\n\n## 第二个\n';
    expect(extractOutline(md).map((i) => i.text)).toEqual(['真标题', '第二个']);
  });

  it('提示块里的标题不进大纲，但会让 id 顺序与渲染器保持一致', () => {
    // 渲染器会渲染提示块里的标题并分配 id；大纲必须静默分配同一个 id，
    // 否则后面「同名标题」的编号会整体错位。
    const md = '## 重复\n\n::: tip\n## 重复\n:::\n\n## 重复\n';
    expect(extractOutline(md).map((i) => i.id)).toEqual(['重复', '重复-2']);
  });

  it('标题文本去掉强调与链接标记', () => {
    const md = '## **粗体**与 `代码`\n';
    expect(extractOutline(md)[0].text).toBe('粗体与 代码');
  });

  it('允许最多三个前导空格', () => {
    const md = '   ## 缩进标题\n';
    expect(extractOutline(md)[0]?.text).toBe('缩进标题');
  });

  it('四个空格缩进的是代码块，不是标题', () => {
    const md = '    ## 这是代码\n';
    expect(extractOutline(md)).toEqual([]);
  });
});

describe('headingText', () => {
  it('把链接语法还原成链接文字', () => {
    expect(headingText('[文档](https://example.com) 说明')).toBe('文档 说明');
  });
});
