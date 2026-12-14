/**
 * 内置的「示例小程序」—— 一个虚构的「咖啡点单」小程序，结构贴近真实解包产物。
 *
 * 它的作用是：让读者无需安装微信、也无需准备真实小程序，就能在浏览器里
 * 完整走一遍「解包 → 看目录结构 → 美化代码 → 找到加密参数」的流程。
 *
 * 所有 AppID、域名、密钥均为教学用的虚构值。
 */

export interface DemoFile {
  name: string;
  content: string;
}

export const DEMO_APPID = 'wx7a3f9c2d84e15b06';

/** 分包根目录：该目录下的页面被单独打成一个 wxapkg */
export const SUBPACKAGE_ROOT = 'pages/coupon';

const appJson = JSON.stringify(
  {
    pages: [
      'pages/index/index',
      'pages/menu/menu',
      'pages/order/order',
      'pages/user/user',
    ],
    window: {
      navigationBarTitleText: '晨光咖啡',
      navigationBarBackgroundColor: '#2d1b12',
      navigationBarTextStyle: 'white',
      backgroundColor: '#f7f3ee',
    },
    tabBar: {
      color: '#8a7a6d',
      selectedColor: '#c1662f',
      list: [
        { pagePath: 'pages/index/index', text: '首页' },
        { pagePath: 'pages/menu/menu', text: '点单' },
        { pagePath: 'pages/user/user', text: '我的' },
      ],
    },
    networkTimeout: { request: 10000 },
    sitemapLocation: 'sitemap.json',
    // 分包：优惠券页面只在进入时才下载，解包后是独立的一个 wxapkg
    subPackages: [{ root: SUBPACKAGE_ROOT, pages: ['index'] }],
  },
  null,
  0,
);

const appJs = String.raw`// app.js —— 小程序入口
const { sign } = require("./utils/crypto.js");

App({
  globalData: {
    apiBase: "https://api.example-coffee.com/miniapp",
    appId: "wx7a3f9c2d84e15b06",
    token: "",
    userInfo: null,
  },

  onLaunch(options) {
    console.log("[app] onLaunch", options.scene);
    this.reportLaunch(options);
  },

  reportLaunch(options) {
    const ts = Date.now();
    const payload = { scene: options.scene, ts, platform: "miniapp" };
    wx.request({
      url: this.globalData.apiBase + "/v1/launch/report",
      method: "POST",
      header: {
        "content-type": "application/json",
        "x-sign": sign(payload),
        "x-ts": String(ts),
      },
      data: payload,
    });
  },
});
`;

const appWxss = `page{background:#f7f3ee;color:#2d1b12;font-family:-apple-system,sans-serif}.btn{display:flex;align-items:center;justify-content:center;height:88rpx;border-radius:44rpx;background:#c1662f;color:#fff;font-size:30rpx}.card{padding:24rpx;margin:20rpx;border-radius:16rpx;background:#fff;box-shadow:0 4rpx 12rpx rgba(45,27,18,.08)}`;

const cryptoJs = String.raw`// utils/crypto.js —— 示例签名模块（教学虚构实现）
var __SECRET = "coffee-demo-secret-2024";
var __KEY = [0x63, 0x6f, 0x66, 0x66, 0x65, 0x65];

function mix(str, key) {
  var out = "";
  for (var i = 0; i < str.length; i++) {
    var code = str.charCodeAt(i) ^ key[i % key.length];
    out += String.fromCharCode(code);
  }
  return out;
}

function md5Like(input) {
  // 为了演示：真实项目这里是完整的 MD5/SHA 实现，这里用确定性哈希代替
  var h = 0x811c9dc5;
  for (var i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return ("00000000" + h.toString(16)).slice(-8);
}

function sortedQuery(obj) {
  var keys = Object.keys(obj).sort();
  var parts = [];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var v = obj[k];
    if (v === undefined || v === null) continue;
    parts.push(k + "=" + (typeof v === "object" ? JSON.stringify(v) : v));
  }
  return parts.join("&");
}

function sign(payload) {
  var raw = sortedQuery(payload) + "&key=" + __SECRET;
  var mixed = mix(raw, __KEY);
  return md5Like(mixed).toUpperCase();
}

module.exports = { sign: sign, sortedQuery: sortedQuery };
`;

