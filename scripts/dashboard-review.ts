import { execFile, execFileSync } from "node:child_process";
import { appendFile, mkdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { isDeepStrictEqual, parseArgs, promisify } from "node:util";
import { z } from "zod";
import { digestSchema, idSchema, releaseSchema, validateSources } from "./config.ts";
import type { Release, Source } from "./config.ts";
import { download } from "./download.ts";
import { writeAtomic } from "./files.ts";
import { runConcurrently } from "./http.ts";
import { sourceURL } from "./registry.ts";
import { verifyHistory } from "./verify-history.ts";

const execFileAsync = promisify(execFile);

const MAX_INLINE_ICON_BYTES = 256 * 1024;
const MAX_DIFF_BUFFER_BYTES = 16 * 1024 * 1024;
const BOT_LOGIN = "github-actions[bot]";

const severitySchema = z.enum(["low", "medium", "high", "critical"]);
const riskSchema = z.enum(["none", "low", "medium", "high", "critical"]);
const decisionSchema = z.enum(["approve", "reject"]);

const findingSchema = z.strictObject({
  category: z.string().trim().min(1).max(80),
  severity: severitySchema,
  evidence: z.string().trim().min(1).max(400),
  detail: z.string().trim().min(1).max(600),
});

const dashboardVerdictSchema = z.strictObject({
  id: idSchema,
  sha256: digestSchema,
  decision: decisionSchema,
  risk: riskSchema,
  summary: z.string().trim().min(1).max(600),
  findings: z.array(findingSchema).max(20).default([]),
  notes: z
    .string()
    .trim()
    .max(400)
    .nullish()
    .transform((value) => (value ? value : undefined)),
});

const reviewVerdictSchema = z.strictObject({
  dashboards: z.array(dashboardVerdictSchema),
});

const candidateSchema = z.strictObject({
  id: idSchema,
  repository: z.string().min(1),
  path: z.string().min(1),
  author: z.string().min(1),
  license: z.string().min(1),
  previous: releaseSchema,
  next: releaseSchema,
  compareUrl: z.url({ protocol: /^https$/ }),
  previousFile: z.string().min(1),
  nextFile: z.string().min(1),
  diffFile: z.string().min(1),
  previousBytes: z.number().int().nonnegative(),
  nextBytes: z.number().int().nonnegative(),
  diffLines: z.number().int().nonnegative(),
  iconChanged: z.boolean(),
  iconFile: z.string().min(1).optional(),
});

const reviewBundleSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedAt: z.iso.datetime({ offset: true }),
  baseCommit: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .optional(),
  candidates: z.array(candidateSchema),
});

const rawReviewResultSchema = z.strictObject({
  success: z.boolean(),
  outcome: z.string().optional(),
  response: z.string(),
});

const evaluationOutcomeSchema = z.enum(["approved", "security_rejected", "review_error"]);

const candidateEvaluationSchema = z.strictObject({
  candidate: candidateSchema,
  outcome: evaluationOutcomeSchema,
  risk: z.enum(["none", "low", "medium", "high", "critical", "unknown"]),
  summary: z.string().min(1),
  findings: z.array(findingSchema),
  notes: z.string().optional(),
  reason: z.string().optional(),
});

export type ReviewSeverity = z.infer<typeof severitySchema>;
export type ReviewRisk = z.infer<typeof riskSchema>;
export type ReviewFinding = z.infer<typeof findingSchema>;
export type DashboardVerdict = z.infer<typeof dashboardVerdictSchema>;
export type ReviewVerdict = z.infer<typeof reviewVerdictSchema>;
export type ReviewCandidate = z.infer<typeof candidateSchema>;
export type ReviewBundle = z.infer<typeof reviewBundleSchema>;
export type RawReviewResult = z.infer<typeof rawReviewResultSchema>;
export type CandidateOutcome = z.infer<typeof evaluationOutcomeSchema>;
export type CandidateEvaluation = z.infer<typeof candidateEvaluationSchema>;

export interface ReviewEvaluation {
  reviewError?: string;
  results: CandidateEvaluation[];
  approved: CandidateEvaluation[];
  rejected: CandidateEvaluation[];
  securityRejected: CandidateEvaluation[];
  reviewFailed: CandidateEvaluation[];
}

