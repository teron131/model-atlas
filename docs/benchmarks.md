# Benchmark Portfolio

A benchmark earns its place by adding credible information about model capability. This page lists the selected benchmarks, their weights, why each is included, the domains each tests, and the source choices that keep results comparable. [Standards](standards.md) explains the selection criteria; [Methodology](methodology/overview.md) explains how the results become scores.

## Reading the Portfolio

Every selected benchmark is either a frontier benchmark or a baseline benchmark. Frontier benchmarks still separate current leading models and carry weight in the two capability scores. Baseline benchmarks carry none, but they stay visible in the table and can help estimate a missing frontier result. Aggregate indexes are listed separately and count according to their own allocations. Rejected and watchlist benchmarks count toward no score.

Each table row gives a benchmark's or an index's **allocation**, the split of its weight between the two capabilities:

| Capability | Meaning |
| --- | --- |
| Intelligence | Solving difficult problems using knowledge, perception, understanding, abstract reasoning, and judgment |
| Agentic | Reliably turning goals and specifications into working results through instruction following, planning, coding, tool use, verification, and recovery |

The split is 100/0, 75/25, 50/50, 25/75, or 0/100, the five-level scale in [Standards](standards.md#capability-fit). The last column gives the capability measured and the reason for the allocation.

Writing, modifying, testing, debugging, and delivering software mainly test Agentic ability, and [Standards](standards.md#capability-fit) says what earns a coding benchmark an Intelligence share. The task and how models fail at it decide the allocation; a final-output grader or a harness name does not.

[Weights and the benchmark mean](methodology/intelligence-agentic.md#weights-and-the-benchmark-mean) explains how an allocation becomes a weight in a score.

## Aggregate Indexes

An aggregate index summarizes several evaluations, called its components. It is broad, but its source decides how the components combine, and they can overlap benchmarks scored individually. Two numbers handle this in [scoring](methodology/intelligence-agentic.md#combining-benchmarks-and-aggregate-indexes). Represented breadth, the number of benchmarks an index stands for, sets how much the index counts beside individual results. A deduction for overlap keeps a component from counting twice, except in the Vals Index, whose components are not deducted.

| Index | Intelligence Allocation | Agentic Allocation | Capability and Decision |
| --- | ---: | ---: | --- |
| Artificial Analysis Intelligence Index | 50% | 50% | Broad aggregate computed by its source across professional, coding, scientific, and knowledge evaluations. |
| CAIS Capabilities Index | 75% | 25% | Atlas computes this index from the CAIS Text and Vision scores, which cover two and five benchmarks. |
| Epoch Capabilities Index | 50% | 50% | Broad evidence from benchmarks that vary by model. |
| Surge Intelligence Index | 50% | 50% | Professional-reasoning, writing, and agent evidence from the 16 Surge boards its page lists. |
| Vals Index | 50% | 50% | GDP-weighted finance, coding, legal, and tax evidence from eight component benchmarks. |

The indexes differ in what they combine and in how much of that Atlas also scores individually:

| Index | Components | Represented breadth | Components that can overlap |
| --- | --- | ---: | --- |
| Artificial Analysis Intelligence Index | AA-Briefcase, AutomationBench-AA, GDP.pdf, FrontierCode, Terminal-Bench, Terminal-Bench-Science, FrontierPhysics, AA-Omniscience, HLE-Diamond | 9 | All but GDP.pdf, which Atlas does not score |
| CAIS Capabilities Index | Text: HLE, TextQuests. Vision: EnigmaEval, ERQA, IntPhys 2, MindCube Tiny, SpatialViz-Bench | 7 | HLE, TextQuests, and EnigmaEval as individual benchmarks. The other four are baseline benchmarks with no weight of their own, so they overlap only when another of the variant's indexes contains them |
| Epoch Capabilities Index | The benchmarks each model has results for | 8.5 | Every listed benchmark that Atlas also has, each worth an equal share of the breadth |
| Surge Intelligence Index | The 16 boards its page lists | 16 | The nine boards that are also Atlas benchmarks |
| Vals Index | Finance Agent, EMB, Code Migration, Vibe Code, Terminal-Bench, Legal Research, HLAB, Tax Agent | 8 | None are deducted, so a component that Atlas also scores individually counts in both places |

Only the Artificial Analysis index supplies resources. No index's cost or runtime enters :score[Speed] or :score[Value], but this one's cost and runtime per task can count toward [resource score availability](methodology/leaderboard-rules.md#resource-score-availability), which decides whether those scores are shown. Its tokens per task feed its own [token-efficiency adjustment](methodology/intelligence-agentic.md#agentic-token-efficiency). These amounts belong to the index alone and never fill missing measurements for its components or for another index. The other four supply no resources at all: CAIS and Epoch supply no per-task measurements, Surge publishes none that can be reproduced for the index, and the cost and latency of the Vals Index lack a comparable per-task aggregation.

**Artificial Analysis Intelligence Index** counts as one index observation, under the version the leaderboard names. A new version replaces the stored rows, including those of models Artificial Analysis no longer evaluates. Atlas keeps its own record of the index's components and counts every published index value against it. If Artificial Analysis changes the components, the breadth and overlap are slightly wrong until that record is updated. A component is the version Artificial Analysis runs, which can trail the benchmark's own source, and still overlaps that benchmark. The FrontierCode component overlaps FrontierCode because it runs Cognition's same 132 tasks in its own harness.

**CAIS Capabilities Index** weighs its components equally, expressed as `(2 × Text + 5 × Vision) / 7`. Its HLE component is the original exam, which HLE-Diamond still overlaps because Diamond refines the same question pool.

**Epoch Capabilities Index** is the value Epoch fits from the benchmarks each model has results for, which it lists. Its breadth is fixed at the [median](methodology/operations.md#weighted-median-and-quantiles) breadth of the other four indexes, so a model tested on more benchmarks gets no extra weight, and it creates no missing benchmark measurements. A listed benchmark is matched by name, whichever version Epoch runs, and counts as [overlap](methodology/intelligence-agentic.md#represented-breadth-and-overlap) under the same rules as any component.

**Surge Intelligence Index**, which Surge titles the Tuesday@Work Index, has no published component weights, and its values cannot be reproduced from the board scores. Atlas therefore uses the published aggregate and treats every listed board as a component. The boards without an Atlas benchmark are Antidote, ComplexConstraints, DAYJOB: Accounting, EnterpriseBench: CoreCraft, GDP.pdf, Hemingway-bench, and Newtonometry.

**Vals Index** uses the overall percentage published for version :version[vals_index], whose components are at the versions Vals currently uses for the index. Unversioned rows and baskets of another size are not used, because the breadth assumes eight components.

The dashboard table also shows the [Trust Me Bro and Slop Indexes](methodology/community.md) beside these: Model Atlas's dated community judgments of overall practical capability and visual output quality. They take no portfolio weight and move :score[Intelligence] by a limited amount.

## Frontier Benchmarks

These demanding benchmarks separate current leading models.

| Benchmark | Intelligence Allocation | Agentic Allocation | Capability and Decision |
| --- | ---: | ---: | --- |
| AA-3D | 25% | 75% | Turning a written brief into an interactive three.js scene takes a long agent loop of code, Blender, physics, assets, and screenshot review, so tool use, verification, and recovery dominate. Composing a scene in space and judging its own renders add a secondary Intelligence share. Blind human comparisons of scenes built for the same brief, with published uncertainty, meet the grading standard. The leading group spreads well beyond the rating uncertainty. |
| Agents'&nbsp;Last&nbsp;Exam | 25% | 75% | Long software and professional tasks stress instruction fidelity, tool use, recovery, and completion. Partial-credit grading keeps a secondary share for solution quality and domain reasoning. |
| ALE-Bench | 75% | 25% | Difficult heuristic optimization and algorithm design justify the Intelligence-heavy exception to the coding default. Implementing, running, and improving candidates through feedback earns the secondary Agentic allocation. |
| AnalystAgent | 75% | 25% | It mainly tests correct quantitative analysis of supplied spreadsheets and documents. Choosing code and document operations adds a secondary Agentic share, and published per-task resources can feed :score[Speed] and :score[Value]. |
| ARC-AGI-3 | 50% | 50% | Success depends both on discovering rules and building a predictive world model and on acting persistently with feedback use, state management, and recovery. The score reflects model plus harness, under the harness policy in the [source notes](#arc-prize). |
| Arena&nbsp;Agent | 0% | 100% | Randomized Agent Mode sessions directly measure the orchestrator model's effect on task completion, users' praise and complaints, steerability, and tool reliability. It targets Agentic ability; domain reasoning is incidental to the sampled tasks. |
| Arena&nbsp;WebDev | 25% | 75% | Building interactive web apps through multi-turn tool use measures product construction, instruction fidelity, and reliable coding execution. Blind human comparisons judge the functionality, usability, and design of the built result. They add taste that verifiers rarely reach and judge built software rather than Arena Agent's session outcomes. Design decides part of each vote, so its judgment earns a secondary Intelligence share beside the construction work. |
| AutomationBench&nbsp;v:version[automation_bench] | 0% | 100% | Zapier's headline pass^5 metric counts a task only when a model leaves simulated SaaS applications in the fully required final state on all five runs, so it measures reliable workflow completion. |
| Blueprint-Bench&nbsp;2 | 100% | 0% | Spatial reasoning in reconstructing floor plans from apartment photos. It is protected and difficult enough to act as a frontier intelligence-only stress test. |
| Briefcase | 50% | 50% | Multi-file professional projects score both the quality and correctness of deliverables and the reliable coordination of interdependent instructions and artifacts. Neither capability is incidental. |
| Code Migration | 25% | 75% | Porting, building, testing, and delivering working programs mainly measure coding execution. Reasoning about cross-language semantics and subtle behavioral equivalence earns a secondary Intelligence allocation. The leading model is near the ceiling, but the other leaders still spread well below it. Endpoint latency is part of the delivery constraint. |
| CritPt&nbsp;v:version[critpt] | 100% | 0% | Research-level physics reasoning with numeric, symbolic, and code answers. Its offline Python agent supports calculation and checking rather than software delivery, so physics reasoning still determines success. It is narrow, and Atlas scores its hard subset. |
| CursorBench&nbsp;v:version[cursorbench] | 25% | 75% | Completing short, ambiguous, multi-file requests from real engineering sessions mainly measures coding execution, inferring intent, and verification. Reasoning about how changes interact across a large codebase earns a secondary Intelligence allocation. Current leaders have substantial headroom. |
| DAYJOB: Finance | 50% | 50% | Passing depends on both financial judgment across long document-heavy assignments and reliable production of finished analyses. Current leaders have substantial headroom. |
| DAYJOB: Healthcare | 50% | 50% | Passing depends on both clinical interpretation across fragmented records and reliable completion of care or coverage deliverables. The series separates current leaders while many systems score near the floor. |
| DAYJOB: Law | 50% | 50% | Passing depends on both legal judgment over long, contradictory case files and reliable completion of memos, briefs, and client advice. Current leaders spread widely with substantial headroom, and legal work is otherwise thinly covered. |
| EnigmaEval | 100% | 0% | Long multimodal puzzle-hunt problems require discovering hidden structure, synthesizing clues, and carrying out multi-step deductions. CAIS supplies broad current coverage. The adoption audit covers the source version and the original-versus-transcription format. |
| FrontierCode | 25% | 75% | Producing mergeable repository changes mainly measures reliable coding execution, constraint following, and verification. Architectural and algorithmic reasoning for difficult maintainer-defined tasks earns a secondary Intelligence allocation. |
| FrontierPhysics | 75% | 25% | Each task is a research question from a physicist's own work, so formulating the problem, choosing methods, and judging whether results hold determine most of the score. Reviewing literature, running simulations, and delivering a manuscript over hundreds of steps earn the secondary Agentic allocation. Deterministic checks come before expert-written rubrics, and current leaders have substantial headroom. It tests whole projects where CritPt tests single answers. |
| GDP.xlsx | 75% | 25% | Professional workbook interpretation and quantitative reasoning determine most credit. Multi-stage extraction, conditional filtering, calculation, and consistent output add secondary Agentic evidence, and current leaders have substantial headroom. |
| GDPx | 50% | 50% | Tasks of up to eight hours inside real professional software across 11 domains depend both on expert judgment, such as accounting treatments or timing repairs, and on sustained tool work, recovery, and delivery. Current leaders have substantial headroom, and the leading models are separated by more than single-task differences. |
| HANDBOOK.md | 25% | 75% | Enterprise tasks stress sustained policy adherence, long-context instructions, internal tools, and external MCP coordination. Domain reasoning is substantial but secondary to reliable constrained execution. |
| Higgsfield Code to Video | 50% | 50% | Writing code that renders a finished short film, motion graphic, or Blender recreation of a reference scene, in agent runs that can take hours, measures long execution, instruction fidelity, and reliable coding. Design counts as much as the code: story, staging, composition, and motion decide how good the finished video is, and choosing them takes judgment. Blind human votes compare two videos made from the same prompt. The leading group spreads well beyond the rating uncertainty. |
| HLE-Diamond | 100% | 0% | Broad expert academic knowledge and reasoning, including questions that depend on images, with headroom left. It is a frontier intelligence stress test because it still clearly separates top models. |
| MysteryMechanism | 75% | 25% | Recovering hidden mathematical laws from sparse observations is mainly scientific and quantitative reasoning. Choosing a small number of experiments through a shell adds Agentic work. Its 222 held-out mechanisms and private structural-probe grading leave substantial frontier headroom. |
| Omniscience | 100% | 0% | Factual recall in economically relevant domains. Its 3,000 mostly private questions separate current leaders by several points, well beyond sampling error, with substantial headroom. |
| ProgramBench | 25% | 75% | Reconstructing programs through executable probing, implementation, compilation, and testing mainly measures Agentic ability. Inferring hidden program semantics earns a secondary Intelligence allocation. |
| RSI | 50% | 50% | Four long-horizon LLM R&D tasks demand method and experiment judgment alongside sustained implementation, evaluation, and recovery. Atlas treats the publisher's RSI Index as one frontier benchmark, not an aggregate index with a represented-breadth multiplier. |
| SRE Bench | 25% | 75% | Binary reverse engineering across protected programs mainly measures investigation, tool use, reconstruction, and verified execution. Inferring hidden semantics and protections adds secondary Intelligence evidence. Deterministic grading and substantial headroom support frontier use despite few covered models. |
| sudo L7 | 0% | 100% | Software engineering tasks test system understanding, practical judgment, verification, and truthful reporting. The published model-plus-agent leaderboard has substantial headroom and useful separation. The visible tasks support Agentic execution but establish no separate Intelligence allocation. |
| Terminal-Bench :version[terminal_bench] | 25% | 75% | Difficult containerized tasks require instruction fidelity, terminal-tool orchestration, state inspection, self-verification, and recovery. Technical reasoning matters, but the score mainly measures reliable workflow execution rather than coding. |
| Terminal-Bench-Science :version[terminal_bench_science] | 75% | 25% | Scientific formulation and research-level analysis justify the Intelligence-heavy exception to the coding default. Implementing methods, coordinating terminal tools, and verifying results earn the secondary Agentic allocation. |
| TextQuests | 25% | 75% | Long-horizon interactive-fiction play requires exploration, state tracking, trial and error, recovery, and sustained planning. No-clues mean game progress is frontier Agentic evidence, with puzzle reasoning as a real secondary share. |
| Vending-Bench :version[vending_bench] | 25% | 75% | Two agents of one model run a simulated vending business for a year, which measures sustained tool use, scripting, delegation, negotiation, and coherence over hundreds of days. Business judgment, such as pricing and when to expand, is secondary. The score is money made rather than a judge's opinion, and current leaders separate clearly with no ceiling in sight. Each model has only six runs in one simulated world, and no independent review has confirmed that the simulation resists exploits. |
| WeirdML v:version[weirdml] | 75% | 25% | Discovering hidden structure and designing scientific or machine-learning methods justify the Intelligence-heavy allocation. Sustained experimentation, validation, and reliable artifact delivery add Agentic evidence. The official progress-sensitive score leaves substantial frontier headroom. |

## Baseline Benchmarks

These benchmarks add useful capability breadth or stability without separating leading models as strongly. Their results carry no weight of their own in either capability score, whatever their listed allocation.

| Benchmark | Intelligence Allocation | Agentic Allocation | Capability and Decision |
| --- | ---: | ---: | --- |
| ARC-AGI-2 | 100% | 0% | Novel abstract visual transformations add protected fluid-reasoning breadth. Current serious systems approach the ceiling, so results are baseline evidence rather than a primary frontier separator. |
| BioMysteryBench | 50% | 50% | Ninety audited investigations of anonymized biological data require both scientific interpretation and sustained analysis with code, tools, and databases. Current leaders differ by less than the full set's task-sampling uncertainty, and the 17-investigation human-difficult split is too small to order them. It is baseline evidence that keeps bioinformatics research visible and separates weaker models. The published accuracy includes Vals' anti-cheat grading and source-specific refusals. |
| Chartography | 100% | 0% | Professional chart interpretation over difficult visual and quantitative questions. An agent may measure the chart with image and OCR tools, but success still depends on reading the chart and knowing its domain. Leading models now finish within a few tasks of each other, so it adds chart-reading breadth rather than separating them. |
| Chess Puzzles v:version[chess_puzzles] | 100% | 0% | Exact-move chess puzzle solving adds a distinct planning and tactical-reasoning signal. It is baseline because it is a narrow specialist capability rather than a broad frontier claim. |
| Code2Video-AA | 50% | 50% | Writing motion-graphics code from a detailed brief in one call measures instruction fidelity and execution without tools or a chance to see the rendered result. Motion design counts as much as the code, so its judgment carries half the allocation. A strong model judge comparing rendered videos blind meets the grading standard. One-shot generation that depends on HeyGen's own animation framework keeps it baseline. |
| DAYJOB: Tax | 50% | 50% | Passing depends on both tax judgment over conflicting client records and reliable completion of returns, workpapers, and advice. Even leading models pass few of its attempts, so one or two of its 50 tasks decide much of their order. It is baseline evidence that keeps tax work visible beside DAYJOB: Finance and Finance Agent. |
| EBR-Bench | 25% | 75% | Repeated play measures exploration, learning from feedback, persistent notes, and stateful adaptation. The leading model completes every scored objective, and the models just behind it are close to the ceiling. It is baseline because it still separates the models below them and covers learning from experience. |
| EMB | 75% | 25% | Correct financial-model construction and professional judgment dominate the score. Coordinating spreadsheet operations and multi-step requirements adds a secondary Agentic share. Current leaders differ by less than one published standard error, and many models score within a few points of them. It is baseline evidence that separates weaker models, and it reaches the capability scores only as a component of the Vals Index. |
| ERQA | 100% | 0% | Multimodal embodied-reasoning questions add coverage of visual spatial, trajectory, action, and physical-world judgment. It is baseline because the current CAIS denominator and parse-failure treatment need source validation. |
| Finance Agent v:version[finance_agent] | 50% | 50% | Strict all-pass success depends both on financial reasoning and calculation and on reliable filing retrieval, research, and tool use. Its focused financial domain makes it stabilizing baseline evidence. |
| FrontierMath Tier 4 | 100% | 0% | Epoch's hardest private FrontierMath tier still tests research-level mathematics. Current leaders solve nearly every problem and differ by less than one run's uncertainty, so it no longer separates them. It is baseline because it still separates weaker models and keeps mathematical reasoning visible beside Riemann-bench. |
| IntPhys 2 | 100% | 0% | Video questions probe object permanence, continuity, immutability, and solidity under changing camera and scene conditions. It is baseline until CAIS's frame sampling and evaluated subset are confirmed. |
| MazeBench | 25% | 75% | One world of 256 puzzle rooms played as a single run of tens of thousands of moves measures sustained exploration, navigation, state tracking, and recovery. Solving each room's box-pushing puzzle from ASCII views is a real secondary requirement: in Epoch's review a leading model solved most rooms presented alone yet collected under a quarter of the gems in the full world. One run per model, most of them stopped well short of the budget, keeps it baseline. |
| MindCube Tiny | 100% | 0% | Multi-view spatial mental modeling and perspective changes add specialist visual-reasoning breadth. Current leaders approach the ceiling, so it is baseline rather than a primary frontier separator. |
| MirrorCode | 25% | 75% | Sustained whole-program reconstruction through documentation, black-box probing, implementation, and exhaustive testing mainly measures Agentic delivery. Inferring hidden behavior and program structure adds secondary Intelligence evidence. The three leading models solve between 96% and 99% of its 90 runs, within each other's error bars, so it no longer separates them. It is baseline because it still separates weaker models and keeps program reconstruction visible beside ProgramBench. |
| MLCR-AA | 100% | 0% | Long medical-record synthesis adds clinical chronology and causality reasoning beyond broad long-context tests. Its 60 held-out questions across ten synthetic cases and judge disagreement keep it baseline. |
| Riemann-bench | 100% | 0% | Private research-level mathematics. Current leaders solve most problems and differ by only a few of them, with no published uncertainty or repeat count, so their order is not frontier evidence. It is baseline because it still separates weaker models and keeps private mathematics visible beside FrontierMath Tier 4. |
| Robo-bench | 25% | 75% | Controlling a simulated arm and humanoid in real time from camera images and motor commands covers physical control, which no other selected benchmark tests. Results turn mostly on starting to act within three minutes, writing controllers that work, and checking the outcome, so perception and physical reasoning are a secondary share. Each task runs once per model, and Vals reports that repeat runs moved a total by up to about ten points, so only wide gaps are evidence. Models reach almost no humanoid milestone and many leading models are missing, which also keeps it baseline. |
| SimpleQA Verified | 100% | 0% | Broad factual recall under Epoch's current anti-abstention methodology adds general-knowledge coverage distinct from Omniscience's professional-domain focus. Public static questions and exposure risk keep it baseline. |
| SpatialViz-Bench | 100% | 0% | Controlled mental rotation, folding, penetration, and animation tasks isolate spatial visualization as a distinct Intelligence capability. The leading models are near the ceiling and well above the paper's human score, so it no longer separates them. It is baseline because it still separates weaker models and adds spatial-visualization breadth. |
| Vibe Code | 0% | 100% | Building working applications from specifications measures coding execution, service integration, state management, testing, recovery, and completion. The tasks show no separate, exceptional demand for algorithmic or scientific reasoning, so ordinary application construction is fully Agentic. |
| VoxelBench | 50% | 50% | Text-to-voxel construction combines real spatial reasoning with reliable execution of scene requirements. Community preferences add distinctive construction and design evidence, but undocumented generation and voting procedures keep it baseline with a measurement caveat. |

## Domains

Domains name what a benchmark tests, such as coding, mathematics, or work with office documents. Each benchmark divides 100% among the domains that decide its results; an aggregate index has none, because it mixes every domain. The dashboard uses the shares to group benchmarks and to compare models within a domain. They carry no weight in :score[Intelligence], :score[Agentic], :score[Speed], or :score[Value].

| Domain | Definition |
| --- | --- |
| Coding | Writing, fixing, porting, or reverse-engineering software, or building, configuring, and debugging the systems it runs on, graded on whether the result works. Not code that is only a means to an answer judged in another label's subject, such as a scientific analysis or a mathematical result. |
| Documents | Reading or producing office files such as PDFs, spreadsheets, and slides, where handling the file's content and structure is the task. Not plain text passages or web pages. |
| Writing | Prose quality, style, and editing, where the text itself is what gets graded. Not notes, reports, or answers written along the way. |
| Design | Producing visual or interface designs, 3D scenes, or layouts, graded on how the result looks and works for a viewer. Not perceiving or reasoning about shapes, space, or images. |
| Vision | Understanding images, charts, diagrams, or video given as input, including the spatial relations in them. Not producing visuals. |
| Tool Use | Driving tools, browsers, terminals, or APIs across many steps as an agent, where choosing and ordering actions and recovering from errors decides the result. Not interaction that only submits answers or moves. When the tasks belong to another label's subject, such as code, science, or finance, that label is the main measure and Tool use ranks below it, whatever interface, such as a terminal or browser, the work is done in. |
| Research | Finding, reading, and combining information from many outside sources over many steps, such as web or literature research. Not reasoning over material already supplied with the task, and not running experiments. |
| Games | Playing games, from single positions to long sessions, or operating inside a simulated world or business whose state changes over many turns, graded on the outcome reached. Not ordinary workplace tasks done with files and tools. |
| Puzzles | Abstract reasoning on novel puzzles and hidden patterns, where little outside knowledge helps. Not mathematics or science problems that rest on domain knowledge. |
| Math | Mathematical knowledge and problem solving, from calculation-heavy reasoning to proofs. Not the everyday arithmetic any task involves. |
| Science | Natural sciences such as physics, chemistry, and biology as the subject matter. Not general-knowledge questions that happen to include science, and not medicine. |
| Finance | Finance, accounting, and economics as the subject matter, such as valuation, filings, and financial models. |
| Healthcare | Medicine and patient care as the subject matter. Not biological research. |
| Legal | Law, regulation, public policy, and contracts as the subject matter. |
| Knowledge | Answering from memory across many subjects at once: factual recall, calibration, and expert questions drawn from many fields with no single field dominant. Not work spread over several professional fields whose answers come from supplied files, images, or data, not the background knowledge any expert task assumes, and not a benchmark set in one field. |

| Benchmark | Domain Shares |
| --- | --- |
| AA-3D | Coding 36%, Design 35%, Tool Use 16%, Vision 13% |
| Agents' Last Exam | Tool Use 60%, Documents 22%, Coding 18% |
| ALE-Bench | Coding 50%, Tool Use 20%, Math 16%, Puzzles 14% |
| AnalystAgent | Documents 36%, Tool Use 26%, Finance 14%, Coding 13%, Math 11% |
| ARC-AGI-2 | Puzzles 80%, Vision 20% |
| ARC-AGI-3 | Games 48%, Puzzles 35%, Vision 17% |
| Arena Agent | Tool Use 53%, Coding 24%, Documents 12%, Research 11% |
| Arena WebDev | Coding 57%, Design 31%, Tool Use 12% |
| AutomationBench | Tool Use 100% |
| BioMysteryBench | Science 63%, Tool Use 37% |
| Blueprint-Bench 2 | Vision 84%, Tool Use 16% |
| Briefcase | Documents 58%, Tool Use 42% |
| Chartography | Vision 69%, Tool Use 18%, Coding 13% |
| Chess Puzzles | Games 86%, Puzzles 14% |
| Code Migration | Coding 80%, Tool Use 20% |
| Code2Video-AA | Design 55%, Coding 45% |
| CritPt | Science 59%, Math 31%, Tool Use 10% |
| CursorBench | Coding 68%, Tool Use 32% |
| DAYJOB: Finance | Finance 55%, Documents 26%, Tool Use 19% |
| DAYJOB: Healthcare | Healthcare 43%, Tool Use 32%, Documents 25% |
| DAYJOB: Law | Legal 53%, Documents 22%, Tool Use 16%, Writing 9% |
| DAYJOB: Tax | Finance 44%, Documents 28%, Tool Use 17%, Legal 11% |
| EBR-Bench | Games 68%, Tool Use 32% |
| EMB | Finance 53%, Documents 32%, Tool Use 15% |
| EnigmaEval | Puzzles 77%, Vision 23% |
| ERQA | Vision 100% |
| Finance Agent | Finance 46%, Tool Use 27%, Research 27% |
| FrontierCode | Coding 79%, Tool Use 21% |
| FrontierMath Tier 4 | Math 100% |
| FrontierPhysics | Science 54%, Tool Use 16%, Research 16%, Math 14% |
| GDP.xlsx | Documents 64%, Tool Use 24%, Finance 12% |
| GDPx | Coding 26%, Tool Use 24%, Finance 15%, Science 14%, Legal 11%, Documents 10% |
| HANDBOOK.md | Tool Use 100% |
| Higgsfield Code to Video | Coding 50%, Design 50% |
| HLE-Diamond | Knowledge 36%, Math 25%, Science 22%, Vision 17% |
| IntPhys 2 | Vision 62%, Science 38% |
| MazeBench | Games 51%, Puzzles 33%, Vision 16% |
| MindCube Tiny | Vision 100% |
| MirrorCode | Coding 75%, Tool Use 25% |
| MLCR-AA | Healthcare 100% |
| MysteryMechanism | Math 43%, Puzzles 29%, Tool Use 28% |
| Omniscience | Knowledge 100% |
| ProgramBench | Coding 79%, Tool Use 21% |
| Riemann-bench | Math 100% |
| Robo-bench | Coding 55%, Vision 26%, Tool Use 19% |
| RSI | Coding 78%, Tool Use 22% |
| SimpleQA Verified | Knowledge 100% |
| SpatialViz-Bench | Vision 72%, Puzzles 28% |
| SRE Bench | Coding 65%, Tool Use 35% |
| sudo L7 | Coding 77%, Tool Use 23% |
| Terminal-Bench | Coding 54%, Tool Use 32%, Science 14% |
| Terminal-Bench-Science | Science 40%, Math 28%, Tool Use 17%, Coding 15% |
| TextQuests | Games 87%, Puzzles 13% |
| Vending-Bench | Games 38%, Tool Use 35%, Finance 16%, Research 11% |
| Vibe Code | Coding 73%, Tool Use 27% |
| VoxelBench | Design 100% |
| WeirdML | Coding 66%, Tool Use 34% |

### How Domain Shares Are Set

A decision model, a language model that returns ratings instead of prose, judges how much each domain decides a model's result on a benchmark, from 0 to 4, where 0 is irrelevant, 1 minor, 2 moderate, 3 major, and 4 dominant. It judges what separates high and low scorers rather than what merely appears in the tasks. It reads a fixed profile of the benchmark: what each task gives the model, what the model must produce, the task mix, the environment, and how results are graded.

A domain rated below 1.5, between minor and moderate, gets no share. The remaining ratings are squared and scaled to sum to 100%, so a domain that mainly decides the result outweighs several that matter a little. Each definition states what its domain does not cover, because without that boundary the model attaches a domain to neighboring work, such as Design to spatial reasoning.

## Watchlist

Watchlist benchmarks are outside the scoring portfolio. Time Horizon Index is currently not scored because the available evidence does not yet provide the structured, comparable, uncertainty-aware leaderboard that [the standards](standards.md) require.

## Source Notes

These notes record only what is particular to a benchmark: its source, metric, selected and excluded rows, and resources. The portfolio tables are the authority for capability, frontier or baseline status, and allocation.

[Sources](methodology/sources.md) explains the general rules behind them, such as how several sources of one benchmark [combine](methodology/sources.md#combining-sources), which result [stands for a model](methodology/sources.md#the-source-default-variant) whose effort is not named, and what happens when a [version changes](methodology/sources.md#version-changes-and-withdrawn-results).

### Arena

**Arena Agent** reads the Net Improvement point estimate, median cost per task, and median output tokens per task from Arena's [official dated dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/agent/latest). Net Improvement says how much better or worse sessions go with this model than with the mix of models that sessions are randomly given. It is a measured effect, positive or negative, and not a win probability or a rating, so Atlas does not convert it to a probability. The [live leaderboard](https://arena.ai/leaderboard/agent) is not a source, because it ranks by an index on a different scale. Only that page publishes a time per task, so the time is [derived from output tokens](methodology/speed-value.md#resources-per-task). Users bring their own tasks rather than a fixed set, but each session's model is drawn at random, so costs and output tokens stay comparable between models. Cost and output tokens can affect :score[Value], :score[Speed], and :score[Agentic]'s [token efficiency](methodology/intelligence-agentic.md#agentic-token-efficiency).

**Arena WebDev** uses the Overall human-vote rating in native points from Arena's [live leaderboard](https://arena.ai/leaderboard/code/webdev). Its [official dated dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/webdev/latest) is the fallback when the website cannot return usable rows. Atlas leaves out other categories and estimates that are unranked or have no votes. When several configurations share one model and effort, Atlas stores them all but scores none, neither averaging them nor picking one by rating, so they give that model and effort no result. The dataset publishes no WebDev cost, time, or tokens, so no WebDev resource measurement is scored.

**Arena updates** can arrive out of order. Arena uploads the [dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/commits/main) per subset on no guaranteed schedule, and it can lag the live website even when publication dates match. Where the stored publication dates are known, an older publication never replaces a newer one, and for WebDev the dataset never replaces website results from the same date. An accepted publication replaces the complete set of rows, so configurations from the website and the dataset are never pooled as independent observations. A failed or rejected refresh keeps the stored rows and their fetch time. An unknown publication date is not inferred from the retrieval date.

### ARC Prize

**ARC-AGI-2 and ARC-AGI-3** use only the official verified semi-private leaderboard and discard public-demo, community, competition, custom, refinement, and synthesis systems. ARC-AGI-2 uses task success and reported task cost.

**ARC-AGI-3** uses human-relative action efficiency over 55 semi-private environments under the Standard harness, which gives every model provider-neutral text history and visible persistent notes. Provider Adapter runs use provider-native continuous conversation, hidden reasoning state, and context compaction. They score far higher for the same model and saturate near the ceiling, so Atlas stores them without scoring them and compares every model under one protocol. A model with only a Provider Adapter run has no observed ARC-AGI-3 result. Standard costs are normalized per environment and supply the benchmark's resource evidence and the leaderboard's `AGI-3$` column.

### Artificial Analysis

**Artificial Analysis Intelligence Index** values and index-level resources come from the complete model comparison dataset that Artificial Analysis's model-detail pages link. The main leaderboard is used only to find a current model-detail page; its compact preview does not supply complete resource measurements. A missing time, price, or token value never discards a model's other valid measurements.

**Dedicated evaluation pages** supply AnalystAgent, Briefcase v:version[briefcase], Code2Video-AA, CritPt v:version[critpt], FrontierPhysics, HLE-Diamond, MLCR-AA, and Omniscience, for both scores and any eligible resources. The shared model table does not supply their scores, because its fields can belong to an earlier version. Each page's title carries the benchmark's version where Artificial Analysis publishes one, so a new version on the same page is a version change like any other. Per-task resources describe one run. Atlas divides each page's cost and token totals by the questions times repeats that Artificial Analysis lists for the evaluation in its [methodology table](https://artificialanalysis.ai/methodology/intelligence-benchmarking), and takes time per task as the measured time Artificial Analysis publishes. A changed task set or repeat count then takes effect at the next refresh, and a page the table no longer lists keeps its cached rows.

**AA-3D and Code2Video-AA** keep native Elo from their pages, [AA-3D](https://artificialanalysis.ai/evaluations/aa-3d) and [Code2Video-AA](https://artificialanalysis.ai/evaluations/code2video-aa), which observed-range scaling maps to 0–100 as for Arena WebDev. Artificial Analysis anchors one model at 1000 on each board but defines a fixed normalization only for Briefcase's Intelligence Index inclusion, and that range would flatten Code2Video-AA's weakest results to 0. AA-3D's ratings come from the complete model records that its page loads. Each refresh replaces a model's rating because ratings are refitted as votes accumulate.

For AA-3D's resources, Artificial Analysis lists no task count. Atlas therefore divides its cost and token totals by 51 task runs, the one count that reproduces every cost per task the page charts for this version. A new version supplies ratings but no per-task resources until its own count is established. The time per task is the one Artificial Analysis computes from output tokens and output speed.

**AnalystAgent** uses headline pass^5 across 80 private questions.

**Briefcase** keeps raw page Elo, but scoring and linear resource comparison use `clamp((Elo - 500) / 2000)`.

**CritPt v:version[critpt]** is scored on its [hard subset](https://artificialanalysis.ai/evaluations/critpt-v2?critpt-subset=hard) in the [Artificial Analysis series](https://artificialanalysis.ai/evaluations/critpt-v2) of the authors' current version. The subset is the fixed 40 challenges left after removing the 30 that seven frontier models each solved in all five attempts at the version's launch. Those 30 add nearly the same credit to every leading model, so on the full set the leaders crowd near 84%. The hard subset keeps nearly the same order and roughly doubles the normalized gaps between them. Full-set results are not pooled with it.

The full series runs 70 challenges in Artificial Analysis's offline Stirrup sandbox with scientific Python and at most 50 turns, and the authors' server grades a final submission over five repeats. The authors revised most of the public challenges from the original no-agent series to correct underspecified statements, errors, notation, and code templates, and that series no longer separated current leaders. Because both the challenges and the protocol changed, original results are discarded rather than pooled. Artificial Analysis evaluates this version on fewer models than the original, mostly frontier systems at their highest effort.

**FrontierPhysics** uses the headline score from the [Artificial Analysis series](https://artificialanalysis.ai/evaluations/frontierphysics), not the pass rates in the authors' [paper](https://arxiv.org/abs/2611.06910), where models run in different agents. Artificial Analysis runs every model in its own Stirrup harness on 54 of the 56 tasks, leaving out two that need a GPU, with three runs each. The agent has internet access, but sources that could reveal a solution are blocked. A run that fails the deterministic checks or a blocking rubric criterion scores 0, and any other run scores the mean quality rating of three model reviewers. The authors' review of one model's 168 runs found nine failed in error, so scores can be slightly too low.

**HLE-Diamond** uses the [Artificial Analysis series](https://artificialanalysis.ai/evaluations/hle-diamond) of the authors' successor to HLE, released as the replacement for when frontier models reach the original exam's noise ceiling. The Center for AI Safety and Scale AI cleaned and revised the original questions into 1,000, half reasoning and half knowledge, and 272 of them include an image. Each is answered once without tools and graded with the official HLE judge prompt. A model without image input sees only the text of an image question and is still graded on it. Because the questions, the image items, and the set changed, results from the original text-only series are discarded rather than pooled. Artificial Analysis evaluates HLE-Diamond on fewer models than the original.

**MLCR-AA** uses Artificial Analysis's headline accurate, complete, and concise pass rate across 60 held-out medical questions and three repeats, so its resources cover 180 attempts. Public examples do not expose the private scored tasks.

**Omniscience** uses Accuracy.

### CAIS

**TextQuests, EnigmaEval, ERQA, IntPhys 2, MindCube Tiny, and SpatialViz-Bench** use the dashboard's component observations. Atlas scores them separately from the derived CAIS index, and they have no per-task resource measurements.

### Epoch

**FrontierMath Tier 4, Chess Puzzles v:version[chess_puzzles], EBR-Bench, MirrorCode, and SimpleQA Verified** use successful runs from Epoch's bulk benchmark data. EBR-Bench excludes runs from its first version, which Epoch calls incomparable with later versions and publishes without a standard error. SimpleQA Verified uses its newest task version, currently :version[simpleqa_verified], under the `SimpleQA Verified (anti-abstention)` method and excludes the source-flagged `qwen3-max-2025-09-23` row.

**Blueprint-Bench 2** uses normalized connectivity similarity from Epoch's external-benchmark data for Andon Labs' leaderboard. Atlas does not match models by Andon's internal identifiers.

**Chess Puzzles v:version[chess_puzzles]** uses Epoch's current submission-tool harness with a one-million-output-token budget and exact-move grading across 100 positions. Version :version[chess_puzzles] pools its minor and patch versions as Epoch's own leaderboard does, because the publisher scores them comparably. The [publisher's changelog](https://github.com/epoch-research/chess-puzzles-mirror/blob/main/bench/task/chess_puzzles/CHANGELOG.md) identifies v1's one-call protocol and LLM answer extraction as incompatible. Atlas excludes v1 observations from current scores, cache fallback, and stored calibration evidence.

**FrontierMath Tier 4** keeps the public v2 benchmark name and uses Epoch’s evaluation-task runs under the exact `FrontierMath-Tier-4-v2-Private` task. Version :version[frontiermath_tier_4] pools its minor and patch versions as Epoch's own leaderboard does. The task version labels aggregate model evaluations, not individual mathematics questions or a separately published benchmark version. Earlier major versions cannot supply scores or historical calibration inputs.

### Surge

**Chartography and HANDBOOK.md** use published percentages. Resources shown on a Surge page do not affect :score[Speed] or :score[Value].

**Surge versions** appear as a label beside a board's title, with a changelog entry for what changed. Atlas reads the label as the rows' version, so a new version [replaces the stored rows](methodology/sources.md#version-changes-and-withdrawn-results) instead of joining them. A board without a label publishes no version, so Atlas treats its results as one series.

**DAYJOB: Finance, Healthcare, Law, and Tax** use the published pass@1 percentages. An attempt passes when it meets at least 95% of its task's rubric criteria, and each task averages its scored attempts before the benchmark averages tasks. RewardKit's fractional rubric reward is an intermediate result, not the headline metric. The [DAYJOB paper](https://arxiv.org/html/2610.01306v1), which covers Finance and Healthcare, headlines a strict score that requires every criterion and reports this one beside it; the leaderboards publish the 95% score. Criteria are unweighted and a shorter rubric allows fewer misses, so Tax, with a median of 30.5 criteria per task, is graded closer to strictly than Law, with 67. Finance has 80 scored tasks, Healthcare 65, Law 71, and Tax 50, with five attempts per task and errored attempts excluded. Every model runs in the publisher's one harness without network access, and Claude Opus 4.8 grades the delivered files. The current Hugging Face releases contain three samples each for Finance and Healthcare, despite the paper's claim of 50 public tasks in each domain, and two each for Law and Tax.

**GDP.xlsx** uses the [Surge leaderboard](https://surgehq.ai/benchmarks/gdp-xlsx) percentage directly. The released harness averages binary rubric credit over five attempts per task and then across tasks, excluding errored attempts. It grades the final response text. The full benchmark contains 70 tasks, with three public samples.

**Riemann-bench** uses the normalized public percentage directly.

**sudo L7** uses the current [Surge leaderboard](https://surgehq.ai/benchmarks/sudo-l7) percentage directly, which takes precedence over differing blog figures. Each row keeps its reasoning effort and disclosed agent harness. The public release does not fully specify rubric aggregation, grader validation, or repeat counts; Atlas does not reinterpret the percentage as a reconstructed pass rate. Blog cost figures do not supply benchmark resources.

### Vals

**BioMysteryBench, Code Migration, EMB, MysteryMechanism, and Vibe Code** use `overall`; Finance Agent uses `all_pass`, ProgramBench uses `almost`, and SRE Bench uses `partial`. BioMysteryBench `overall` is mean accuracy across three full 90-task runs, and its human-difficult split is stored for inspection, not scored. MysteryMechanism `overall` is functional-recovery accuracy across 222 held-out mechanisms. ProgramBench `almost` is the share of tasks passing at least 95% of hidden behavioral tests. SRE Bench `partial` is its Capability Score across 1,572 objectives in 262 binary instances; its Fully Solved rate is kept as supporting context. Finance Agent, EMB, Code Migration, and Vibe Code read the pages of the versions Vals currently maintains, :version[finance_agent], :version[emb], :version[code_migration], and :version[vibe_code]. Vals marks earlier versions as superseded and adds no new models to them, so their pages are not read. Vals reports cost and latency per test and token use as totals over the tests it measured, with input counting cache reads and writes and output counting reasoning. Atlas divides the totals by that test count, so cost, runtime, and tokens all count per test under the [resource rules](methodology/leaderboard-rules.md#resource-score-availability).

**Robo-bench** uses `overall`, the mean of 24 task scores out of 100, 13 from arm tasks and 11 from humanoid tasks. Each model runs in its lab's own coding agent, or in OpenCode where the lab has released none, so a result is model-plus-agent evidence. Vals runs most models at a low reasoning effort and at their highest, and each effort is its own variant. Its cost covers the whole run and its time ends at the first motor command, so neither is an amount per task and neither affects :score[Speed] or :score[Value].

**RSI** is published by Vals as the RSI Index, and its current four-task suite carries version :version[rsi_benchmark]. Its overall score is the mean of four reference-anchored task scores, each mapped to 0 at its starter and 0.5 at a selected reference. Atlas counts that single score once as one benchmark result. Compression, LM Training, Harness Engineering, and Post-Training are stored for inspection and never become four additional scoring inputs. The suite's tasks can change under an unchanged version, so the declared four-task set is part of the suite's structure: another composition supplies no rows even when the version is the same. The results compare model-plus-agent systems because Claude, GPT, Gemini, and other model families used different disclosed agent products. Published RSI cost and duration do not affect :score[Speed] or :score[Value].

### Other Sources

**Agents' Last Exam** can run one model at one reasoning effort under several harnesses on version :version[agents_last_exam]'s 122 tasks. Atlas takes the median and the mean of their scores and uses the higher of the two. It reads the partial-credit score, which is more informative than pass-rate accuracy. Each effort, which the source publishes as the harness variant, keeps its own result. The publisher averages a run over the tasks it scored, so a run that leaves some out, such as tasks excluded because the model was downgraded, is compared on the rest. Resource totals are divided by evaluated task count, and the per-task amount is the lower of the median and the mean across the same harnesses. The board publishes output tokens but no input tokens.

**ALE-Bench** combines Sakana AI and Epoch at fixed 50/50 source weight and stores both raw datasets. The Sakana `num_self_refine = 1` all-task mean and matched Epoch Performance are averaged in native Performance units, with no probability clamp. When only one source has a result, a [crosswalk](methodology/sources.md#source-crosswalks) predicts the other from the models both report, with an error limit of 0.01 Performance points. Costs and tokens are averaged only when the two sources [agree on them](methodology/sources.md#resources-across-sources); neither source reports runtime. Missing or divergent Epoch data does not discard successfully fetched Sakana observations.

**AutomationBench** uses Zapier's headline pass^5 rate, the share of tasks a model completes on all five independent runs. A run passes only when every final-state assertion holds, and a model grader decides the assertions that check message wording. Pass@1, pass@5, Mastery, and partial credit are not read. Rows that pair a model with a named fallback model are dropped, while rows run with the provider's own default fallbacks count as the model's result. Only the official row's comparable per-task cost can affect :score[Value].

**CursorBench :version[cursorbench]** reads the score, cost per task, and tokens per task from Cursor's [leaderboard](https://cursor.com/cursorbench). Its tasks come mostly from Cursor engineers' own sessions in Cursor's internal repositories, each traced from shipped code back to the request that produced it. Agent graders judge correctness with that code as a reference, so a different valid approach can still pass. The tasks are private, and Cursor publishes no task count, harness limits, attempts, or standard errors; its support for the scores is that its rankings track its own product metrics from live use, for which it publishes no numbers. Cursor, now owned by xAI, publishes results for its owner's Grok models beside its competitors'. Each reasoning effort Cursor lists is its own variant. Cost applies each model's published token prices to every token it used, including input and cache, while the published tokens per task count output only; cost and output tokens per task can affect :score[Speed] and :score[Value].

**FrontierCode** uses Main `new_score` from Cognition's version :version[frontier_code] artifact. Its 132 tasks span more repositories and categories than earlier versions, including security patches and performance work, under stricter mergeability standards. Cognition publishes each major version at its own address, so a new major version [supplies no rows](methodology/sources.md#version-changes-and-withdrawn-results) until Atlas reads that address. Main per-task cost can affect :score[Value] and token averages can supply :score[Speed]'s task-time fallback. Rows from Cognition's own SWE models, in every version and tier, are not scored.

**GDPx** reproduces the score on SemiAnalysis's [leaderboard](https://gdpx.semianalysis.com) for version :version[gdpx] from the per-partner results it publishes. Each partner's result is the mean of three attempts per task under each task's intended binary or partial-credit grading; partners are averaged within their domain, and the 11 domains count equally. Atlas reads this default score rather than the leaderboard's partial-credit view. It keeps Biology, Cybersecurity, and Alignment, where safety classifiers lower some models' results, because the publisher's headline score includes them. Each model runs in its lab's own agent at one reasoning effort, so a result is model-plus-agent evidence, and an effort labelled Highest counts as the model's own top setting. Models evaluated in one domain only are not scored, and a model missing a domain gets no result. The published cost and output tokens per task can affect :score[Speed] and :score[Value].

**Higgsfield Code to Video** uses the human-vote rating from the overall Code to Video board of Higgsfield's [Arena](https://higgsfield.ai/arena?board=llm). Atlas reads this overall rating rather than the separate motion graphics, film, and Blender boards or the votes on single criteria, because it rests on the most prompts and votes. Each refresh replaces every rating together, because new votes refit them all. Models that Higgsfield marks as provisional, hidden, on trial, or internal are left out, and a board it marks as not comparable is not read. Higgsfield names no reasoning effort, so each result goes to the model's [source-default variant](methodology/sources.md#the-source-default-variant). It publishes rating intervals without their confidence level, so Atlas stores the bounds but derives no standard error from them. Costs are in Higgsfield's own credits and few models have a generation time, so no resource contributes to :score[Speed] or :score[Value]. Higgsfield does not publish the agent's tools or run limits, and it is a partner in OpenAI's Voyager program while ranking OpenAI's models.

**MazeBench** uses the gems each run collected out of 100 within \$2,000 of estimated API cost, the [\$2,000 view](https://mazebench.com/leaderboard/ai?budget=2k) of the publisher's ASCII, no-tools leaderboard. The budget is the publisher's estimate of what a person would cost to finish the world, about 100 hours at \$20 an hour, and it is a dollar amount because equal token counts cost very different sums across models. A run that spent more scores its last recorded state within the budget. A run that spent less scores its latest state, which can still rise between refreshes while the run continues, and a run with no published API price has no result. The leaderboard ranks runs from every release of version :version[mazebench] together, including early runs in a world that held fewer than 100 gems, and Atlas keeps them all, scored out of 100 as the publisher scores them. Each model runs in its lab's own coding agent at that agent's highest reasoning effort, so a result is model-plus-agent evidence. Runs with Python tools form a separate board and are not scored. Each run's estimated cost, active time, and total tokens at the budget are stored with its result and do not affect :score[Speed] or :score[Value].

**Terminal-Bench :version[terminal_bench]** uses the official 66-task board, the version its publisher currently maintains. It combines that board at fixed 50/50 source weight with Artificial Analysis's full evaluation dataset while that page reports the same version, because combining the two assumes the official suite's tasks. Otherwise official results score alone. Official totals are divided by their 330 runs, and Artificial Analysis's by the runs its methodology table lists. Official and Artificial Analysis cost, runtime, total-token, and output-token amounts differ too much to be averaged under the [agreement check](methodology/sources.md#agreement-check), so they are kept separate by source, each with half of the benchmark's resource weight. Resource columns and comparisons identify each source with a suffix.

**Terminal-Bench-Science :version[terminal_bench_science]** combines the official three-repeat 70-task quality series, Vals's single-run series, and Artificial Analysis's independent three-repeat series at fixed one-third source weights. The Vals and Artificial Analysis series must report the official suite's version, because combining them assumes its tasks. Official cost and token totals are divided by their 210 runs; Vals's per-test cost and runtime pass through unchanged and its token totals are divided by the tests it measured, and Artificial Analysis's totals are divided by the runs its methodology table lists. Cost, runtime, and token measurements stay source-specific, each paired with its source's observed quality and one-third of the benchmark's resource weight. Rows for listed efforts match exact efforts. A best-effort row takes each source's result at the highest effort that source reports, so one row can hold a different effort for each source, and each keeps its own effort label.

**Terminal-Bench and Terminal-Bench-Science [crosswalks](methodology/sources.md#source-crosswalks)** predict the result of a source that lacks a model from the sources that have it, with an error limit of 2.5 percentage points. Terminal-Bench-Science fits each source pair only on observed exact-effort overlap. [Resource score availability](methodology/leaderboard-rules.md#resource-score-availability) still requires each source's own evidence.

**Vending-Bench :version[vending_bench]** uses the business value after 366 simulated days, averaged over six runs, and is scored on a [log scale](methodology/intelligence-agentic.md#log-scale). Business value is cash plus the sale value of the business minus debt, so a business that expands to more machines compounds, and equal ratios say more than equal dollar gaps. The scale's floor is 555 USD, a tenth of the 5,550 USD each run starts with, because an average below it means the business was all but lost. Atlas computes it from the run records the page loads, because the page's table opens with only the top ten models. Andon Labs publishes each version at its own address, so a new version [supplies no rows](methodology/sources.md#version-changes-and-withdrawn-results) until Atlas reads that address. Costs do not affect :score[Speed] or :score[Value], and the result is read as a stochastic simulation, not a success rate.

**VoxelBench** uses the official text-prompt leaderboard’s Glicko-2 rating, with the same minimum of 50 votes as the public table. Observed-range scaling maps the native rating points to 0–100 for the table and both capability scores, with no fixed 2,500-point ceiling and no reading as a probability. Labelled reasoning efforts and explicit thinking budgets are separate variants. Published model slugs support exact matching, including dated releases; stealth aliases are stored with the row and cannot override the displayed model identity. A successful refresh replaces each matched row’s rating and uncertainty together as votes evolve. Vote counts and rating deviation are kept as supporting evidence, not as extra scores or Model Atlas evidence weights. Atlas does not ingest image-track ratings, duplicate win/loss summaries, or token list prices, and no VoxelBench resource contributes to :score[Speed] or :score[Value].

**WeirdML v:version[weirdml]** combines the creator's published overall `score` and Epoch's mirror of the same version at fixed 50/50 source weight. The official score spans 11 scientific and machine-learning tasks. It rewards 80% area under the best-so-far progress curve on the log-token axis from 500,000 to 50 million tokens and 20% final-best performance; purchased hints carry the publisher's penalties. When only one source has a result, a [crosswalk](methodology/sources.md#source-crosswalks) predicts the other from the models both report, with an error limit of 0.025 score units. The two sources' labels are aligned by provider/model identity, reasoning effort, and agent, and both raw scores and disclosed harness versions are kept; differing run counts or additional versions of the same agent are stored as context only. When several agents ran one model and effort, all are stored but none is scored, so they give that model and effort no result. Version 2 accuracy is not compatible with this series. Published cost and output-token means are stored for inspection and do not contribute to resource scoring.

**OpenRouter** supplies current route pricing and provider speed measurements used for blended price and provider speed in :score[Value] and :score[Speed]. Catalog metadata can help identify comparable model entries, but it is not itself a scoring input.
