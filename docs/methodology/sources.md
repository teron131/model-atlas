# Sources

A benchmark's results reach Model Atlas through one or more sources, and sources differ in which models they cover, which reasoning efforts they label, and how they account for cost and time. This page explains how their rows become one accepted result per benchmark and [variant](overview.md#key-terms). [Benchmarks](../benchmarks.md#source-notes) lists the choices made for each benchmark.

## One Result per Benchmark and Variant

Results are combined only when they describe the same thing: compatible tasks and versions, metrics, scoring protocols, units, aggregation, model identities, and reasoning efforts. Measurements made by different methods stay separate unless a benchmark's policy defines how they combine.

A source can report one model and effort more than once, for example under several harnesses, the agent software a model is run inside. Different harnesses count as separate results only when the source itself lists one model and effort under several of them. A new harness name at such a source is then a new result too. The treatment depends on what the source publishes:

| What the source publishes | Treatment |
| --- | --- |
| One result per model and effort, later under another harness label | The new result replaces the stored one, because the label only describes how the result was produced. |
| Several harnesses for one model and effort at once | Each harness is stored as a separate result. They are combined, or one is chosen, only by a rule stated in the benchmark's [source note](../benchmarks.md#source-notes). |
| Several configurations of one model and effort, where neither the source nor the source note says which one represents the model | All are stored and none is scored. |

A model's result includes any fallback or routing its provider applies, such as answering refused questions with another model, because that is what anyone who chooses the model gets. A combination an evaluator assembles from several models is not any one model's result.

## Combining Sources

