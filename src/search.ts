import { Document, type DocumentData } from "flexsearch";
import { dashboardIcon, dashboardSummary, sortedDashboards } from "./catalog.ts";
import { normalizeCategory } from "./catalog-controls.ts";
import type { Manifest } from "./registry.ts";

export interface SearchDocument {
  id: string;
  name: string;
  category: string;
  description: string;
  docs: string;
  summaries?: Record<string, string>;
  guides?: Record<string, string>;
  author: string;
  repository: string;
  stars: number | null;
  icon?: string;
}

export interface SearchHit {
  document: SearchDocument;
  score: number;
  snippet?: string;
}

export interface SearchEngine {
  readonly documents: readonly SearchDocument[];
  search(query: string, locale?: string): SearchHit[];
}

export function searchDocumentSummary(document: SearchDocument, locale?: string): string {
  return (locale && document.summaries?.[locale]) || document.description;
}

interface IndexedRecord extends DocumentData {
  id: string;
  name: string;
  category: string;
  author: string;
  repository: string;
  description: string;
  docs: string;
  all: string;
}

type WeightedField = "name" | "id" | "category" | "author" | "repository" | "description" | "docs";

const FIELD_WEIGHTS: readonly { field: WeightedField; weight: number }[] = [
  { field: "name", weight: 120 },
  { field: "id", weight: 100 },
  { field: "category", weight: 60 },
  { field: "author", weight: 50 },
  { field: "repository", weight: 50 },
  { field: "description", weight: 40 },
  { field: "docs", weight: 15 },
];

const WEIGHTED_FIELD_NAMES = FIELD_WEIGHTS.map(({ field }) => field);
const WEIGHT_BY_FIELD = new Map<string, number>(
  FIELD_WEIGHTS.map(({ field, weight }) => [field, weight]),
);

const LATIN_DIACRITICS = /[\u0300-\u036f]/g;
const TOKEN_PATTERN =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[a-z0-9]+/gu;

export function normalizeSearchText(text: string): string {
  // Strip Latin combining marks while recomposing CJK/Japanese voiced kana.
  return text.normalize("NFKD").replace(LATIN_DIACRITICS, "").normalize("NFKC").toLowerCase();
}

export function encodeSearchText(text: string): string[] {
  return normalizeSearchText(text).match(TOKEN_PATTERN) ?? [];
}

export function buildSearchDocuments(manifest: Manifest): SearchDocument[] {
  return sortedDashboards(manifest).map((dashboard) => {
    const repository = manifest.dashboardRepositories[dashboard.id] ?? "";
    const stars = repository ? (manifest.projectStars[repository] ?? null) : null;
    const icon = dashboardIcon(dashboard.icon, manifest);
    const localized = manifest.dashboardDescriptions?.[dashboard.id];
    const entries = localized
      ? Object.entries(localized).sort(([a], [b]) => a.localeCompare(b))
      : [];
    const summaries = entries.length
      ? Object.fromEntries(entries.map(([locale, entry]) => [locale, entry.summary]))
      : undefined;
    const guides = entries.length
      ? Object.fromEntries(
          entries.map(([locale, entry]) => [
            locale,
            [entry.overview, ...entry.highlights, entry.requirements].join(" "),
          ]),
        )
      : undefined;
    return {
      id: dashboard.id,
      name: dashboard.name,
      category: normalizeCategory(dashboard.category),
      description: dashboardSummary(dashboard, manifest, "en") ?? "",
      docs: dashboard.docs ?? "",
      ...(summaries ? { summaries } : {}),
      ...(guides ? { guides } : {}),
      author: dashboard.author ?? "",
      repository,
      stars,
      ...(icon ? { icon } : {}),
    };
  });
}

function joinUniqueText(parts: readonly (string | undefined)[]): string {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const trimmed = part?.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result.join(" ");
}

function extractDocsSnippet(
  docs: string,
  normalizedQuery: string,
  tokens: readonly string[],
): string | undefined {
  const cleaned = docs.replace(/\s+/g, " ").trim();
  if (!cleaned) return undefined;
  const lower = normalizeSearchText(cleaned);
  let matchIndex = normalizedQuery.length >= 2 ? lower.indexOf(normalizedQuery) : -1;
  if (matchIndex === -1) {
    for (const token of tokens) {
      matchIndex = lower.indexOf(token);
      if (matchIndex !== -1) break;
    }
  }
  if (matchIndex === -1) return undefined;
  const maxLength = 120;
  if (cleaned.length <= maxLength) return cleaned;
  let start = Math.max(0, matchIndex - 36);
  if (start > 0) {
    const space = cleaned.indexOf(" ", start);
    if (space !== -1 && space < matchIndex) start = space + 1;
  }
  let end = Math.min(cleaned.length, start + maxLength);
  if (end < cleaned.length) {
    const space = cleaned.lastIndexOf(" ", end);
    if (space > matchIndex + 12) end = space;
  }
  const prefix = start > 0 ? "…" : "";
  const suffix = end < cleaned.length ? "…" : "";
  return `${prefix}${cleaned.slice(start, end).trim()}${suffix}`;
}

