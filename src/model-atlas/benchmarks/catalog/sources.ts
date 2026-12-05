/** Benchmark source policy owns loaders, adapters, processing, and persistence declarations. */

import type {
  BenchmarkObservationLoader,
  BenchmarkPersistenceFacet,
  BenchmarkProcessingFacet,
  BenchmarkSourceDeclarationFacet,
  BenchmarkSourceFamily,
} from "../factory";
import type { BenchmarkKey } from "./portfolio";

/** Standard sources use the shared benchmark-observation loader and persistence contract. */
export const BENCHMARK_STANDARD_SOURCES = {
  aa_3d: {
    group: "artificial_analysis",
    id: "artificial_analysis",
    loader: {
      kind: "artificial_analysis_3d",
      sourceUrl: "https://artificialanalysis.ai/evaluations/aa-3d",
    },
    sourceDataKey: "aa3d",
    sourceRowsKey: "aa3dRows",
  },
  apex_agents: {
    group: "standalone",
    id: "mercor",
    loader: {
      kind: "mercor",
      sourceUrl: "https://www.mercor.com/apex/apex-agents-leaderboard/",
      harness: "loop_truncated_tools_agent",
    },
    sourceDataKey: "apexAgents",
    sourceRowsKey: "apexAgentsRows",
  },
  apex_swe: {
    group: "standalone",
    id: "mercor",
    loader: {
      kind: "mercor",
      sourceUrl: "https://www.mercor.com/apex/apex-swe-leaderboard/",
      harness: "terminus-2",
    },
    sourceDataKey: "apexSwe",
    sourceRowsKey: "apexSweRows",
  },
  arc_agi_2: {
    group: "standalone",
    id: "arc_prize",
    roles: ["observation", "resource"],
    loader: {
      kind: "arc_prize",
      datasetId: "v2_Semi_Private",
      sourceUrl: "https://arcprize.org/media/data/leaderboard/v2.json",
    },
    sourceDataKey: "arcAgi2",
    sourceRowsKey: "arcAgi2Rows",
  },
  arc_agi_3: {
    group: "standalone",
    id: "arc_prize",
    roles: ["observation", "resource"],
    loader: {
      kind: "arc_prize",
      datasetId: "v3_Semi_Private",
      sourceUrl: "https://arcprize.org/media/data/leaderboard/v3.json",
    },
    sourceDataKey: "arcAgi3",
    sourceRowsKey: "arcAgi3Rows",
  },
  arena_webdev: {
    group: "standalone",
    id: "arena",
    loader: {
      kind: "arena_webdev",
      sourceUrl: "https://arena.ai/leaderboard/code/webdev",
    },
    sourceDataKey: "arenaWebDev",
    sourceRowsKey: "arenaWebDevRows",
  },
  automation_bench: {
    group: "standalone",
    id: "zapier",
    roles: ["observation", "resource"],
    loader: {
      kind: "automation_bench",
      sourceUrl: "https://zapier.com/benchmarks",
    },
    sourceDataKey: "automationBench",
    sourceRowsKey: "automationBenchRows",
  },
  biomysterybench: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "overall",
      sourceUrl: "https://www.vals.ai/benchmarks/biomysterybench",
    },
    sourceDataKey: "bioMysteryBench",
    sourceRowsKey: "bioMysteryBenchRows",
  },
  blueprint_bench_2: {
    group: "epoch",
    id: "epoch",
    loader: {
      kind: "epoch_external",
      sourceUrl: "https://epoch.ai/data/external_benchmarks/blueprint_bench_2.csv",
    },
    sourceDataKey: "blueprintBench",
    sourceRowsKey: "blueprintBenchRows",
  },
  cais_capabilities_index: {
    group: "standalone",
    id: "cais",
    loader: {
      kind: "cais_dashboard",
      sourceUrl: "https://dashboard.safe.ai/",
    },
    sourceDataKey: "caisCapabilitiesIndex",
    sourceRowsKey: "caisCapabilitiesIndexRows",
  },
  chartography: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/chartography",
    },
    sourceDataKey: "chartography",
    sourceRowsKey: "chartographyRows",
  },
  chess_puzzles: {
    group: "epoch",
    id: "epoch",
    loader: {
      kind: "epoch_runs",
      task: "Chess Puzzles",
      eligibility: { latestTaskVersion: "major" },
    },
    sourceDataKey: "chessPuzzles",
    sourceRowsKey: "chessPuzzleRows",
  },
  code_migration: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "overall",
      sourceUrl: "https://www.vals.ai/benchmarks/code-migration-v1-1",
    },
    sourceDataKey: "codeMigration",
    sourceRowsKey: "codeMigrationRows",
  },
  complex_constraints: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/complex-constraints",
    },
    sourceDataKey: "complexConstraints",
    sourceRowsKey: "complexConstraintsRows",
  },
  cursorbench: {
    group: "standalone",
    id: "cursor",
    roles: ["observation", "resource"],
    loader: {
      kind: "cursorbench",
      sourceUrl: "https://cursor.com/cursorbench",
    },
    sourceDataKey: "cursorBench",
    sourceRowsKey: "cursorBenchRows",
  },
  dayjob_finance: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/dayjob-finance",
    },
    sourceDataKey: "dayjobFinance",
    sourceRowsKey: "dayjobFinanceRows",
  },
  dayjob_healthcare: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/dayjob-healthcare",
    },
    sourceDataKey: "dayjobHealthcare",
    sourceRowsKey: "dayjobHealthcareRows",
  },
  dayjob_law: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/dayjob-law",
    },
    sourceDataKey: "dayjobLaw",
    sourceRowsKey: "dayjobLawRows",
  },
  dayjob_tax: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/dayjob-tax",
    },
    sourceDataKey: "dayjobTax",
    sourceRowsKey: "dayjobTaxRows",
  },
  ebr_bench: {
    group: "epoch",
    id: "epoch",
    loader: { kind: "epoch_runs", task: "EBR-bench", eligibility: { requireStandardError: true } },
    sourceDataKey: "ebrBench",
    sourceRowsKey: "ebrBenchRows",
  },
  emb: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "overall",
      sourceUrl: "https://www.vals.ai/benchmarks/emb-v1-1",
    },
    sourceDataKey: "emb",
    sourceRowsKey: "embRows",
  },
  enigmaeval: {
    group: "standalone",
    id: "cais",
    loader: {
      kind: "cais_dashboard",
      sourceUrl: "https://dashboard.safe.ai/",
    },
    sourceDataKey: "enigmaeval",
    sourceRowsKey: "enigmaevalRows",
  },
  epoch_capabilities_index: {
    group: "epoch",
    id: "epoch",
    loader: {
      kind: "epoch_capabilities_index",
      sourceUrl: "https://epoch.ai/data/eci_scores.csv",
    },
    sourceDataKey: "epochCapabilitiesIndex",
    sourceRowsKey: "epochCapabilitiesIndexRows",
  },
  erqa: {
    group: "standalone",
    id: "cais",
    loader: {
      kind: "cais_dashboard",
      sourceUrl: "https://dashboard.safe.ai/",
    },
    sourceDataKey: "erqa",
    sourceRowsKey: "erqaRows",
  },
  finance_agent: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "all_pass",
      sourceUrl: "https://www.vals.ai/benchmarks/fabv2-1",
    },
    sourceDataKey: "financeAgent",
    sourceRowsKey: "financeAgentRows",
  },
  frontiermath_tier_4: {
    group: "epoch",
    id: "epoch",
    loader: {
      kind: "epoch_runs",
      task: "FrontierMath-Tier-4-v2-Private",
      eligibility: { latestTaskVersion: "major" },
    },
    sourceDataKey: "frontierMathTier4",
    sourceRowsKey: "frontierMathTier4Rows",
  },
  gdp_pdf: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/leaderboards/gdp-pdf",
    },
    sourceDataKey: "gdpPdf",
    sourceRowsKey: "gdpPdfRows",
  },
  gdp_xlsx: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/gdp-xlsx",
    },
    sourceDataKey: "gdpXlsx",
    sourceRowsKey: "gdpXlsxRows",
  },
  gdpx: {
    group: "standalone",
    id: "semianalysis",
    roles: ["observation", "resource"],
    loader: {
      kind: "gdpx",
      sourceUrl: "https://gdpx.semianalysis.com",
    },
    sourceDataKey: "gdpx",
    sourceRowsKey: "gdpxRows",
  },
  handbook_md: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/handbook",
    },
    sourceDataKey: "handbookMd",
    sourceRowsKey: "handbookMdRows",
  },
  intphys2: {
    group: "standalone",
    id: "cais",
    loader: {
      kind: "cais_dashboard",
      sourceUrl: "https://dashboard.safe.ai/",
    },
    sourceDataKey: "intphys2",
    sourceRowsKey: "intphys2Rows",
  },
  mazebench: {
    group: "standalone",
    id: "mazebench",
    loader: {
      kind: "mazebench",
      sourceUrl: "https://mazebench.com/data/ai-leaderboards.json",
    },
    sourceDataKey: "mazeBench",
    sourceRowsKey: "mazeBenchRows",
  },
  mindcube: {
    group: "standalone",
    id: "cais",
    loader: {
      kind: "cais_dashboard",
      sourceUrl: "https://dashboard.safe.ai/",
    },
    sourceDataKey: "mindcube",
    sourceRowsKey: "mindcubeRows",
  },
  mirrorcode: {
    group: "epoch",
    id: "epoch",
    loader: { kind: "epoch_runs", task: "MirrorCode" },
    sourceDataKey: "mirrorCode",
    sourceRowsKey: "mirrorCodeRows",
  },
  mysterymechanism: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "overall",
      sourceUrl: "https://www.vals.ai/benchmarks/mysterymechanism",
    },
    sourceDataKey: "mysteryMechanism",
    sourceRowsKey: "mysteryMechanismRows",
  },
  programbench: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "almost",
      sourceUrl: "https://www.vals.ai/benchmarks/programbench",
    },
    sourceDataKey: "programBench",
    sourceRowsKey: "programBenchRows",
  },
  public_benefits_bench: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "overall",
      sourceUrl: "https://www.vals.ai/benchmarks/public-benefits-bench",
    },
    sourceDataKey: "publicBenefitsBench",
    sourceRowsKey: "publicBenefitsBenchRows",
  },
  robo_bench: {
    group: "vals",
    id: "vals",
    loader: {
      kind: "vals",
      canonicalTask: "overall",
      sourceUrl: "https://www.vals.ai/benchmarks/robo_bench",
      costAndLatencyPerTask: false,
    },
    sourceDataKey: "roboBench",
    sourceRowsKey: "roboBenchRows",
  },
  rsi_benchmark: {
    group: "vals",
    id: "vals",
    loader: { kind: "vals_rsi", sourceUrl: "https://www.vals.ai/benchmarks/rsi_index" },
    sourceDataKey: "rsiBenchmark",
    sourceRowsKey: "rsiBenchmarkRows",
  },
  simpleqa_verified: {
    group: "epoch",
    id: "epoch",
    loader: {
      kind: "epoch_runs",
      task: "SimpleQA Verified",
      eligibility: {
        latestTaskVersion: "minor",
        originalTaskName: "SimpleQA Verified (anti-abstention)",
        excludedModelIds: ["qwen3-max-2025-09-23"],
      },
    },
    sourceDataKey: "simpleQaVerified",
    sourceRowsKey: "simpleQaVerifiedRows",
  },
  spatialviz: {
    group: "standalone",
    id: "cais",
    loader: {
      kind: "cais_dashboard",
      sourceUrl: "https://dashboard.safe.ai/",
    },
    sourceDataKey: "spatialviz",
    sourceRowsKey: "spatialvizRows",
  },
  sre_bench: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "partial",
      sourceUrl: "https://www.vals.ai/benchmarks/srebench",
    },
    sourceDataKey: "sreBench",
    sourceRowsKey: "sreBenchRows",
  },
  sudo_l7: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks/sudo-l7",
    },
    sourceDataKey: "sudoL7",
    sourceRowsKey: "sudoL7Rows",
  },
  superchem: {
    group: "standalone",
    id: "mercor",
    loader: {
      kind: "mercor",
      sourceUrl: "https://www.mercor.com/apex/oss-benchmarks/oss-super-chem-leaderboard/",
      harness: null,
    },
    sourceDataKey: "superchem",
    sourceRowsKey: "superchemRows",
  },
  surge_intelligence_index: {
    group: "surge",
    id: "surge",
    loader: {
      kind: "surge",
      sourceUrl: "https://surgehq.ai/benchmarks",
      view: "index",
    },
    sourceDataKey: "surgeIntelligenceIndex",
    sourceRowsKey: "surgeIntelligenceIndexRows",
  },
  terminal_bench_science: {
    group: "standalone",
    id: "terminal_bench_science",
    roles: ["observation", "resource"],
    loader: {
      kind: "terminal_bench_science",
      sourceUrl:
        "https://www.terminal-bench-science.ai/api/leaderboard?package=terminal-bench-science%2Fterminal-bench-science&name=v0-1-eval",
    },
    sourceDataKey: "terminalBenchScience",
    sourceRowsKey: "terminalBenchScienceRows",
  },
  textquests: {
    group: "standalone",
    id: "cais",
    loader: {
      kind: "cais_dashboard",
      sourceUrl: "https://dashboard.safe.ai/",
    },
    sourceDataKey: "textquests",
    sourceRowsKey: "textquestsRows",
  },
  vibe_code: {
    group: "vals",
    id: "vals",
    roles: ["observation", "resource"],
    loader: {
      kind: "vals",
      canonicalTask: "overall",
      sourceUrl: "https://www.vals.ai/benchmarks/vibe-code-v1-1-1",
    },
    sourceDataKey: "vibeCode",
    sourceRowsKey: "vibeCodeRows",
  },
  voxelbench: {
    group: "standalone",
    id: "voxelbench",
    loader: {
      kind: "voxelbench",
      sourceUrl: "https://voxelbench.ai/api/leaderboard?limit=100&type=text",
    },
    sourceDataKey: "voxelBench",
    sourceRowsKey: "voxelBenchRows",
  },
  weirdml: {
    group: "standalone",
    id: "weirdml",
    loader: {
      kind: "weirdml",
      sourceUrl: "https://htihle.github.io/assets/data/weirdml_v3.json",
      crosswalkSourceUrl: "https://epoch.ai/data/external_benchmarks/weirdml_v3.csv",
    },
    sourceDataKey: "weirdMl",
    sourceRowsKey: "weirdMlRows",
  },
} as const satisfies Readonly<
  Partial<
    Record<
      BenchmarkKey,
      {
        group: BenchmarkSourceFamily;
        id: string;
        roles?: readonly ["observation"] | readonly ["observation", "resource"];
        loader: BenchmarkObservationLoader;
        sourceDataKey: string;
        sourceRowsKey: string;
      }
    >
  >
