/**
 * 用 Prettier 浏览器版（standalone）美化小程序解包产物。
 *
 * Prettier 及其插件体积较大（~1 MB），所以这里用动态 import 按需加载：
 * 只有读者真正点击「美化」时才会下载解析器，首屏不受影响。
 */

export type BeautifyKind = 'js' | 'json' | 'html' | 'css';

const parserByKind: Record<BeautifyKind, string> = {
  js: 'babel',
  json: 'json',
  html: 'html',
  css: 'css',
};

export function kindFromFileName(name: string): BeautifyKind | null {
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  switch (ext) {
    case 'js':
      return 'js';
    case 'json':
      return 'json';
    case 'wxml':
    case 'html':
      return 'html';
    case 'wxss':
    case 'css':
      return 'css';
    default:
      return null;
  }
}

export interface BeautifyResult {
  output: string;
  ok: boolean;
  error?: string;
}

/** 超过这个体积就跳过格式化，以免浏览器卡顿 */
const MAX_INPUT_CHARS = 4_000_000;

async function loadPrettier() {
  const [{ format }, babel, estree, html, postcss] = await Promise.all([
    import('prettier/standalone'),
    import('prettier/plugins/babel'),
    import('prettier/plugins/estree'),
    import('prettier/plugins/html'),
    import('prettier/plugins/postcss'),
  ]);
  // 这些插件模块的默认导出即为插件对象
  const plugins = [
    babel.default ?? babel,
    estree.default ?? estree,
    html.default ?? html,
    postcss.default ?? postcss,
  ] as import('prettier').Plugin[];
  return { format, plugins };
}

export async function beautify(
  code: string,
  kind: BeautifyKind,
): Promise<BeautifyResult> {
  if (code.length > MAX_INPUT_CHARS) {
    return {
      output: code,
      ok: false,
      error: `文件超过 ${(MAX_INPUT_CHARS / 1e6).toFixed(0)} MB，跳过格式化以避免浏览器卡顿`,
    };
  }

  try {
    const { format, plugins } = await loadPrettier();
    const output = await format(code, {
      parser: parserByKind[kind],
      plugins,
      printWidth: 100,
      tabWidth: 2,
      semi: true,
    });
    return { output, ok: true };
  } catch (err) {
    return {
      output: code,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
