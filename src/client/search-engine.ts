import defaultDocuments from "../../.generated/search.json";
import { createSearchEngine, type SearchDocument, type SearchEngine } from "../search.ts";

let defaultEngine: SearchEngine | undefined;

export function getDefaultSearchDocuments(): readonly SearchDocument[] {
  return defaultDocuments as SearchDocument[];
}

export function getSearchEngine(documents?: readonly SearchDocument[]): SearchEngine {
  if (documents) return createSearchEngine(documents);
  return (defaultEngine ??= createSearchEngine(getDefaultSearchDocuments()));
}