>;

/** Extended sources declare complete source facets when the standard contract is insufficient. */
export const BENCHMARK_EXTENDED_SOURCES = {
  aa_intelligence_index: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation"],
      },
    ],
  },
  agents_last_exam: {
    inputs: [
      {
        group: "standalone",
        id: "agents_last_exam",
        roles: ["observation", "resource"],
        runtime: { key: "agents_last_exam", publicRows: true },
      },
    ],
  },
  ale_bench: {
    inputs: [
      {
        group: "standalone",
        id: "sakana",
        roles: ["observation", "resource"],
        runtime: { key: "ale_bench", publicRows: true },
      },
      { group: "epoch", id: "epoch", roles: ["observation", "resource"] },
    ],
  },
  analyst_agent: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "analystAgent",
            resourceKey: "analystAgent",
            url: "https://artificialanalysis.ai/evaluations/aa-analyst-agent",
            methodologyName: "AA-AnalystAgent",
          },
        ],
      },
    ],
  },
  arena_agent: {
    inputs: [
      {
        group: "standalone",
        id: "arena_agent",
        roles: ["observation"],
        runtime: { key: "arena_agent", publicRows: true },
      },
    ],
  },
  briefcase: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "briefcaseElo",
            resourceKey: "briefcase",
            url: "https://artificialanalysis.ai/evaluations/aa-briefcase",
            methodologyName: "AA-Briefcase",
          },
        ],
      },
    ],
  },
  code2video_aa: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "code2videoElo",
            resourceKey: "code2video",
            url: "https://artificialanalysis.ai/evaluations/code2video-aa",
            methodologyName: "Code2Video-AA",
          },
        ],
      },
    ],
  },
  critpt: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "critptAgenticHard",
            resourceKey: "critptAgenticHard",
            url: "https://artificialanalysis.ai/evaluations/critpt-v2?critpt-subset=hard",
            methodologyName: "CritPt (Hard Subset)",
          },
        ],
      },
    ],
  },
  frontier_code: {
    inputs: [
      {
        group: "standalone",
        id: "cognition",
        roles: ["observation", "resource"],
        runtime: { key: "frontier_code", publicRows: true },
      },
    ],
  },
  gdpval_normalized: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "gdpval",
            resourceKey: "gdpval",
            url: "https://artificialanalysis.ai/evaluations/gdpval-aa",
            methodologyName: "GDPval-AA",
          },
        ],
      },
    ],
  },
  hle: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "hleDiamond",
            resourceKey: "hleDiamond",
            url: "https://artificialanalysis.ai/evaluations/hle-diamond",
            methodologyName: "HLE-Diamond",
          },
        ],
      },
    ],
  },
  mlcr_aa: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "mlcrOverall",
            resourceKey: "mlcr",
            url: "https://artificialanalysis.ai/evaluations/mlcr-aa",
            methodologyName: "MLCR-AA",
          },
        ],
      },
    ],
  },
  omniscience_accuracy: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scorePath: ["omniscienceBreakdown", "accuracy"],
            resourceKey: "omniscience",
            url: "https://artificialanalysis.ai/evaluations/omniscience",
            methodologyName: "AA-Omniscience",
          },
        ],
      },
    ],
  },
  riemann_bench: {
    inputs: [
      {
        group: "surge",
        id: "surge",
        roles: ["observation"],
        runtime: { key: "riemann_bench", publicRows: true },
      },
    ],
  },
  terminal_bench: {
    inputs: [
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            url: "https://artificialanalysis.ai/evaluations/terminalbench-4-1",
            methodologyName: "Terminal-Bench",
            scoreKey: "terminalBench41",
            resourceKey: "terminalBench41",
            // Combining with the official board assumes its tasks, so this page supplies rows only while it reports the official board's version.
            version: "4.1",
          },
        ],
      },
      {
        group: "standalone",
        id: "terminal_bench",
        roles: ["observation", "resource"],
        runtime: { key: "terminal_bench", publicRows: true },
      },
    ],
  },
  terminal_bench_science: {
    inputs: [
      {
        group: "standalone",
        id: "terminal_bench_science",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "benchmark_observation",
            sourceDataKey: "terminalBenchScience",
            sourceRowsKey: "terminalBenchScienceRows",
          },
        ],
      },
      { group: "vals", id: "vals", roles: ["observation", "resource"] },
      {
        group: "artificial_analysis",
        id: "artificial_analysis",
        roles: ["observation", "resource"],
        adapters: [
          {
            kind: "artificial_analysis_resource_page",
            scoreKey: "terminalBenchScience",
            resourceKey: "terminalBenchScience",
            url: "https://artificialanalysis.ai/evaluations/terminal-bench-science",
            methodologyName: "Terminal-Bench-Science",
            version: "0.1",
          },
        ],
      },
    ],
  },
  vals_index: {
    inputs: [
      {
        group: "vals",
        id: "vals",
        roles: ["observation"],
        runtime: { key: "vals_index", publicRows: true },
      },
    ],
  },
  vending_bench_2: {
    inputs: [
      {
        group: "standalone",
        id: "andon_labs",
        roles: ["observation"],
        runtime: { key: "vending_bench_2", publicRows: true },
      },
    ],
  },
  weirdml: {
    inputs: [
      {
        group: BENCHMARK_STANDARD_SOURCES.weirdml.group,
        id: BENCHMARK_STANDARD_SOURCES.weirdml.id,
        roles: ["observation"],
        adapters: [
          {
            kind: "benchmark_observation",
            sourceDataKey: BENCHMARK_STANDARD_SOURCES.weirdml.sourceDataKey,
            sourceRowsKey: BENCHMARK_STANDARD_SOURCES.weirdml.sourceRowsKey,
          },
        ],
      },
      { group: "epoch", id: "epoch", roles: ["observation"] },
    ],
  },
} as const satisfies Partial<Record<BenchmarkKey, BenchmarkSourceDeclarationFacet>>;
export const BENCHMARK_PROCESSING_OVERRIDES = {
  agents_last_exam: {
    aggregation: { kind: "custom" },
  },
  ale_bench: {
    sourceCrosswalk: { kind: "custom" },
  },
  briefcase: {
    transform: {
      kind: "linear",
      input: [500, 2_500],
      output: [0, 1],
      clamp: true,
    },
  },
  gdpval_normalized: {
    transform: {
      kind: "linear",
      input: [500, 2_500],
      output: [0, 1],
      clamp: true,
    },
  },
  terminal_bench: {
    aggregation: { kind: "custom" },
    sourceCrosswalk: { kind: "custom" },
  },
  terminal_bench_science: {
    aggregation: { kind: "custom" },
    sourceCrosswalk: { kind: "custom" },
  },
  weirdml: { sourceCrosswalk: { kind: "custom" } },
} as const satisfies Partial<Record<BenchmarkKey, Partial<BenchmarkProcessingFacet>>>;

export const BENCHMARK_PERSISTENCE_OVERRIDES = {
  aa_intelligence_index: {
    location: { kind: "intelligence", field: "intelligence_index" },
  },
  omniscience_accuracy: {
    location: { kind: "intelligence", field: "omniscience_accuracy" },
  },
} as const satisfies Partial<Record<BenchmarkKey, BenchmarkPersistenceFacet>>;
