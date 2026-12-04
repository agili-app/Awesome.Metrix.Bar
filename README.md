# Awesome.Metrix.Bar

[简体中文](README.zh-CN.md) · English

A community registry of dashboards for [Metrix.Bar](https://metrix.bar/) on macOS, Windows, and Linux (experimental). Browse them all at [awesome.metrix.bar](https://awesome.metrix.bar/).

Use the language picker to browse in English, Simplified or Traditional Chinese, Japanese, Korean, French, Spanish, German, or Portuguese. Dashboard descriptions and setup notes keep their original language.

## Install a dashboard

Choose **Add registry** on the site, or paste this URL into Metrix.Bar's **Settings → Registries**:

```text
https://awesome.metrix.bar/dashboards/index.json
```

Then open a dashboard's page, follow its setup notes, and choose **Install**. You confirm the requested permissions and each update in Metrix.Bar.

## Dashboards

| Dashboard                                                                  | Use it for                        |
| -------------------------------------------------------------------------- | --------------------------------- |
| [`komari`](https://awesome.metrix.bar/dashboards/komari)                   | Server monitoring                 |
| [`tokens`](https://awesome.metrix.bar/dashboards/tokens)                   | AI coding usage                   |
| [`tungshing`](https://awesome.metrix.bar/dashboards/tungshing)             | Chinese lunar almanac             |
| [`pulse`](https://awesome.metrix.bar/dashboards/pulse)                     | Stocks and cryptocurrency         |
| [`codex-resets`](https://awesome.metrix.bar/dashboards/codex-resets)       | Codex quota resets                |
| [`calendar`](https://awesome.metrix.bar/dashboards/calendar)               | Monthly calendar                  |
| [`local-ports`](https://awesome.metrix.bar/dashboards/local-ports)         | Local ports and processes (macOS) |
| [`stock-board`](https://awesome.metrix.bar/dashboards/stock-board)         | Stock quotes and charts           |
| [`stevefans`](https://awesome.metrix.bar/dashboards/stevefans)             | X followers                       |
| [`magpie`](https://awesome.metrix.bar/dashboards/magpie)                   | Agent models and allowances       |
| [`nezha`](https://awesome.metrix.bar/dashboards/nezha)                     | Nezha V2 monitoring               |
| [`antigravity`](https://awesome.metrix.bar/dashboards/antigravity)         | Antigravity CLI accounts          |
| [`trmnl-bar`](https://awesome.metrix.bar/dashboards/trmnl-bar)             | TRMNL screens and devices         |
| [`agy-resets`](https://awesome.metrix.bar/dashboards/agy-resets)           | Antigravity quota resets          |
| [`beszel`](https://awesome.metrix.bar/dashboards/beszel)                   | Beszel server monitoring          |
| [`tempmail`](https://awesome.metrix.bar/dashboards/tempmail)               | Temporary email inbox             |
| [`precious-metals`](https://awesome.metrix.bar/dashboards/precious-metals) | Precious metals quotes            |
| [`qbittorrent`](https://awesome.metrix.bar/dashboards/qbittorrent)         | qBittorrent transfers and queue   |
| [`subscriptions`](https://awesome.metrix.bar/dashboards/subscriptions)     | Subscription renewal reminders    |
| [`umami`](https://awesome.metrix.bar/dashboards/umami)                     | Umami web analytics               |
| [`plausible`](https://awesome.metrix.bar/dashboards/plausible)             | Plausible web analytics           |
| [`posthog`](https://awesome.metrix.bar/dashboards/posthog)                 | PostHog product analytics         |
| [`rybbit`](https://awesome.metrix.bar/dashboards/rybbit)                   | Rybbit web analytics              |
| [`sink`](https://awesome.metrix.bar/dashboards/sink)                       | Sink short links and analytics    |
| [`dub`](https://awesome.metrix.bar/dashboards/dub)                         | Dub short links and analytics     |
| [`aiusage`](https://awesome.metrix.bar/dashboards/aiusage)                 | AI quotas and custom relay usage  |
| [`see`](https://awesome.metrix.bar/dashboards/see)                         | S.EE short links and shares       |
| [`net`](https://awesome.metrix.bar/dashboards/net)                         | Network diagnostics and services  |
| [`vibe-usage`](https://awesome.metrix.bar/dashboards/vibe-usage)           | AI spend and token usage          |

Each dashboard page lists its previews (when available), author, version, license, and setup notes. Catalog order uses each repository’s GitHub stars divided by its number of listed dashboards. Badges show total stars and link to the repository. Subscribe to newly listed dashboards with the [RSS feed](https://awesome.metrix.bar/rss.xml).

## Use with agents

Agents can browse the catalog through [llms.txt](https://awesome.metrix.bar/llms.txt), [complete setup notes](https://awesome.metrix.bar/llms-full.txt), an [Agent Skill](https://awesome.metrix.bar/.well-known/agent-skills/index.json), and the [API catalog](https://awesome.metrix.bar/.well-known/api-catalog). Send `Accept: text/markdown` to a catalog or dashboard page for Markdown in its selected language.

In browsers supporting WebMCP, UI SDK exposes `snapshot`, `query`, and `act` for **Add registry**, **Install**, and **Download**. Installation opens Metrix.Bar, where you confirm permissions and updates.

## Contribute

Open an issue with the dashboard's upstream URL, or send a pull request that updates [registry/sources.json](registry/sources.json). Keep upstream authors, licenses, original bytes, and release history intact; the requirements are in [AGENTS.md](AGENTS.md). Keep both READMEs in sync.

## Development

Use [Vite+](https://viteplus.dev/guide/) with Node.js 24 (24.22.0+) and pnpm 12.

```sh
vp install --frozen-lockfile
vp run verify
vp run dev
```

The development server runs at `http://localhost:2937/`. Translate UI text in `messages/<locale>.json`; Paraglide compiles messages during development and builds. Run `vp run messages:build` before standalone checks after editing translations.

Project stars refresh during builds with a 24-hour local cache in `.cache/projects/`. Set `GH_TOKEN` for authenticated GitHub requests; CI uses its built-in token. Failed requests keep cached counts; unavailable counts show `—` and sort last. The live catalog updates on deployment.

## Deployment

```sh
vp run deploy:dry-run
vp run deploy
```

## License

[Apache-2.0](LICENSE). Each dashboard keeps its upstream license; `UNLICENSED` means the upstream repository declares none.
