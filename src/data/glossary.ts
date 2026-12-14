/**
 * 术语速查表：入门读者最容易卡住的词，按「在教程里第一次出现的顺序」排列。
 *
 * 每个术语都带一个 `chapter` 深链，指向讲它的章节；首页的速查面板与
 * 搜索（术语名本身就是正文关键词）形成互补：速查负责「不知道叫什么」，
 * 搜索负责「知道叫什么但忘了在哪」。
 */

export interface GlossaryTerm {
  /** 展示名（英文名 / 缩写优先，便于对照抓包与代码里的写法） */
  term: string;
  /** 一句话解释，尽量控制在 40 字以内 */
  brief: string;
  /** 详解所在章节的 slug */
  chapter: string;
  /** 可选的补充关键词，用于搜索时一起匹配 */
  aliases?: string[];
}

export const GLOSSARY: GlossaryTerm[] = [
  {
    term: 'wxapkg',
    brief: '微信小程序的本地包格式，一个文件里装着整个小程序。',
    chapter: 'wxapkg-format',
  },
  {
    term: 'magic number',
    brief: '文件开头的固定字节，用来标识文件类型，wxapkg 是 0xBE。',
    chapter: 'wxapkg-format',
    aliases: ['魔数', 'be 字节'],
  },
  {
    term: 'big-endian',
    brief: '多字节整数高位在前。wxapkg 的所有长度、偏移都是大端序。',
    chapter: 'wxapkg-format',
    aliases: ['大端序'],
  },
  {
    term: 'index table',
    brief: '包内自带的文件目录：文件名、绝对偏移、大小。解包就是按它切字节。',
    chapter: 'wxapkg-format',
    aliases: ['索引表', '文件表'],
  },
  {
    term: 'app-service.js',
    brief: '解包后最大的胶水文件，业务代码常被拼接在这一行里。',
    chapter: 'unpack-and-beautify',
  },
  {
    term: 'subpackage',
    brief: '主包之外按需下载的一组页面，解包后并入同一棵目录树。',
    chapter: 'unpack-and-beautify',
    aliases: ['分包', 'subpackages'],
  },
  {
    term: 'PBKDF2-HMAC-SHA1',
    brief: '把 AppID 派生成 AES 密钥：salt 为 saltiest，迭代 1000 次。',
    chapter: 'locate-and-decrypt',
    aliases: ['pbkdf2', '密钥派生'],
  },
  {
    term: 'AES-CBC',
    brief: '加密 wxapkg 前 1024 字节的对称算法，IV 固定为 the iv: 16 bytes。',
    chapter: 'locate-and-decrypt',
    aliases: ['aes', 'cbc'],
  },
  {
    term: 'XOR',
    brief: '异或。wxapkg 后半段用它加密，密钥是 AppID 倒数第二个字符。',
    chapter: 'locate-and-decrypt',
    aliases: ['异或'],
  },
  {
    term: 'SSL Pinning',
    brief: '客户端校验服务端证书，使普通代理抓包失败，需要绕过或换方案。',
    chapter: 'network-analysis',
    aliases: ['证书校验', '抓包失败'],
  },
  {
    term: 'x-sign',
    brief: '示例小程序请求头里的签名参数。复现请求时我们就是要算出它。',
    chapter: 'find-signature',
    aliases: ['签名参数', '请求签名'],
  },
  {
    term: 'nonce',
    brief: '一次性随机串，常参与签名，使同一个请求每次的值都不同。',
    chapter: 'network-analysis',
    aliases: ['随机数', '一次性随机串'],
  },
  {
    term: 'hook',
    brief: '在运行时替换/包裹目标函数，不改源码就能观察入参与返回值。',
    chapter: 'find-signature',
    aliases: ['挂钩', '拦截', '日志注入'],
  },
  {
    term: 'WASM',
    brief: 'WebAssembly，把核心算法编译成二进制放进包里，需先当黑盒调用。',
    chapter: 'harder-cases',
    aliases: ['webassembly'],
  },
  {
    term: 'JSVMP',
    brief: 'JS 虚拟机保护：业务代码被编译成自定义指令，由 while+switch 解释。',
    chapter: 'harder-cases',
    aliases: ['vmp', '虚拟机保护'],
  },
  {
    term: 'device fingerprint',
    brief: '风控常采集的设备指纹（fp / deviceId），先判断是否必须再追求复现。',
    chapter: 'harder-cases',
    aliases: ['设备指纹', '风控参数'],
  },
];

export function findTerm(term: string): GlossaryTerm | undefined {
  const lower = term.toLowerCase();
  return GLOSSARY.find(
    (g) => g.term.toLowerCase() === lower || g.aliases?.some((a) => a.toLowerCase() === lower),
  );
}
