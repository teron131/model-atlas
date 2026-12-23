# Charts

Each chart on the dashboard answers one question about the [listed models](leaderboard-rules.md#dashboard-inclusion). The charts read the same scores and results as the table but differ in which of a model's reasoning efforts they show:

| Chart | Question | Reasoning efforts shown |
| --- | --- | --- |
| [Bars](#bars) | How do models rank on each column of the table? | Follows the dashboard's [effort choice](leaderboard-rules.md#best-effort-and-listed-efforts) |
| [Spectra](#spectra) | Which kinds of work is each model strong in? | Best effort |
| [Duels](#duels) | Which model wins benchmark by benchmark? | Best effort |
| [Pareto](#pareto) | What does more quality cost? | Follows the effort choice |
| [Effort](#effort) | What does a higher reasoning effort bring, and what does it use? | The listed efforts, or every effort under Best effort |
| [Timeline and Labs](../timeline/overview.md#reading-the-chart) | How has the frontier moved over the years? | One [representative variant](../timeline/overview.md#representative-variant) of its own |

The dashboard's filters decide which models every chart but the Timeline draws. They do not change the scales a model is measured on.

## Relative Task Resources

Relative cost, time, and tokens, shown as Cost×, Time×, and Tokens×, answer a descriptive question: how much does a model use compared with a typical model on the same benchmarks, whatever it achieved? Raw amounts cannot be compared across benchmarks because tasks differ in size, so each amount is divided by its benchmark's median, which makes 1× typical everywhere. The table, Bars, Pareto, and Effort all use these ratios.

For amount $R_{m,b}$ of [variant](overview.md#key-terms) $m$ on benchmark $b$, the benchmark median $\tilde R_b$ is the [weighted median](operations.md#weighted-median-and-quantiles) of the positive observed amounts $R_{j,b}$ of every variant $j$ paired with observed quality, weighted by [reference weight](overview.md#reference-weight) $w^{\text{ref}}_{j,b}$. A variant's ratios across benchmarks are summarized by their weighted median $\rho_m$:

$$
\tilde R_b=\operatorname{weightedMedian}_j\left(R_{j,b};w^{\text{ref}}_{j,b}\right),\qquad \rho_{m,b}=\frac{R_{m,b}}{\tilde R_b},\qquad \rho_m=\operatorname{weightedMedian}_b(\rho_{m,b};w_b).
$$

![Each row is one benchmark. Dividing by its median slides the row, unchanged, until the median reads 1×, so one variant's ratios can be compared across benchmarks. Their weighted median is its relative resource use.](../assets/methodology/relative-task-resources.svg)

The medians come from every variant that passes [dashboard inclusion](leaderboard-rules.md#dashboard-inclusion), including the [hidden model groups](leaderboard-rules.md#hidden-model-groups), whichever models a chart shows, and a benchmark observed for fewer than two base models has none. In a variant's weighted median, a benchmark's ratio has weight $w_b=1$. Where its sources keep their resources [separate](sources.md#resources-across-sources), each source has its own ratio and an equal part of that weight, whether or not the variant has each one. The weight of an aggregate index is its [represented breadth](intelligence-agentic.md#represented-breadth-and-overlap) less the components already counted as benchmarks.

Cost uses observed cost per task, and time uses reported seconds, never a runtime derived from output tokens. Tokens require an input and output count or a reported total; output tokens alone never stand in for the total.

These ratios ignore quality, so they feed neither :score[Speed] nor :score[Value]. A model's summarized ratio need not center on 1× even though every benchmark's median does, because models run different benchmarks.

### Estimated Amounts

A model's reasoning efforts are often measured on different benchmarks. Summarizing each effort over only its own would let a higher effort read lower purely because its benchmarks differ. In the table, Bars, and Effort, a variant's weighted median therefore also includes the [amounts scoring estimated](imputation.md#resource-estimates-in-relative-task-resources) for it, each at its benchmark's weight times the estimate's [evidence factor](speed-value.md#evidence-factors).

Estimates never enter the benchmark medians, and the count of measured benchmarks shown with a ratio leaves them out. Pareto plots measured amounts only and compares efforts on a [common set of benchmarks](#common-evidence) instead.

## Bars

Bars is the leaderboard drawn as rankings. Each column of the chosen group that can be ranked has a panel, with the best result at the top and one star per row placed by its value. The exact reading stands at the right. An estimated one is in italic, with its star and line dimmed. A benchmark's score shares a panel with its cost, time, and tokens, each on a separate tab.

A curve joins the stars down the ranking. Where it runs straight down, neighboring rows have equal values; a wide step sideways is a large gap.

The axis starts just below the lowest reading to separate close results. Amounts such as cost, time, tokens, price, speed, and context use a log scale, so equal distances represent equal ratios. On a relative resource axis, 1× marks the benchmark median.

### The Default Lineup

By default the panels rank a lineup of each notable lab's current models rather than every listed model, so each star can be named at a readable size. The lineup is chosen among the models the dashboard's filters admit, in three steps:

| Step | What stays |
| --- | --- |
| Notable labs | Labs whose most-benchmarked model has results on at least a third as many benchmarks as the most-benchmarked model of any lab, since sources benchmark broadly the labs people follow |
| Current models | Each lab's models released within 75 days of its newest one; a model without a release date is left out |
| One model per price tier | Each current model, unless its lab has another that is higher in :score[Intelligence], no older, and no more expensive; a model without a price also gives way to a priced one that is higher and no older |

Any model can be added to or removed from the panels, and a model the find field locates is ranked among them.

## Spectra

Spectra shows each model's standing in every [domain](../benchmarks.md#domains), the kinds of work the benchmarks test. The results are those the best-effort rows show, including a result taken from another effort of the same model. Estimates and aggregate indexes take no part.

A result's place on a benchmark is its position between the lowest and highest result on it among all listed models, so the best result sits at the top whatever the benchmark's units. A benchmark scored on a [log scale](intelligence-agentic.md#log-scale) is placed on one here too. A model's standing in a domain is the weighted mean of its places on the domain's benchmarks, frontier and baseline alike, each weighted by the benchmark's share in that domain.

A standing rests only on the benchmarks the model has. A model is ranked in a domain only when its results cover at least half of the domain's benchmark weight, and the three highest ranked models are named above the domain. A model below that share is still plotted, dimmer and unranked.

## Duels

Duels ranks models by head-to-head contests. It takes the ten base models with the highest :score[Intelligence], and any its find field brings in. Two models duel when both have results on at least five [frontier benchmarks](../benchmarks.md#reading-the-portfolio) that count toward :score[Intelligence]. The model with the better result on more of those benchmarks wins, and results that print the same in the table decide nothing.

Models are ranked by duels won, with a drawn duel counting half, and :score[Intelligence] breaks ties. A duel counts how many benchmarks a model wins, not by how much, so its order can differ from the [shared-benchmark comparison](intelligence-agentic.md#shared-benchmark-comparisons-for-intelligence) inside :score[Intelligence], which weighs the size of each gap.

## Pareto

Pareto plots quality against resources. A point is on its frontier line when no other point is at least as good on both axes and better on one. Quality is :score[Intelligence], :score[Agentic], or a selection of benchmarks. Resources are [relative cost, time, or tokens](#relative-task-resources), or the :score[Speed] or :score[Value] score.

With one benchmark selected, the quality axis reads that benchmark's own results, and a cost, time, or tokens axis its measured amounts. :score[Speed] and :score[Value] stay the published scores. ALE-Bench is the exception on the quality axis. Instead of its own points it is shown from 0, the weakest result on the whole leaderboard, to 100, the strongest.

Under Best effort each base model is one point, drawn from its table row and so including any [results from other efforts](leaderboard-rules.md#results-from-other-efforts). With efforts listed, each listed effort is its own point, and a line joins a model's efforts without smoothing them or forcing quality to rise with effort.

### Common Evidence

Comparing a model's reasoning efforts is fair only on measurements all of them share. Otherwise a difference in which benchmarks were measured would look like a difference caused by effort. Whenever Pareto combines two or more benchmarks, each model's variants are therefore compared on their common set: the benchmarks on which every one of them has both its quality and the plotted resource observed. A variant without a single such pair is left out first, so it does not empty the set for the others.

An aggregate index is never dropped this way, because it stands for many benchmarks. When any of a model's variants has one with both its quality and the plotted resource observed, the model's variants without one are left out of the chart instead. With several indexes selected, each must still be shared by all the variants that remain.

![A benchmark missing a paired observation for one displayed variant is excluded from that model’s common benchmark set. Another model builds its own benchmark set independently.](../assets/methodology/common-variant-basket.svg)

The set is built separately for cost, time, and tokens, and each model has its own, so the distance between two models is not a comparison on identical benchmarks. Under Best effort a model is a single point, and its set is simply the benchmarks that point has.

What the set decides depends on the axes:

| Quality axis | Resource axis | Built on the common set |
| --- | --- | --- |
| Selected benchmarks | Relative cost, time, or tokens | Both axes |
| Selected benchmarks | :score[Speed] or :score[Value] | Quality only; the score is the published one |
| :score[Intelligence] or :score[Agentic] | Relative cost, time, or tokens | Resources only; the score is the published one |

Quality on the set is the weighted mean of the results on their [observed-range scale](intelligence-agentic.md#benchmark-scores). Each benchmark has weight 1. An index has its [represented breadth](intelligence-agentic.md#represented-breadth-and-overlap) as its weight, less one for each of its components that the set also includes as a benchmark. This is simpler than the deduction inside the scores: nothing is deducted from the Epoch and Vals indexes, and a component shared by two selected indexes is not split between them.

The Common evidence details under the chart show which benchmarks each model's efforts share and how many variants were left out for lack of an index result. They always describe the comparison of all chosen efforts, even while Best effort plots one point per model.

## Effort

Effort sets a model's reasoning efforts side by side, each as a line from zero to its value: its :score[Intelligence], its :score[Agentic], or its relative cost, time, or tokens. It takes the ten base models with the highest :score[Intelligence], and any its find field brings in, and orders them by their highest value on the chosen measure. A model without a value for that measure gives its place to the next.

Relative resources use a square-root scale, so 4× is drawn twice as long as 1×. Lengths still start from zero, and a cheap model's efforts stay readable beside one that uses many times more.

The values are those the table shows for each listed effort. A variant's relative resources summarize its own benchmarks, not a [common set](#common-evidence), so efforts measured on different benchmarks can differ partly for that reason. The [estimated amounts](#estimated-amounts) narrow that difference without removing it.

## Parameter Choices

These values are display-policy choices, not fitted claims about model behavior.

| Parameter | Value | Why it exists |
| --- | ---: | --- |
| Notable lab in Bars | Results on a third of the benchmarks of the most-benchmarked model | Keeps the lineup to labs that sources cover broadly. |
| Current models in Bars | Released within 75 days of the lab's newest model | Keeps a generation's cheaper models while dropping the ones a newer generation replaced. |
| Ranked in a Spectra domain | Results on half of the domain's benchmark weight | Keeps a model measured on a small part of a domain from leading it. |
| Models in Duels and Effort | 10 | Keeps every model named and readable; the find field adds others. |
| Shared benchmarks for a duel | 5 | Leaves two models with little in common without a winner. |
