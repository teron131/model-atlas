/** Benchmark presentation policy owns labels, tooltips, columns, and ordering; a tooltip entry also declares its benchmark's version, which the registry composes into the catalog. */

import type {
  BenchmarkColumnFacet,
  BenchmarkPresentationDetail,
  BenchmarkTaskMetricColumnFacet,
} from "../factory";
import { INDEX_POLICIES, isAggregateIndex } from "../index-policy";
import {
  BENCHMARK_RESOURCE_PROFILES,
  BENCHMARK_SCORING_WEIGHTS,
  type BenchmarkKey,
} from "./portfolio";

export const BENCHMARK_TOOLTIPS = {
  aa_3d: {
    body: "Build interactive three.js scenes from written briefs as an agent with Blender, physics, assets, and screenshot review, judged in blind human comparisons.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Metric", "human preference Elo"],
      ["Scoring", "observed-range normalization to 0–100"],
      ["Role", "agentic 3D scene construction"],
    ],
  },
  aa_intelligence_index: {
    body: "Composite score weighted equally across knowledge work, coding, science, and general-knowledge evaluations.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Role", "broad intelligence index"],
    ],
  },
  agents_last_exam: {
    version: "1.1",
    body: "Software and professional tasks with credit for complete solutions and partial progress.",
    rows: [
      ["Source", "Agents' Last Exam"],
      ["Role", "instruction- and tool-driven work"],
    ],
  },
  ale_bench: {
    body: "Design and refine heuristic-optimization algorithms through execution feedback.",
    rows: [
      ["Source", "Sakana AI; Epoch validation"],
      ["Role", "algorithm design and code execution"],
    ],
  },
  analyst_agent: {
    body: "Use code to answer quantitative business and science questions from spreadsheets and documents.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Metric", "pass^5"],
      ["Role", "quantitative analysis workflow"],
    ],
  },
  apex_agents: {
    body: "Complete long consulting, investment-banking, and legal tasks across files and workplace tools.",
    rows: [
      ["Source", "Mercor"],
      ["Role", "long-horizon professional execution"],
    ],
  },
  apex_swe: {
    body: "Complete service integrations and diagnose software failures using production-style telemetry.",
    rows: [
      ["Source", "Mercor"],
      ["Metric", "Pass@1, Terminus-2"],
      ["Role", "software integration and debugging"],
    ],
  },
  arc_agi_2: {
    body: "Infer abstract visual transformations from a few examples.",
    rows: [
      ["Source", "ARC Prize verified leaderboard"],
      ["Split", "Semi-Private"],
      ["Metric", "task success"],
      ["Role", "fluid reasoning"],
    ],
  },
  arc_agi_3: {
    body: "Discover rules and solve unfamiliar interactive environments through efficient action and feedback.",
    rows: [
      ["Source", "ARC Prize verified leaderboard"],
      ["Split", "Semi-Private"],
      ["Metric", "human-relative action efficiency"],
      ["Harness", "Standard"],
      ["Role", "interactive fluid reasoning"],
    ],
  },
  arena_agent: {
    body: "Randomized Agent Mode sessions measuring task success, user feedback, steerability, and tool reliability by orchestrator model.",
    rows: [
      ["Source", "Arena"],
      ["Role", "real-world agent performance"],
    ],
  },
  arena_webdev: {
    body: "Build interactive web apps judged in human comparisons for functionality, usability, design, and fidelity. A product-construction signal from evaluated model and harness configurations.",
    rows: [
      ["Source", "Arena"],
      ["Split", "WebDev Overall"],
      ["Metric", "human preference rating"],
      ["Scoring", "observed-range normalization to 0–100"],
      ["Role", "web application construction"],
    ],
  },
  automation_bench: {
    body: "Complete simulated SaaS workflows; every required final-state check must pass.",
    rows: [
      ["Source", "Zapier"],
      ["Metric", "tasks completed correctly"],
      ["Role", "agentic SaaS workflow"],
    ],
  },
  biomysterybench: {
    body: "Investigate anonymized biological datasets through analysis code, scientific tools, and domain reasoning.",
    rows: [
      ["Source", "Vals AI; tasks by Anthropic"],
      ["Metric", "mean accuracy across three full runs"],
      ["Role", "bioinformatics research"],
    ],
  },
  blueprint_bench_2: {
    body: "Reconstruct apartment floor plans from interior photographs.",
    rows: [
      ["Source", "Andon Labs"],
      ["Role", "spatial reasoning"],
    ],
  },
  briefcase: {
    version: "1.1",
    body: "Create business spreadsheets, presentations, and memos, graded for correctness, analysis, and presentation.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Role", "multi-artifact professional work"],
    ],
  },
  cais_capabilities_index: {
    body: "Atlas-derived mean of two Text and five Vision benchmarks from CAIS.",
    rows: [
      ["Source", "CAIS AI Dashboard"],
      ["Formula", "(2 × Text + 5 × Vision) / 7"],
      ["Role", "broad multimodal capability proxy"],
    ],
  },
  chartography: {
    body: "Interpret specialized charts using domain knowledge and multi-step reasoning.",
    rows: [
      ["Source", "Surge AI"],
      ["Role", "professional graphical reasoning"],
    ],
  },
  chess_puzzles: {
    version: "2",
    body: "Choose the best move in 100 novel, engine-generated FEN positions using the submission-tool harness.",
    rows: [
      ["Source", "Epoch AI"],
      ["Metric", "exact-move accuracy; 1M output-token budget"],
      ["Role", "planning and game reasoning"],
    ],
  },
  code2video_aa: {
    body: "Write HTML animation code in one call from motion-design briefs, judged by a model in blind comparisons of the rendered videos.",
    rows: [
      ["Source", "Artificial Analysis; HeyGen benchmark"],
      ["Metric", "model-judged pairwise Elo"],
      ["Scoring", "observed-range normalization to 0–100"],
      ["Role", "motion-graphics code"],
    ],
  },
  code_migration: {
    version: "1.1",
    body: "Port programs to new languages, checked by hidden behavioral tests and anti-cheat checks.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "hidden-test pass rate"],
      ["Role", "repository migration workflow"],
    ],
  },
  complex_constraints: {
    body: "Complete professional writing, scheduling, and planning tasks with interdependent, conditional, implicit, and multistep requirements.",
    rows: [
      ["Source", "Surge AI"],
      ["Metric", "all-criteria task pass rate"],
      ["Role", "complex instruction following"],
    ],
  },
  critpt: {
    version: "2",
    body: "Solve research-level physics challenges with an offline Python agent, graded by the authors' answer server.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Split", "Hard subset (40 of 70 challenges)"],
      ["Role", "physics reasoning"],
    ],
  },
  cursorbench: {
    version: "4.1",
    body: "Complete short, ambiguous, multi-file requests from Cursor's own engineers' sessions, judged by agent graders with the code they shipped as a reference.",
    rows: [
      ["Source", "Cursor (owned by xAI)"],
      ["Role", "repository problem solving"],
    ],
  },
  dayjob_finance: {
    body: "Complete complex finance assignments from documents, calculations, and business context.",
    rows: [
      ["Source", "Surge AI"],
      ["Metric", "pass@1 at 95% of rubric criteria (five attempts per task)"],
      ["Scope", "80 tasks; 3 public samples"],
      ["Role", "financial reasoning and deliverable completion"],
    ],
  },
  dayjob_healthcare: {
    body: "Complete clinical care and coverage assignments from fragmented medical records.",
    rows: [
      ["Source", "Surge AI"],
      ["Metric", "pass@1 at 95% of rubric criteria (five attempts per task)"],
      ["Scope", "50 tasks; 3 public samples"],
      ["Role", "clinical judgment and deliverable completion"],
    ],
  },
  dayjob_law: {
    body: "Complete legal matters from brief requests and contradictory case files.",
    rows: [
      ["Source", "Surge AI"],
      ["Metric", "pass@1 at 95% of rubric criteria (five attempts per task)"],
      ["Scope", "71 tasks; 2 public samples"],
      ["Role", "legal judgment and deliverable completion"],
    ],
  },
  dayjob_tax: {
    body: "Complete tax returns, workpapers, reviews, and client advice from conflicting client records.",
    rows: [
      ["Source", "Surge AI"],
      ["Metric", "pass@1 at 95% of rubric criteria (five attempts per task)"],
      ["Scope", "50 tasks; 2 public samples"],
      ["Role", "tax judgment and deliverable completion"],
    ],
  },
  ebr_bench: {
    body: "Learn an unfamiliar strategy game through repeated play and persistent notes.",
    rows: [
      ["Source", "Epoch AI"],
      ["Role", "learning from experience"],
    ],
  },
  emb: {
    version: "1.1",
    body: "Build Excel financial models from prompts and spreadsheets, including LBO, DCF, and M&A.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "overall accuracy"],
      ["Role", "financial-model construction"],
    ],
  },
  enigmaeval: {
    body: "Solve long multimodal puzzles through hidden-pattern discovery and multi-step deduction.",
    rows: [
      ["Source", "CAIS AI Dashboard"],
      ["Metric", "dashboard accuracy"],
      ["Role", "creative and unstructured reasoning"],
    ],
  },
  epoch_capabilities_index: {
    body: "Combine diverse capability benchmarks to compare models over time.",
    rows: [
      ["Source", "Epoch AI"],
      ["Role", "general capability context"],
    ],
  },
  erqa: {
    body: "Answer multimodal questions about spatial relations, trajectories, actions, and physical states.",
    rows: [
      ["Source", "CAIS AI Dashboard"],
      ["Metric", "dashboard accuracy"],
      ["Role", "embodied visual reasoning"],
    ],
  },
  finance_agent: {
    version: "2.1",
    body: "Analyze public-company filings using research, calculation, and retrieval tools.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "strict all-pass rate"],
      ["Role", "finance research and analysis"],
    ],
  },
  frontier_code: {
    version: "2.0",
    body: "Make repository-wide changes tested for correctness, quality, and mergeability.",
    rows: [
      ["Source", "Cognition"],
      ["Role", "repository-scale software engineering"],
    ],
  },
  frontiermath_tier_4: {
    version: "2",
    body: "Solve original, expert-written research-level mathematics problems.",
    rows: [
      ["Source", "Epoch AI"],
      ["Role", "research-level mathematics"],
    ],
  },
  gdp_pdf: {
    body: "Answer professional questions from PDFs containing diagrams, tables, forms, and technical content.",
    rows: [
      ["Source", "Surge AI"],
      ["Role", "document reasoning"],
    ],
  },
  gdp_xlsx: {
    body: "Answer professional questions by reconciling workbook data, formulas, formatting, and business rules across sheets.",
    rows: [
      ["Source", "Surge AI"],
      ["Metric", "mean rubric credit across five attempts"],
      ["Scope", "70 tasks; 3 public samples"],
      ["Role", "spreadsheet reasoning and analysis"],
    ],
  },
  gdpval_normalized: {
    version: "2.1",
    body: "Create documents, spreadsheets, slides, and diagrams for 44 occupations, judged in blind comparisons.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Metric", "normalized Elo"],
      ["Role", "real work completion"],
    ],
  },
  gdpx: {
    version: "1.0",
    body: "Complete long expert tasks in real professional software across 11 domains, from chip design and CAD to deal modeling and live security systems.",
    rows: [
      ["Source", "SemiAnalysis"],
      ["Metric", "mean of 11 equally weighted domains; three attempts per task"],
      ["Harness", "each lab's own agent; model-plus-agent evidence"],
      ["Role", "long-horizon expert work"],
    ],
  },
  handbook_md: {
    body: "Follow long company handbooks to complete enterprise tasks using internal tools and external MCP servers.",
    rows: [
      ["Source", "Surge AI"],
      ["Role", "policy-grounded workflow execution"],
    ],
  },
  hle: {
    body: "Answer 1,000 refined expert questions across mathematics, science, humanities, and other academic fields, including image questions.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Role", "frontier reasoning"],
    ],
  },
  intphys2: {
    body: "Judge physical plausibility in videos testing permanence, immutability, continuity, and solidity.",
    rows: [
      ["Source", "CAIS AI Dashboard"],
      ["Metric", "dashboard accuracy"],
      ["Role", "intuitive physics understanding"],
    ],
  },
  mazebench: {
    version: "1",
    body: "Explore one 256-room world of box-pushing puzzles from ASCII views and collect its 100 gems in a single long run.",
    rows: [
      ["Source", "MazeBench"],
      ["Metric", "gems collected of 100 within $2,000 of estimated API cost"],
      ["Harness", "each lab's own coding agent without code tools; model-plus-agent evidence"],
      ["Role", "long-horizon exploration and puzzle solving"],
    ],
  },
  mindcube: {
    body: "Infer hidden spatial relationships and perspective changes from limited scene views.",
    rows: [
      ["Source", "CAIS AI Dashboard"],
      ["Metric", "dashboard accuracy"],
      ["Role", "spatial mental modeling"],
    ],
  },
  mirrorcode: {
    body: "Reconstruct medium and large programs from docs and black-box execution; all visible and hidden tests must pass.",
    rows: [
      ["Source", "Epoch AI"],
      ["Configuration", "ML, private tests, two languages"],
      ["Metric", "complete-solve rate"],
      ["Role", "long-horizon program reconstruction"],
    ],
  },
  mlcr_aa: {
    body: "Synthesize chronology, causality, and claim relevance across long medical records.",
    rows: [
      ["Source", "Artificial Analysis; Wisedocs benchmark"],
      ["Metric", "accurate, complete, and concise task pass rate"],
      ["Role", "medical long-context reasoning"],
    ],
  },
  mysterymechanism: {
    body: "Recover hidden mathematical relationships by choosing bounded experiments and fitting an executable law.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "functional recovery accuracy"],
      ["Role", "experimental mathematical discovery"],
    ],
  },
  omniscience_accuracy: {
    body: "Factual questions from authoritative sources, scored by accuracy.",
    rows: [
      ["Source", "Artificial Analysis"],
      ["Role", "knowledge accuracy"],
    ],
  },
  programbench: {
    body: "Write programs from natural-language requirements, scored by behavioral tests.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "almost resolved (at least 95% of tests)"],
      ["Role", "program construction"],
    ],
  },
  public_benefits_bench: {
    body: "Answer SNAP eligibility and policy questions through web research and follow-ups, graded by expert-validated rubrics.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "overall accuracy"],
      ["Role", "public-benefits case analysis"],
    ],
  },
  riemann_bench: {
    body: "Solve private research-level mathematics problems.",
    rows: [
      ["Source", "Surge AI"],
      ["Role", "research-level math reasoning"],
    ],
  },
  robo_bench: {
    body: "Control a simulated robot arm and humanoid in real time from motor commands and camera images, with three minutes per task.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "mean milestone score across 24 tasks"],
      ["Harness", "each lab's own coding agent; model-plus-agent evidence"],
      ["Role", "real-time robot control"],
    ],
  },
  rsi_benchmark: {
    version: "1.1",
    body: "Conduct autonomous LLM research across compression, training, harness design, and post-training.",
    rows: [
      ["Source", "Vals RSI Index"],
      ["Metric", "mean of four reference-anchored task scores"],
      ["Harness", "model-specific agent products; model-plus-agent evidence"],
      ["Role", "autonomous LLM R&D"],
    ],
  },
  simpleqa_verified: {
    version: "1.2",
    body: "Answer 1,000 general-knowledge questions under Epoch's anti-abstention methodology.",
    rows: [
      ["Source", "Epoch AI"],
      ["Metric", "reference-grounded accuracy"],
      ["Version", "1.2.0 anti-abstention cohort"],
      ["Role", "general factual knowledge"],
    ],
  },
  spatialviz: {
    body: "Mentally rotate, fold, penetrate, and animate visual structures.",
    rows: [
      ["Source", "CAIS AI Dashboard"],
      ["Metric", "dashboard accuracy"],
      ["Role", "spatial visualization"],
    ],
  },
  sre_bench: {
    body: "Recover protected binary programs' behavior through reverse engineering, with deterministic grading.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "Capability Score"],
      ["Scope", "1,572 objectives across 262 instances"],
      ["Role", "binary reverse engineering"],
    ],
  },
  sudo_l7: {
    body: "Complete software engineering tasks that require system understanding, practical judgment, verification, and truthful reporting.",
    rows: [
      ["Source", "Surge AI"],
      ["Metric", "published leaderboard percentage"],
      ["Scope", "60 tasks; model-plus-agent results"],
      ["Role", "reliable software engineering"],
    ],
  },
  superchem: {
    body: "Solve 500 expert-curated multimodal chemistry problems.",
    rows: [
      ["Source", "Mercor; Peking University benchmark"],
      ["Metric", "reported Pass@1"],
      ["Role", "advanced chemical reasoning"],
    ],
  },
  surge_intelligence_index: {
    body: "Combined professional reasoning, agentic, writing, and expert-preference benchmarks.",
    rows: [
      ["Source", "Surge AI"],
      ["Role", "broad capability index"],
    ],
  },
  terminal_bench: {
    version: "4.1",
    body: "Complete difficult software, infrastructure, data, and technical tasks in containerized terminals.",
    rows: [
      ["Source", "Official"],
      ["Metric", "task accuracy"],
      ["Role", "terminal workflow execution"],
    ],
  },
  terminal_bench_science: {
    version: "0.1.0",
    body: "Solve scientific research tasks by building and verifying analytical artifacts in terminals.",
    rows: [
      ["Sources", "Official + Vals (50/50)"],
      ["Metric", "resolution rate"],
      ["Role", "scientific problem solving"],
    ],
  },
  textquests: {
    body: "Navigate long text adventures through planning, trial and error, state tracking, and recovery.",
    rows: [
      ["Source", "CAIS AI Dashboard"],
      ["Metric", "no-clues mean game progress"],
      ["Role", "long-horizon agentic reasoning"],
    ],
  },
  vals_index: {
    version: INDEX_POLICIES.vals_index.version,
    body: "GDP-weighted composite score across eight finance, coding, legal, and tax evaluations.",
    rows: [
      ["Source", "Vals AI"],
      ["Role", "professional finance, coding, legal, and tax work"],
    ],
  },
  vending_bench_2: {
    body: "Run a simulated vending business for a year: inventory, suppliers, pricing, and cash flow.",
    rows: [
      ["Source", "Andon Labs"],
      ["Role", "long-horizon business operation"],
    ],
  },
  vibe_code: {
    version: "1.1.1",
    body: "Build web apps from natural-language specs, graded by browser interaction tests.",
    rows: [
      ["Source", "Vals AI"],
      ["Metric", "overall accuracy"],
      ["Role", "software product construction"],
    ],
  },
  voxelbench: {
    body: "Build 3D voxel scenes from text, judged in anonymous community comparisons. Spatial reasoning and construction count equally; generation and voting are less transparent than verifier-based grading.",
    rows: [
      ["Source", "VoxelBench"],
      ["Metric", "text-prompt Glicko-2 rating; at least 50 votes"],
      ["Scoring", "observed-range normalization to 0–100"],
      ["Role", "spatial reasoning and construction"],
    ],
  },
  weirdml: {
    version: "3",
    body: "Discover hidden structure in unfamiliar scientific data and build working solutions with coding agents. The score rewards earlier progress within a fixed token budget.",
    rows: [
      ["Source", "WeirdML creator; Epoch crosswalk"],
      ["Metric", "official score across 11 tasks"],
      ["Role", "scientific investigation and iterative execution"],
    ],
  },
} as const satisfies Readonly<
  Record<
    BenchmarkKey,
    {
      version?: string;
      body: string;
      rows: readonly BenchmarkPresentationDetail[];
    }
  >