export interface ExtractedCandidate {
  source: Source;
  previous: Release;
  next: Release;
  compareUrl: string;
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function compareURL(source: Source, previous: Release, next: Release): string {
  const prevRepo = previous.repository ?? source.repository;
  const nextRepo = next.repository ?? source.repository;
  if (prevRepo === nextRepo) {
    return `https://github.com/${nextRepo}/compare/${previous.commit}...${next.commit}`;
  }
  return `https://github.com/${nextRepo}/blob/${next.commit}/${encodePath(next.path ?? source.path)}`;
}

export function extractCandidates(
  previousInput: unknown,
  nextInput: unknown,
): ExtractedCandidate[] {
  const previous = validateSources(previousInput);
  const next = validateSources(nextInput);
  verifyHistory(previous, next);

  const previousById = new Map(previous.dashboards.map((dashboard) => [dashboard.id, dashboard]));
  const candidates: ExtractedCandidate[] = [];

  for (const dashboard of next.dashboards) {
    const prior = previousById.get(dashboard.id);
    if (!prior) {
      throw new Error(`Unexpected new dashboard during automated update: ${dashboard.id}`);
    }
    if (dashboard.releases.length === prior.releases.length) continue;
    const added = dashboard.releases.slice(prior.releases.length);
    if (added.length !== 1) {
      throw new Error(`Expected exactly 1 new release for ${dashboard.id}, found ${added.length}`);
    }
    const previousRelease = prior.releases.at(-1)!;
    const nextRelease = added[0]!;
    candidates.push({
      source: dashboard,
      previous: previousRelease,
      next: nextRelease,
      compareUrl: compareURL(dashboard, previousRelease, nextRelease),
    });
  }

  return candidates;
}

async function createUnifiedDiff(
  cwd: string,
  previousName: string,
  nextName: string,
): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      "git",
      ["diff", "--no-index", "--no-color", "--unified=5", "--", previousName, nextName],
      { cwd, maxBuffer: MAX_DIFF_BUFFER_BYTES },
    );
    return stdout;
  } catch (error) {
    // `git diff --no-index` exits with code 1 when files differ.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 1 &&
      "stdout" in error &&
      typeof error.stdout === "string"
    ) {
      return error.stdout;
    }
    throw error;
  }
}

export async function prepareReviewBundle(options: {
  previousSources: unknown;
  nextSources: unknown;
  outDir: string;
  baseCommit?: string;
}): Promise<ReviewBundle> {
  const extracted = extractCandidates(options.previousSources, options.nextSources);
  await rm(options.outDir, { recursive: true, force: true });
  await mkdir(options.outDir, { recursive: true });

  const candidates = await runConcurrently(extracted, 4, async (item): Promise<ReviewCandidate> => {
    const { source, previous, next, compareUrl } = item;
    const [previousBar, nextBar] = await Promise.all([
      download({ url: sourceURL(source, previous), sha256: previous.sha256 }, "bar"),
      download({ url: sourceURL(source, next), sha256: next.sha256 }, "bar"),
    ]);

    const relativeDir = `files/${source.id}`;
    const absoluteDir = join(options.outDir, "files", source.id);
    await mkdir(absoluteDir, { recursive: true });
    await Promise.all([
      writeAtomic(join(absoluteDir, "previous.bar"), previousBar.bytes),
      writeAtomic(join(absoluteDir, "next.bar"), nextBar.bytes),
    ]);

    const diffText = await createUnifiedDiff(absoluteDir, "previous.bar", "next.bar");
    await writeAtomic(join(absoluteDir, "diff.patch"), diffText);

    const iconChanged = !isDeepStrictEqual(previous.icon ?? null, next.icon ?? null);
    let iconFile: string | undefined;
    if (iconChanged && next.icon) {
      const downloadedIcon = await download(next.icon, "icon");
      const isTextIcon =
        next.icon.contentType.includes("svg") || next.icon.contentType.startsWith("text/");
      if (isTextIcon && downloadedIcon.bytes.byteLength <= MAX_INLINE_ICON_BYTES) {
        const iconFilename = next.icon.contentType.includes("svg")
          ? "next-icon.svg"
          : "next-icon.txt";
        await writeAtomic(join(absoluteDir, iconFilename), downloadedIcon.bytes);
        iconFile = `${relativeDir}/${iconFilename}`;
      }
    }

    return {
      id: source.id,
      repository: source.repository,
      path: source.path,
      author: source.author,
      license: source.license,
      previous,
      next,
      compareUrl,
      previousFile: `${relativeDir}/previous.bar`,
      nextFile: `${relativeDir}/next.bar`,
      diffFile: `${relativeDir}/diff.patch`,
      previousBytes: previousBar.bytes.byteLength,
      nextBytes: nextBar.bytes.byteLength,
      diffLines: diffText ? diffText.split("\n").length : 0,
      iconChanged,
      ...(iconFile ? { iconFile } : {}),
    };
  });

  const bundle: ReviewBundle = reviewBundleSchema.parse({
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    ...(options.baseCommit ? { baseCommit: options.baseCommit } : {}),
    candidates,
  });

  await writeAtomic(
    join(options.outDir, "candidates.json"),
    `${JSON.stringify(bundle, null, 2)}\n`,
  );
  return bundle;
}

