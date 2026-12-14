# 在电脑上找到并解密小程序包

上一章我们认识了 wxapkg。这一章解决「从哪里拿到它」和「拿到的是加密的怎么办」两个问题。

## 微信把它存在哪里

小程序在运行时会被缓存到本地，不同平台、不同微信大版本的路径不一样。下面是目前常见的几个位置（`{wxid}` 指形如 `wx0123456789abcdef` 的 AppID）。

::: 提醒
本节路径来自社区公开资料，会随微信版本变化。**先确认路径，再照做**：如果你在对应目录下没看到 AppID 文件夹，不要花时间怀疑自己——直接按本节末尾的方法重新搜索一遍。
:::

**Windows（微信 3.x）**

```text
%USERPROFILE%\Documents\WeChat Files\Applet\{wxid}\...
```

微信 3.x 的存档路径可以从注册表读出来：

```text
HKEY_CURRENT_USER\Software\Tencent\WeChat  →  FileSavePath
```

**Windows（微信 4.x）**

```text
%APPDATA%\Tencent\xwechat\radium\Applet\packages
%APPDATA%\Tencent\xwechat\radium\users\{user}\applet\packages
```

**macOS（微信 3.x）**

```text
~/Library/Containers/com.tencent.xinWeChat/Data/.wxapplet/packages
```

**macOS（微信 4.x）**

```text
~/Library/Containers/com.tencent.xinWeChat/Data/Documents/app_data/radium/Applet/packages
~/Library/Containers/com.tencent.xinWeChat/Data/Documents/app_data/radium/users/{user}/applet/packages
```

::: 提示
路径会随着微信版本变化。与其背路径，不如记住这个规律：**AppID 是目录名**。在微信的缓存目录里做一次「名字像 `wx` + 16 位十六进制」的搜索，往往就能定位到你的目标小程序。
:::

找到目录后，通常会看到若干 `.wxapkg`，比如 `__APP__.wxapkg`、`pages/index/index.wxapkg` 之类（具体命名随版本不同）。其中 `__APP__.wxapkg` 往往包含主逻辑。

## 拿到的是加密文件怎么办

如果文件以 `0xBE` 开头，直接跳过本节。否则，你手里的是一个经过「AES + XOR」混合加密的包。社区公开的算法如下：

```text
1. 密钥派生：PBKDF2-HMAC-SHA1
     password = AppID（形如 wx0123456789abcdef）
     salt     = "saltiest"
     iterations = 1000
     keyLen   = 32 字节

2. 前半段：AES-CBC 解密
     密文区间 = [6, 6 + 1024)
     IV       = "the iv: 16 bytes"
     padding  = 无（禁用 PKCS#7）

3. 后半段：XOR 解密
     区间   = [6 + 1024, 文件末尾)
     xorKey = AppID 倒数第二个字符的字节值

4. 拼接：AES 解密结果的「前 1023 字节」 + XOR 解密结果
```

这段算法有三个细节特别值得注意，它们几乎决定了能不能复刻成功：

- **前 6 字节是噪声**，不参与任何运算，直接跳过。
- **AES 用的是无填充 CBC**。浏览器自带的 WebCrypto `AES-CBC` 会强制加 PKCS#7 填充，解密时会去校验填充，结果和真实文件对不上。所以正确做法是用 `@noble/ciphers` 这类支持 raw CBC 的库。
- **解密后要丢掉第 1024 个字节**。算法只保留 AES 结果的第 0–1023 字节（共 1023 字节），再从 XOR 结果接上。

## 动手试一下

下面的演示会在浏览器里实时加密一个示例包，再解密回来。你可以修改 AppID，观察解密失败时会发生什么——这是识别「密钥错了」最直观的方式。

::: 提示
这个演示用到的算法与 `src/lib/wxapkg-crypto.ts` 完全一致，并且仓库里的测试会用 Go 版工具生成的样本逐字节校验它。你可以放心把它当成一份可运行的参考实现。
:::

## 解密之前，先练会「看片子」

上手时最费时间的不是算法，而是**判断这个文件到底出了什么毛病**：首字节不对？结束标记没了？只是下载了一半？还是 AppID 猜错了？

下面是一个诊断实验台。它每次都从同一个示例包出发，注入一种损坏，再用真实解析器和解密器来判断。建议你先看「动手前先猜」，再点进去验证——尤其是「加密包 + 错误 AppID」这个案例，它**不会报错**，只会解出一堆垃圾，这正是新手最容易误判的地方。

::: 警告
排查顺序很重要：**先看魔数和结束标记，再判断是否加密，最后才怀疑密钥**。反过来做（一上来就反复换 AppID 试解密）往往会浪费几个小时。
:::

## 写进你自己的脚本

如果你要在 Node 里写脚本批量处理，下面是最小依赖的版本（用 Node 自带的 `crypto`）：

```ts
import { createHash, createDecipheriv, pbkdf2Sync } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const SALT = 'saltiest';
const IV = 'the iv: 16 bytes';

async function decryptFile(path: string, wxid: string, out: string) {
  const data = new Uint8Array(await readFile(path));

  const key = pbkdf2Sync(wxid, SALT, 1000, 32, 'sha1');
  const decipher = createDecipheriv('aes-256-cbc', key, IV);
  decipher.setAutoPadding(false); // 关键：关闭 PKCS#7

  const head = decipher.update(data.subarray(6, 6 + 1024));
  const xorKey = wxid.charCodeAt(wxid.length - 2) & 0xff;
  const tail = data.subarray(6 + 1024).map((b) => b ^ xorKey);

  const plain = new Uint8Array(1023 + tail.length);
  plain.set(head.subarray(0, 1023), 0);
  plain.set(tail, 1023);

  await writeFile(out, plain);
}
```

注意 `setAutoPadding(false)` 这一行——少了它，Node 也会拒绝解密。

## 现成工具对比

如果你不想从头写脚本，社区里有几个成熟的工具，它们都实现了同样的算法，只是交互方式不同：

| 工具 | 形态 | 适合场景 |
| --- | --- | --- |
| [wux1an/wxapkg](https://github.com/wux1an/wxapkg) | 桌面 GUI（Go） | 想点几下就完成解密 + 解包 |
| 各类 `unveilr` 分支 | CLI / GUI | 需要批处理或二次开发 |
| 本章的 `wxapkg-crypto.ts` | TypeScript | 想放进自己的前端/Node 工具里 |

工具只是把上面那段算法包了一层。理解算法之后，用哪个都不影响。

## 加密算法为什么能公开却依然「安全」

你可能会问：既然算法是公开的，为什么微信不换？原因是这个算法保护的对象**不是秘密**——它只是防止用户随手打开文件，而不是密码学意义上的保护。真正的安全边界在于「需要 AppID 才能解密」，而 AppID 本身是公开信息（每个小程序的 AppID 都能从分享卡片里看到）。

这也是为什么本章强调**理解而非记忆**：格式和算法都可能变，但「先判断是否加密，再按密钥派生 → 分段解密 → 拼接」的思路是稳定的。

## 你现在应该能……

- 在 Windows / macOS 上定位微信的小程序缓存目录；
- 通过文件头判断一个 wxapkg 是否加密；
- 用任意语言复刻 AES + XOR 解密流程；
- 说出「为什么要用无填充 CBC」这个关键细节。

下一章，我们把解出来的包还原成目录树，并把里面的代码美化到能读的程度。