const indexJs = String.raw`const app = getApp();
const { sign } = require("../../utils/crypto.js");

Page({
  data: { banners: [], loading: true },

  onLoad() {
    this.loadBanners();
  },

  loadBanners() {
    const ts = Date.now();
    const params = { page: 1, size: 3, ts };
    const qs = Object.keys(params).map((k) => k + "=" + params[k]).join("&");
    wx.request({
      url: app.globalData.apiBase + "/v1/home/banner?" + qs,
      header: { "x-sign": sign(params), "x-ts": String(ts) },
      success: (res) => {
        this.setData({ banners: res.data.data || [], loading: false });
      },
      fail: () => this.setData({ loading: false }),
    });
  },
});
`;

const menuJs = String.raw`const app = getApp();
const { sign } = require("../../utils/crypto.js");

Page({
  data: { items: [], cart: {}, total: 0 },

  onLoad() {
    this.fetchMenu();
  },

  fetchMenu() {
    const ts = Date.now();
    const body = { shopId: 10086, ts, nonce: Math.random().toString(36).slice(2, 10) };
    wx.request({
      url: app.globalData.apiBase + "/v1/shop/menu",
      method: "POST",
      data: body,
      header: {
        "content-type": "application/json",
        "x-sign": sign(body),
        "x-ts": String(ts),
        "x-nonce": body.nonce,
      },
      success: (res) => this.setData({ items: res.data.data }),
    });
  },

  addToCart(e) {
    const id = e.currentTarget.dataset.id;
    const cart = Object.assign({}, this.data.cart);
    cart[id] = (cart[id] || 0) + 1;
    let total = 0;
    for (const k in cart) {
      const item = this.data.items.find((it) => it.id === Number(k));
      if (item) total += item.price * cart[k];
    }
    this.setData({ cart, total });
  },
});
`;

const orderJs = String.raw`const app = getApp();
const { sign } = require("../../utils/crypto.js");

Page({
  data: { orderId: "" },

  submit(payload) {
    const ts = Date.now();
    const reqBody = { payload, ts, version: "3.2.1" };
    wx.request({
      url: app.globalData.apiBase + "/v1/order/submit",
      method: "POST",
      data: reqBody,
      header: {
        "content-type": "application/json",
        "x-sign": sign(reqBody),
        "x-ts": String(ts),
        "x-version": reqBody.version,
      },
      success: (res) => this.setData({ orderId: res.data.orderId }),
    });
  },
});
`;

const indexWxml = `<view class="page">
  <view class="card">
    <text class="title">今日推荐</text>
    <swiper autoplay="{{true}}" circular="{{true}}">
      <swiper-item wx:for="{{banners}}" wx:key="id">
        <image src="{{item.image}}" mode="aspectFill" />
      </swiper-item>
    </swiper>
  </view>
  <view class="btn" bindtap="goMenu">开始点单</view>
</view>`;

const menuWxml = `<view class="page">
  <view class="card" wx:for="{{items}}" wx:key="id">
    <text>{{item.name}}</text>
    <text>￥{{item.price}}</text>
    <view class="btn" data-id="{{item.id}}" bindtap="addToCart">加入购物车</view>
  </view>
  <view class="total">合计：￥{{total}}</view>
</view>`;

const couponJs = String.raw`const app = getApp();
const { sign } = require("../../utils/crypto.js");

Page({
  data: { coupons: [] },

  onLoad(query) {
    this.load(query && query.shareFrom);
  },

  load(shareFrom) {
    const ts = Date.now();
    const body = { scene: "coupon", shareFrom: shareFrom || "", ts };
    wx.request({
      url: app.globalData.apiBase + "/v1/coupon/list",
      method: "POST",
      data: body,
      header: {
        "content-type": "application/json",
        "x-sign": sign(body),
        "x-ts": String(ts),
      },
      success: (res) => this.setData({ coupons: res.data.data || [] }),
    });
  },
});
`;

const couponWxml = `<view class="page">
  <view class="card" wx:for="{{coupons}}" wx:key="id">
    <text class="title">{{item.title}}</text>
    <text class="muted">满 {{item.threshold}} 减 {{item.amount}}</text>
  </view>
  <view wx:if="{{coupons.length === 0}}" class="empty">暂无可用优惠券</view>
</view>`;

const couponJson = '{"usingComponents":{}}\n';