export function parseVerdictJSON(response: string): { verdict?: ReviewVerdict; error?: string } {
  const trimmed = response.trim();
  if (!trimmed) return { error: "Pi security review returned an empty response" };

  const blocks: string[] = [];
  if (trimmed.startsWith("{")) blocks.push(trimmed);

  const fencedMatches = [...trimmed.matchAll(/```(?:json)?\s*\r?\n([\s\S]*?)```/gi)];
  // Check fenced blocks from last to first so trailing final verdicts win over quoted snippets.
  for (let index = fencedMatches.length - 1; index >= 0; index -= 1) {
    const content = fencedMatches[index]?.[1]?.trim();
    if (content) blocks.push(content);
  }

  let lastError = "No JSON review verdict block found in Pi response";
  for (const block of blocks) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(block);
    } catch (error) {
      lastError = `Malformed JSON in Pi review response: ${error instanceof Error ? error.message : String(error)}`;
      continue;
    }
    const validated = reviewVerdictSchema.safeParse(parsed);
    if (validated.success) return { verdict: validated.data };
    lastError = `Invalid verdict schema: ${validated.error.issues
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ")}`;
  }

  return { error: lastError };
}

function buildEvaluation(results: CandidateEvaluation[], reviewError?: string): ReviewEvaluation {
  const approved = results.filter((item) => item.outcome === "approved");
  const securityRejected = results.filter((item) => item.outcome === "security_rejected");
  const reviewFailed = results.filter((item) => item.outcome === "review_error");
  return {
    ...(reviewError ? { reviewError } : {}),
    results,
    approved,
    rejected: results.filter((item) => item.outcome !== "approved"),
    securityRejected,
    reviewFailed,
  };
}