>;

export const BENCHMARK_LABELS = {
  aa_3d: "AA-3D",
  aa_intelligence_index: "Artificial Analysis Intelligence Index",
  agents_last_exam: "Agents' Last Exam",
  ale_bench: "ALE-Bench",
  analyst_agent: "AnalystAgent",
  apex_agents: "APEX Agents",
  apex_swe: "APEX-SWE",
  arc_agi_2: "ARC-AGI-2",
  arc_agi_3: "ARC-AGI-3",
  arena_agent: "Arena Agent",
  arena_webdev: "Arena WebDev",
  automation_bench: "AutomationBench",
  biomysterybench: "BioMysteryBench",
  blueprint_bench_2: "Blueprint-Bench 2",
  briefcase: "Briefcase",
  cais_capabilities_index: "CAIS Capabilities Index",
  chartography: "Chartography",
  chess_puzzles: "Chess Puzzles",
  code2video_aa: "Code2Video-AA",
  code_migration: "Code Migration",
  complex_constraints: "ComplexConstraints",
  critpt: "CritPt",
  cursorbench: "CursorBench",
  dayjob_finance: "DAYJOB: Finance",
  dayjob_healthcare: "DAYJOB: Healthcare",
  dayjob_law: "DAYJOB: Law",
  dayjob_tax: "DAYJOB: Tax",
  ebr_bench: "EBR-Bench",
  emb: "EMB",
  enigmaeval: "EnigmaEval",
  epoch_capabilities_index: "Epoch Capabilities Index",
  erqa: "ERQA",
  finance_agent: "Finance Agent",
  frontier_code: "FrontierCode",
  frontiermath_tier_4: "FrontierMath Tier 4",
  gdp_pdf: "GDP.pdf",
  gdp_xlsx: "GDP.xlsx",
  gdpval_normalized: "GDPval-AA",
  gdpx: "GDPx",
  handbook_md: "HANDBOOK.md",
  hle: "HLE-Diamond",
  intphys2: "IntPhys 2",
  mazebench: "MazeBench",
  mindcube: "MindCube Tiny",
  mirrorcode: "MirrorCode",
  mlcr_aa: "MLCR-AA",
  mysterymechanism: "MysteryMechanism",
  omniscience_accuracy: "Omniscience",
  programbench: "ProgramBench",
  public_benefits_bench: "Public Benefits Bench",
  riemann_bench: "Riemann-bench",
  robo_bench: "Robo-bench",
  rsi_benchmark: "RSI",
  simpleqa_verified: "SimpleQA Verified",
  spatialviz: "SpatialViz-Bench",
  sre_bench: "SRE Bench",
  sudo_l7: "sudo L7",
  superchem: "SUPERChem",
  surge_intelligence_index: "Surge Intelligence Index",
  terminal_bench: "Terminal-Bench",
  terminal_bench_science: "Terminal-Bench-Science",
  textquests: "TextQuests",
  vals_index: "Vals Index",
  vending_bench_2: "Vending-Bench 2",
  vibe_code: "Vibe Code",
  voxelbench: "VoxelBench",
  weirdml: "WeirdML",
} as const satisfies Readonly<Record<BenchmarkKey, string>>;

