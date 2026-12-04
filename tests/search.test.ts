import { describe, expect, it } from "vite-plus/test";
import manifest from "../.generated/manifest.json";
import generatedSearch from "../.generated/search.json";
import {
  buildSearchDocuments,
  createSearchEngine,
  encodeSearchText,
  normalizeSearchText,
  searchDocumentSummary,
  type SearchDocument,
} from "../src/search.ts";

describe("full-text search engine", () => {
  it("normalizes accents and tokenizes mixed Latin and CJK text", () => {
    expect(normalizeSearchText("Café ＡＡＰＬ が パ")).toBe("cafe aapl が パ");
    expect(encodeSearchText("Pulse 腾讯 AAPL/USDT 黄历")).toEqual([
      "pulse",
      "腾",
      "讯",
      "aapl",
      "usdt",
      "黄",
      "历",
    ]);
  });

  it("matches generated search.json with manifest dashboards", () => {
    expect(generatedSearch).toEqual(buildSearchDocuments(manifest));
  });

  it("ranks exact and higher-weighted field matches above docs-only mentions", () => {
    const docs: SearchDocument[] = [
      {
        id: "docs-mention",
        name: "General Tool",
        category: "utilities",
        description: "A helper panel.",
        docs: "Works alongside pulse monitoring and crypto tools.",
        author: "alice",
        repository: "alice/general",
        stars: 999,
      },
      {
        id: "desc-mention",
        name: "Ticker",
        category: "finance",
        description: "Pulse style financial ticker.",
        docs: "Setup instructions.",
        author: "bob",
        repository: "bob/ticker",
        stars: 50,
      },
      {
        id: "pulse",
        name: "Pulse",
        category: "finance",
        description: "Market watchlist.",
        docs: "Press + to add symbols.",
        author: "carol",
        repository: "carol/pulse",
        stars: 1,
      },
    ];
    const engine = createSearchEngine(docs);
    const hits = engine.search("pulse");
    expect(hits.map((hit) => hit.document.id)).toEqual(["pulse", "desc-mention", "docs-mention"]);
    expect(hits[0]!.snippet).toBeUndefined();
    expect(hits[2]!.snippet).toContain("pulse");
  });

  it("supports real catalog queries in English, Chinese, cross-field AND, and prefix matching", () => {
    const engine = createSearchEngine(buildSearchDocuments(manifest));

    expect(engine.search("pulse")[0]?.document.id).toBe("pulse");
    expect(engine.search("qbit")[0]?.document.id).toBe("qbittorrent");
    expect(engine.search("calendar")[0]?.document.id).toBe("calendar");
    expect(engine.search("stock")[0]?.document.id).toBe("stock-board");
    expect(engine.search("黄历")[0]?.document.id).toBe("tungshing");
    expect(engine.search("贵金属")[0]?.document.id).toBe("precious-metals");
    expect(engine.search("本机端口")[0]?.document.id).toBe("local-ports");

    const tencentHits = engine.search("腾讯");
    expect(tencentHits.map((hit) => hit.document.id)).toContain("pulse");
    expect(tencentHits.find((hit) => hit.document.id === "pulse")?.snippet).toContain("腾讯");

    const crossField = engine.search("pulse finance");
    expect(crossField[0]?.document.id).toBe("pulse");

    expect(engine.search("   ")).toEqual([]);
    expect(engine.search("nonexistent-xyz-term-999")).toEqual([]);
  });

  it("ranks contiguous CJK phrases ahead of scattered characters", () => {
    const engine = createSearchEngine([
      {
        id: "scattered",
        name: "工具箱",
        category: "utilities",
        description: "黄色主题的历史记录查看器。",
        docs: "",
        author: "a",
        repository: "a/a",
        stars: 100,
      },
      {
        id: "exact-cjk",
        name: "黄历",
        category: "utilities",
        description: "每日农历。",
        docs: "",
        author: "b",
        repository: "b/b",
        stars: 1,
      },
    ]);
    expect(engine.search("黄历").map((hit) => hit.document.id)).toEqual(["exact-cjk", "scattered"]);
  });

  it("indexes localized descriptions for cross-language search and returns locale-matched summaries", () => {
    const engine = createSearchEngine([
      {
        id: "lunar-tool",
        name: "黄历",
        category: "lifestyle",
        description: "Check daily Chinese lunar almanac details from your menu bar.",
        docs: "Runs locally.",
        summaries: {
          en: "Check daily Chinese lunar almanac details from your menu bar.",
          "zh-Hans": "在菜单栏查看每日农历、宜忌与时辰吉凶。",
          ja: "メニューバーで毎日の旧暦と吉凶を確認できます。",
        },
        guides: {
          en: "Displays auspicious hours and lunar dates locally.",
          "zh-Hans": "本机计算每日农历、宜忌与时辰吉凶。",
          ja: "旧暦の日付や吉凶をローカルで計算して表示します。",
        },
        author: "alice",
        repository: "alice/lunar",
        stars: 10,
      },
    ]);

    const enHits = engine.search("almanac", "en");
    expect(enHits[0]?.document.id).toBe("lunar-tool");
    expect(searchDocumentSummary(enHits[0]!.document, "zh-Hans")).toBe(
      "在菜单栏查看每日农历、宜忌与时辰吉凶。",
    );

    const jaSnippetHit = engine.search("ローカル", "ja");
    expect(jaSnippetHit[0]?.document.id).toBe("lunar-tool");
    expect(jaSnippetHit[0]?.snippet).toContain("ローカル");
  });
});
