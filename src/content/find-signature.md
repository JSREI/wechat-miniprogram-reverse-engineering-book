# 定位签名与加密参数

现在手里有：解包后的代码、抓到的请求。剩下的核心动作只有一个——**从请求里的一个字段，找到代码里计算它的那一行**。

这一章用示例小程序完整走一遍这个过程。目标字段是 `x-sign`。

## 三板斧

定位参数通常按三种手段依次尝试，成功率从高到低、成本从低到高：

1. **全局搜索**：直接搜 header 名、错误提示文案、函数名。
2. **断点调试**：在 `wx.request` 上打断点，看调用栈。
3. **Hook 函数**：在不改代码的前提下，拦截 `wx.request` 的参数。

下面分别展开。

## 第一板斧：全局搜索

拿到解包目录后，第一件事是把所有文件丢进一个支持全文搜索的编辑器（VS Code / JetBrains / `ripgrep`）。

搜索策略按优先级：

```bash
# ① 搜 header 名：最容易命中
rg -n --type-add 'mp:*.{js,json,wxml}' -t mp 'x-sign'

# ② 搜常见的签名相关函数名
rg -n -t mp 'sign|signature|encrypt|md5|sha1|hmac'

# ③ 搜错误提示文案（往往紧挨着计算逻辑）
rg -n -t mp '签名|sign.*invalid|非法请求'
```

本例中，第一条搜索就会把注意力引向 `utils/crypto.js`——这正是示例包里的签名模块。

## 读那个文件

打开 `utils/crypto.js`，你会看到（稍作整理）：

```js
var __SECRET = "coffee-demo-secret-2024";
var __KEY = [0x63, 0x6f, 0x66, 0x66, 0x65, 0x65];

function mix(str, key) {
  var out = "";
  for (var i = 0; i < str.length; i++) {
    out += String.fromCharCode(str.charCodeAt(i) ^ key[i % key.length]);
  }
  return out;
}

function sortedQuery(obj) { /* 按 key 排序后拼成 a=1&b=2 */ }

function sign(payload) {
  var raw = sortedQuery(payload) + "&key=" + __SECRET;
  return md5Like(mix(raw, __KEY)).toUpperCase();
}
```

到这里，算法已经基本暴露：

1. 把 payload 按 key 字典序拼成 `k=v&k=v`；
2. 末尾拼接 `&key=` + 密钥；
3. 用 XOR 表混淆；
4. 再做一次哈希，转大写。

**但先别急着复刻。** 搜索命中的函数，未必是真正被调用的那个。真正的确认手段是第二板斧。

## 第二板斧：断点调试

在开发者工具或已连接的调试环境里，可以在 `wx.request` 上打断点。当调用发生时，你会看到调用栈：

```text
wx.request
  ← pages/menu/menu.js:12  fetchMenu
      ← utils/crypto.js:38  sign
```

调用栈告诉你两件事：**谁调用了 sign**、**传给 sign 的参数是什么**。在断点处把 `payload` 打印出来，和抓到的 body 对比——如果一致，算法定位就坐实了。

::: 提示
调试小程序的一个实用技巧：在 `wx.request` 的 `header` 上设置条件断点，只在 header 含 `x-sign` 时停下，避免被大量上报请求打断。
:::

## 第三板斧：Hook

如果不能或不想用调试器，可以临时替换 `wx.request` 来观察参数——在开发者工具的 Console 里执行即可：

```js
const original = wx.request;
wx.request = function (options) {
  console.log('[wx.request]', options.url);
  console.table(options.header);
  console.log('body:', options.data);
  return original.apply(this, arguments);
};
```

这不会改变请求本身，只是把「发送前的真实参数」打印出来。它比搜索更可靠，因为它看到的是**运行时**的值。

## 交叉验证：让三方对齐

定位到算法后，一定要做一次三方对齐：

| 输入 | 来源 |
| --- | --- |
| body | 抓包里的请求体 |
| sign | 抓包里的 `x-sign` |
| 算法 | 代码里的 `sign()` |

把抓包的 body 代进算出来的 `sign()`，结果应该和抓包的 `x-sign` 一模一样。下面的演示就是把这三者放在一起，你可以现场验证。

::: 提示
演示里的签名实现与示例小程序 `utils/crypto.js` 一致，参数可在左侧实时修改。
:::

## 真实项目里更棘手的情况

示例是理想化的。真实项目里，定位失败往往是因为下面这些情况：

- **算法在 `app-service.js` 里，且被混淆**：搜索函数名无用，只能靠断点看调用栈。
- **密钥是动态获取的**：第一次运行时从服务器下发，本地没有硬编码。这时要在断点里看「密钥从哪来」。
- **参数是服务端计算的**：客户端只是透传，这种情况不需要复刻，直接重放即可。
- **有多次加密**：`x-sign` 之外还有 `x-encrypted-body`，body 本身是密文。

遇到这些情况，思路不变：**先确定「哪个字段是客户端算的」，再沿着调用栈往回走**。

## 偏方：从错误信息反向定位

服务端在签名错误时，返回的提示往往是很好的路标。比如返回「timestamp expired」说明 `ts` 参与校验；返回「sign mismatch」说明算法对不上。把错误文案拿去**在代码里搜**，经常能直接命中原函数。

## 你现在应该能……

- 用搜索快速锁定可疑的签名模块；
- 用断点/调用栈确认「真的是这个函数」；
- 用 hook 观察运行时参数；
- 把抓包的 body、sign 和代码里的算法三方向对齐。

下一章，我们把这个算法用 TypeScript 重写出来，并处理时间戳、nonce 这些「每次请求都会变」的部分。