export function evaluateReview(
  bundleInput: unknown,
  rawReview: RawReviewResult | undefined,
): ReviewEvaluation {
  const bundle = reviewBundleSchema.parse(bundleInput);

  if (!rawReview) {
    const reason = "Pi security review result artifact is missing";
    return buildEvaluation(
      bundle.candidates.map((candidate) => ({
        candidate,
        outcome: "review_error",
        risk: "unknown",
        summary: reason,
        findings: [],
        reason,
      })),
      reason,
    );
  }

  if (!rawReview.success) {
    const detail = rawReview.response.trim();
    const reason = detail
      ? `Pi security review failed: ${detail.slice(0, 300)}`
      : "Pi security review failed or timed out";
    return buildEvaluation(
      bundle.candidates.map((candidate) => ({
        candidate,
        outcome: "review_error",
        risk: "unknown",
        summary: reason,
        findings: [],
        reason,
      })),
      reason,
    );
  }

  const parsed = parseVerdictJSON(rawReview.response);
  if (!parsed.verdict) {
    const reason = parsed.error ?? "Invalid Pi security review output";
    return buildEvaluation(
      bundle.candidates.map((candidate) => ({
        candidate,
        outcome: "review_error",
        risk: "unknown",
        summary: reason,
        findings: [],
        reason,
      })),
      reason,
    );
  }

  const verdictsById = new Map<string, DashboardVerdict>();
  const duplicateIds = new Set<string>();
  for (const entry of parsed.verdict.dashboards) {
    if (verdictsById.has(entry.id)) {
      duplicateIds.add(entry.id);
    } else {
      verdictsById.set(entry.id, entry);
    }
  }

  const results: CandidateEvaluation[] = bundle.candidates.map((candidate) => {
    if (duplicateIds.has(candidate.id)) {
      const reason = `Duplicate review verdict entries for ${candidate.id}`;
      return {
        candidate,
        outcome: "review_error",
        risk: "unknown",
        summary: reason,
        findings: [],
        reason,
      };
    }

    const verdict = verdictsById.get(candidate.id);
    if (!verdict) {
      const reason = `Missing security review verdict for ${candidate.id}`;
      return {
        candidate,
        outcome: "review_error",
        risk: "unknown",
        summary: reason,
        findings: [],
        reason,
      };
    }

    if (verdict.sha256 !== candidate.next.sha256) {
      const reason = `Verdict SHA-256 (${verdict.sha256}) does not match candidate (${candidate.next.sha256})`;
      return {
        candidate,
        outcome: "review_error",
        risk: "unknown",
        summary: reason,
        findings: [],
        reason,
      };
    }

    const hasHighOrCritical =
      verdict.risk === "high" ||
      verdict.risk === "critical" ||
      verdict.findings.some(
        (finding) => finding.severity === "high" || finding.severity === "critical",
      );

    if (verdict.decision === "reject") {
      return {
        candidate,
        outcome: "security_rejected",
        risk: verdict.risk,
        summary: verdict.summary,
        findings: verdict.findings,
        ...(verdict.notes ? { notes: verdict.notes } : {}),
        reason: "Rejected by Pi security review",
      };
    }

    if (hasHighOrCritical) {
      return {
        candidate,
        outcome: "security_rejected",
        risk: verdict.risk,
        summary: verdict.summary,
        findings: verdict.findings,
        ...(verdict.notes ? { notes: verdict.notes } : {}),
        reason: "Blocked inconsistent approval with high/critical risk or finding",
      };
    }

    return {
      candidate,
      outcome: "approved",
      risk: verdict.risk,
      summary: verdict.summary,
      findings: verdict.findings,
      ...(verdict.notes ? { notes: verdict.notes } : {}),
    };
  });

  const reviewFailed = results.filter((item) => item.outcome === "review_error");
  return buildEvaluation(
    results,
    reviewFailed.length > 0
      ? `Incomplete or invalid review verdicts for: ${reviewFailed.map((item) => item.candidate.id).join(", ")}`
      : undefined,
  );
}

export function applyApprovedUpdates(
  baseSourcesInput: unknown,
  bundleInput: unknown,
  evaluation: ReviewEvaluation,
): { config: ReturnType<typeof validateSources>; changed: boolean; appliedIds: string[] } {
  const baseSources = validateSources(baseSourcesInput);
  const bundle = reviewBundleSchema.parse(bundleInput);
  const updated = structuredClone(baseSources);
  const approvedById = new Map(
    evaluation.approved.map((item) => [item.candidate.id, item.candidate]),
  );
  const appliedIds: string[] = [];

  for (const candidate of bundle.candidates) {
    const approved = approvedById.get(candidate.id);
    if (!approved) continue;
    const dashboard = updated.dashboards.find((entry) => entry.id === candidate.id);
    if (!dashboard) {
      throw new Error(`Approved dashboard missing from base sources: ${candidate.id}`);
    }
    const currentLatest = dashboard.releases.at(-1);
    if (!isDeepStrictEqual(currentLatest, approved.previous)) {
      throw new Error(
        `Base sources drifted for ${candidate.id}: expected latest ${approved.previous.version} (${approved.previous.sha256}), found ${currentLatest?.version ?? "none"} (${currentLatest?.sha256 ?? "none"})`,
      );
    }
    dashboard.releases.push(structuredClone(approved.next));
    appliedIds.push(candidate.id);
  }

  const validated = validateSources(updated);
  verifyHistory(baseSources, validated);
  return { config: validated, changed: appliedIds.length > 0, appliedIds };
}

