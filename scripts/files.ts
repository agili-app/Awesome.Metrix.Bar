import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export async function writeAtomic(
  path: string,
  data: Parameters<typeof writeFile>[1],
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, data);
  await rename(temporary, path);
}

export async function pruneDirectory(dir: string, expected: ReadonlySet<string>): Promise<void> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  const staleFiles = entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      join(entry.parentPath, entry.name)
        .slice(dir.length + 1)
        .replaceAll("\\", "/"),
    )
    .filter((relativePath) => !expected.has(relativePath));

  await Promise.all(staleFiles.map((relativePath) => rm(join(dir, relativePath), { force: true })));

  // Walk removed files' ancestors deepest-first so nested empty cache folders disappear too.
  const ancestorDirs = new Set<string>();
  for (const relativePath of staleFiles) {
    let current = dirname(relativePath);
    while (current !== "." && current !== "") {
      ancestorDirs.add(current);
      current = dirname(current);
    }
  }
  const orderedDirs = [...ancestorDirs].sort(
    (left, right) => right.split("/").length - left.split("/").length,
  );
  for (const relativeDir of orderedDirs) {
    const fullDir = join(dir, relativeDir);
    const remaining = await readdir(fullDir).catch(() => []);
    if (remaining.length === 0) {
      await rm(fullDir, { recursive: true, force: true });
    }
  }
}
