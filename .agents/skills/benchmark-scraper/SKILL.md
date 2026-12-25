---
name: benchmark-scraper
description: Use when implementing, scraping, or wiring an approved benchmark leaderboard into Model Atlas. Preserves source configuration, applies settled portfolio policy, and verifies refreshed served data. Use benchmark-review instead for standalone admission, retention, or drift review.
---

# Benchmark Scraper

Use this after benchmark merit has been reviewed and the user wants to implement ingestion, especially for leaderboard scrapers that feed scoring, database payloads, or dashboard display. Use `$benchmark-review` for review-only work or a new candidate whose admission has not been decided.

## Rule

Separate benchmark merit, source parsing, and scoring policy. Once implementation is authorized, complete the workflow without repeated confirmation; ask only when a material policy choice remains unresolved.

## Repo Map

Find the current files by role before broad edits:

- Benchmark standards, portfolio/source policy, methodology, and matching docs: inclusion rules, selected benchmark decisions, scoring intent, and model identity policy.
- Benchmark config: selected benchmark keys, each one's `frontier` or `baseline` group, and its Intelligence/Agentic allocation.
- Scraper modules: existing leaderboard/API/PDF scrapers and their focused tests.
- Source-data and cache/database loading: where raw source rows become lookup maps or persisted snapshots.
- Matching and scoring modules: where benchmark rows attach to models, are imputed, and enter intelligence/agentic scores. The shared model contract is `src/model-atlas/pipeline/model-types.ts`; `stats/types.ts` re-exports it. Source combination and its private additive fitter belong together in `src/model-atlas/sources/assembly/crosswalk.ts`.
- Database schema, writers, and payload readers: where raw rows, summarized rows, processed models, and public payloads are stored.
- Dashboard labels, tooltips, and benchmark display surfaces: where new fields become visible to users. The public JSON projection lives in `app/api/public-json.ts`, the dashboard feed's, which drops any field not listed there, in `app/api/dashboard/payload.ts`, and the choice of the variant a Best effort row shows in `src/model-atlas/stats/model-variants.ts`.
- Public exports and tests: package surface plus focused scraper/matcher/scoring/payload tests.
- Refresh and publication scripts: derive the current local and production workflow from `package.json` and the database boundary rather than relying on remembered commands.

## Research And Tooling Methods

Use primary evidence before implementation:

- Use web search to find the official benchmark site, paper, repository, leaderboard, dataset card, blog posts, and methodology notes.
- Read the paper and official or high-signal blog posts when available.
- Inspect sample tasks or dataset examples when available; use at least two real samples before judging benchmark texture.
- Use Hugging Face when benchmark data, model cards, datasets, papers, or Spaces are hosted there.
- Use `playwright-cli` for repeatable leaderboard inspection, network/API discovery, DOM checks, screenshots, and scraper development.
- Prefer stable APIs, JSON payloads, dataset files, or hydrated page chunks over brittle DOM scraping when they exist.

## Stage 1: Judge Worthiness First

Before writing scraper code, reuse a settled admission decision and its evidence; investigate only missing or changed facts that matter to implementation:

- Read the current Model Atlas ingestion/scoring standards and nearby benchmark implementations by following the Repo Map roles.
- Inspect real sources, not just marketing pages: leaderboard data source, paper, repo, blog posts, task samples, verifier/rubric, result tables, and provenance notes.
- Use web search, paper/blog reading, Hugging Face artifacts, and sample inspection to build the evidence base.
- Judge whether the benchmark is worthy for Model Atlas.
- Give candid feedback on strengths, weaknesses, access opacity, saturation, narrowness, benchmark-gaming risk, and fit for intelligence versus agentic scoring.
- If benchmark merit is not already settled, present the verdict before writing implementation code.

Do not soften weak evidence into a polite summary. If access is gated or sample texture is thin, say that clearly.

## Stage 2: Discover The Scrape Shape

Once ingestion implementation is authorized:

- Inspect the leaderboard page with `playwright-cli`; use snapshots, `eval`, console, and network inspection to find the real data source.
- Check API calls, hydrated chunks, PDFs, datasets, Hugging Face artifacts, or static files before accepting DOM text as the source.
- Prefer stable APIs or structured artifacts over DOM scraping when available.
- Identify all available fields, including model names, providers, ranks, scores, splits, harnesses, domains, attempts, efforts, timestamps, costs, ties, notes, and source URLs.
- Note any fields that are computed, hidden, ambiguous, or display-only.
- Surface only unresolved field or aggregation choices that would materially change the scored result.

Do not silently drop domains, splits, efforts, ties, or raw rows just because the first scoring policy may not need them.

## Stage 3: Build The Scraper

After field selection:

