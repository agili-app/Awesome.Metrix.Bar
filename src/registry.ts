export const INDEX_PATH = "/dashboards/index.json";
export const RSS_PATH = "/rss.xml";
export const PAGE_CACHE = "public, max-age=60, s-maxage=300";
export const MEDIA_CACHE = "public, max-age=3600, s-maxage=86400";
export const ASSET_CACHE = "public, max-age=31536000, immutable";

export function siteURL(manifest: Pick<Manifest, "registryURL">, path = "/"): string {
  return new URL(path, manifest.registryURL).href;
}

export interface Dashboard {
  id: string;
  name: string;
  file: string;
  protocol_version: string;
  version: string;
  sha256: string;
  description?: string;
  category?: string;
  docs?: string;
  icon?: string;
  license?: string;
  homepage?: string;
  author?: string;
  source?: string;
  [key: string]: unknown;
}

export interface Registry {
  $schema: string;
  schema_version: number;
  id: string;
  name: string;
  dashboards: Dashboard[];
}

export interface Asset {
  url: string;
  sha256: string;
  contentType: string;
}

export interface PreviewAsset {
  path: string;
  width: number;
  height: number;
  contentType: string;
}

export interface PreviewVariant extends PreviewAsset {
  dark?: PreviewAsset;
  alt?: string;
}

export interface DashboardPreview extends PreviewVariant {
  locales?: Record<string, PreviewVariant>;
}

export interface DashboardDescription {
  summary: string;
  overview: string;
  highlights: string[];
  requirements: string;
}

export type LocalizedDashboardDescriptions = Record<string, DashboardDescription>;

export interface Manifest {
  registryURL: string;
  registry: Registry;
  indexETag: string;
  assets: Record<string, Asset>;
  dashboardRepositories: Record<string, string>;
  dashboardPreviews: Record<string, DashboardPreview[]>;
  dashboardDescriptions?: Record<string, LocalizedDashboardDescriptions>;
  dashboardPublishedAt: Record<string, string>;
  dashboardUpdatedAt: Record<string, string>;
  projectStars: Record<string, number | null>;
}
