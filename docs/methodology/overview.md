# Methodology

## What Model Atlas Measures

Model Atlas turns benchmark results, token use, prices, and runtimes into four separate 0–100 scores. :score[Intelligence] and :score[Agentic] describe capability; :score[Speed] and :score[Value] describe resource efficiency, responsiveness, and affordability.

| Score | What it measures |
| --- | --- |
| **:score[Intelligence]** | Solving difficult problems using knowledge, perception, understanding, abstract reasoning, and judgment. |
| **:score[Agentic]** | Reliably turning goals and specifications into working results through instruction following, planning, coding, tool use, verification, and recovery. |
| **:score[Speed]** | Completing work quickly at comparable quality, with fast token generation, low first-token latency, and short total response times. |
| **:score[Value]** | Delivering comparable-quality work at lower cost, combining cost per task with token prices assessed for affordability and efficiency at comparable capability. |

One benchmark can count toward both capabilities. Its weight is split between :score[Intelligence] and :score[Agentic] according to what success on it requires, and the split is called its allocation. Implementing a specification is mainly Agentic, while deriving a difficult algorithm or scientific solution also counts toward Intelligence.

Capability and resource use are kept apart. :score[Speed] and :score[Value] compare resource use at similar quality, so a cheaper but much less capable model does not automatically score well on :score[Value]. Price and latency affect neither capability score. Token use affects only :score[Agentic], through a limited efficiency adjustment.

Two [community indexes](community.md) correct :score[Intelligence] by at most five points where people's experience contradicts the benchmark order. The Trust Me Bro Index judges overall practical work, and the Slop Index judges visual output.

## Key Terms

| Term | Meaning |
| --- | --- |
| Benchmark | An evaluation published outside Model Atlas, with its own tasks, methodology, and scoring rules. |
| Task | One unit of work within a benchmark. Resources per task are the cost, time, or tokens for that unit, in the source's reported task unit. |
| Aggregate index | One published score that combines several benchmarks, called its components. |
| Frontier and baseline benchmarks | Frontier benchmarks still separate current leading models, and only they carry weight in capability scores. Baseline benchmarks stay visible in the table and can help estimate a missing frontier result. |
| Source | One publisher's results for a benchmark. A benchmark can have several sources. |
| Base model and variant | A base model is one released model. A variant is that model at one reasoning effort, and every variant is scored separately. |
| Observed result and estimate | An observed result is one a source published for that exact variant. An estimate fills a gap from other observed results; the method is called imputation. |
| Quality and resources | Quality is how well a variant did on a benchmark, its result. Resources are what the run consumed: cost, time, and tokens. |

Reasoning-effort labels include `none`, `low`, `medium`, `high`, `xhigh`, and `max`, and the available settings depend on the model and source. `none` means the model ran without reasoning, while `null` means the source did not say which effort it used.

## How to Read the Scores

