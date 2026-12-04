# Awesome.Metrix.Bar

简体中文 · [English](README.md)

适用于 macOS、Windows 和 Linux（实验性支持）的 [Metrix.Bar](https://metrix.bar/) 社区看板注册表，全部看板见 [awesome.metrix.bar](https://awesome.metrix.bar/)。

使用语言选择器可切换英文、简体中文、繁体中文、日语、韩语、法语、西班牙语、德语和葡萄牙语。看板介绍和配置说明保留上游原文。

## 安装看板

在网站上点击 **Add registry**，或在 Metrix.Bar 的 **Settings → Registries** 中粘贴：

```text
https://awesome.metrix.bar/dashboards/index.json
```

然后打开看板页面，按说明完成配置，点击 **Install**。所需权限和每次更新都由你在 Metrix.Bar 中确认。

## 看板

| 看板                                                                       | 用途                    |
| -------------------------------------------------------------------------- | ----------------------- |
| [`komari`](https://awesome.metrix.bar/dashboards/komari)                   | 服务器监控              |
| [`tokens`](https://awesome.metrix.bar/dashboards/tokens)                   | AI 编程用量             |
| [`tungshing`](https://awesome.metrix.bar/dashboards/tungshing)             | 农历黄历                |
| [`pulse`](https://awesome.metrix.bar/dashboards/pulse)                     | 股票与加密货币          |
| [`codex-resets`](https://awesome.metrix.bar/dashboards/codex-resets)       | Codex 额度重置          |
| [`calendar`](https://awesome.metrix.bar/dashboards/calendar)               | 月历                    |
| [`local-ports`](https://awesome.metrix.bar/dashboards/local-ports)         | 本机端口与进程（macOS） |
| [`stock-board`](https://awesome.metrix.bar/dashboards/stock-board)         | 股票报价与走势          |
| [`stevefans`](https://awesome.metrix.bar/dashboards/stevefans)             | X 粉丝数                |
| [`magpie`](https://awesome.metrix.bar/dashboards/magpie)                   | Agent 模型与额度        |
| [`nezha`](https://awesome.metrix.bar/dashboards/nezha)                     | 哪吒 V2 监控            |
| [`antigravity`](https://awesome.metrix.bar/dashboards/antigravity)         | Antigravity CLI 账号    |
| [`trmnl-bar`](https://awesome.metrix.bar/dashboards/trmnl-bar)             | TRMNL 屏幕与镜像设备    |
| [`agy-resets`](https://awesome.metrix.bar/dashboards/agy-resets)           | Antigravity 额度重置    |
| [`beszel`](https://awesome.metrix.bar/dashboards/beszel)                   | Beszel 服务器监控       |
| [`tempmail`](https://awesome.metrix.bar/dashboards/tempmail)               | 临时邮箱与验证码        |
| [`precious-metals`](https://awesome.metrix.bar/dashboards/precious-metals) | 贵金属行情              |
| [`qbittorrent`](https://awesome.metrix.bar/dashboards/qbittorrent)         | qBittorrent 传输与队列  |
| [`subscriptions`](https://awesome.metrix.bar/dashboards/subscriptions)     | 订阅与续费提醒          |
| [`umami`](https://awesome.metrix.bar/dashboards/umami)                     | Umami 网站统计          |
| [`plausible`](https://awesome.metrix.bar/dashboards/plausible)             | Plausible 网站统计      |
| [`posthog`](https://awesome.metrix.bar/dashboards/posthog)                 | PostHog 产品分析        |
| [`rybbit`](https://awesome.metrix.bar/dashboards/rybbit)                   | Rybbit 网站统计         |
| [`sink`](https://awesome.metrix.bar/dashboards/sink)                       | Sink 短链与统计         |
| [`dub`](https://awesome.metrix.bar/dashboards/dub)                         | Dub 短链与统计          |
| [`aiusage`](https://awesome.metrix.bar/dashboards/aiusage)                 | AI 订阅配额与中转站用量 |
| [`see`](https://awesome.metrix.bar/dashboards/see)                         | S.EE 短链与分享         |
| [`net`](https://awesome.metrix.bar/dashboards/net)                         | 网络诊断与服务可用性    |
| [`vibe-usage`](https://awesome.metrix.bar/dashboards/vibe-usage)           | AI 花费与用量           |

每个看板页面还列出界面预览（如有）、作者、版本、许可证和配置说明。目录按仓库 Star 数除以本站收录的看板数降序排列。徽章显示 Star 总数，并链接到仓库。可通过 [RSS](https://awesome.metrix.bar/rss.xml) 订阅新上架看板。

## 通过 Agent 使用

Agent 可以通过 [llms.txt](https://awesome.metrix.bar/llms.txt)、[完整配置说明](https://awesome.metrix.bar/llms-full.txt)、[Agent Skill](https://awesome.metrix.bar/.well-known/agent-skills/index.json) 和 [API 目录](https://awesome.metrix.bar/.well-known/api-catalog) 浏览看板。向目录或看板页面发送 `Accept: text/markdown`，即可获得对应语言的 Markdown 内容。

在支持 WebMCP 的浏览器中，UI SDK 提供 `snapshot`、`query` 和 `act`，用于 **Add registry**、**Install** 和 **Download**。安装链接会打开 Metrix.Bar，所需权限和更新仍由你在应用中确认。

## 贡献

可以在 Issue 中提供看板的上游地址，或提交修改 [registry/sources.json](registry/sources.json) 的 Pull Request。请保留上游作者、许可证、原始字节和发布历史，具体要求见 [AGENTS.md](AGENTS.md)。修改文档时同步更新两份 README。

## 开发

使用 [Vite+](https://viteplus.dev/guide/)、Node.js 24（24.22.0+）和 pnpm 12。

```sh
vp install --frozen-lockfile
vp run verify
vp run dev
```

开发服务器地址为 `http://localhost:2937/`。界面翻译位于 `messages/<locale>.json`，Paraglide 会在开发和构建时编译消息。修改翻译后，单独运行检查前可先执行 `vp run messages:build`。

项目 Star 在构建时刷新，本地缓存位于 `.cache/projects/`，有效期为 24 小时。设置 `GH_TOKEN` 可使用 GitHub 认证请求，CI 使用内置令牌。请求失败时沿用缓存；无可用数据时显示 `—` 并排在最后。线上目录随部署更新。

## 部署

```sh
vp run deploy:dry-run
vp run deploy
```

## 许可证

[Apache-2.0](LICENSE)。各看板保留其上游许可证；`UNLICENSED` 表示上游仓库未声明许可证。
