import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { generateRegistryArtifacts } from "./registry-plugin.ts";

const root = resolve(import.meta.dirname, "..");

export async function setup(): Promise<void> {
  if (
    existsSync(join(root, ".generated/manifest.json")) &&
    existsSync(join(root, ".generated/search.json")) &&
    existsSync(join(root, ".generated/og.json")) &&
    existsSync(join(root, "public/dashboards/index.json"))
  )
    return;
  await generateRegistryArtifacts();
}
