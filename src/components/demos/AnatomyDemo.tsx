import { DemoFrame } from './DemoFrame';

/**
 * 第 1 章的「小程序解剖图」演示。
 *
 * 用一个可点击的分层图，把「视图层 / 逻辑层 / 网络层 / 本地存储」对应到
 * 逆向时实际关注的产物上。
 */

const LAYERS = [
  {
    id: 'view',
    title: '视图层',
    tech: 'WXML + WXSS',
    artifact: '解包后的 *.wxml / *.wxss',
    color: 'var(--info)',
    detail:
      'WXML 是标记语言，逻辑上等价于 HTML，但无法直接替换成 div。逆向时主要关注绑定的 data 字段和事件（bindtap），它们会告诉你数据从哪来、到哪去。',
  },
  {
    id: 'logic',
    title: '逻辑层',
    tech: 'JavaScript（独立线程）',
    artifact: 'app.js / app-service.js / pages/*/*.js',
    color: 'var(--accent)',
    detail:
      '真正跑业务逻辑的地方。签名、加密、请求参数大多在这里生成。解包后最需要读的就是这一层，尤其是被合并进 app-service.js 的那部分。',
  },
  {
    id: 'network',
    title: '网络层',
    tech: 'wx.request / wx.connectSocket',
    artifact: '抓包看到的 HTTP / WebSocket 请求',
    color: 'var(--warning)',
    detail:
      '逻辑层通过 wx.request 发请求。逆向时把这一层和逻辑层对照，就能把「代码里算的」和「线上发的」对上。',
  },
  {
    id: 'storage',
    title: '本地存储',
    tech: 'wx.setStorage / wx.getStorage',
    artifact: '手机里的 Storage 数据',
    color: 'var(--success)',
    detail:
      '登录态、缓存的配置、甚至部分密钥会落在本地。部分调试环境可以直接读到这些值。',
  },
];

export function AnatomyDemo() {
  return (
    <DemoFrame
      title="小程序分层解剖：每一层在逆向里对应什么"
      badge="交互"
      note="点击任意一层，查看它在解包产物和抓包里的对应物。此图为概念示意，实际运行时各层进程/线程划分更细。"
    >
      <div className="anatomy">
        {LAYERS.map((layer) => (
          <details className="anatomy-row" key={layer.id}>
            <summary>
              <span className="anatomy-dot" style={{ background: layer.color }} />
              <span className="anatomy-title">{layer.title}</span>
              <span className="anatomy-tech">{layer.tech}</span>
              <span className="anatomy-artifact">{layer.artifact}</span>
            </summary>
            <p className="anatomy-detail">{layer.detail}</p>
          </details>
        ))}
      </div>
    </DemoFrame>
  );
}