Scores are relative to the models currently observed, so they can change when a new model or result arrives. On each benchmark, the weakest observed result maps to 0 and the strongest to 100, so 100 means the strongest observed result, not perfect task completion. Equal improvements within that range give equal score changes, except on a benchmark scored on a [log scale](intelligence-agentic.md#log-scale), where equal ratios do.

A final capability score combines many such benchmark scores. It is not an accuracy percentage, and twice the score does not mean twice the capability.

Each variant has its own four scores, which are never averaged across a model's reasoning efforts.

Two other numbers on the dashboard are not among the four scores. [Relative task resources](charts.md#relative-task-resources) compare the cost, time, and tokens a model used with the median for the same benchmarks. Lower ratios mean less resource use, whatever quality was achieved. :score[Speed] and :score[Value] compare resources at similar quality and add provider speed or token prices, so their order can differ from these ratios. The [Intelligence Index](../timeline/overview.md) on the Timeline keeps a saved scale for historical comparison and does not affect leaderboard scores or inclusion.

## Reference Weight

Labs report different numbers of reasoning efforts, and a model with five reported variants would otherwise count five times wherever models are compared. Every base model therefore carries a total reference weight of 1, shared equally among its variants that have the observations a calculation needs. With $n$ such variants, each has weight $1/n$, and a variant without them has none. A calculation that uses these weights is called model-balanced.

![Counted per variant, models with more efforts pull the median toward themselves. Balanced, every model counts once, however many variants share its weight.](../assets/methodology/reference-balance.svg)

Reference weights apply wherever models are compared with each other: in medians and ranks, among models of similar quality, on shared benchmarks, and when an estimate or a conversion between sources is fitted.

## How the Scores Are Calculated

The four scores follow two paths from the same observed results, one for the two capability scores and one for the two resource scores. Each path then adjusts scores that rest on thin evidence, and a community correction is applied to :score[Intelligence] last.

![Both paths start from the same observed results and end at the inclusion rules. Benchmark results decide each model's similar-quality peers, and capability scores decide the price reading at comparable capability.](../assets/methodology/calculation-overview.svg)

The capability path asks how strong a variant's results are, and the resource path how little was used to achieve them:

| Step | :score[Intelligence] and :score[Agentic] | :score[Speed] and :score[Value] |
| --- | --- | --- |
| Compare | Each benchmark is [normalized](intelligence-agentic.md#normalization), so its weakest observed result reads 0 and its strongest 100. | Time and cost per task are [scored](speed-value.md#resource-efficiency-score) against the [use expected](speed-value.md#expected-resource-use) from [similar-quality peers](speed-value.md#similar-quality-peers), the other models on that benchmark, each counting more the closer its result is to the variant's. |
| Adjust | :score[Agentic] benchmark scores move by up to ±15% for [token efficiency](intelligence-agentic.md#agentic-token-efficiency) and are rescaled. | A comparison with few similar-quality peers is pulled toward 50. |
| Combine | [Benchmarks and indexes](intelligence-agentic.md#combining-benchmarks-and-aggregate-indexes) form one weighted score. For :score[Intelligence], 20% of the benchmark part comes from how models compare on [the benchmarks they share](intelligence-agentic.md#shared-benchmark-comparisons-for-intelligence). | Benchmark resources count [70%](speed-value.md#combining-the-inputs), and provider speed or token price 30%, however few benchmarks measured the model's resources. Token price is read [two ways](speed-value.md#token-price): how cheap it is outright, and how cheap it is for the model's capability. |
| Discount thin evidence | A score [keeps between 85% and 100%](intelligence-agentic.md#evidence-support-and-score-retention), more as more benchmark weight is backed by evidence. | The score is [pulled toward 50](speed-value.md#shared-coverage-multiplier), which claims neither efficient nor wasteful use. |
| Correct | For :score[Intelligence] only, [community judgment](community.md#from-judgment-to-correction) moves the score by at most five points. | No further step. |

Only models that have both capability scores are scored on :score[Speed] and :score[Value].

### What the Dashboard Shows

[Dashboard inclusion](leaderboard-rules.md#dashboard-inclusion) and [resource score availability](leaderboard-rules.md#resource-score-availability) then decide which models are listed and which scores are shown. Inclusion is decided after scoring, so leaving a model off the dashboard does not change the benchmark scales the others are scored on.

### How Gaps Are Filled

Benchmark, reasoning-effort, and resource coverage is uneven. Imputation estimates a missing value from observed ones, but only where enough of them back the estimate; other gaps stay missing. **Estimates help calculate scores, but they never count as observed results.** Only observed results set a benchmark's scale and satisfy the evidence requirements for listing a model and showing its resource scores. One kind of estimate does add to a score's [evidence support](intelligence-agentic.md#evidence-support), at a discount. [Imputation](imputation.md#what-estimates-can-and-cannot-do) explains how each kind of estimate enters scoring and how it is tested.

A validated [source crosswalk](sources.md#source-crosswalks) is not an estimate of this kind. It converts results between the sources of one benchmark so that they combine on a shared scale, and the combined result counts as observed.

![Imputation fills a gap from an observed result at another effort of the same model, or from the model’s other benchmarks; a gap without enough evidence stays missing.](../assets/methodology/imputation-overview.svg)

## Where the Details Are

| Page | What it explains |
| --- | --- |
| [Intelligence and Agentic](intelligence-agentic.md) | Benchmark scores and weights, aggregate indexes, the discount for thin evidence, comparisons on shared benchmarks, and token efficiency. |
| [Community Indexes](community.md) | How the Trust Me Bro and Slop Indexes are built from public reports and how they move :score[Intelligence]. |
| [Speed and Value](speed-value.md) | Resource use at similar quality, provider speed, token prices, and how they combine. |
| [Imputation](imputation.md) | How gaps are estimated and what estimates may count toward. |
| [Sources](sources.md) | How results from several sources become one result per benchmark and variant, and how version changes, withdrawn results, and updated releases are handled. |
| [Leaderboard Rules](leaderboard-rules.md) | Which models are listed, how they are ranked, and which scores are shown. |
| [Charts](charts.md) | What each chart draws, and the relative task resources that several of them share. |
| [Shared Operations](operations.md) | The scaling, weighted means, medians, ranks, and curves the other pages reuse. |
| [Standards](../standards.md) | How benchmarks are selected and reviewed. |
| [Benchmarks](../benchmarks.md) | Which benchmarks and indexes count, their allocations, and notes on each source. |
| [Model Matching](../matching.md) | How names from different sources are recognized as the same model. |
| [Timeline](../timeline/overview.md) | How the Intelligence Index compares models released years apart. |

Policy parameters are listed at the end of the page whose calculations they control.
