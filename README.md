# 微信小程序逆向入门

一个用 **TypeScript + React** 编写的交互式教程网站，帮助零基础读者快速入门微信小程序逆向开发。

> 从认识 `wxapkg` 的第一个字节，到解包、美化、抓包，再到复现一个请求的签名。每一步都有可以在浏览器里直接操作的演示，不需要提前安装任何工具。

## 为什么做成「网站」而不是一本书

静态文字能讲清原理，但讲不透**手感**。本仓库把教材里的每个关键步骤都做成了可交互的演示：

- **解析 wxapkg**：现场构建一个结构真实的包，查看字节分区、文件表、每个文件的绝对偏移；
- **解密**：在浏览器里演示 AES-CBC + XOR 的加密/解密全过程，可修改 AppID 观察失败；
- **诊断实验台**：注入魔数损坏、结束标记损坏、数据截断、错误 AppID 等情形，用真实解析器/解密器判断文件到底坏在哪；
- **解包与美化**：内置 20 个文件（含分包）的小程序目录树，用 Prettier 在浏览器内实时格式化；
- **抓包**：修改 `ts` / `shopId` / `nonce`，观察 `x-sign` 如何变化；
- **定位算法**：把抓包样本、源码、计算结果三方对齐，输入即验证；
- **复现**：参数化签名计算 + 从源码里找密钥的互动练习；
- **进阶**：WASM 模块的调用与 JSVMP 保护的观察。

除了演示，阅读体验本身也做成了网站该有的样子：

- **全站搜索**（`⌘K` / `Ctrl+K`）：本地索引、输入即搜，多关键词按「必须同时出现」匹配；
  结果按相关度排序，点击直接跳到命中章节的对应小节；
- **侧栏逐节大纲**：滚动时高亮当前小节，顶部细线显示本章阅读进度；
- **术语速查**：入门最容易卡住的 15 个词，每个都深链到讲解它的那一章；
- **深链**：`/ch/:slug#:sectionId` 可以直接分享到某一小节，外链带上也能自动定位。

## 快速开始

```bash
pnpm install     # 或 npm install
pnpm dev         # 启动开发服务器 → http://localhost:5173
pnpm build       # 生产构建（先做类型检查）
pnpm test        # 运行单元测试
```

要求 Node.js ≥ 20.19（Vite 8 的运行时要求）。

## 目录结构

```text
src/
├── content/
│   ├── chapters.ts        # 章节元数据与课程结构
│   ├── registry.ts        # markdown 正文注册
│   └── *.md               # 九章正文 + 排错速查附录
├── components/
│   ├── demos/             # 9 个交互演示组件（一章可挂多个）
│   ├── Markdown.tsx       # 支持 ::: 提示块 的渲染器（标题 id 与大纲共用分配器）
│   ├── ChapterOutline.tsx # 章节页右侧逐节大纲，滚动高亮
│   ├── SearchBox.tsx      # 全站搜索（顶部栏 / 移动端抽屉）
│   ├── CodeBlock.tsx      # Prism 语法高亮 + 复制
│   └── Sidebar / TopBar
├── data/
│   ├── demo-package.ts    # 内置「晨光咖啡」示例小程序
│   ├── glossary.ts        # 术语速查表（带章节深链）
│   ├── samples.ts         # 教材所有抓包样本的唯一数据源
│   └── replay-exercises.ts
├── lib/
│   ├── wxapkg.ts          # wxapkg 解析器（两种头部布局）
│   ├── wxapkg-crypto.ts   # AES-CBC + XOR 解密（与 Go 工具逐字节一致）
│   ├── wxapkg-builder.ts  # 测试/演示用包构建器
│   ├── beautify.ts        # 懒加载 Prettier standalone
│   ├── search.ts          # 搜索索引与排序、关键词高亮区间
│   ├── outline.ts         # 从 markdown 提取 h2/h3 大纲
│   ├── slug.ts            # 标题 slug 与唯一 id 分配
│   └── mock-runtime.ts    # 示例小程序的签名逻辑
└── pages/                 # 首页与章节页
```

## 课程目录

**第一部分 · 认识小程序**

1. 为什么要学小程序逆向
2. wxapkg 包格式详解

**第二部分 · 拿到源码**

3. 在电脑上找到并解密小程序包
4. 解包与代码美化

**第三部分 · 分析与复现**

5. 抓包：看清小程序发了什么请求
6. 定位签名与加密参数
7. 复现请求：从算法到脚本

**第四部分 · 进阶**

8. 进阶：WASM、VMP 与风控
9. 边界：合法、合规与负责任的研究

**第五部分 · 附录**

10. 排错速查：常见问题与实战清单

## 正确性保证

逆向教程最怕「写错一个字节，读者卡一整天」。本仓库用测试把关键逻辑钉死：

| 测试 | 验证内容 |
| --- | --- |
| `wxapkg.test.ts` | 构建/解析往返一致、偏移与边界校验、路径穿越防护 |
| `golden.test.ts` | 用 Go 参考实现生成的加密样本，验证解密逐字节一致 |
| `samples.test.ts` | 正文/演示里出现的签名值与算法输出一致 |
| `outline.test.ts` | 大纲标题 id 与渲染器一一对应（提示块、代码围栏、同名标题） |
| `search.test.ts` | 多关键词 AND、排序、片段截断、高亮区间合并、路由 slug 提取 |
| `glossary.test.ts` | 术语深链都指向真实章节，且术语能在正文里搜到 |
| `diagnose-fixture.test.ts` | 诊断实验台的加密输入构造（填充位处理）能原样还原合法包 |

界面层面另有一套端到端校验，用 CDP 驱动无头 Chromium 检查真实渲染（搜索、大纲、深链、抽屉、窄屏布局与控制台报错）。它需要先起预览服务和一个带 `--remote-debugging-port=9222` 的浏览器：

```bash
pnpm build && pnpm preview --port 4188 &
node scripts/check-ui.mjs http://localhost:4188
```

脚本会自动禁用浏览器缓存，因此重新构建后无需手动清缓存；也可以直接指向线上站点地址做冒烟检查。

```bash
pnpm test
```

其中 `golden.test.ts` 的测试向量由社区公开的 wxapkg 解密工具同一算法生成（详见 `src/lib/__tests__/fixtures/README.md`），确保浏览器实现与真实工具产出的结果一致。

## 部署

站点是纯静态单页应用，构建产物在 `dist/`。由于使用 `HashRouter`，不需要服务端重写规则，任意静态托管（GitHub Pages、Vercel、Nginx）都能直接使用。

**在线版本**：<https://jsrei.github.io/wechat-miniprogram-reverse-engineering-book/>

推送到 `main` 会触发 `.github/workflows/deploy.yml`：先做类型检查与单元测试，再以子路径 `/<repo>/` 为 base 构建并发布到 GitHub Pages（仓库设置 → Pages → Source 选择「GitHub Actions」）。本地验证子路径构建：

```bash
VITE_BASE_PATH=/wechat-miniprogram-reverse-engineering-book/ pnpm build
pnpm preview --base /wechat-miniprogram-reverse-engineering-book/
```

本地构建（不设 `VITE_BASE_PATH`）得到可直接用 `pnpm preview` 查看的版本。

## 内容边界

本书所有示例（AppID、域名、密钥、抓包记录）均为**虚构数据**，由仓库内代码生成，不抓取任何真实服务。教材面向授权范围内的学习与研究，第 9 章专门讨论了法律与伦理边界。

## License

MIT
