import { compare, parse } from "semver";
import { z } from "zod";
import inlangSettings from "../project.inlang/settings.json" with { type: "json" };

export const MAX_PREVIEWS = 6;

const previewLocales = inlangSettings.locales.filter(
  (locale) => locale !== inlangSettings.baseLocale,
) as [string, ...string[]];

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const httpsURL = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
}, "URL must not contain credentials");
export function isBarPath(value: string): boolean {
  return (
    value.endsWith(".bar") &&
    !/[\p{Cc}\\?#:]/u.test(value) &&
    value.split("/").every((part) => part && part !== "." && part !== "..")
  );
}

const barPath = z.string().refine(isBarPath, "Invalid source path");
const repository = z.string().regex(/^[\w.-]+\/[\w.-]+$/);
const digest = z
  .hash("sha256")
  .refine((value) => value === value.toLowerCase(), "SHA-256 must be lowercase");
const pin = z.strictObject({ url: httpsURL, sha256: digest });
const tool = pin.omit({ sha256: true });
const previewAlt = z.string().trim().min(1).max(140).optional();
const previewVariantShape = {
  url: httpsURL,
  darkUrl: httpsURL.optional(),
  alt: previewAlt,
};
const previewLocaleVariant = z.strictObject(previewVariantShape);
const previewObject = z.strictObject({
  ...previewVariantShape,
  locales: z.partialRecord(z.enum(previewLocales), previewLocaleVariant).optional(),
});
const preview = z.union([
  httpsURL.transform((url): z.infer<typeof previewObject> => ({ url })),
  previewObject,
]);
const release = z.strictObject({
  commit: z.string().regex(/^[a-f0-9]{40}$/, "Release must pin a full commit"),
  version: z.string().refine(
    (value) => {
      const version = parse(value);
      // semver's normalized version omits build metadata.
      return (
        version !== null &&
        value === `${version.version}${version.build.length ? `+${version.build.join(".")}` : ""}`
      );
    },
    { message: "Invalid SemVer", abort: true },
  ),
  sha256: digest,
  repository: repository.optional(),
  path: barPath.optional(),
  icon: pin.extend({ contentType: z.string().startsWith("image/") }).optional(),
});
const source = z.strictObject({
  id,
  repository,
  path: barPath,
  author: z.string().min(1),
  license: z.string().min(1),
  addedAt: z.iso.datetime({ offset: true }),
  previews: z
    .array(preview)
    .max(MAX_PREVIEWS)
    .superRefine((items, ctx) => {
      const seenByLocale = new Map<string, Set<string>>();
      const checkVariant = (
        localeKey: string,
        variant: { url: string; darkUrl?: string },
        basePath: (string | number)[],
      ) => {
        let seen = seenByLocale.get(localeKey);
        if (!seen) {
          seen = new Set<string>();
          seenByLocale.set(localeKey, seen);
        }
        if (seen.has(variant.url)) {
          ctx.addIssue({
            code: "custom",
            path: [...basePath, "url"],
            message: "Duplicate preview URL",
          });
        }
        seen.add(variant.url);
        if (variant.darkUrl) {
          if (variant.darkUrl === variant.url) {
            ctx.addIssue({
              code: "custom",
              path: [...basePath, "darkUrl"],
              message: "Dark preview URL duplicates default URL",
            });
          } else if (seen.has(variant.darkUrl)) {
            ctx.addIssue({
              code: "custom",
              path: [...basePath, "darkUrl"],
              message: "Duplicate preview URL",
            });
          }
          seen.add(variant.darkUrl);
        }
      };
      for (const [index, item] of items.entries()) {
        checkVariant("default", item, [index]);
        for (const [locale, variant] of Object.entries(item.locales ?? {})) {
          if (variant) checkVariant(locale, variant, [index, "locales", locale]);
        }
      }
    })
    .optional(),
  releases: z
    .array(release)
    .min(1)
    .superRefine((releases, ctx) => {
      for (const [index, current] of releases.entries()) {
        const previous = releases[index - 1];
        if (!previous) continue;
        const order = compare(current.version, previous.version);
        if (order < 0) {
          ctx.addIssue({ code: "custom", path: [index, "version"], message: "Version rollback" });
        } else if (order === 0 && current.sha256 !== previous.sha256) {
          ctx.addIssue({
            code: "custom",
            path: [index, "sha256"],
            message: "Same version has different bytes",
          });
        }
      }
    }),
});
const sources = z.strictObject({
  registry: z.strictObject({
    id,
    name: z.string().min(1),
    origin: httpsURL.refine((value) => new URL(value).origin === value, "Expected an HTTPS origin"),
  }),
  tools: z.strictObject({ builder: tool, schema: tool }),
  dashboards: z.array(source).superRefine((dashboards, ctx) => {
    const ids = new Set<string>();
    for (const [index, dashboard] of dashboards.entries()) {
      if (ids.has(dashboard.id)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "id"],
          message: `Invalid or duplicate source id: ${dashboard.id}`,
        });
      }
      ids.add(dashboard.id);
    }
  }),
});

export const idSchema = id;
export const digestSchema = digest;
export const releaseSchema = release;
export type Pin = z.infer<typeof pin>;
export type Preview = z.infer<typeof preview>;
export type Release = z.infer<typeof release>;
export type Source = z.infer<typeof source>;

export function validateSources(config: unknown) {
  return sources.parse(config);
}
