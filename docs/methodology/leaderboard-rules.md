# Leaderboard Rules

These rules decide what the dashboard shows from the calculated scores: which models are listed, which scores appear, and how rows and charts present a model's reasoning efforts. They are applied after scoring and recalculate no score. One rule, [Preserved Rows](#preserved-rows), can show a model's scores from an earlier refresh.

## Dashboard Inclusion

The dashboard lists only models with enough observed evidence to compare. A score built on a handful of benchmarks can land almost anywhere, and estimates cannot stand in for observations. A variant is listed when it meets all of these requirements:

- An [identified model](../matching.md), a name, and confirmed text output.
- An observed benchmark count of at least seven, counted as described below.
- At least one observed frontier benchmark or aggregate index in each of Intelligence and Agentic. A benchmark or an index belongs to a capability when its [allocation](../benchmarks.md#reading-the-portfolio) there is above zero.
- At least two observed aggregate indexes, or one observed Artificial Analysis Intelligence Index or Epoch Capabilities Index.
- Finite :score[Intelligence] and :score[Agentic] scores above 10 each.

The eligible indexes are the Artificial Analysis Intelligence Index, CAIS Capabilities Index, Epoch Capabilities Index, Surge Intelligence Index, and Vals Index. No particular publisher, release age, or earlier listing is required, and a model that public catalogs do not list yet is included when its results qualify. Specifications such as the context window, release date, and token prices are not required either, and a missing one is shown as empty.

Inclusion counts observations matched to the exact variant, including observed zeros. It is separate from [score retention](intelligence-agentic.md#evidence-support-and-score-retention), which discounts thin evidence inside the score.

### Counting Observed Benchmarks

The count is the number of different benchmarks that a variant's observed results stand for. An observed frontier benchmark counts one, whatever its allocation. An observed aggregate index counts its [represented breadth](intelligence-agentic.md#represented-breadth-and-overlap), the number of benchmarks the index stands for. A baseline benchmark observed as a separate result adds nothing.

No benchmark counts twice. Where an index's components are known by name, each one counts once, even when it is also observed directly or is a component of a second observed index. A named component counts through its index whether it is a frontier benchmark, a baseline benchmark, or not in the portfolio at all. The rest of an index's breadth cannot be matched to named benchmarks, so it is added in full. That covers an index whose components are not mapped to benchmarks. The Epoch Capabilities Index also counts its fixed breadth of 8.5 in full, which alone passes the threshold below, so its overlap cannot change which models are included.

The threshold is the smallest breadth among the indexes that publish how many benchmarks they contain, currently seven. One sufficiently broad index can therefore satisfy the count by itself.

### Hidden Model Groups

The table, frontier roles, charts, and ranked API results exclude OpenAI Pro, Gemini Deep Think, and Claude Mythos models because of their specialized resourcing, operating policies, or assets. They also exclude OpenAI’s GPT Healthcare configurations because these are tailored to healthcare work. The general-purpose GPT models, ordinary Gemini Pro models, and other high-reasoning variants remain visible. Hidden models keep their scores, stay in the reference population, and remain available through the API’s single-model endpoint.

## Preserved Rows

A refresh can lose a source for a while, and a leading model's score would then fall for a reason that has nothing to do with the model. Each refresh therefore compares every listed variant's new row with its row in the previous refresh, and shows the previous row instead when three conditions hold: its previous :score[Intelligence] was at least 90, its new :score[Intelligence] is at least 10 points lower, and the previous row carries more values than the new one, counting its observed frontier benchmark and index results, its :score[Speed], and its three provider speed measurements (throughput, first-token latency, and end-to-end latency). A variant that no longer qualifies for the list is not preserved.

The preserved row is shown unchanged, with all four scores and its benchmark results. Those scores were calculated against the earlier population, so they are not strictly relative to the models currently observed.

Preservation has no time limit: the preserved row becomes the previous row for the next refresh, so it stays until a refresh no longer meets the three conditions. A change to the scoring method also ends it.

## Ranks

Every row has a rank by :score[Intelligence], and rows with equal scores share a rank. With [Best effort](#best-effort-and-listed-efforts), each base model is ranked once, at its shown variant. With efforts listed, every reasoning effort is ranked as its own row. The API offers the same two rankings: its default lists rank base models, and its `efforts=all` option ranks every reasoning effort. The API's page for a single model lists all of that model's efforts without ranks.

## Resource Score Availability

A listed token price or serving speed does not show what it takes to complete useful work. :score[Speed] and :score[Value] are therefore shown only for a variant with observed quality paired with observed resources per task on at least four benchmarks. Time qualifies :score[Speed] and cost qualifies :score[Value], independently.

Each benchmark counts one when the variant has observed quality paired with a positive cost, or with directly reported seconds. The Artificial Analysis Intelligence Index counts its represented breadth when its observed result is paired with its own cost or runtime per task, less the components already counted as benchmarks for that resource. Its cost does not establish runtime coverage, and its measurements never fill in for a benchmark's own.

Estimated quality, estimated resources, runtime derived from output tokens, token prices, throughput, and latency do not count.

![In this illustration without index support, four direct cost pairs permit :score[Value]; three time pairs leave :score[Speed] unavailable. Estimates sit outside the four required slots and do not count toward either threshold.](../assets/methodology/resource-publication-gate.svg)

A variant that qualifies on quality stays in the table with an unavailable resource score left blank, and its prices and provider speed remain visible. Charts show a variant wherever its plotted values exist and never replace a missing score with zero. Every model's observations remain in the scoring reference population whether or not its scores are shown.

## Best Effort and Listed Efforts

The dashboard's effort choice sets how every view shows a model's reasoning efforts. Best effort, the default, shows one row per base model: the variant with the highest :score[Intelligence] among its efforts from low through max, with all of that variant's scores. A setting outside that range, such as persistent, which can work on one task for up to a day, is scored and listed as its own effort, but it stands for the base model only when the model has no effort in the range. Listing efforts instead shows a row for each variant at those efforts, or at every effort with All efforts. The table, its bars, and the Pareto chart follow the choice. A model that reports no reasoning effort has one variant, which the choice lists as unspecified.

A best-effort row's benchmark cells can show results from other efforts of the same model, in two cases. Where the shown variant has no result for a benchmark, the cell displays the result observed at the highest reasoning effort that has one. Where a benchmark's [sources are combined](sources.md#combining-sources), the cell shows the combination of each source's result at the highest effort that source reports for the model, wherever that combination exists. This is the only case where a cell overrides a result the shown variant has. Neither case changes the row's scores or whose scores are shown, but a filled-in result brings its cost, time, and tokens into the row's [relative task resources](#relative-task-resources). A best-effort row's [estimates](imputation.md#shown-on-the-leaderboard) are those of its shown variant, and a result or amount observed at another effort takes precedence over them.

## Frontier Roles

The dashboard's opening view names a few models by role. Each role is filled from all listed models, whatever the dashboard's filters show, so the roles describe the whole field rather than a filtered view:

| Role | Selection rule |
| --- | --- |
| Best Intelligence | Highest :score[Intelligence], taking each base model at its best-effort variant. |
| Best Agentic | Highest :score[Agentic] across every listed reasoning effort. |
| Another Lab | Highest :score[Intelligence] from a lab other than those holding the two roles above. |
| Best Open Weight | Highest :score[Intelligence] among open-weight models. |
| Pareto Balance | Largest :score[Intelligence] × :score[Value] product on the Pareto frontier, which favors strength in both. Ties prefer higher :score[Intelligence]. |
| Pareto Value | Highest :score[Value] on the Pareto frontier among models strictly above the median :score[Intelligence]. Ties prefer higher :score[Intelligence]. |

The Pareto frontier holds the models that no other model matches or beats in both :score[Intelligence] and :score[Value] while beating it in one. The Pareto roles take each base model at its best-effort variant and need that variant to have a :score[Value]. The median counts each such base model once, and a model exactly at the median does not qualify for Pareto Value.

![Illustrative frontier: Pareto Balance touches the highest curve of equal :score[Intelligence] × :score[Value], and Pareto Value has the highest :score[Value] among frontier models above the median :score[Intelligence].](../assets/methodology/pareto-highlights.svg)

A model that wins several roles appears once, under all of its role names joined together. When no model qualifies for a role, a Pareto role is left out, and any other role is replaced by the highest model among the top five by :score[Intelligence] that holds no role yet, labelled with its place in the top five, such as Intelligence #3. Labels omit the reasoning effort, but the scores shown are those of the selected variant.

## Leaderboard Bars

The leaderboard’s Bars view draws a rank curve for each column. A benchmark’s score shares a panel with its cost, time, and tokens, each on a separate tab. The best result appears first. Each star marks a model’s value on the horizontal axis, with the exact reading at the right. A vertical stretch of the curve indicates equal values, while a wider horizontal step means a larger gap on the panel’s scale.

The axis starts just below the lowest reading to separate close results. Amounts such as cost, time, tokens, price, speed, and context use a log scale, so equal distances represent equal ratios. Time labels fall on the clock’s round values. On a relative resource axis, 1× marks the benchmark median’s spend.

By default the panels rank a lineup of each notable lab's current models rather than every listed model, so a panel compares the models most readers follow at a size where each one is named. A lab is notable when its most-benchmarked model has results on at least a third as many benchmarks as the most-benchmarked model of any lab, since sources benchmark broadly the labs people follow. A lab's current models are those it released within 75 days of its newest model, and among them a model stays only when no model at least as new has a higher :score[Intelligence] at the same price or less, which keeps one model per price tier. A model without a release date is left out of the lineup. Any model can be added to or removed from the panels, and a model the find field locates is ranked among them.

## Pareto Chart

The Pareto chart plots quality against resources. Quality is :score[Intelligence], :score[Agentic], or a selection of benchmarks. Resources are cost, time, or tokens as relative task resources, or the :score[Speed] or :score[Value] score. Each base model appears once, as its collapsed row, unless Variants is on, in which case every reasoning effort is its own point. The frontier line joins the points that no other point beats on both axes.

### Relative Task Resources

Relative cost, time, and tokens answer a descriptive question: how much does a model use compared with a typical model on the same benchmarks, whatever it achieved? Raw amounts cannot be compared across benchmarks because tasks differ in size, so each amount is divided by its benchmark's median, which makes 1× typical everywhere.

For amount $R_{m,b}$ of variant $m$ on benchmark $b$, the benchmark median $\tilde R_b$ is the [weighted median](operations.md#weighted-median-and-quantiles) of the positive observed amounts $R_{j,b}$ of every variant $j$ paired with observed quality, weighted by [reference weight](overview.md#reference-weight) $w^{\text{ref}}_{j,b}$. A variant's ratios across benchmarks are summarized by their weighted median $\rho_m$:

$$
\tilde R_b=\operatorname{weightedMedian}_j\left(R_{j,b};w^{\text{ref}}_{j,b}\right),\qquad \rho_{m,b}=\frac{R_{m,b}}{\tilde R_b},\qquad \rho_m=\operatorname{weightedMedian}_b(\rho_{m,b};w_b).
$$

Each benchmark has weight $w_b=1$. Where a benchmark's sources keep their resources [separate](sources.md#resources-across-sources), each source has its own ratio and the benchmark's weight of 1 is split equally among its sources, whether or not the variant has each one. An index has its [represented breadth](intelligence-agentic.md#represented-breadth-and-overlap) less the components already counted as benchmarks. A benchmark observed for fewer than two base models has no median. The medians come from the full model population, whichever models a chart shows.

Cost uses observed cost per task and time uses reported seconds. Tokens require an input and output count or a reported total; output tokens alone never stand in for the total. Derived runtime is not included.

A model's reasoning efforts are often measured on different benchmarks, so summarizing each effort over only its own would let a higher effort read lower purely because its benchmarks differ. Where scoring [estimated an amount](imputation.md#resource-estimates-in-relative-task-resources) the variant lacks, the variant's weighted median $\rho_m$ also includes that estimate, at a reduced weight. Estimates never enter the benchmark medians $\tilde R_b$, and the count of measured benchmarks shown with a ratio leaves them out.

These ratios ignore quality, so they feed neither :score[Speed] nor :score[Value]. A model's summarized ratio need not center on 1× even though every benchmark's median does, because models run different benchmarks.

### Common Evidence

Comparing a model's reasoning efforts is fair only on measurements all of them share: otherwise a difference in which benchmarks were measured would look like a difference caused by effort. Each model's variants are therefore compared on their common set of benchmarks, built separately for cost, time, and tokens.

The common set applies whenever the chart combines two or more benchmarks: when the quality axis is a selection of benchmarks, and when the resource axis is relative cost, time, or tokens. With :score[Intelligence] or :score[Agentic] on the quality axis, only the resource axis is built on the common set, and quality stays the published score. With Variants off, each model is a single point, so its set is simply the benchmarks that point has.

![A benchmark missing a paired observation for one displayed variant is excluded from that model’s common benchmark set. Another model builds its own benchmark set independently.](../assets/methodology/common-variant-basket.svg)

A benchmark enters a model's common set only when every variant of that model has both its quality and the resource observed. Quality on the set keeps its observed-range scaling and weighted mean, and resources are relative task resources over the same set. Each benchmark has weight 1, and a selected index has its represented breadth less one for each component included as a benchmark.

An aggregate index in the set, whether selected or included automatically, narrows the comparison: when at least one of a model's variants has such an index with both quality and the resource observed, only the variants that have one are compared, and the model's other variants are left out of the chart. The Common evidence details under the chart report how many were left out.

A single selected benchmark is plotted in its own units, except ALE-Bench, which is shown on the normalized 0–100 scale. Each model has its own common set, so the distance between two models is not a comparison on identical benchmarks. The chart never smooths results or forces quality to rise with effort.

## Effort Chart

The Effort chart sets a model's reasoning efforts side by side. It takes the ten base models with the highest :score[Intelligence] at their best-effort variant, and any model its find field brings in, and draws one bar per variant from zero: its :score[Intelligence], its :score[Agentic], or its relative cost, time, or tokens. A model without a value for the chosen measure gives its place to the next, and the variants are the efforts the dashboard lists, every effort under Best effort.

The bars read the values the table shows for each listed effort. A variant's relative resources therefore summarize its own benchmarks, not a [common set](#common-evidence), so efforts measured on different benchmarks can differ partly for that reason; the [estimates included in relative task resources](imputation.md#resource-estimates-in-relative-task-resources) narrow that difference without removing it.

## Spectra Chart

Spectra shows each model's standing in every [domain](../benchmarks.md#domains). A result's place on a benchmark is its position between the lowest and highest result on it among all listed models, on a [log scale](intelligence-agentic.md#log-scale) where the benchmark is scored on one, whatever the dashboard's filters show, so the best result sits at the top whatever the benchmark's units. A model's standing in a domain is the weighted mean of its places on the domain's benchmarks, frontier and baseline alike, each weighted by the benchmark's share in that domain. The results are those the best-effort rows show, whatever efforts the dashboard lists, including a result taken from another effort of the same model; estimates and aggregate indexes take no part.

A standing rests only on the benchmarks the model has. A model is ranked in a domain only when its results cover at least half of the domain's benchmark weight, and the three highest ranked models are named above the domain. A model below that share is still plotted, dimmer and unranked.

## Duels Chart

Duels ranks models by head-to-head contests. It takes the ten base models with the highest :score[Intelligence], and any its find field brings in, as their best-effort rows show them. Two models duel when they both have results on at least five frontier benchmarks with an Intelligence allocation, and the model with the better result on more of those benchmarks wins; equal results decide nothing. The models are ranked by duels won, with a drawn duel counting half, and :score[Intelligence] breaks ties.

A duel counts benchmarks won, not by how much, so its order can differ from the [shared-benchmark comparison](intelligence-agentic.md#shared-benchmark-comparisons-for-intelligence) inside :score[Intelligence], which weighs the size of each gap.

## Parameter Choices

These values are display-policy choices, not fitted claims about model behavior.

| Parameter | Value | Why it exists |
| --- | ---: | --- |
| Inclusion benchmark count | 7, the smallest breadth among indexes with published baskets | Lets benchmark results or a broad index qualify a model without requiring a particular publisher. |
| Inclusion index requirement | Two indexes, or the Artificial Analysis Intelligence Index or Epoch Capabilities Index alone | Requires broad evidence beyond individual benchmarks. |
| Capability score floor | Above 10 for both :score[Intelligence] and :score[Agentic] | Leaves out models too weak to be relevant even when their resource scores are high. |
| Resource score availability | 4 benchmarks with observed quality and resource | Requires :score[Speed] and :score[Value] to rest on measured work. |
| Preserved row | Previous :score[Intelligence] at least 90, drop of at least 10, less evidence than before | Keeps a lost source from knocking down a leading model. |
| Pareto Value cutoff | Above the median :score[Intelligence] | Keeps the role for capable models. |
| Notable lab | Results on a third of the benchmarks of the most-benchmarked model | Keeps the leaderboard bars' lineup to labs that sources cover broadly. |
| Current models | Released within 75 days of the lab's newest model | Keeps a generation's cheaper models in the lineup while dropping the ones a newer generation replaced. |
