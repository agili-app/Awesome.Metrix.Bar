import { fileURLToPath } from "node:url";
import { voidPlugin } from "void";
import { voidReact } from "@void/react/plugin";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import pandacss from "@pandacss/vite";
import { defineConfig } from "vite-plus";
import { designPlugin } from "./scripts/design-plugin.ts";
import { registryPlugin, staticOutputPlugin } from "./scripts/registry-plugin.ts";
import voidConfig from "./void.config.ts";

export default defineConfig({
  server: { port: 2937, strictPort: true },
  preview: { port: 2937, strictPort: true },
  plugins: process.env.VITEST
    ? []
    : [
        registryPlugin(),
        designPlugin(),
        pandacss(),
        paraglideVitePlugin({ project: "./project.inlang" }),
        voidPlugin(),
        voidReact(),
        staticOutputPlugin({
          name: voidConfig.cloudflare?.name ?? "awesome-metrix-bar",
          compatibilityDate: voidConfig.cloudflare?.compatibility_date ?? "2026-11-04",
          workersDev: voidConfig.cloudflare?.workers_dev ?? false,
          previewUrls: voidConfig.cloudflare?.preview_urls ?? false,
        }),
      ],
  environments: {
    client: {
      build: {
        rollupOptions: {
          input: {
            app: fileURLToPath(new URL("./src/client/app.ts", import.meta.url).href),
          },
        },
      },
    },
    void_worker: {
      build: { sourcemap: true },
      optimizeDeps: {
        include: [
          "@ui-sdk/react/button",
          "@ui-sdk/react/command",
          "@ui-sdk/react/dialog",
          "@ui-sdk/react/field",
          "@ui-sdk/react/input",
          "@ui-sdk/react/menu",
          "@ui-sdk/react/select",
          "@ui-sdk/react/toggle",
        ],
      },
    },
  },
  lint: {
    ignorePatterns: [
      ".cache/**",
      ".generated/**",
      ".void/**",
      "public/**",
      "styled-system/**",
      "src/paraglide/**",
      "dist/**",
    ],
    options: { typeAware: true, typeCheck: true },
  },
  fmt: {
    ignorePatterns: [
      ".cache/**",
      ".generated/**",
      ".void/**",
      ".void-wrangler.jsonc",
      "public/**",
      "styled-system/**",
      "src/paraglide/**",
      "dist/**",
      "pnpm-lock.yaml",
    ],
  },
  test: {
    globalSetup: ["./scripts/test-setup.ts"],
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          include: ["tests/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "webmcp",
          environment: "jsdom",
          include: ["src/client/**/*.test.ts"],
        },
      },
    ],
  },
});
