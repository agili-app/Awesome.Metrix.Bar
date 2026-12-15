import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { Plugin, ViteDevServer } from "vite-plus";
import type { Manifest } from "../src/registry.ts";
import { buildAvatars } from "./build-avatars.ts";
import { buildRegistry } from "./build-registry.ts";

const root = resolve(import.meta.dirname, "..");
const sourcesPath = join(root, "registry/sources.json");
const descriptionsDir = join(root, "registry/descriptions");
const authorsPath = join(root, "src/authors.ts");
const manifestPath = join(root, ".generated/manifest.json");
const searchIndexPath = join(root, ".generated/search.json");
const ogManifestPath = join(root, ".generated/og.json");

function isDescriptionFile(filePath: string): boolean {
  return dirname(filePath) === descriptionsDir && filePath.endsWith(".json");
}

async function loadStaticBuilder(): Promise<typeof import("./build-static.ts")> {
  // Paraglide rewrites its runtime during startup, so keep it out of Vite's config dependencies.
  const builderUrl = new URL("./build-static.ts", import.meta.url);
  return (await import(builderUrl.href)) as typeof import("./build-static.ts");
}

async function generateOgImages(manifest: Manifest): Promise<Record<string, number>> {
  // Paraglide rewrites its runtime during startup, so keep it out of Vite's config dependencies.
  const builderUrl = new URL("./build-og.ts", import.meta.url);
  const { buildOgImages }: typeof import("./build-og.ts") = await import(builderUrl.href);
  await buildOgImages(manifest);
  return JSON.parse(await readFile(ogManifestPath, "utf8")) as Record<string, number>;
}

export async function generateRegistryArtifacts(): Promise<void> {
  const sources: unknown = JSON.parse(await readFile(sourcesPath, "utf8"));
  const [manifest] = await Promise.all([buildRegistry(sources), buildAvatars()]);
  const ogSizes = await generateOgImages(manifest);
  const { buildStaticFiles } = await loadStaticBuilder();
  await buildStaticFiles(manifest, ogSizes);
}

function invalidateManifest(server: ViteDevServer): void {
  for (const environment of Object.values(server.environments)) {
    for (const id of [manifestPath, searchIndexPath, ogManifestPath]) {
      const mod = environment.moduleGraph.getModuleById(id);
      if (mod) environment.moduleGraph.invalidateModule(mod);
    }
  }
  server.ws.send({ type: "full-reload" });
}

export function registryPlugin(): Plugin {
  let skip = false;
  let initialBuild: Promise<void> | undefined;
  let pendingRebuild = Promise.resolve();

  return {
    name: "awesome-metrix-registry",
    enforce: "pre",
    config(_config, env) {
      skip = Boolean(env.isPreview);
    },
    async configResolved() {
      if (skip) return;
      initialBuild ??= generateRegistryArtifacts();
      await initialBuild;
    },
    configureServer(server) {
      if (skip) return;
      server.watcher.add(descriptionsDir);
      const handleChange = (file: string) => {
        const changed = resolve(file);
        const isRegistryInput = changed === sourcesPath || isDescriptionFile(changed);
        if (!isRegistryInput && changed !== authorsPath) return;
        pendingRebuild = pendingRebuild
          .then(async () => {
            let manifest: Manifest;
            if (isRegistryInput) {
              const sources: unknown = JSON.parse(await readFile(sourcesPath, "utf8"));
              manifest = await buildRegistry(sources);
            } else {
              await buildAvatars();
              manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Manifest;
            }
            const ogSizes = await generateOgImages(manifest);
            const { buildStaticFiles } = await loadStaticBuilder();
            await buildStaticFiles(manifest, ogSizes);
            invalidateManifest(server);
          })
          .catch((error: unknown) => {
            server.config.logger.error(
              `[registry] Failed to rebuild after ${changed}: ${error instanceof Error ? error.message : String(error)}`,
            );
          });
      };
      server.watcher.on("change", handleChange);
      server.watcher.on("add", handleChange);
      server.watcher.on("unlink", handleChange);
    },
  };
}

export function staticOutputPlugin(workerSettings: {
  name: string;
  compatibilityDate: string;
  workersDev?: boolean;
  previewUrls?: boolean;
}): Plugin {
  return {
    name: "awesome-metrix-static-output",
    enforce: "post",
    buildApp: {
      order: "post",
      async handler() {
        const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Manifest;
        const { finalizeStaticCloudflareOutput } = await loadStaticBuilder();
        await finalizeStaticCloudflareOutput(root, manifest, workerSettings);
      },
    },
  };
}
