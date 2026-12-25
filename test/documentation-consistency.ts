/** Check published Markdown formulas, heading links to local or deployed documents, version markers, the allocation and Domains tables against the catalog, and registered figure dimensions; editorial choices and mathematical meaning require contextual review. */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

import katex from "katex";

import {
  CATALOG_VERSIONS,
  DOMAIN_COLUMNS,
  fillVersionMarkers,
} from "../app/methodology/catalog-markers";
import {
  documentAssetPath,
  documentHref,
  documentImageSize,
  DOCUMENTS,
  headingId,
  METHODOLOGY_ASSET_NAMES,
  methodologyAsset,
} from "../app/methodology/documents";
import { domainShares } from "../app/shared/DomainShares";
import { BENCHMARK_DOMAINS, BENCHMARK_LABELS } from "../src/model-atlas/benchmarks/catalog";
import { isAggregateIndex } from "../src/model-atlas/benchmarks/index-policy";
import { STAGE_CONFIG } from "../src/model-atlas/config";
import type { BenchmarkPortfolio } from "../src/model-atlas/stats/types";

const DOCS_DIR = "docs";
const SITE = "https://llmstats.vercel.app";

const files = [...markdownFiles(DOCS_DIR), "README.md"];
const headings = new Map(files.map((file) => [normalize(file), headingIds(read(file))]));
const referencedAssets = new Set<string>();
const problems: string[] = [];

for (const file of files) {
  const text = read(file);
  const prose = text.replace(/`[^`\n]*`/g, "");
  const math = mathExpressions(prose);

  try {
    fillVersionMarkers(prose, CATALOG_VERSIONS);
  } catch (error) {
    problems.push(`${file}: ${String(error)}; add a catalog version`);
  }

  for (const { tex, display } of math) {
    try {
      katex.renderToString(tex, { displayMode: display, throwOnError: true });
    } catch {
      problems.push(`${file}: math does not render: ${tex}`);
    }
  }

  for (const [, target, anchor] of text.matchAll(/\]\(([^)#\s]*)#([a-z0-9-]+)\)/g)) {
    if (target!.startsWith("http") && !target!.startsWith(SITE)) continue;
    const destination = linkedDocument(file, target!);
    if (destination == null || !headings.get(destination)?.has(anchor!)) {
      problems.push(`${file}: link ${target}#${anchor} has no matching heading`);
    }
  }

  // The app serves only the docs, so README images, which GitHub shows, need no registration.
  if (file === "README.md") continue;
  for (const [, source] of text.matchAll(/\]\(([^)\s]+\.svg)\)/g)) {
    const asset = source!.split("/").at(-1)!;
    if (!(METHODOLOGY_ASSET_NAMES as readonly string[]).includes(asset)) {
      problems.push(`${file}: ${asset} is not registered in METHODOLOGY_ASSETS`);
      continue;
    }
    referencedAssets.add(asset);
    const svg = read(
      join(DOCS_DIR, documentAssetPath(asset as (typeof METHODOLOGY_ASSET_NAMES)[number])),
    );
    const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg) ?? [];
    const size = documentImageSize(methodologyAsset(source!));
    if (Number(width) !== size.width || Number(height) !== size.height) {
      problems.push(
        `${asset}: registered size ${size.width}×${size.height} differs from viewBox ${width}×${height}`,
      );
    }
  }
}

for (const asset of METHODOLOGY_ASSET_NAMES) {
  if (!referencedAssets.has(asset))
    problems.push(`${asset} is registered but no document shows it`);
}

const benchmarksPage = read(join(DOCS_DIR, "benchmarks.md"));

// The allocation tables restate the portfolio: every scored benchmark sits in its group's table, and only there, with its Intelligence and Agentic shares.
const portfolio: BenchmarkPortfolio = STAGE_CONFIG.scoring.benchmarkPortfolio;
const labels: Readonly<Record<string, string>> = BENCHMARK_LABELS;
for (const { heading, firstColumn, holds } of [
  { heading: "Aggregate Indexes", firstColumn: "Index", holds: isAggregateIndex },
  {
    heading: "Frontier Benchmarks",
    firstColumn: "Benchmark",
    holds: (key: string) => !isAggregateIndex(key) && portfolio[key]!.group === "frontier",
  },
  {
    heading: "Baseline Benchmarks",
    firstColumn: "Benchmark",
    holds: (key: string) => !isAggregateIndex(key) && portfolio[key]!.group === "baseline",
  },
]) {
  const rows = new Map(
    [
      ...tableRows(
        section(benchmarksPage, heading),
        `| ${firstColumn} | Intelligence Allocation | Agentic Allocation | Capability and Decision |`,
      ),
    ].map(([name, cells]) => [allocationName(name), cells]),
  );
  for (const [key, { dimensionLoadings }] of Object.entries(portfolio)) {
    if (!holds(key)) continue;
    const name = labels[key]!;
    const expected = [dimensionLoadings.intelligence, dimensionLoadings.agentic]
      .map((share) => `${Math.round(share * 100)}%`)
      .join(" / ");
    const cells = rows.get(name);
    if (cells == null) problems.push(`benchmarks.md: ${name} belongs in ${heading}`);
    else if (cells.slice(0, 2).join(" / ") !== expected)
      problems.push(`benchmarks.md: ${name}'s allocation should read ${expected}`);
    rows.delete(name);
  }
  for (const name of rows.keys())
    problems.push(
      `benchmarks.md: ${name} under ${heading} is no benchmark the portfolio places there`,
    );
}

