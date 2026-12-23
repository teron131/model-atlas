# Imputation

Benchmark and resource coverage is uneven: sources report different models, and labs publish some reasoning efforts but not others. Imputation estimates a missing value from observed ones, so that a gap in coverage does not decide a score by itself.

Two kinds of value can be missing, a benchmark result or a resource amount (cost, time, or tokens per task), and each has two methods:

| Missing value | Method | Starts from | Adjusted by |
| --- | --- | --- | --- |
| Benchmark result | [Across reasoning efforts](#benchmark-results-across-reasoning-efforts) | The same model's result on that benchmark at another effort | How far apart the two efforts are on the benchmarks both have |
| Benchmark result | [From other benchmarks](#benchmark-results-from-other-benchmarks) | The variant's standing on its other benchmarks | Reading the result that has the same standing on that benchmark |
| Resource amount | [From other models](#resources-from-other-models) | The same model's amount on that benchmark at another effort | How other models' amounts change between the two efforts |
| Resource amount | [Across reasoning efforts](#resources-across-reasoning-efforts) | The same model's amount on that benchmark at another effort | How the model's own amounts change between the two efforts on other benchmarks |

How far an estimate can be trusted is measured by a held-out test: an observed value is withheld, predicted from the rest as if it were missing, and compared with the prediction.

## What Estimates Can and Cannot Do

An estimate is never treated as an observation, and each method fills a different part of a score. Two parts matter here: the [benchmark mean](intelligence-agentic.md#weights-and-the-benchmark-mean), the weighted mean of a variant's benchmark scores, and [evidence support](intelligence-agentic.md#evidence-support), the share of the benchmark portfolio that evidence backs.

| Estimate | Role in scoring |
| --- | --- |
| Benchmark result across reasoning efforts | Fills the missing contribution to the benchmark mean. Adds no evidence support. |
| Benchmark result from other benchmarks | Adds discounted evidence support, and supplies a quality at which resources can be compared. Does not enter the benchmark mean. |
| Resource amount, by either method | Supplies a resource input at up to its full weight. How much it counts depends on how closely [other models agree](#evidence-factor) or how well the [model's own ratio predicts](#checking-the-errors). The method across reasoning efforts is used only where the one from other models gives no estimate. |

One gap can receive both benchmark estimates at once, one for the mean and one for the evidence support, because the two carry different information. An estimate carried across efforts starts from the same model's observed result on the missing benchmark, so it brings information about that benchmark and can stand in the mean. An estimate from other benchmarks is derived from the variant's performance elsewhere, and putting it in the mean would count that performance twice. Its held-out test does show how predictable the missing result is, and that earns partial evidence support. These roles are scoring-policy choices; the tests alone do not dictate them.

Every estimate obeys the same limits. It never sets the observed range a benchmark is scaled by or the limits of a resource score, never serves as a peer in a resource comparison, and never counts as evidence for [dashboard inclusion](leaderboard-rules.md#dashboard-inclusion) or [resource score availability](leaderboard-rules.md#resource-score-availability). An observed result or an accepted [source crosswalk](sources.md#source-crosswalks) always takes precedence, and a benchmark contributes at most once to a variant's benchmark mean.

Estimates can still have indirect effects. [Index results](intelligence-agentic.md#index-results-on-the-benchmark-mean-scale) and [fitted ratings](intelligence-agentic.md#blending-the-fitted-order) are converted by reading them against the benchmark means of many models. Some of those means contain estimates, so an estimate can slightly shift another model's converted result. An estimate that changes a variant's own score can also carry it across the score floor for dashboard inclusion.

Two other rules also complete a variant's results without being imputation. A source crosswalk combines observed results from comparable sources of one benchmark, and an index result reported for a model as a whole reaches its other efforts through [Indexes Across Reasoning Efforts](intelligence-agentic.md#indexes-across-reasoning-efforts).

## Benchmark Results Across Reasoning Efforts

A missing benchmark score is estimated from the same model's observed score at another reasoning effort, shifted by how far apart the two efforts are on the benchmarks both have. The effort that lacks the result is the target effort; the effort that supplies the observed result is the reference effort. The estimate assumes that the difference between the two on shared benchmarks also holds on the missing one. It does not assume that a higher effort performs better: the direction follows the observations.

The calculation runs separately for :score[Intelligence] and for [token-adjusted :score[Agentic]](intelligence-agentic.md#agentic-token-efficiency). It uses observed frontier benchmark results only, each benchmark as one score however many questions it contains. Aggregate indexes, baseline benchmarks, and other estimates take no part. A variant without a named reasoning effort neither receives nor supplies these estimates, and an [updated release](sources.md#updated-releases) receives none.

### Choosing the Reference Effort

A reference effort must have an observed result for the missing benchmark and at least three benchmarks observed at both efforts. Among several candidates, the reasoning effort closest to the target is chosen: in held-out checks, estimates from the nearest effort miss less, while a broader overlap of shared benchmarks barely changes the miss.

Ties go to the effort whose shared benchmarks have the largest [effective count](operations.md#effective-count) by base weight, then to a fixed label order. Without a qualifying effort, the result stays missing.

### Estimating the Score

For each shared benchmark $b'$, $z^{\text{target}}_{b'}$ and $z^{\text{ref}}_{b'}$ are the two efforts' benchmark scores. The difference $\Delta$ is the [weighted mean](operations.md#weighted-mean) of their score differences, with $\omega_{b'}$ the benchmark's [base weight](intelligence-agentic.md#weights-and-the-benchmark-mean) in the capability. Adding it to $z^{\text{ref}}_b$, the reference effort's score on the missing benchmark $b$, gives the estimate, [clamped](operations.md#linear-scaling-and-clamping) to 0–100:

$$
\begin{aligned}
\Delta&=\frac{\sum_{b'}\omega_{b'}\,(z^{\text{target}}_{b'}-z^{\text{ref}}_{b'})}{\sum_{b'}\omega_{b'}},\\
\hat z^{\text{target}}_b&=\operatorname{clamp}_{0}^{100}(z^{\text{ref}}_b+\Delta).
\end{aligned}
$$

![Each point is a benchmark observed at both efforts of one model. The solid line sits the weighted mean difference Δ above equal scores, and the missing result is read from it.](../assets/methodology/effort-imputation.svg)

The missing result is estimated even when the variant already has enough evidence for full [score retention](intelligence-agentic.md#score-retention).

## Benchmark Results from Other Benchmarks

This estimate finds the variant's standing on its other benchmarks among variants that have the missing benchmark, then reads the missing benchmark's value at the same standing. It assumes that relative standing on other benchmarks predicts standing on the missing one, and the assumption is tested before any estimate is used.

It covers the frontier benchmarks and aggregate indexes a variant lacks. Intelligence and Agentic are estimated separately, because each has its own set of other benchmarks and its own weights. A benchmark allocated to both therefore gets two estimates, which combine as a weighted mean by the benchmark's allocation; when only one capability yields an estimate, that one stands alone. The steps below describe one capability.

### Mean of the Other Benchmarks

The variant's other observed results are summarized by their [weighted mean](operations.md#weighted-mean) $\bar z^{\text{other}}$. Each benchmark's score $z_b$ is its [normalized result](intelligence-agentic.md#benchmark-scores), without the token adjustment, and its weight $\omega_b$ is its allocation to the capability. For a frontier benchmark or an index this is its [base weight](intelligence-agentic.md#weights-and-the-benchmark-mean); a baseline benchmark has an allocation as well and is weighted by it here:

$$
\bar z^{\text{other}}=\frac{\sum_b\omega_b\,z_b}{\sum_b\omega_b}.
$$

The mean draws on frontier benchmarks, baseline benchmarks, and aggregate indexes alike, each index counting as one entry, so baseline results help predict a missing frontier result even though they carry no weight in a capability score. The missing benchmark and every estimate are left out, and at least three other observed benchmarks are required.

### Standing Among Reference Variants

The reference variants are those with an observed result on the missing benchmark and a mean of other benchmarks calculated the same way. They must cover at least three base models. Each reference variant carries its [reference weight](overview.md#reference-weight), so a base model with five eligible efforts has no more say than a model with one.

The variant's standing $r$ is the [weightedQuantileRank](operations.md#weighted-ranks) of its mean among the reference variants' means, as a fraction:

$$
r=\operatorname{weightedQuantileRank}(\bar z^{\text{other}})/100.
$$

### Value at That Standing

The estimate $\hat x$ is the [weightedQuantile](operations.md#weighted-median-and-quantiles) at fraction $r$ of the same reference variants' observed results on the missing benchmark, with the same reference weights:

$$
\hat x=\operatorname{weightedQuantile}(r).
$$

On a benchmark scored on a [log scale](intelligence-agentic.md#log-scale), results are read as logarithms, and the estimates from the two capabilities are combined as logarithms too. The estimate is then converted back to the benchmark's own units.

![Faint points are the reference variants. The stepped line joins positions at the same share of their weight, so a variant with share r below its mean gets the result at share r.](../assets/methodology/quantile-imputation.svg)

### Validation

Each base model is withheld in turn, with all its efforts, and its observed results on the benchmark are predicted from the rest. The method is accepted for a benchmark only when at least four withheld base models yield predictions and the median of their absolute errors, with [each base model counting once](overview.md#reference-weight), is at most 25 points on the 0–100 scale. In this test the scale runs from the weakest to the strongest result of the remaining models, so a withheld result can fall below 0 or above 100.

An accepted estimate's [evidence factor](intelligence-agentic.md#evidence-factors) combines that error with the share of the variant's other benchmarks that are observed. For a benchmark, the factor counts toward evidence support and score retention, and it discounts the resource comparisons that use the estimate as quality. For an aggregate index, the factor counts toward evidence support only. [Score retention](intelligence-agentic.md#score-retention) counts an index by the number of benchmarks it stands for, and only an observed index has that number.

## Resources from Other Models

A higher reasoning effort usually uses more money, time, and tokens. In held-out checks, the size of that increase depends more on the benchmark than on the model. A missing amount is therefore estimated first from other models measured on the same benchmark at the same two efforts. In the same checks, that estimate predicts withheld amounts, and the :score[Speed] and :score[Value] scores built on them, more closely than a ratio from the model's own measurements.

The estimate multiplies an amount the same model has at another effort, the reference effort, by the ratio expected between the two. It starts from the typical ratio on this benchmark, then asks whether this lab, its nearby releases, and this model usually run above or below what is typical. Evidence closer to the model is more relevant but scarcer, so each step moves the ratio only as far as its evidence supports.

### Amounts and the Reference Effort

Four amounts are estimated, each from its own observations and ratios. Cost and runtime per task feed :score[Value] and :score[Speed], and total and output tokens feed the [token-efficiency adjustment](intelligence-agentic.md#agentic-token-efficiency) of :score[Agentic]. An aggregate index's cost and runtime are averages across its benchmarks, so neither method uses or estimates them. The one index amount that takes part is the Artificial Analysis Intelligence Index's tokens per task, estimated from other models' tokens on that same index.

Only measured amounts paired with observed quality take part. Runtime requires reported seconds, because a runtime [derived from output tokens](speed-value.md#resources-per-task) leaves out the waits, and its ratio between two efforts says only how their output tokens compare.

The reference effort is the closest effort of the same model that has the amount on the missing benchmark and for which the steps below give an estimate that is not [rejected](#evidence-factor).

### Chain of Steps

The chain starts from the median ratio $\tilde\rho_b$ of other models on benchmark $b$ and asks how far from it the target model should sit. If other models typically use twice as much at the higher effort and one model uses three times as much, that model's ratio is 1.5 times the typical one. That factor is its deviation, measured in logarithms so that twice as much and half as much are equally far from typical.

The steps adjust one number, the expected deviation of the target model, by moving it toward the measured deviations of other models. A model's measured deviation says how far it usually sits from typical. On each benchmark it has at both efforts, its log ratio is compared with the median log ratio of the other models, and the measured deviation is the median of those differences. The target model is left out of these medians, and a benchmark counts only when at least two other models have it at both efforts.

The steps draw on evidence ever closer to the target model and end with its own measurements:

> [!FLOW]
>
> 1. **Other models**
>
>    The median ratio $\tilde\rho_b$ for the missing benchmark comes from at least two other base models that have the amount at both efforts. Every effort of the target model is excluded. The expected deviation starts at zero.
>
> 2. **Same lab**
>
>    The expected deviation moves toward $\tilde\Delta^{\text{lab}}$, the median measured deviation of the lab's other models.
>
> 3. **Nearby releases**
>
>    The expected deviation moves toward $\tilde\Delta^{\text{near}}$, the weighted median measured deviation of the same models, with more weight on those released close to the target model.
>
> 4. **Target model**
>
>    The expected deviation moves toward $\tilde\Delta^{\text{own}}$, the median of the target model's own log ratio minus $\ln\tilde\rho_{b'}$ across its other benchmarks $b'$.

Each step covers a fraction $r=n/(n+n_{50})$ of the distance to the median it moves toward, where $n$ is the amount of evidence behind the step and $n_{50}$ the amount at which the step covers half the distance. The last expected deviation gives the ratio $\hat\rho_b$, which multiplies the reference effort's observed amount:

$$
\begin{aligned}
\Delta^{\text{lab}}&=r^{\text{lab}}\,\tilde\Delta^{\text{lab}},\\
\Delta^{\text{near}}&=\Delta^{\text{lab}}+r^{\text{near}}\,(\tilde\Delta^{\text{near}}-\Delta^{\text{lab}}),\\
\Delta^{\text{own}}&=\Delta^{\text{near}}+r^{\text{own}}\,(\tilde\Delta^{\text{own}}-\Delta^{\text{near}}),\\
\ln\hat\rho_b&=\ln\tilde\rho_b+\Delta^{\text{own}},\qquad \hat R^{\text{target}}_b=R^{\text{ref}}_b\,\hat\rho_b.
\end{aligned}
$$

![Each step draws on evidence closer to the model. It starts where the previous step ended and moves toward the median of its own evidence, further when that evidence is larger.](../assets/methodology/resource-evidence-chain.svg)

### Evidence Behind Each Step

With little evidence a step barely moves, and the estimate stays close to the typical ratio:

| Step | Evidence $n$ | Half-distance amount $n_{50}$ |
| --- | --- | --- |
| Same lab | Number of the lab's other base models that have a measured deviation | 16 |
| Nearby releases | Sum of the release-date weights of those models | 4 |
| Target model | Number of its other benchmarks with both efforts that at least two other base models also have at both | 4 |

![With little evidence a step covers a small fraction of the distance. Each guide marks the evidence at which a step covers half of it, and the same-lab step needs more than the other two.](../assets/methodology/resource-tier-shrinkage.svg)

A model's release-date weight is a Gaussian of the difference in release dates $\Delta t$, in days, with a width of 60 days:

$$
\exp\left[-\tfrac12\left(\frac{\Delta t}{60}\right)^2\right].
$$

Earlier and later releases both contribute, and there is no cutoff.

A step without evidence leaves the expected deviation where the previous step put it. A model without a release date therefore keeps the same-lab step's value, and a model without a known lab skips both the same-lab and nearby-release steps.

### Evidence Factor

The estimate counts for less the more the other models disagree. Their disagreement $s_b$ is the median absolute difference between their log ratios on the benchmark and the final estimated log ratio $\ln\hat\rho_b$. The evidence factor $f^{\text{res}}$ falls with it and reaches zero when the ratios typically differ from the estimate by a factor of two:

$$
f^{\text{res}}=\max\left(0,\ 1-\frac{s_b}{\ln 2}\right).
$$

An estimate with a factor below 0.2 is rejected. The next-closest effort is then tried as the reference, and when none gives an accepted estimate, the [model's own measurements](#resources-across-reasoning-efforts) are used. The number of models behind an estimate brings no further discount, because in held-out checks such a discount moves :score[Speed] and :score[Value] away from what the measured amounts would give.

## Resources Across Reasoning Efforts

Where other models give no estimate, or theirs is rejected, the model's own measurements are used. The missing amount is the same model's observed amount at another reasoning effort, multiplied by the typical ratio between the two efforts on the benchmarks where both are measured. The estimate assumes that ratio is stable across benchmarks, and a held-out test checks whether the model's own measurements support the assumption.

The same four amounts are estimated, each from its own ratios. Unlike above, a runtime derived from output tokens is accepted. The Artificial Analysis Intelligence Index's tokens per task count as one paired entry among the token ratios. Variants without a named reasoning effort take no part.

### Estimating the Effort Ratio

For a resource observed on benchmark $b'$ at both efforts, $\rho_{b'}=R^{\text{target}}_{b'}/R^{\text{ref}}_{b'}$ is the ratio of the target effort's amount to the reference effort's. At least three benchmarks with both amounts, each paired with observed quality, are required. The ratio applied is their [median](operations.md#weighted-median-and-quantiles), taken in logarithms, and it multiplies the reference effort's observed amount on the missing benchmark $b$:

$$
\hat R^{\text{target}}_b=R^{\text{ref}}_b\exp\bigl(\operatorname{median}_{b'\ne b}\ln\rho_{b'}\bigr).
$$

![Each point is a benchmark with a cost at both efforts. On log scales one ratio is one height above equal costs, so the solid line through the median ratio gives the missing cost.](../assets/methodology/resource-effort-ratio.svg)

The reference effort must have the amount on the missing benchmark and a ratio that passes the check below. Among several, the effort nearest the target is preferred, and the higher evidence factor breaks ties.

### Checking the Errors

A ratio is applied only after it predicts the model's own measurements well enough. Each benchmark with both amounts is withheld in turn and takes the place of $b$ in the formula above, so its target amount is predicted from the median log ratio of the others.

The check measures both the error in the amount and its effect on the score. For each withheld benchmark, $S^{\text{res}}_b$ and $\hat S^{\text{res}}_b$ are the [resource efficiency scores](speed-value.md#resource-efficiency-score) of the observed and predicted amounts. The two median absolute errors are:

$$
e^{\text{log}}=\operatorname{median}_b\left|\ln\frac{\hat R^{\text{target}}_b}{R^{\text{target}}_b}\right|,
\qquad
e^{\text{score}}=\operatorname{median}_b\left|\hat S^{\text{res}}_b-S^{\text{res}}_b\right|.
$$

The evidence factor $f^{\text{res}}$ is the smaller of two discounts, which reach zero at a log error of $\ln 2$, a factor of two, and at a score error of 25 points:

$$
f^{\text{res}}=\max\left(0,\ \min\left(1-\frac{e^{\text{log}}}{\ln2},\ 1-\frac{e^{\text{score}}}{25}\right)\right).
$$

The ratio is rejected when $f^{\text{res}}$ is below 0.2 or when fewer than three withheld scores can be compared. A lower floor admits estimates that pull :score[Speed] and :score[Value] away from what the measured amounts would give, and a higher one leaves too many gaps unfilled.

## Estimates on the Dashboard

Scoring uses every estimate above. The dashboard shows them more selectively. A single estimated result or amount is printed in italic and never replaces an observed value, including one that a [best-effort row](leaderboard-rules.md#best-effort-and-listed-efforts) takes from another effort. A [relative task resource](charts.md#relative-task-resources) that includes estimates is not marked.

### Shown on the Leaderboard

The table shows a benchmark result estimated across reasoning efforts only on benchmarks where these estimates predict observed results closely. Each observed score of a variant that has another effort is withheld in turn and predicted from the remaining scores. The benchmark's estimates are shown when predictions exist for at least eight base models and the median of their absolute errors, with [each base model counting once](overview.md#reference-weight), is at most 5 points on its 0–100 scale.

That limit is about how far neighboring efforts of one model typically differ, so a looser one would show estimates that miss by more than the difference between adjacent efforts. Few models report several efforts on most benchmarks, and a median over fewer than eight can rest on one or two of them.

The estimate is converted back from the [observed-range scaling](intelligence-agentic.md#benchmark-scores) to the benchmark's own units, and its cell prints it the way the column prints observed results. A benchmark that counts toward both capabilities has two estimates, and the table shows and checks the :score[Intelligence] one. A benchmark that only :score[Agentic] uses has only an Agentic estimate. The table shows it unless the benchmark has a [token-efficiency adjustment](intelligence-agentic.md#agentic-token-efficiency), because an adjusted score no longer converts back to the benchmark's units.

### Resource Estimates in Relative Task Resources

[Relative task resources](charts.md#relative-task-resources) describe resource use without scoring it. They fill a variant's missing amounts with the estimates scoring makes by either method: the cost and runtime behind :score[Speed] and :score[Value], and the total tokens behind :score[Agentic]. A model's efforts are often measured on different benchmarks, and the estimates let them be summarized over more of the same benchmarks.

A benchmark on which the variant has no result, observed or estimated, receives no resource estimate, because scoring only estimates an amount it can compare at a known quality. In the variant's weighted median, the estimate has the weight a measured amount would have, multiplied by its evidence factor $f^{\text{res}}$.

## Parameter Choices

These values are scoring-policy choices, not fitted claims about model behavior.

| Parameter | Value | Why it exists |
| --- | ---: | --- |
| Shared benchmarks for a result across efforts | 3 | Requires benchmarks observed at both efforts of the same base model; indexes and estimates do not count. |
| Base models checked for a shown result across efforts | 8 | Keeps the typical miss of a shown estimate from resting on one or two models. |
| Largest typical miss for a shown result across efforts | 5 points | Shows an estimate as a result only where held-out estimates typically miss by less than neighboring efforts differ; scoring still uses every estimate. |
| Other observed benchmarks required | 3 | Requires a broader basis than one or two results. |
| Reference base models for a result from other benchmarks | 3 | Requires the standing to be read against more than one or two models. |
| Withheld base models for a result from other benchmarks | 4 | Requires independent evidence beyond the minimum reference set. |
| Largest typical miss for a result from other benchmarks | 25 points | Refuses a predictor whose typical held-out error is too large to be useful; the evidence factor reaches zero at this boundary. |
| Resources from other models: base models | 2 | Requires the same change of effort on the same benchmark from more than one other model. |
| Resources from other models: release width | 60 days | Gives nearby releases more influence without a hard date cutoff. |
| Resources from other models: disagreement ceiling | $\ln 2$ | Gives no evidence once the other models' ratios typically differ from the estimate by a factor of two. |
| Resources from other models: half-distance amounts | 16 for the same lab; 4 for nearby releases and the target model | Limits a noisy same-lab step and discounts sparse steps without tuning per model. |
| Resources across efforts: paired benchmarks | 3 | Prevents one or two benchmarks from defining a ratio between efforts. |
| Resources across efforts: log-error scale | $\ln 2$ | The evidence factor reaches zero at a typical held-out miss of a factor of two. |
| Resources across efforts: score-error scale | 25 points | The evidence factor reaches zero at a typical resource efficiency score error of 25 points. |
| Minimum resource evidence factor | 0.2 | Leaves out estimates whose held-out checks or agreement among other models are weak; a higher floor leaves too many gaps unfilled. |