export function dashboardMarker(id: string): string {
  return `<!-- dashboard-security-review:dashboard:${id} -->`;
}

export function shaMarker(sha256: string): string {
  return `<!-- dashboard-security-review:sha256:${sha256} -->`;
}

export function sanitizeMarkdownText(text: string): string {
  return text
    .replaceAll("<!--", "&lt;!--")
    .replaceAll("-->", "--&gt;")
    .replace(/(^|[^\w/`])@([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)/gi, "$1`@$2`");
}

function escapeInlineCode(text: string): string {
  return text
    .replaceAll("<!--", "&lt;!--")
    .replaceAll("-->", "--&gt;")
    .replace(/\r?\n/g, " ")
    .replaceAll("`", "'");
}

function escapeTableCell(text: string): string {
  return sanitizeMarkdownText(text).replace(/\r?\n/g, " ").replaceAll("|", "\\|");
}

function outcomeLabel(outcome: CandidateOutcome): string {
  switch (outcome) {
    case "approved":
      return "Approved";
    case "security_rejected":
      return "Blocked (Security)";
    case "review_error":
      return "Blocked (Review Error)";
  }
}

function formatFindingsMarkdown(item: CandidateEvaluation): string[] {
  const lines: string[] = [];
  if (item.reason && item.outcome !== "approved") {
    lines.push(`- **Block reason:** ${sanitizeMarkdownText(item.reason)}`);
  }
  lines.push(`- **Summary:** ${sanitizeMarkdownText(item.summary)}`);
  if (item.notes) {
    lines.push(`- **Notes:** ${sanitizeMarkdownText(item.notes)}`);
  }
  if (item.findings.length > 0) {
    lines.push("- **Findings:**");
    for (const finding of item.findings) {
      lines.push(
        `  - \`[${finding.severity}] ${escapeInlineCode(finding.category)}\`: ${sanitizeMarkdownText(finding.detail)}`,
      );
      lines.push(`    - Evidence: \`${escapeInlineCode(finding.evidence)}\``);
    }
  }
  return lines;
}

export function formatReviewSummary(
  bundle: ReviewBundle,
  evaluation: ReviewEvaluation,
  options: { dryRun?: boolean; runUrl?: string } = {},
): string {
  const lines: string[] = [
    `## Pi Dashboard Security Review${options.dryRun ? " (Dry Run)" : ""}`,
    "",
    `- **Candidates:** ${bundle.candidates.length}`,
    `- **Approved:** ${evaluation.approved.length}`,
    `- **Blocked (Security):** ${evaluation.securityRejected.length}`,
    `- **Blocked (Review Error):** ${evaluation.reviewFailed.length}`,
  ];
  if (options.runUrl) lines.push(`- **Workflow Run:** ${options.runUrl}`);
  if (evaluation.reviewError) {
    lines.push("", `> [!WARNING]`, `> ${sanitizeMarkdownText(evaluation.reviewError)}`);
  }

  lines.push(
    "",
    "| Dashboard | Version | Risk | Decision | Diff | Summary |",
    "| --- | --- | --- | --- | --- | --- |",
  );

  for (const item of evaluation.results) {
    const { candidate } = item;
    const version = `\`${candidate.previous.version}\` -> \`${candidate.next.version}\``;
    const diff = `[compare](${candidate.compareUrl}) (${candidate.diffLines} lines)`;
    lines.push(
      `| \`${candidate.id}\` | ${version} | \`${item.risk}\` | ${outcomeLabel(item.outcome)} | ${diff} | ${escapeTableCell(item.summary)} |`,
    );
  }

  const detailed = evaluation.results.filter(
    (item) => item.outcome !== "approved" || item.findings.length > 0 || Boolean(item.notes),
  );
  if (detailed.length > 0) {
    lines.push("", "### Details");
    for (const item of detailed) {
      const { candidate } = item;
      lines.push(
        "",
        `#### \`${candidate.id}\` (\`${candidate.previous.version}\` -> \`${candidate.next.version}\`)`,
        `- **Repository:** \`${candidate.repository}\` (\`${candidate.path}\`)`,
        `- **Commit:** \`${candidate.next.commit}\``,
        `- **SHA-256:** \`${candidate.next.sha256}\``,
        `- **Compare:** ${candidate.compareUrl}`,
        ...formatFindingsMarkdown(item),
      );
    }
  }

  lines.push("");
  return lines.join("\n");
}

export function formatSecurityAlertIssue(
  item: CandidateEvaluation,
  runUrl?: string,
): { title: string; body: string } {
  const { candidate } = item;
  const lines = [
    dashboardMarker(candidate.id),
    shaMarker(candidate.next.sha256),
    "",
    `Automated Pi security review blocked an upstream update for **\`${candidate.id}\`**.`,
    "",
    `- **Repository:** \`${candidate.repository}\` (\`${candidate.path}\`)`,
    `- **Version:** \`${candidate.previous.version}\` -> \`${candidate.next.version}\``,
    `- **Commit:** \`${candidate.next.commit}\``,
    `- **SHA-256:** \`${candidate.next.sha256}\``,
    `- **Risk:** \`${item.risk}\``,
    `- **Upstream diff:** ${candidate.compareUrl}`,
    ...(runUrl ? [`- **Workflow run:** ${runUrl}`] : []),
    "",
    "### Security Review Report",
    "",
    ...formatFindingsMarkdown(item),
    "",
    "### Next Steps",
    "",
    "- Inspect the upstream diff and `.bar` file manually.",
    "- If the update is malicious or unsafe, keep it blocked (or contact upstream / delist if compromised).",
    "- If this is a false positive, update `registry/sources.json` manually via PR and close this issue.",
    "",
  ];
  return {
    title: `Security review blocked dashboard update: ${candidate.id}`,
    body: lines.join("\n"),
  };
}

export function formatSecurityAlertComment(item: CandidateEvaluation, runUrl?: string): string {
  const { candidate } = item;
  return [
    shaMarker(candidate.next.sha256),
    "",
    `A newer upstream revision for **\`${candidate.id}\`** was also blocked by Pi security review:`,
    "",
    `- **Version:** \`${candidate.previous.version}\` -> \`${candidate.next.version}\``,
    `- **Commit:** \`${candidate.next.commit}\``,
    `- **SHA-256:** \`${candidate.next.sha256}\``,
    `- **Risk:** \`${item.risk}\``,
    `- **Upstream diff:** ${candidate.compareUrl}`,
    ...(runUrl ? [`- **Workflow run:** ${runUrl}`] : []),
    "",
    ...formatFindingsMarkdown(item),
    "",
  ].join("\n");
}

interface GitHubIssue {
  number: number;
  html_url: string;
  body: string | null;
  pull_request?: unknown;
  user?: { login?: string } | null;
}

interface GitHubComment {
  body?: string | null;
  user?: { login?: string } | null;
}

function nextPageURL(linkHeader: string | null): string | undefined {
  if (!linkHeader) return undefined;
  const match = /<([^>]+)>;\s*rel="next"/i.exec(linkHeader);
  if (!match?.[1]) return undefined;
  const url = new URL(match[1]);
  if (url.origin !== "https://api.github.com") {
    throw new Error(`Refusing unexpected pagination origin: ${url.origin}`);
  }
  return url.href;
}

async function githubRequest<T>(
  url: string,
  token: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<{ data: T; link: string | null }> {
  const headers = new Headers(init.headers);
  headers.set("accept", "application/vnd.github+json");
  headers.set("authorization", `Bearer ${token}`);
  headers.set("x-github-api-version", "2022-11-28");
  headers.set("user-agent", "awesome-metrix-bar-review");
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetchImpl(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers,
  });
  if (!response.ok) {
    throw new Error(
      `GitHub API ${response.status} on ${url}: ${(await response.text()).slice(0, 300)}`,
    );
  }
  return {
    data: (await response.json()) as T,
    link: response.headers.get("link"),
  };
}

async function githubPaginate<T>(
  initialUrl: string,
  token: string,
  fetchImpl: typeof fetch,
): Promise<T[]> {
  const items: T[] = [];
  let url: string | undefined = initialUrl;
  while (url) {
    const page: { data: T[]; link: string | null } = await githubRequest<T[]>(
      url,
      token,
      {},
      fetchImpl,
    );
    items.push(...page.data);
    url = nextPageURL(page.link);
  }
  return items;
}

export interface AlertSyncResult {
  id: string;
  sha256: string;
  action: "created" | "commented" | "skipped";
  issueNumber: number;
  url?: string;
}

export async function syncSecurityAlertIssues(
  items: readonly CandidateEvaluation[],
  options: {
    repo: string;
    token: string;
    runUrl?: string;
    fetchImpl?: typeof fetch;
  },
): Promise<AlertSyncResult[]> {
  if (items.length === 0) return [];
  if (!/^[\w.-]+\/[\w.-]+$/.test(options.repo)) {
    throw new Error(`Invalid GitHub repository: ${options.repo}`);
  }
  const fetchImpl = options.fetchImpl ?? fetch;

  // Filter to bot-authored open issues so external actors cannot spoof markers to suppress alerts.
  const openIssues = (
    await githubPaginate<GitHubIssue>(
      `https://api.github.com/repos/${options.repo}/issues?state=open&creator=${encodeURIComponent(BOT_LOGIN)}&per_page=100`,
      options.token,
      fetchImpl,
    )
  ).filter((issue) => issue.pull_request === undefined && issue.user?.login === BOT_LOGIN);

  const results: AlertSyncResult[] = [];
  for (const item of items) {
    const { id, next } = item.candidate;
    const idTag = dashboardMarker(id);
    const shaTag = shaMarker(next.sha256);
    const existing = openIssues.find((issue) => issue.body?.includes(idTag));

    if (!existing) {
      const payload = formatSecurityAlertIssue(item, options.runUrl);
      const { data: created } = await githubRequest<GitHubIssue>(
        `https://api.github.com/repos/${options.repo}/issues`,
        options.token,
        { method: "POST", body: JSON.stringify(payload) },
        fetchImpl,
      );
      openIssues.push(created);
      results.push({
        id,
        sha256: next.sha256,
        action: "created",
        issueNumber: created.number,
        url: created.html_url,
      });
      continue;
    }

    if (existing.body?.includes(shaTag)) {
      results.push({
        id,
        sha256: next.sha256,
        action: "skipped",
        issueNumber: existing.number,
        url: existing.html_url,
      });
      continue;
    }

    const comments = await githubPaginate<GitHubComment>(
      `https://api.github.com/repos/${options.repo}/issues/${existing.number}/comments?per_page=100`,
      options.token,
      fetchImpl,
    );
    const alreadyCommented = comments.some(
      (comment) => comment.user?.login === BOT_LOGIN && comment.body?.includes(shaTag),
    );
    if (alreadyCommented) {
      results.push({
        id,
        sha256: next.sha256,
        action: "skipped",
        issueNumber: existing.number,
        url: existing.html_url,
      });
      continue;
    }

    const commentBody = formatSecurityAlertComment(item, options.runUrl);
    await githubRequest<unknown>(
      `https://api.github.com/repos/${options.repo}/issues/${existing.number}/comments`,
      options.token,
      { method: "POST", body: JSON.stringify({ body: commentBody }) },
      fetchImpl,
    );
    results.push({
      id,
      sha256: next.sha256,
      action: "commented",
      issueNumber: existing.number,
      url: existing.html_url,
    });
  }

  return results;
}

async function readOptionalRawReview(
  path: string | undefined,
): Promise<RawReviewResult | undefined> {
  if (!path) return undefined;
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
  try {
    return rawReviewResultSchema.parse(JSON.parse(text));
  } catch (error) {
    return {
      success: false,
      response: `Invalid review result payload: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

async function runCli(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  const defaultSources = resolve(import.meta.dirname, "../registry/sources.json");

  if (command === "prepare") {
    const { values } = parseArgs({
      args: rest,
      options: {
        out: { type: "string" },
        "base-ref": { type: "string", default: "HEAD" },
        sources: { type: "string", default: defaultSources },
      },
    });
    if (!values.out) throw new Error("Missing required --out <dir>");
    const baseRef = values["base-ref"]!;
    const baseCommit = execFileSync("git", ["rev-parse", baseRef], { encoding: "utf8" }).trim();
    const baseSources: unknown = JSON.parse(
      execFileSync("git", ["show", `${baseRef}:registry/sources.json`], { encoding: "utf8" }),
    );
    const nextSources: unknown = JSON.parse(await readFile(values.sources!, "utf8"));
    const bundle = await prepareReviewBundle({
      previousSources: baseSources,
      nextSources,
      outDir: resolve(values.out),
      baseCommit,
    });
    console.log(
      `Prepared security review bundle for ${bundle.candidates.length} dashboard(s): ${bundle.candidates.map((c) => `${c.id}@${c.next.version}`).join(", ") || "none"}`,
    );
    return;
  }

  if (command === "apply") {
    const { values } = parseArgs({
      args: rest,
      options: {
        bundle: { type: "string" },
        review: { type: "string" },
        sources: { type: "string", default: defaultSources },
        summary: { type: "string" },
        output: { type: "string" },
        alerts: { type: "string" },
        "run-url": { type: "string" },
        "dry-run": { type: "boolean", default: false },
      },
    });
    if (!values.bundle) throw new Error("Missing required --bundle <candidates.json>");
    const bundle = reviewBundleSchema.parse(JSON.parse(await readFile(values.bundle, "utf8")));
    const rawReview = await readOptionalRawReview(values.review);
    const evaluation = evaluateReview(bundle, rawReview);
    const baseSources: unknown = JSON.parse(await readFile(values.sources!, "utf8"));
    const applied = applyApprovedUpdates(baseSources, bundle, evaluation);

    if (applied.changed && !values["dry-run"]) {
      await writeAtomic(values.sources!, `${JSON.stringify(applied.config, null, 2)}\n`);
    }
    if (values.alerts) {
      await writeAtomic(values.alerts, `${JSON.stringify(evaluation.securityRejected, null, 2)}\n`);
    }
    if (values.summary) {
      const markdown = formatReviewSummary(bundle, evaluation, {
        dryRun: values["dry-run"],
        runUrl: values["run-url"],
      });
      await appendFile(values.summary, `${markdown}\n`);
    }
    if (values.output) {
      const outputLines = [
        `approved_count=${evaluation.approved.length}`,
        `rejected_count=${evaluation.rejected.length}`,
        `security_rejected_count=${evaluation.securityRejected.length}`,
        `review_error=${evaluation.reviewFailed.length > 0 || Boolean(evaluation.reviewError)}`,
      ];
      await appendFile(values.output, `${outputLines.join("\n")}\n`);
    }
    console.log(
      `Review evaluation complete: ${evaluation.approved.length} approved, ${evaluation.securityRejected.length} security-blocked, ${evaluation.reviewFailed.length} review-error${values["dry-run"] ? " (dry-run)" : ""}.`,
    );
    return;
  }

  if (command === "alert") {
    const { values } = parseArgs({
      args: rest,
      options: {
        alerts: { type: "string" },
        repo: { type: "string" },
        "run-url": { type: "string" },
      },
    });
    if (!values.alerts) throw new Error("Missing required --alerts <path>");
    if (!values.repo) throw new Error("Missing required --repo <owner/name>");
    const token = process.env.GH_TOKEN;
    if (!token) throw new Error("Missing GH_TOKEN environment variable");
    const items = z
      .array(candidateEvaluationSchema)
      .parse(JSON.parse(await readFile(values.alerts, "utf8")));
    const results = await syncSecurityAlertIssues(items, {
      repo: values.repo,
      token,
      runUrl: values["run-url"],
    });
    for (const result of results) {
      console.log(
        `Security alert ${result.action} for ${result.id}@${result.sha256.slice(0, 12)} (#${result.issueNumber})`,
      );
    }
    return;
  }

  throw new Error(`Unknown command: ${command ?? "(none)"}. Expected: prepare | apply | alert`);
}

if (import.meta.main) {
  await runCli(process.argv.slice(2));
}