function extractBestSnippet(
  document: SearchDocument,
  locale: string | undefined,
  normalizedQuery: string,
  tokens: readonly string[],
): string | undefined {
  const candidates: (string | undefined)[] = [
    locale ? document.guides?.[locale] : undefined,
    document.docs,
    document.guides?.en,
    ...Object.values(document.guides ?? {}),
  ];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    const snippet = extractDocsSnippet(candidate, normalizedQuery, tokens);
    if (snippet) return snippet;
  }
  return undefined;
}

export function createSearchEngine(documents: readonly SearchDocument[]): SearchEngine {
  const limit = Math.max(documents.length, 1);
  const index = new Document<IndexedRecord>({
    document: {
      id: "id",
      index: [
        { field: "all", tokenize: "forward", encoder: encodeSearchText, resolution: 9 },
        ...WEIGHTED_FIELD_NAMES.map((field) => ({
          field,
          tokenize: "forward" as const,
          encoder: encodeSearchText,
          resolution: 9,
        })),
      ],
    },
  });

  interface PreparedDoc {
    document: SearchDocument;
    defaultOrder: number;
    name: string;
    id: string;
    category: string;
    description: string;
    docs: string;
  }

  const byId = new Map<string, PreparedDoc>();
  for (const [defaultOrder, doc] of documents.entries()) {
    const indexedDescription = joinUniqueText([
      doc.description,
      ...Object.values(doc.summaries ?? {}),
    ]);
    const indexedDocs = joinUniqueText([doc.docs, ...Object.values(doc.guides ?? {})]);
    index.add({
      id: doc.id,
      name: doc.name,
      category: doc.category,
      author: doc.author,
      repository: doc.repository,
      description: indexedDescription,
      docs: indexedDocs,
      all: [
        doc.name,
        doc.id,
        doc.category,
        doc.author,
        doc.repository,
        indexedDescription,
        indexedDocs,
      ].join(" "),
    });
    byId.set(doc.id, {
      document: doc,
      defaultOrder,
      name: normalizeSearchText(doc.name),
      id: normalizeSearchText(doc.id),
      category: normalizeSearchText(doc.category),
      description: normalizeSearchText(indexedDescription),
      docs: normalizeSearchText(indexedDocs),
    });
  }

  return {
    documents,
    search(rawQuery: string, locale?: string): SearchHit[] {
      const normalizedQuery = normalizeSearchText(rawQuery).trim();
      const tokens = encodeSearchText(normalizedQuery);
      if (tokens.length === 0) return [];

      const allHits = index.search(normalizedQuery, { index: "all", limit });
      const candidateIds = allHits[0]?.result.map(String) ?? [];
      if (candidateIds.length === 0) return [];

      const scores = new Map<string, number>();
      for (const [rank, id] of candidateIds.entries()) {
        scores.set(id, (candidateIds.length - rank) * 2);
      }

      const addFieldScores = (query: string, multiplier: number) => {
        for (const group of index.search(query, { index: WEIGHTED_FIELD_NAMES, limit })) {
          const weight = group.field ? (WEIGHT_BY_FIELD.get(group.field) ?? 0) : 0;
          if (!weight) continue;
          const total = group.result.length;
          for (const [rank, rawId] of group.result.entries()) {
            const id = String(rawId);
            const current = scores.get(id);
            if (current === undefined) continue;
            const rankBonus = ((total - rank) / Math.max(total, 1)) * (weight * 0.25);
            scores.set(id, current + (weight + rankBonus) * multiplier);
          }
        }
      };

      addFieldScores(normalizedQuery, 1);

      const uniqueTokens = [...new Set(tokens)].slice(0, 8);
      if (uniqueTokens.length > 1) {
        for (const token of uniqueTokens) {
          addFieldScores(token, 0.4);
        }
      }

      const hits: SearchHit[] = [];
      for (const id of candidateIds) {
        const prepared = byId.get(id);
        if (!prepared) continue;
        let score = scores.get(id) ?? 0;
        const nameMatch = prepared.name.includes(normalizedQuery);
        const descMatch = prepared.description.includes(normalizedQuery);
        if (prepared.name === normalizedQuery) score += 300;
        else if (prepared.id === normalizedQuery) score += 280;
        else if (prepared.name.startsWith(normalizedQuery)) score += 140;
        else if (prepared.id.startsWith(normalizedQuery)) score += 120;
        else if (nameMatch) score += 80;
        if (prepared.category === normalizedQuery) score += 90;
        if (descMatch) score += 30;
        if (prepared.docs.includes(normalizedQuery)) score += 12;

        const activeSummary = normalizeSearchText(searchDocumentSummary(prepared.document, locale));
        const hasDirectSummaryHit =
          nameMatch ||
          prepared.id.includes(normalizedQuery) ||
          activeSummary.includes(normalizedQuery) ||
          uniqueTokens.every(
            (token) =>
              prepared.name.includes(token) ||
              prepared.id.includes(token) ||
              activeSummary.includes(token),
          );
        const snippet = hasDirectSummaryHit
          ? undefined
          : extractBestSnippet(prepared.document, locale, normalizedQuery, uniqueTokens);

        hits.push({
          document: prepared.document,
          score,
          ...(snippet ? { snippet } : {}),
        });
      }

      hits.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const orderDiff =
          byId.get(a.document.id)!.defaultOrder - byId.get(b.document.id)!.defaultOrder;
        return (
          orderDiff || (a.document.id < b.document.id ? -1 : a.document.id > b.document.id ? 1 : 0)
        );
      });

      return hits;
    },
  };
}