Sources can report the same benchmark with different methodologies and model coverage. Where a benchmark declares its sources comparable, their quality scores combine at equal weight, without assuming any source is better: the combined result is the [mean](operations.md#weighted-mean) of the sources' scores. A mirror, a second source that republishes the same results, follows the same rule, so identical scores stay unchanged.

A variant that only one source reports cannot simply keep that source's score, because the sources may sit at different levels. A [crosswalk](#source-crosswalks) supplies the missing counterpart, so that every model sits on the same combined scale. Without one, that source's result is not scored. A source that publishes several configurations of a variant without saying which represents it counts as not reporting it.

## Source Crosswalks

A crosswalk learns the typical score difference between two sources from the models both report, and uses it to place a result that only one source has onto the combined scale.

### Fitting the Offset

The offset is fitted on results paired by model and reasoning effort. For pair $i$, $A_i$ and $B_i$ are the two sources' results for the same variant, and $w^{\text{ref}}_i$ is its [reference weight](overview.md#reference-weight), so a model that reports more efforts has no extra influence. The offset $\delta$ is the typical difference $B-A$, positive when source B scores higher:

$$
\delta=\operatorname{weightedMedian}_i(B_i-A_i;w^{\text{ref}}_i).
$$

The [weighted median](operations.md#weighted-median-and-quantiles) limits the influence of outliers.

### Validation on Withheld Models

Validation asks whether the offset predicts a model it has not seen. For each paired result $i$, an offset $\delta^{\text{others}}_i$ is fitted on the other base models, leaving out every effort of its own, and used to predict the withheld source result. The prediction misses by $|B_i-A_i-\delta^{\text{others}}_i|$.

Only half of a two-source mean comes from the mapped counterpart, so the combined result misses by half as much. The weighted median of those halved errors is the validation error $e$, in the benchmark's score units:

$$
e=\operatorname{weightedMedian}_i\left(\frac{\left|B_i-A_i-\delta^{\text{others}}_i\right|}{2};w^{\text{ref}}_i\right).
$$

### Acceptance

A crosswalk is accepted only if the paired observations and the usable validation predictions each cover at least six base models and $e$ stays within the benchmark's error limit. An accepted crosswalk uses $\delta$ fitted from all paired observations. A hat marks a mapped counterpart:

| Observed | Mapped counterpart | Combined result |
| --- | --- | --- |
| Both sources | None | $(A+B)/2$ |
| A only | $\hat B=A+\delta$ | $(A+\hat B)/2$ |
| B only | $\hat A=B-\delta$ | $(\hat A+B)/2$ |

The combined value is [clamped](operations.md#linear-scaling-and-clamping) to the benchmark's permitted score range.

![Each line is one model, from its Source A result to its Source B result. Models in both sources set the offset δ, the median difference, and its held-out error e, which must stay within the limit. A model in one source gets the other end of its line from δ, and its combined result carries a band of typical prediction error, not a confidence interval.](../assets/methodology/source-crosswalk.svg)

Without an accepted crosswalk, a variant that only one source observed has no combined result, and that source's quality and resources for it are not scored. [Imputation](imputation.md) may still estimate the result, as for any missing benchmark. A benchmark can also declare that one source's results stand unchanged for as long as its other source has published nothing, because no offset can be fitted then.

### Three Sources

Three sources of one benchmark combine at equal weight, and each pair of sources fits and accepts its own offset as above. A missing source is predicted from every observed counterpart whose pair was accepted, as the mean of those predictions. The combined result is the mean of the three values.

Good offsets between pairs do not show that the three-source mean is predicted well, so the mean has a check of its own. Each pattern of observed and missing sources, such as two observed and one missing, is tested separately on the results that all three sources report.

Each of those results is withheld in turn, and the offsets are refitted without its base model. The sources that the pattern treats as missing are hidden, and the three-source mean is predicted from the rest. The error is the absolute difference from the mean of the three observed results.

A pattern is accepted only when at least six base models yield predictions and their model-balanced median error is within the benchmark's limit.

### What an Accepted Crosswalk Counts As

An accepted crosswalk contributes one benchmark result with [evidence factor](intelligence-agentic.md#evidence-factors) 1, in every calculation that uses benchmark quality and in dashboard inclusion. It is not imputation: a result that one source observed stays that observed result, moved onto the combined scale by an offset that has passed validation. Offsets themselves are fitted only from results both sources observed. A result moved from outside the range of those paired results is recorded as an extrapolation but still counts in full.

A crosswalk for quality says nothing about cost, runtime, or tokens, which follow the separate rule below.

## Resources Across Sources

Averaging two sources' cost or time only makes sense when both measure the same thing. Sources can differ in retries, caching, task coverage, and what their clock includes, so resource amounts are combined only after they are shown to agree. A benchmark can combine quality while keeping some or all resources separate by source.

### Agreement Check

Cost, runtime, total tokens, and output tokens are checked separately, on positive observed amounts per task for the same model and reasoning effort. For pair $i$ with amounts $A_i$ and $B_i$, the absolute log ratio $|\ln(B_i/A_i)|$ measures disagreement the same way in both directions. The agreement share $a$ is the fraction of [reference weight](overview.md#reference-weight) whose larger amount is no more than 1.05 times its smaller amount:

$$
a=\frac{\sum_i w^{\text{ref}}_i\,\mathbf{1}\bigl[\,|\ln(B_i/A_i)|\le\ln 1.05\,\bigr]}{\sum_i w^{\text{ref}}_i}.
$$

The indicator $\mathbf{1}[\cdot]$ is 1 when the condition holds and 0 otherwise. Two sources' amounts are comparable when at least 10 base models are paired and $a\ge0.90$. Runtime additionally requires both sources to report the same kind of time measurement.

Neither source is rescaled first, so a consistent gap wider than that limit fails the check.

![Illustrative paired amounts on log scales; the band marks how close a pair must be to agree. A consistent gap wider than the band still fails because no offset is fitted.](../assets/methodology/resource-agreement.svg)

### When the Amounts Agree

Two observed amounts combine as $(A+B)/2$.

When only one source reports a cost or token amount, that amount stands unchanged as the benchmark's amount and counts as observed, because the agreement check has shown that the two sources measure on one scale. A runtime is combined only when both sources report it with the same kind of time measurement. Otherwise the benchmark has no reported runtime for that variant, and its time is derived from output tokens as in [Resources per Task](speed-value.md#resources-per-task) or imputed.

### When the Amounts Do Not Agree

Each source's resources stay paired with that source's own quality observations and are scored against that source's own reference population. Amounts are neither averaged nor imputed from one source to another. A benchmark with three sources is always treated this way.

In :score[Speed] and :score[Value], each source then enters as its own input. With $n$ declared sources, each carries $1/n$ of the benchmark's weight. A source that lacks the variant leaves its share uncovered instead of passing it to the others, so the variant's [evidence support](speed-value.md#evidence-support) falls. The sources still count as one benchmark for [resource score availability](leaderboard-rules.md#resource-score-availability).

The [token-efficiency adjustment](intelligence-agentic.md#agentic-token-efficiency) splits the same way: each source supplies its share of the adjustment, and a source without the variant leaves its share at no adjustment.

## The Source-Default Variant

Some results describe a model as a whole rather than one of its reasoning efforts. Many sources report a model without naming an effort, and an [aggregate index](intelligence-agentic.md#indexes-across-reasoning-efforts) can give a model a single result. Such a result has to count somewhere, so one variant of each base model, the source-default variant, stands for the model as a source ran it by default. Its evidence support also sets the [shared coverage multiplier](speed-value.md#shared-coverage-multiplier) for all of the model's efforts.

The source-default variant is the first of these that the model has:

1. The variant without a named reasoning effort, unless its listing merges into a named one as described below.
2. The variant at the highest effort from `low` through `max`.
3. The variant at the highest other effort.

A setting outside the range in the second rule, such as `persistent`, which can work on one task for up to a day, stays a variant of its own and stands for the model only when the first two rules find nothing. Variants matched to an Artificial Analysis listing are considered before those that are not.

Artificial Analysis can list one model both without an effort and with named efforts. A listing without an effort is read as the model's default, highest-effort configuration. When a named effort other than `none` is listed too, the unlabelled listing therefore merges into the highest named one, and the second rule applies.

A variant without a named effort has no result of its own on a benchmark whose source names an effort for every result. It then uses that source's result at the highest effort, ranked as in the rules above. The result is taken whole with its resource amounts, so the default never mixes values from different efforts. Two kinds of result are never used this way: one with reasoning off, because a reasoning model's default configuration thinks, and one [combined from several sources](#combining-sources), because it counts only for the variant with its own effort.

A hybrid model can answer with or without thinking. Its labelled thinking or reasoning mode is its default configuration, not an effort, and its no-thinking mode is effort `none`.

## Version Changes and Withdrawn Results

A benchmark's version follows its source, which publishes the version in its data or fixes it by its address. Two versions never share one scale: a refresh that shares no version with the stored rows replaces them instead of merging. Within one version, revised results replace earlier ones row by row, and a refresh that fetches only part of a source merges as usual.

Some sources publish a version per run. Only the runs in the newest major.minor version are then kept, with its patch versions pooled as one, since they stay comparable. When the publisher scores its minor versions comparably and pools them on its own leaderboard, all runs in the newest major version are pooled instead.

A new version with a different structure, such as another set of components or subsets, supplies no rows until Model Atlas's own definition of the benchmark is updated to read it. The same holds for a successor that the source publishes at a new address. The Artificial Analysis Intelligence Index is the exception: its new results count at once, while its breadth and overlap still follow the [components on record](../benchmarks.md#aggregate-indexes).

Tooltips, these pages, and the Timeline follow the version in the current snapshot. On the Timeline a new version starts a new benchmark identity, so its results are never read through the previous version's [conversion to the Intelligence Index scale](../timeline/calculation.md#connect-benchmark-generations).

A result that a working refresh no longer lists keeps scoring for at least 24 hours, so one incomplete page cannot erase it. The first working refresh after that drops it if it is still missing. A source that publishes its complete board each time can instead be replaced whole. A failed refresh, or a source address that returned nothing while the source's other addresses worked, leaves its results in place.

## Updated Releases

A lab can replace a model with a dated update under the same name. Results published under that name may still describe the old model, so each one needs fresh evidence before it counts for the update.

Artificial Analysis keeps listing such a model under its undated name. [Dated Releases](../matching.md#dated-releases) explains when that name is read as one dated release. The model counts as an updated release for as long as that reading holds.

A result on a frontier benchmark or aggregate index is kept for the update when at least one of these holds:

- An earlier refresh already accepted it for the update.
- The previous model had a result there too, and this one differs from it.
- It was observed on or after the update's release and after the previous model's result.
- Its source names the new release. A result from Artificial Analysis or Vals, the two sources whose listings confirm the dated release, also passes when it names no model or names the undated one.

A result that meets none of these does not count for the update. Baseline benchmark results are kept without this check.

Artificial Analysis and Vals also count double while the model is an updated release, so the sources that confirm the update have more influence on its capability scores. A benchmark or index carries twice its [base weight](intelligence-agentic.md#weights-and-the-benchmark-mean) in the update's :score[Intelligence] and :score[Agentic], including evidence support and score retention. This applies when those two are its only sources, or when the update's result for it came from one of them. [Comparisons on shared benchmarks](intelligence-agentic.md#shared-benchmark-comparisons-for-intelligence) keep the base weights.

The update's benchmark results are not [imputed](imputation.md), although its cost and time can be.

## Parameter Choices

These values are scoring-policy choices, not fitted claims about model behavior.

| Parameter | Value | Why it exists |
| --- | ---: | --- |
| Source crosswalk models | 6 | Requires paired and held-out evidence from several base models before mapping a missing source. |
| Source crosswalk error limit | Set per benchmark in its own score units | Keeps mapped counterparts close to observed results; [Benchmarks](../benchmarks.md#source-notes) lists each limit. |
| Resource agreement | 10 paired base models; 90% of reference weight within a factor of 1.05 | Averages amounts from different sources only when nearly all paired models agree. |
| Withdrawn result grace period | 24 hours | Keeps one incomplete source page from erasing results. |
| Updated-release source weight | 2× for Artificial Analysis and Vals | Gives the two sources that confirm the update more influence on its capability scores. |
