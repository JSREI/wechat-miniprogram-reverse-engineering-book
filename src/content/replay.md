# 复现请求：从算法到脚本

找到了算法，最后一步是把它变成**你自己能跑的代码**。这一步的衡量标准很简单：你写出来的函数，喂进抓包的 body，产出的 `x-sign` 必须和抓包完全一致。

## 原则：先纯函数，再网络

按这个顺序写，出错的概率最低：

1. 把算法写成**不依赖网络、不依赖时间**的纯函数（输入 → 输出）；
2. 用抓包样本写单测，证明输出一致；
3. 最后再把「取时间、发请求」包在外面。

如果一上来就写「先登录再请求」的完整脚本，一旦签名不对，你很难分清是算法错了、还是时间戳/会话错了。

## 第一步：重写纯算法

以示例小程序为例，TypeScript 版本如下：

```ts
const SECRET = 'coffee-demo-secret-2024';
const XOR_KEY = [0x63, 0x6f, 0x66, 0x66, 0x65, 0x65];

function mix(str: string, key: number[]): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    out += String.fromCharCode(str.charCodeAt(i) ^ key[i % key.length]);
  }
  return out;
}

function sortedQuery(obj: Record<string, unknown>): string {
  return Object.keys(obj)
    .sort()
    .filter((k) => obj[k] !== undefined && obj[k] !== null)
    .map((k) => `${k}=${typeof obj[k] === 'object' ? JSON.stringify(obj[k]) : obj[k]}`)
    .join('&');
}

function hashLike(input: string): string {
  // 演示用：和示例小程序里的 md5Like 等价
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return ('00000000' + h.toString(16)).slice(-8).toUpperCase();
}

export function sign(payload: Record<string, unknown>): string {
  return hashLike(mix(sortedQuery(payload) + '&key=' + SECRET, XOR_KEY));
}
```

这段代码里有三个「源码里看不到、但必须照做」的细节：

- **`sortedQuery` 的排序**：源码用的是 `Object.keys(obj).sort()`，默认字典序；
- **拼接顺序**：是 `raw + "&key=" + SECRET`，不是 `SECRET + raw`；
- **大小写**：最后 `.toUpperCase()`。

任何一个顺序错了，结果都对不上——这正是为什么要用样本做单测。

## 第二步：用样本锁死正确性

```ts
import { sign } from './sign';
import { expect, test } from 'vitest';

test('与抓包样本一致', () => {
  const body = { shopId: 10086, ts: 1716982500777, nonce: 'k3j9d2x1' };
  expect(sign(body)).toBe('7D057CA0');
});

test('key 顺序变化不影响结果', () => {
  const a = sign({ shopId: 10086, ts: 1, nonce: 'x' });
  const b = sign({ nonce: 'x', ts: 1, shopId: 10086 });
  expect(a).toBe(b);
});
```

真实项目里，把抓到的 5–10 个样本都写成单测。**只要有一个对不上，就说明还有没复刻的细节**。

## 第三步：处理「每次都变」的字段

`ts` 和 `nonce` 是签名的常见陷阱。它们的规则通常是：

- `ts` 是「当前时间」（毫秒），且服务端有有效期（常见 30 秒–5 分钟）；
- `nonce` 是随机串，同一次请求里 body 和 header 必须一致。

所以复现时**不要用抓包里的旧 ts**，而要：

```ts
function buildRequest() {
  const ts = Date.now();                      // 用当前时间
  const nonce = crypto.randomUUID().slice(0, 8); // 每次新随机
  const body = { shopId: 10086, ts, nonce };

  return {
    url: 'https://api.example-coffee.com/miniapp/v1/shop/menu',
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-sign': sign(body),
      'x-ts': String(ts),
      'x-nonce': nonce,
    },
    body,
  };
}
```

::: 警告
**时区**是一个隐蔽的坑。如果抓包工具显示的时间和你本地不一致，先确认 `Date.now()` 的值和服务器期望的是同一套（通常是 UTC 毫秒）。有的项目用的是**秒**而不是毫秒，要看 ts 的位数（`1716982500777` 是 13 位 = 毫秒，`1716982500` 是 10 位 = 秒）。
:::

## 第四步：完整脚本

把前面几块拼起来，就是一个能在 Node 里跑的脚本（示意，域名是虚构的）：

```ts
import { buildRequest } from './request';

async function main() {
  const req = buildRequest();
  const res = await fetch(req.url, {
    method: req.method,
    headers: req.headers,
    body: JSON.stringify(req.body),
  });
  console.log(res.status, await res.json());
}

main();
```

如果返回 200 且内容合理，说明签名、时间戳、nonce 全部对上了。

## 现在轮到你：两道练习

下面的练习取材于示例包的两个接口。左边是抓包记录，右边你需要填出源码里的**密钥**，系统会即时校验。密钥可以从第 6 章的 `utils/crypto.js` 里找到。

::: 提示
练习只是检查你有没有读懂 `crypto.js`——填对密钥是复现的第一步。真正的「算对签名」在下方的参数化演示里。
:::

## 复现之外：请克制

复现请求的能力很强，因此边界尤其重要：

- 只在**授权范围内**的目标上复现；
- 控制频率，不要给服务端造成压力；
- 不伪造身份、不绕过付费；
- 发现漏洞时，走**负责任披露**，而不是公开利用。

## 你现在应该能……

- 把逆向得到的算法重写成纯函数，并用抓包样本验证；
- 正确处理 `ts` 与 `nonce`；
- 写出一份可运行的请求脚本；
- 说出为什么「先纯函数、后网络」能少走弯路。

下一章，我们看更硬的情况：算法根本不在 JS 里。