- Use `playwright-cli` to prototype and verify the scraper against the live leaderboard when browser rendering or network discovery matters.
- Preserve raw leaderboard rows separately from summarized model rows.
- Keep benchmark-specific metadata such as split, domain, harness, effort, tie, and source provenance.
- Preserve multiple reasoning-effort or budget rows when available; higher-effort regressions are review signals, not parser noise.
- Record the version the source publishes on every row, wherever the source shows it, page titles included: `metadata.benchmark_version` for benchmark observations, or a version column for a runtime table, declared through the `versions` option of `snapshotSourceRows`. Benchmark observations get the version rule automatically, and a source that builds its own snapshot calls `withoutSupersededVersions` directly, as Vals Index does. When one source table holds several benchmarks, also give `seriesOf`, as Artificial Analysis's evaluation pages do, so each benchmark's version is compared on its own. Do not pin the version: the shared refresh adopts a new version and replaces the old rows, and a version fixed by the URL simply never changes. Pin only when a source combined with another must stay on that source's suite.
- Guard structure rather than version: a payload whose task key, component basket, or subset layout changed should yield no rows, so the cache remains until a decision is made. The Artificial Analysis Intelligence Index is the exception: it keeps scoring at its recorded basket, for the reason `ARTIFICIAL_ANALYSIS_INDEX_COMPONENTS` gives. Let request failures throw rather than catching them into an empty result; the shared snapshot step keeps the cached rows.
- For per-run versions, select the newest major.minor version with Epoch's `latestTaskVersion: "minor"`. Use `"major"` only when the publisher's own leaderboard pools minor versions it scores comparably, as Chess Puzzles does. A source that publishes no version stays one series: Atlas never invents a version label, because only the publisher knows what changed.
- Record a standard error the source publishes on each row as `metadata.score_standard_error`, on the same scale as the value; Vals publishes percentages, so convert with `percentToUnitScore`. Never derive one the source does not publish: benchmark health averages it across the top five only when every leader has one.
- Choose the row merge deliberately. By default a fetched row replaces the cached row with its key, so corrected results stay current; give `mergeRow` only to a source whose fetched rows can arrive emptier than the cache, as Artificial Analysis does for models whose page is unavailable.
- When a defect shows in one source, check whether a shared step causes it before fixing that source alone. Vals result corrections froze because of the shared merge, and the same freeze affected every versioned source until the version rule moved into the shared snapshot policy.
- Name the benchmark without a version number in its key, source files, tables, and display name; the version is the row data recorded above, and the dashboard and docs show it from there.
- Match model names conservatively: exact first, narrow aliases second, no broad fuzzy matching without review.
- Keep unmatched rows inspectable.
- Add focused fixture tests that cover the weird cases found in the real leaderboard.
- Run the scraper live at least once when network access is available.

## Stage 4: Decide Scoring Policy

After the scraper works:

- Show the fetched row shape and representative parsed output.
- Apply settled scoring decisions directly; discuss only unresolved choices that would change Model Atlas scores.
- Keep parsing truth separate from scoring policy.
- Apply the accepted classification (`frontier` or `baseline`) and Intelligence/Agentic allocation. The two shares must sum to 100%, and the Capability Fit rule in `docs/standards.md` says when a coding benchmark earns an Intelligence share. Follow `docs/benchmarks.md`: frontier benchmark results carry weight in capability scores, while baseline results stay visible and carry none; aggregate indexes follow their own eligibility and represented-breadth rules.
- Read aggregate-index represented-breadth rules from the current catalog and `src/model-atlas/benchmarks/index-policy.ts`.
- Check effort sensitivity before scoring. If the same model regresses at higher reasoning effort, explain whether this looks like real overthinking, timeout pressure, brittle formatting, harness mismatch, or another benchmark artifact.
- Explain a benchmark's impact through whether it is frontier or baseline and through its allocation.
- Decide whether any non-quality data contributes to speed, value, bonus-only display, or raw display only.
- Preserve extra breakdowns such as domains or splits even if the initial scoring uses only one summary.

Do not bury bonus, median, max, domain-lead, effort, or harness aggregation choices inside parser code.

## Stage 5: Wire And Refresh

After scoring policy is agreed:

- Wire the benchmark through source data, model matching, score inputs, database schema/writers, payload reading, public exports, dashboard labels, and tooltips as needed.
- If the rows arrive through a new kind of input, one that is not a runtime, a benchmark observation, or an Artificial Analysis evaluation page, add it to `benchmarkRawSources` in `src/model-atlas/sources/registry.ts`, so benchmark health can report when that source fails to refresh.
- A renamed or removed benchmark key also lives in stored state: cached rows, the previous payload, and the Intelligence Index's saved state. Migrate that state once as part of the change, and leave no code that names the old key.
- When moving to a successor published at a new address, update the catalog address and the tooltip's fallback version together; docs and tooltips take the observed version from the snapshot through `:version[key]` markers and `metadata.benchmark_versions`.
- Add or update tests for scraper, matching, scoring, and payload behavior.
- Run focused tests first, then checks scaled to the touched surface: `pnpm run typecheck` for any TypeScript change, the full test suite for shared snapshot policy or payload contracts, and `pnpm run build` for docs or UI.
- Verify a data fix offline where possible: apply the changed parser, merge, or cache-acceptance function to saved payloads or a read-only copy of the checkpoint instead of rebuilding the database.
- Follow the current package scripts: `scripts/database.ts` refreshes the local SQLite checkpoint, while `scripts/publish-snapshot.ts` owns remote snapshot publication; a local refresh publishes nothing.
- Stop at a verified working tree unless the user asks for a production step. Production follows the repository: a push to `main` runs the deploy workflow, and the scheduled refresh publishes the next snapshot. Do not build or deploy images from uncommitted files, repoint production jobs, restore or republish production checkpoints, or wait for CDN convergence on your own initiative: a hand-built deploy leaves production running code that git lacks, and the next push silently replaces it. Report the remaining step instead. When the user does ask, use the publication workflow and verify the served artifact through the runtime and manifest contract.
- Check `git diff --check`.
- Summarize the final benchmark role, scoring method, refresh result, and any unmatched or excluded rows.

## Existing Patterns To Read

Start with the closest current benchmark implementation rather than inventing a new shape. Useful references commonly include:

- Terminal-Bench-style raw rows plus summarized model rows.
- AutomationBench-style domain/effort/tie preservation and conservative model matching.
- Agents' Last Exam-style split/harness handling.
- BrowseComp-style model-level lookup shape.