// The Domains tables on the Benchmarks page restate the catalog, so every definition and every task benchmark's shares must match it row for row.
const definitionRows = tableRows(benchmarksPage, `| ${DOMAIN_COLUMNS.domain} | Definition |`);
for (const { name, definition } of BENCHMARK_DOMAINS) {
  if (definitionRows.get(name)?.[0] !== definition)
    problems.push(`benchmarks.md: the ${name} definition should read: ${definition}`);
  definitionRows.delete(name);
}
for (const name of definitionRows.keys())
  problems.push(`benchmarks.md: ${name} is not a catalog domain`);
const shareRows = tableRows(benchmarksPage, `| Benchmark | ${DOMAIN_COLUMNS.shares} |`);
for (const [key, name] of Object.entries(BENCHMARK_LABELS)) {
  const domains = domainShares(key);
  if (domains.length === 0) continue;
  const expected = domains.map((domain) => `${domain.name} ${domain.share}%`).join(", ");
  if (shareRows.get(name)?.[0] !== expected)
    problems.push(`benchmarks.md: ${name}'s domain shares should read ${expected}`);
  shareRows.delete(name);
}
for (const name of shareRows.keys())
  problems.push(`benchmarks.md: ${name} lists domain shares the catalog does not have`);

assert.deepEqual(problems, [], `Documentation problems:\n${problems.join("\n")}`);

/** A Markdown table's rows below the given header line, from first cell to the rest: "| AA-3D | 25% | 75% |" → AA-3D → [25%, 75%]. */
function tableRows(markdown: string, header: string): Map<string, string[]> {
  const lines = markdown.split("\n");
  const start = lines.indexOf(header);
  const rows = new Map<string, string[]>();
  if (start === -1) return rows;
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith("|")) break;
    const [first = "", ...rest] = line
      .slice(1, -1)
      .split(" | ")
      .map((cell) => cell.trim());
    rows.set(first, rest);
  }
  return rows;
}

/** The text under a level-two heading, up to the next one; empty when the heading is missing. */
function section(markdown: string, heading: string): string {
  const start = markdown.indexOf(`\n## ${heading}\n`);
  if (start === -1) return "";
  const end = markdown.indexOf("\n## ", start + 1);
  return markdown.slice(start, end === -1 ? undefined : end);
}

/** An allocation row's catalog label, without non-breaking spaces or a trailing version marker: "CritPt&nbsp;v:version[critpt]" → "CritPt". */
function allocationName(cell: string): string {
  return cell.replaceAll("&nbsp;", " ").replace(/ v?:version\[\w+\]$/, "");
}

function read(file: string): string {
  return readFileSync(file, "utf8");
}

function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith(".md") && entry.name !== "AGENTS.md" ? [path] : [];
  });
}

/** The Markdown file a link renders: a relative path, or a deployed document page; `null` for a deployed page no document serves. */
function linkedDocument(file: string, target: string): string | null {
  if (!target.startsWith(SITE)) return normalize(target ? join(dirname(file), target) : file);
  const page = DOCUMENTS.find((document) => SITE + documentHref(document.slug) === target);
  return page == null ? null : normalize(join(DOCS_DIR, page.source));
}

function headingIds(markdown: string): Set<string> {
  return new Set([...markdown.matchAll(/^#{2,4} (.+)$/gm)].map(([, label]) => headingId(label!)));
}

/** Display math sits between lines of `$$`. Inline math skips escaped currency, so `Pay \$5 for $x$.` yields only `x`. */
function mathExpressions(markdown: string): { tex: string; display: boolean }[] {
  const display = [...markdown.matchAll(/\$\$\n([\s\S]*?)\n\$\$/g)].map(([, tex]) => ({
    tex: tex!,
    display: true,
  }));
  const withoutDisplay = markdown.replace(/\$\$\n[\s\S]*?\n\$\$/g, "");
  const inline = [...withoutDisplay.matchAll(/(?<![\\$])\$((?:[^$\\\n]|\\.)+)\$(?!\$)/g)].map(
    ([, tex]) => ({
      tex: tex!,
      display: false,
    }),
  );
  return [...display, ...inline];
}