export const BENCHMARK_SCORING_LABELS: Partial<Record<BenchmarkKey, string>> = {
  aa_intelligence_index: "Artificial Analysis Intelligence Index",
  omniscience_accuracy: "Omniscience accuracy",
};

export const BENCHMARK_DISPLAY_GROUPS = ["indexes", "frontier", "baseline"] as const;
export type BenchmarkDisplayGroup = (typeof BENCHMARK_DISPLAY_GROUPS)[number];

/** Aggregate indexes form their own display group, ahead of the frontier and baseline portfolio classes. */
export function benchmarkDisplayGroup(key: BenchmarkKey): BenchmarkDisplayGroup {
  return isAggregateIndex(key) ? "indexes" : BENCHMARK_SCORING_WEIGHTS[key].group;
}

/** The few familiar aggregate indexes read first, before the long frontier and baseline lists, each group in key order. */
export const BENCHMARK_DISPLAY_ORDER: readonly BenchmarkKey[] = BENCHMARK_DISPLAY_GROUPS.flatMap(
  (group) =>
    (Object.keys(BENCHMARK_SCORING_WEIGHTS) as BenchmarkKey[])
      .filter((key) => benchmarkDisplayGroup(key) === group)
      .sort(),
);

export const BENCHMARK_TASK_METRIC_COLUMNS = {
  agents_last_exam: [
    {
      key: "agentsLastExamCost",
      metric: "cost",
      direction: "ascending",
      label: "ALE$",
      tooltip: {
        title: "Agents' Last Exam cost ↓",
        body: "Estimated cost per task, using the lower of median and mean per-task cost.",
        details: [
          ["Source", "Agents' Last Exam"],
          ["Metric", "cost per task"],
        ],
      },
    },
    {
      key: "agentsLastExamSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "ALE Sec",
      format: "duration",
      tooltip: {
        title: "Agents' Last Exam runtime ↓",
        body: "Runtime per task, using the lower of median and mean per-task duration.",
        details: [
          ["Source", "Agents' Last Exam"],
          ["Metric", "runtime per task"],
        ],
      },
    },
    {
      key: "agentsLastExamOutputTokens",
      metric: "output_tokens",
      direction: "ascending",
      label: "ALE Out",
      tooltip: {
        title: "Agents' Last Exam output tokens ↓",
        body: "Output tokens per task, using the lower of median and mean per-task token usage.",
        details: [
          ["Source", "Agents' Last Exam"],
          ["Metric", "output tokens per task"],
        ],
      },
    },
  ],
  analyst_agent: [
    {
      key: "analystAgentCost",
      metric: "cost",
      direction: "ascending",
      label: "Analyst$",
    },
    {
      key: "analystAgentSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Analyst Sec",
      format: "duration",
    },
    {
      key: "analystAgentTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Analyst Tok",
    },
  ],
  arc_agi_2: [
    {
      key: "arcAgi2Cost",
      metric: "cost",
      direction: "ascending",
      label: "AGI-2$",
      tooltip: {
        title: "ARC-AGI-2 cost per task ↓",
        body: "Official verified semi-private leaderboard cost for one ARC-AGI-2 task.",
        details: [
          ["Source", "ARC Prize"],
          ["Metric", "cost per task"],
        ],
      },
    },
  ],
  arc_agi_3: [
    {
      key: "arcAgi3Cost",
      metric: "cost",
      direction: "ascending",
      label: "AGI-3$",
      tooltip: {
        title: "ARC-AGI-3 cost ↓",
        body: `Total cost divided across ${BENCHMARK_RESOURCE_PROFILES.arc_agi_3.taskRunCount} semi-private environments.`,
        details: [
          ["Source", "ARC Prize"],
          ["Metric", "cost per environment"],
        ],
      },
    },
  ],
  automation_bench: [
    {
      key: "automationBenchCost",
      metric: "cost",
      direction: "ascending",
      label: "Auto$",
      tooltip: {
        title: "AutomationBench cost per task ↓",
        body: "Zapier's reported cost for each comparable standalone task run.",
        details: [
          ["Source", "Zapier"],
          ["Metric", "cost per task"],
        ],
      },
    },
  ],
  biomysterybench: [
    {
      key: "bioMysteryBenchCost",
      metric: "cost",
      direction: "ascending",
      label: "BioMystery$",
    },
    {
      key: "bioMysteryBenchSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "BioMystery Sec",
      format: "duration",
    },
    {
      key: "bioMysteryBenchTokens",
      metric: "tokens",
      direction: "ascending",
      label: "BioMystery Tok",
    },
  ],
  briefcase: [
    {
      key: "briefcaseCost",
      metric: "cost",
      direction: "ascending",
      label: "Briefcase$",
    },
    {
      key: "briefcaseSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Briefcase Sec",
      format: "duration",
    },
    {
      key: "briefcaseTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Briefcase Tok",
    },
  ],
  code2video_aa: [
    {
      key: "code2videoAaCost",
      metric: "cost",
      direction: "ascending",
      label: "C2V$",
    },
    {
      key: "code2videoAaSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "C2V Sec",
    },
    {
      key: "code2videoAaTokens",
      metric: "tokens",
      direction: "ascending",
      label: "C2V Tok",
    },
  ],
  code_migration: [
    {
      key: "codeMigrationCost",
      metric: "cost",
      direction: "ascending",
      label: "Migration$",
    },
    {
      key: "codeMigrationSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Migration Sec",
      format: "duration",
    },
    {
      key: "codeMigrationTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Migration Tok",
    },
  ],
  critpt: [
    {
      key: "critptCost",
      metric: "cost",
      direction: "ascending",
      label: "Crit$",
    },
    {
      key: "critptSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Crit Sec",
    },
    {
      key: "critptTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Crit Tok",
    },
  ],
  cursorbench: [
    {
      key: "cursorBenchCost",
      metric: "cost",
      direction: "ascending",
      label: "Cursor$",
    },
    {
      key: "cursorBenchTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Cursor Tok",
    },
  ],
  emb: [
    {
      key: "embCost",
      metric: "cost",
      direction: "ascending",
      label: "EMB$",
    },
    {
      key: "embSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "EMB Sec",
      format: "duration",
    },
    {
      key: "embTokens",
      metric: "tokens",
      direction: "ascending",
      label: "EMB Tok",
    },
  ],
  finance_agent: [
    {
      key: "financeAgentCost",
      metric: "cost",
      direction: "ascending",
      label: "Finance$",
    },
    {
      key: "financeAgentSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Finance Sec",
      format: "duration",
    },
    {
      key: "financeAgentTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Finance Tok",
    },
  ],
  frontier_code: [
    {
      key: "frontierCodeCost",
      metric: "cost",
      direction: "ascending",
      label: "FC$",
    },
    {
      key: "frontierCodeTokens",
      metric: "tokens",
      direction: "ascending",
      label: "FC Tok",
    },
  ],
  gdpval_normalized: [
    {
      key: "gdpvalCost",
      metric: "cost",
      direction: "ascending",
      label: "GDP$",
    },
    {
      key: "gdpvalSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "GDP Sec",
    },
    {
      key: "gdpvalTokens",
      metric: "tokens",
      direction: "ascending",
      label: "GDP Tok",
    },
  ],
  hle: [
    {
      key: "hleCost",
      metric: "cost",
      direction: "ascending",
      label: "HLE$",
    },
    {
      key: "hleSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "HLE Sec",
    },
    {
      key: "hleTokens",
      metric: "tokens",
      direction: "ascending",
      label: "HLE Tok",
    },
  ],
  mlcr_aa: [
    {
      key: "mlcrAaCost",
      metric: "cost",
      direction: "ascending",
      label: "MLCR$",
    },
    {
      key: "mlcrAaSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "MLCR Sec",
    },
    {
      key: "mlcrAaTokens",
      metric: "tokens",
      direction: "ascending",
      label: "MLCR Tok",
    },
  ],
  mysterymechanism: [
    {
      key: "mysteryMechanismCost",
      metric: "cost",
      direction: "ascending",
      label: "Mystery$",
    },
    {
      key: "mysteryMechanismSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Mystery Sec",
      format: "duration",
    },
    {
      key: "mysteryMechanismTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Mystery Tok",
    },
  ],
  omniscience_accuracy: [
    {
      key: "omniscienceCost",
      metric: "cost",
      direction: "ascending",
      label: "Omni$",
    },
    {
      key: "omniscienceSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Omni Sec",
    },
    {
      key: "omniscienceTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Omni Tok",
    },
  ],
  programbench: [
    {
      key: "programBenchCost",
      metric: "cost",
      direction: "ascending",
      label: "Program$",
    },
    {
      key: "programBenchSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Program Sec",
      format: "duration",
    },
    {
      key: "programBenchTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Program Tok",
    },
  ],
  public_benefits_bench: [
    {
      key: "publicBenefitsBenchCost",
      metric: "cost",
      direction: "ascending",
      label: "Benefits$",
    },
    {
      key: "publicBenefitsBenchSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Benefits Sec",
      format: "duration",
    },
    {
      key: "publicBenefitsBenchTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Benefits Tok",
    },
  ],
  sre_bench: [
    {
      key: "sreBenchCost",
      metric: "cost",
      direction: "ascending",
      label: "SRE$",
    },
    {
      key: "sreBenchSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "SRE Sec",
      format: "duration",
    },
    {
      key: "sreBenchTokens",
      metric: "tokens",
      direction: "ascending",
      label: "SRE Tok",
    },
  ],
  terminal_bench: [
    {
      key: "terminalBenchOfficialCost",
      metric: "cost",
      metricSource: "terminal_bench__source_a",
      direction: "ascending",
      label: "TB$ Off",
      tooltip: {
        title: "Terminal-Bench cost ↓",
        body: "Cost per task attempt; lower is better.",
        details: [
          ["Source", "Official"],
          ["Metric", "cost per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchArtificialAnalysisCost",
      metric: "cost",
      metricSource: "terminal_bench__source_b",
      direction: "ascending",
      label: "TB$ AA",
      tooltip: {
        title: "Terminal-Bench cost ↓",
        body: "Cost per task attempt; lower is better.",
        details: [
          ["Source", "Artificial Analysis"],
          ["Metric", "cost per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchOfficialTokens",
      metric: "tokens",
      metricSource: "terminal_bench__source_a",
      direction: "ascending",
      label: "TB Tok Off",
      tooltip: {
        title: "Terminal-Bench tokens ↓",
        body: "Total tokens per task attempt; lower is better.",
        details: [
          ["Source", "Official"],
          ["Metric", "total tokens per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchArtificialAnalysisTokens",
      metric: "tokens",
      metricSource: "terminal_bench__source_b",
      direction: "ascending",
      label: "TB Tok AA",
      tooltip: {
        title: "Terminal-Bench tokens ↓",
        body: "Total tokens per task attempt; lower is better.",
        details: [
          ["Source", "Artificial Analysis"],
          ["Metric", "total tokens per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchOfficialSeconds",
      metric: "seconds",
      metricSource: "terminal_bench__source_a",
      direction: "ascending",
      label: "TB Sec Off",
      format: "duration",
      tooltip: {
        title: "Terminal-Bench runtime ↓",
        body: "Runtime per task attempt; lower is better.",
        details: [
          ["Source", "Official"],
          ["Metric", "runtime per task attempt"],
        ],
      },
    },
  ],
  terminal_bench_science: [
    {
      key: "terminalBenchScienceOfficialCost",
      metric: "cost",
      metricSource: "terminal_bench_science__source_a",
      direction: "ascending",
      label: "TBS$ Off",
      tooltip: {
        title: "Terminal-Bench-Science cost ↓",
        body: "Cost per task attempt; lower is better.",
        details: [
          ["Source", "Official"],
          ["Metric", "cost per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchScienceValsCost",
      metric: "cost",
      metricSource: "terminal_bench_science__source_b",
      direction: "ascending",
      label: "TBS$ Vals",
      tooltip: {
        title: "Terminal-Bench-Science cost ↓",
        body: "Cost per task attempt; lower is better.",
        details: [
          ["Source", "Vals"],
          ["Metric", "cost per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchScienceArtificialAnalysisCost",
      metric: "cost",
      metricSource: "terminal_bench_science__source_c",
      direction: "ascending",
      label: "TBS$ AA",
      tooltip: {
        title: "Terminal-Bench-Science cost ↓",
        body: "Cost per task attempt; lower is better.",
        details: [
          ["Source", "Artificial Analysis"],
          ["Metric", "cost per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchScienceOfficialTokens",
      metric: "tokens",
      metricSource: "terminal_bench_science__source_a",
      direction: "ascending",
      label: "TBS Tok Off",
      tooltip: {
        title: "Terminal-Bench-Science tokens ↓",
        body: "Total tokens per task attempt; lower is better.",
        details: [
          ["Source", "Official"],
          ["Metric", "total tokens per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchScienceArtificialAnalysisTokens",
      metric: "tokens",
      metricSource: "terminal_bench_science__source_c",
      direction: "ascending",
      label: "TBS Tok AA",
      tooltip: {
        title: "Terminal-Bench-Science tokens ↓",
        body: "Total tokens per task attempt; lower is better.",
        details: [
          ["Source", "Artificial Analysis"],
          ["Metric", "total tokens per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchScienceArtificialAnalysisSeconds",
      metric: "seconds",
      metricSource: "terminal_bench_science__source_c",
      direction: "ascending",
      label: "TBS Sec AA",
      tooltip: {
        title: "Terminal-Bench-Science runtime ↓",
        body: "Artificial Analysis decode time per task attempt; lower is better.",
        details: [
          ["Source", "Artificial Analysis"],
          ["Metric", "decode time per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchScienceValsSeconds",
      metric: "seconds",
      metricSource: "terminal_bench_science__source_b",
      direction: "ascending",
      label: "TBS Sec Vals",
      format: "duration",
      tooltip: {
        title: "Terminal-Bench-Science runtime ↓",
        body: "Runtime per task attempt; lower is better.",
        details: [
          ["Source", "Vals"],
          ["Metric", "runtime per task attempt"],
        ],
      },
    },
    {
      key: "terminalBenchScienceValsTokens",
      metric: "tokens",
      metricSource: "terminal_bench_science__source_b",
      direction: "ascending",
      label: "TBS Tok Vals",
      tooltip: {
        title: "Terminal-Bench-Science tokens ↓",
        body: "Total tokens per task attempt; lower is better.",
        details: [
          ["Source", "Vals"],
          ["Metric", "total tokens per task attempt"],
        ],
      },
    },
  ],
  vibe_code: [
    {
      key: "vibeCodeCost",
      metric: "cost",
      direction: "ascending",
      label: "Vibe$",
    },
    {
      key: "vibeCodeSeconds",
      metric: "seconds",
      direction: "ascending",
      label: "Vibe Sec",
      format: "duration",
    },
    {
      key: "vibeCodeTokens",
      metric: "tokens",
      direction: "ascending",
      label: "Vibe Tok",
    },
  ],
} as const satisfies Partial<Record<BenchmarkKey, readonly BenchmarkTaskMetricColumnFacet[]>>;

export const BENCHMARK_COLUMNS = {
  aa_3d: {
    key: "aa3d",
    label: "AA-3D",
    format: "score",
  },
  aa_intelligence_index: {
    key: "aaIntelligenceIndex",
    label: "AA",
    format: "number",
  },
  agents_last_exam: {
    key: "agentsLastExam",
    label: "ALE",
    format: "percent",
  },
  ale_bench: {
    key: "aleBench",
    label: "ALE-B",
    format: "score",
  },
  analyst_agent: {
    key: "analystAgent",
    label: "Analyst",
    format: "percent",
  },
  apex_agents: {
    key: "apexAgents",
    label: "APEX",
    format: "percent",
  },
  apex_swe: {
    key: "apexSwe",
    label: "APEX-SWE",
    format: "percent",
  },
  arc_agi_2: {
    key: "arcAgi2",
    label: "AGI-2",
    format: "percent",
  },
  arc_agi_3: {
    key: "arcAgi3",
    label: "AGI-3",
    format: "percent",
  },
  arena_agent: {
    key: "arenaAgent",
    label: "Agent",
    format: "score",
  },
  arena_webdev: {
    key: "arenaWebDev",
    label: "WebDev",
    format: "score",
  },
  automation_bench: {
    key: "automationBench",
    label: "Auto",
    format: "percent",
  },
  biomysterybench: {
    key: "bioMysteryBench",
    label: "BioMystery",
    format: "percent",
  },
  blueprint_bench_2: {
    key: "blueprintBench",
    label: "BB2",
    format: "percent",
  },
  briefcase: {
    key: "briefcase",
    label: "Briefcase",
    format: "percent",
  },
  cais_capabilities_index: {
    key: "caisCapabilitiesIndex",
    label: "CAIS",
    format: "percent",
  },
  chartography: {
    key: "chartography",
    label: "Chart",
    format: "percent",
  },
  chess_puzzles: {
    key: "chessPuzzles",
    label: "Chess",
    format: "percent",
  },
  code2video_aa: {
    key: "code2videoAa",
    label: "Code2Video",
    format: "score",
  },
  code_migration: {
    key: "codeMigration",
    label: "Migration",
    format: "percent",
  },
  complex_constraints: {
    key: "complexConstraints",
    label: "Complex",
    format: "percent",
  },
  critpt: {
    key: "critpt",
    label: "CritPt",
    format: "percent",
  },
  cursorbench: {
    key: "cursorBench",
    label: "Cursor",
    format: "percent",
  },
  dayjob_finance: {
    key: "dayjobFinance",
    label: "DayFin",
    format: "percent",
  },
  dayjob_healthcare: {
    key: "dayjobHealthcare",
    label: "DayHealth",
    format: "percent",
  },
  dayjob_law: {
    key: "dayjobLaw",
    label: "DayLaw",
    format: "percent",
  },
  dayjob_tax: {
    key: "dayjobTax",
    label: "DayTax",
    format: "percent",
  },
  ebr_bench: {
    key: "ebrBench",
    label: "EBR",
    format: "percent",
  },
  emb: {
    key: "emb",
    label: "EMB",
    format: "percent",
  },
  enigmaeval: {
    key: "enigmaeval",
    label: "Enigma",
    format: "percent",
  },
  epoch_capabilities_index: {
    key: "epochCapabilitiesIndex",
    label: "ECI",
    format: "number",
  },
  erqa: {
    key: "erqa",
    label: "ERQA",
    format: "percent",
  },
  finance_agent: {
    key: "financeAgent",
    label: "Finance",
    format: "percent",
  },
  frontier_code: {
    key: "frontierCode",
    label: "FCode",
    format: "percent",
  },
  frontiermath_tier_4: {
    key: "frontierMathTier4",
    label: "FM T4",
    format: "percent",
  },
  gdp_pdf: {
    key: "gdpPdf",
    label: "GDP.pdf",
    format: "percent",
  },
  gdp_xlsx: {
    key: "gdpXlsx",
    label: "GDP.xlsx",
    format: "percent",
  },
  gdpval_normalized: {
    key: "gdpval",
    label: "GDPval",
    format: "percent",
  },
  gdpx: {
    key: "gdpx",
    label: "GDPx",
    format: "percent",
  },
  handbook_md: {
    key: "handbookMd",
    label: "Handbook",
    format: "percent",
  },
  hle: {
    key: "hle",
    label: "HLE",
    format: "percent",
  },
  intphys2: {
    key: "intphys2",
    label: "IntPhys",
    format: "percent",
  },
  mazebench: {
    key: "mazeBench",
    label: "MazeBench",
    format: "percent",
  },
  mindcube: {
    key: "mindcube",
    label: "MindCube",
    format: "percent",
  },
  mirrorcode: {
    key: "mirrorCode",
    label: "Mirror",
    format: "percent",
  },
  mlcr_aa: {
    key: "mlcrAa",
    label: "MLCR",
    format: "percent",
  },
  mysterymechanism: {
    key: "mysteryMechanism",
    label: "Mystery",
    format: "percent",
  },
  omniscience_accuracy: {
    key: "omniscience",
    label: "Omni",
    format: "percent",
  },
  programbench: {
    key: "programBench",
    label: "Program",
    format: "percent",
  },
  public_benefits_bench: {
    key: "publicBenefitsBench",
    label: "Benefits",
    format: "percent",
  },
  riemann_bench: {
    key: "riemannBench",
    label: "Riemann",
    format: "percent",
  },
  robo_bench: {
    key: "roboBench",
    label: "Robo",
    format: "percent",
  },
  rsi_benchmark: {
    key: "rsiBenchmark",
    label: "RSI",
    format: "percent",
  },
  simpleqa_verified: {
    key: "simpleQaVerified",
    label: "SimpleQA",
    format: "percent",
  },
  spatialviz: {
    key: "spatialviz",
    label: "Spatial",
    format: "percent",
  },
  sre_bench: {
    key: "sreBench",
    label: "SRE",
    format: "percent",
  },
  sudo_l7: {
    key: "sudoL7",
    label: "sudo L7",
    format: "percent",
  },
  superchem: {
    key: "superchem",
    label: "Chem",
    format: "percent",
  },
  surge_intelligence_index: {
    key: "surgeIntelligenceIndex",
    label: "Surge",
    format: "percent",
  },
  terminal_bench: {
    key: "terminalBench",
    label: "TB",
    format: "percent",
  },
  terminal_bench_science: {
    key: "terminalBenchScience",
    label: "TBS",
    format: "percent",
  },
  textquests: {
    key: "textquests",
    label: "TextQ",
    format: "percent",
  },
  vals_index: {
    key: "valsIndex",
    label: "Vals",
    format: "percent",
  },
  vending_bench_2: {
    key: "vendingBench2",
    label: "Vending",
    format: "currency",
  },
  vibe_code: {
    key: "vibeCode",
    label: "Vibe",
    format: "percent",
  },
  voxelbench: {
    key: "voxelBench",
    label: "VoxelBench",
    format: "score",
  },
  weirdml: {
    key: "weirdMl",
    label: "WeirdML",
    format: "percent",
  },
} as const satisfies Readonly<Record<BenchmarkKey, BenchmarkColumnFacet>>;
