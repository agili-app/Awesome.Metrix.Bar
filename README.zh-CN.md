# Awesome.Metrix.Bar

简体中文 · [English](README.md)

适用于 macOS、Windows 和 Linux（实验性支持）的 [Metrix.Bar](https://metrix.bar/) 社区看板合集。将服务器状态、AI 用量、金融行情、网站统计与日常工具直接放到你的菜单栏、刘海屏或桌面小组件中。

## 快速开始

1. **安装 Metrix.Bar**：如尚未安装，可先前往 [metrix.bar](https://metrix.bar/) 获取。
2. **添加此注册表**：在 [awesome.metrix.bar/zh-Hans](https://awesome.metrix.bar/zh-Hans) 点击 **添加注册表**，或在 Metrix.Bar 中打开 **设置 → 注册表** 并粘贴以下地址：

   ```text
   https://awesome.metrix.bar/dashboards/index.json
   ```

3. **浏览并安装看板**：直接在 Metrix.Bar 内浏览安装，或在网站打开任意看板页面查看预览与配置要求，点击 **在 Metrix.Bar 中安装**（也可下载 `.bar` 文件手动导入）。

所需权限与后续版本更新均由你在 Metrix.Bar 中亲自确认。

## 收录看板

前往 [awesome.metrix.bar/zh-Hans](https://awesome.metrix.bar/zh-Hans) 可按关键词搜索、按分类筛选、查看浅色/深色预览图与完整配置步骤，也可通过 [RSS](https://awesome.metrix.bar/rss.xml) 订阅新上架看板。

### AI 与开发工具

| 看板                                                                         | 用途                                                |
| ---------------------------------------------------------------------------- | --------------------------------------------------- |
| [AI Usage](https://awesome.metrix.bar/zh-Hans/dashboards/aiusage)            | 查看 Claude、Codex、Gemini、Grok 与自定义中转站用量 |
| [Tokens](https://awesome.metrix.bar/zh-Hans/dashboards/tokens)               | 监控 Tokens 平台上的 AI 编程用量与每日花费          |
| [Vibe Usage](https://awesome.metrix.bar/zh-Hans/dashboards/vibe-usage)       | 追踪 AI 花费与 Token 用量                           |
| [TokenBar](https://awesome.metrix.bar/zh-Hans/dashboards/token-bar)          | 用点阵屏查看 AI 订阅与中转站限额                    |
| [Codex Resets](https://awesome.metrix.bar/zh-Hans/dashboards/codex-resets)   | 追踪 Codex 额度重置公告与提醒                       |
| [AGY Resets](https://awesome.metrix.bar/zh-Hans/dashboards/agy-resets)       | 追踪 Antigravity 额度重置公告与提醒                 |
| [Antigravity](https://awesome.metrix.bar/zh-Hans/dashboards/antigravity)     | 监控多个 Antigravity CLI 账号的配额与重置倒计时     |
| [Magpie](https://awesome.metrix.bar/zh-Hans/dashboards/magpie)               | 通过 Magpie 切换 Agent 模型并查看额度               |
| [本机端口](https://awesome.metrix.bar/zh-Hans/dashboards/local-ports)        | 搜索本机监听端口与对应进程（macOS）                 |
| [GitHub 热门](https://awesome.metrix.bar/zh-Hans/dashboards/github-trending) | 按今日/本周与语言浏览 GitHub Trending 热门仓库      |

### 服务器与网络

| 看板                                                                     | 用途                                                |
| ------------------------------------------------------------------------ | --------------------------------------------------- |
| [Komari](https://awesome.metrix.bar/zh-Hans/dashboards/komari)           | 用 Komari 监控多台服务器状态、带宽与负载            |
| [Beszel](https://awesome.metrix.bar/zh-Hans/dashboards/beszel)           | 监控自托管 Beszel 服务器、容器与告警                |
| [Nezha](https://awesome.metrix.bar/zh-Hans/dashboards/nezha)             | 监控哪吒 V2 服务器、服务探测、流量与告警            |
| [网络诊断雷达](https://awesome.metrix.bar/zh-Hans/dashboards/net)        | 检测出口 IP、代理延迟、DNS 及流媒体与 AI 服务可用性 |
| [Domain.Pizza](https://awesome.metrix.bar/zh-Hans/dashboards/domain)     | 跟踪域名到期日，查询 WHOIS、各地 DNS 记录和报价     |
| [Speedtest](https://awesome.metrix.bar/zh-Hans/dashboards/speedtest)     | 测试到 Cloudflare 的上下行速率、延迟和抖动          |
| [站点状态](https://awesome.metrix.bar/zh-Hans/dashboards/site-status)    | 本机直测最多 8 个网站或内网地址的在线状态与延迟     |
| [SSL 证书到期](https://awesome.metrix.bar/zh-Hans/dashboards/ssl-expiry) | 监控最多 8 个域名的 SSL/TLS 证书到期日与预警        |

### 网站统计与短链

| 看板                                                                   | 用途                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------- |
| [Umami](https://awesome.metrix.bar/zh-Hans/dashboards/umami)           | 用 Umami 查看网站流量与统计                                |
| [Plausible](https://awesome.metrix.bar/zh-Hans/dashboards/plausible)   | 用 Plausible 查看网站访问数据                              |
| [PostHog](https://awesome.metrix.bar/zh-Hans/dashboards/posthog)       | 用 PostHog 追踪产品分析与事件                              |
| [Rybbit](https://awesome.metrix.bar/zh-Hans/dashboards/rybbit)         | 用 Rybbit 查看网站访问统计                                 |
| [Sink](https://awesome.metrix.bar/zh-Hans/dashboards/sink)             | 查看 Sink 短链访问量与统计数据                             |
| [Dub](https://awesome.metrix.bar/zh-Hans/dashboards/dub)               | 追踪 Dub 短链点击、线索与转化                              |
| [S.EE](https://awesome.metrix.bar/zh-Hans/dashboards/see)              | 查看 S.EE 用量并快捷分享短链、文本和文件                   |
| [Cloudflare](https://awesome.metrix.bar/zh-Hans/dashboards/cloudflare) | 监控 Cloudflare 流量、网站分析、Workers 用量与官方用量费用 |

### 金融与行情

| 看板                                                                    | 用途                                     |
| ----------------------------------------------------------------------- | ---------------------------------------- |
| [Pulse](https://awesome.metrix.bar/zh-Hans/dashboards/pulse)            | 查看股票与加密货币自选及分时走势         |
| [行情看板](https://awesome.metrix.bar/zh-Hans/dashboards/stock-board)   | 查看美股、港股与 A 股自选行情及分时/日 K |
| [贵金属](https://awesome.metrix.bar/zh-Hans/dashboards/precious-metals) | 查看国际与上海金银铂钯行情及汇率         |

### 效率与实用工具

| 看板                                                                     | 用途                                                           |
| ------------------------------------------------------------------------ | -------------------------------------------------------------- |
| [TRMNL](https://awesome.metrix.bar/zh-Hans/dashboards/trmnl-bar)         | 连接 TRMNL 服务端或镜像已有设备屏幕                            |
| [订阅提醒](https://awesome.metrix.bar/zh-Hans/dashboards/subscriptions)  | 本机记录订阅与续费日期，到期前自动提醒                         |
| [日历](https://awesome.metrix.bar/zh-Hans/dashboards/calendar)           | 在菜单栏查看今日日期并浏览月历                                 |
| [黄历](https://awesome.metrix.bar/zh-Hans/dashboards/tungshing)          | 查看每日农历、宜忌与时辰吉凶                                   |
| [Bark](https://awesome.metrix.bar/zh-Hans/dashboards/bark)               | 按分组阅读 Bark 推送，优先查看紧急未读消息                     |
| [Sonos](https://awesome.metrix.bar/zh-Hans/dashboards/sonos)             | 控制 Sonos 播放、音量和房间分组                                |
| [TeslaMate](https://awesome.metrix.bar/zh-Hans/dashboards/teslamate)     | 通过 TeslaMate 查看车辆状态和充电进度                          |
| [TempMail.Best](https://awesome.metrix.bar/zh-Hans/dashboards/tempmail)  | 生成临时邮箱、查收邮件并一键复制验证码                         |
| [qBittorrent](https://awesome.metrix.bar/zh-Hans/dashboards/qbittorrent) | 监控 qBittorrent 下载上传、管理队列并拖拽添加种子              |
| [SteveFans](https://awesome.metrix.bar/zh-Hans/dashboards/stevefans)     | 查看 X 粉丝数变化与 14 天趋势图                                |
| [黑燕翻译](https://awesome.metrix.bar/zh-Hans/dashboards/hy-translate)   | 翻译划词、截图与输入的文本                                     |
| [免费游戏](https://awesome.metrix.bar/zh-Hans/dashboards/free-games)     | 追踪 Epic、Steam、GOG、itch.io 等多平台限免游戏                |
| [声笺](https://awesome.metrix.bar/zh-Hans/dashboards/dictation)          | 在本机离线听写中英文，支持个人热词、行业词库与可选 AI 纠错     |
| [TinyKoe](https://awesome.metrix.bar/zh-Hans/dashboards/tinykoe)         | 按键语音听写，自带 Gemini、豆包 ASR 或 OpenAI 密钥且零原文落盘 |

## 用 AI 助手挑选看板

如果你想让 AI 助手按需求推荐看板或核对前置配置，可以直接把 [llms.txt](https://awesome.metrix.bar/llms.txt)（目录概览）或 [llms-full.txt](https://awesome.metrix.bar/llms-full.txt)（完整配置说明与安装链接）发给它。支持 Agent Skill 的助手也可以通过 [技能索引](https://awesome.metrix.bar/.well-known/agent-skills/index.json) 自动发现本目录。

## 提交看板

做了好用的看板想分享给大家？

- **最简单的方式**：[提交 Issue](https://github.com/agili-app/Awesome.Metrix.Bar/issues/new) 并附上你的看板仓库地址。
- **提交 Pull Request**：按照 [AGENTS.md](AGENTS.md) 中的收录要求直接更新 [registry/sources.json](registry/sources.json)。

本地开发、校验与部署等维护文档见 [AGENTS.md](AGENTS.md)。

## 许可证

本仓库采用 [Apache-2.0](LICENSE) 许可证。各看板沿用其上游仓库许可证；`UNLICENSED` 表示上游仓库未声明许可证。