const projectConfig = JSON.stringify(
  {
    description: '晨光咖啡示例小程序',
    setting: { urlCheck: true, es6: true, minified: true, postcss: true },
    compileType: 'miniprogram',
    libVersion: '3.2.1',
    appid: DEMO_APPID,
    projectname: 'morning-coffee',
  },
  null,
  2,
) + '\n';

const sitemapJson = JSON.stringify({ desc: '关于本文件的更多信息，请参考文档', rules: [{ action: 'allow', page: '*' }] }, null, 2) + '\n';

/** 模拟微信打包后的 app-service.js：单行、经过压缩、模块按序号注册 */
function buildAppServiceJs(): string {
  const modules = [appJs, cryptoJs, indexJs, menuJs, orderJs]
    .map((src, i) => {
      // 只删除整行注释，不能用 /\/\/[^\n]*/ 一刀切：
      // 否则会把字符串里的 https:// 也截断，留下 `"https:` 这种未闭合字符串。
      const compact = src
        .replace(/(^|\n)\s*\/\/[^\n]*/g, '\n')
        .replace(/\n{2,}/g, '\n')
        .trim();
      return `define(${i + 1},function(e,t,n){${compact}});`;
    })
    .join('');
  return modules;
}

export const DEMO_FILES: DemoFile[] = [
  { name: 'app.js', content: appJs },
  { name: 'app.json', content: appJson },
  { name: 'app.wxss', content: appWxss },
  { name: 'project.config.json', content: projectConfig },
  { name: 'sitemap.json', content: sitemapJson },
  { name: 'pages/index/index.js', content: indexJs },
  { name: 'pages/index/index.wxml', content: indexWxml },
  { name: 'pages/index/index.json', content: '{"usingComponents":{}}\n' },
  { name: 'pages/menu/menu.js', content: menuJs },
  { name: 'pages/menu/menu.wxml', content: menuWxml },
  { name: 'pages/menu/menu.json', content: '{"usingComponents":{}}\n' },
  { name: 'pages/order/order.js', content: orderJs },
  { name: 'pages/user/user.js', content: 'Page({data:{nickname:"咖啡爱好者"}});\n' },
  { name: 'utils/crypto.js', content: cryptoJs },
  { name: 'utils/util.js', content: 'function formatTime(d){return d.toISOString().slice(0,10);}\nmodule.exports={formatTime:formatTime};\n' },
  { name: 'app-service.js', content: buildAppServiceJs() },
  {
    name: 'app-config.json',
    content: JSON.stringify({
      entryPagePath: 'pages/index/index',
      pages: ['pages/index/index', 'pages/menu/menu', 'pages/order/order', 'pages/user/user'],
      subPackages: [{ root: SUBPACKAGE_ROOT, pages: ['index'] }],
    }) + '\n',
  },
];

/**
 * 分包里的文件。它们是「另一个 wxapkg」的内容：主包里看不到，
 * 解包时会被解到同一棵目录树的 `pages/coupon/` 下。
 */
export const DEMO_SUBPACKAGE_FILES: DemoFile[] = [
  { name: `${SUBPACKAGE_ROOT}/index.js`, content: couponJs },
  { name: `${SUBPACKAGE_ROOT}/index.wxml`, content: couponWxml },
  { name: `${SUBPACKAGE_ROOT}/index.json`, content: couponJson },
];

/** 解包工具最终呈现的合并目录树：主包 + 分包 */
export const DEMO_MERGED_FILES: DemoFile[] = [...DEMO_FILES, ...DEMO_SUBPACKAGE_FILES];

export const DEMO_TREE_ORDER = [
  'app.js',
  'app.json',
  'app.wxss',
  'app-config.json',
  'app-service.js',
  'project.config.json',
  'sitemap.json',
  'pages/index/index.js',
  'pages/index/index.wxml',
  'pages/index/index.json',
  'pages/menu/menu.js',
  'pages/menu/menu.wxml',
  'pages/menu/menu.json',
  'pages/order/order.js',
  'pages/user/user.js',
  'utils/crypto.js',
  'utils/util.js',
  // 分包里的页面：解包工具会把分包的 wxapkg 也解到同一棵目录树里
  `${SUBPACKAGE_ROOT}/index.js`,
  `${SUBPACKAGE_ROOT}/index.wxml`,
  `${SUBPACKAGE_ROOT}/index.json`,
];
