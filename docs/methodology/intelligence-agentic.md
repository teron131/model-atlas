# :score[Intelligence] and :score[Agentic]

:score[Intelligence] and :score[Agentic] each turn the benchmark results of a [variant](overview.md#key-terms), a model at one reasoning effort, into one capability score from 0 to 100. Both follow the same path, each with refinements of its own. Prices and runtimes affect neither score.

> [!FLOW]
>
> 1. **[Score each benchmark](#benchmark-scores)**
>
>    Place every result on a common 0–100 scale between the weakest and the strongest observed result.
>
> 2. **[Average the benchmarks](#weights-and-the-benchmark-mean)**
>
>    Weight each benchmark by how much success on it depends on the capability.
>
> 3. **Refine the mean**
>
>    For :score[Agentic], adjust each benchmark score for [token efficiency](#agentic-token-efficiency) before averaging. For :score[Intelligence], blend in how models compare on [the benchmarks they share](#shared-benchmark-comparisons-for-intelligence).
>
> 4. **[Add aggregate indexes](#combining-benchmarks-and-aggregate-indexes)**
>
>    Combine the mean with published indexes, each weighted by the number of benchmarks it stands for.
>
> 5. **[Discount thin evidence](#evidence-support-and-score-retention)**
>
>    Keep between 85% and 100% of the score, more as more benchmark weight is backed by evidence.
>
> 6. **[Correct with community judgment](#trust-me-bro-and-slop-indexes)**
>
>    For :score[Intelligence] only, move the score by a limited amount where people's experience contradicts it.

The sections below follow these steps, except that the two refinements in step 3 come last because they take the most explanation. [Imputation](imputation.md) covers the results a variant lacks.

## Benchmark Scores

Benchmarks report results in different units and difficulty ranges. Each is rescaled to 0–100 across the results actually observed, so that results in different units can be combined: the weakest observed result becomes 0 and the strongest 100.

### Normalization

For variant $m$ with reported result $x_{m,b}$ on benchmark $b$, the benchmark score $z_{m,b}$ combines [linear scaling and clamping](operations.md#linear-scaling-and-clamping) to map the observed minimum $x_{\min,b}$ to 0 and the observed maximum $x_{\max,b}$ to 100:

$$
z_{m,b}=100\operatorname{clamp}_{0}^{1}\bigl(\operatorname{linearScale}_{x_{\min,b}}^{x_{\max,b}}(x_{m,b})\bigr).
$$

Only observed results set the two bounds, and when they are all equal, each receives 100. An estimate is placed between the bounds and clamped to 0–100.

A result is read in the units its source declares, whether a fraction, a percentage, points, or a rating, and need not be an accuracy. Two kinds of result are transformed before they are normalized: some Elo ratings, and amounts that compound.

### Elo Conversion

Some sources publish Elo ratings with a conversion of their own. Such a rating $x$ is first mapped from the endpoints 500 and 2500 onto 0–1:

$$
\operatorname{clamp}_{0}^{1}\bigl(\operatorname{linearScale}_{500}^{2500}(x)\bigr).
$$

The endpoints are Artificial Analysis's convention, not universal Elo limits. Every other Elo rating keeps its native units. The [source notes](../benchmarks.md#source-notes) say which benchmarks use the conversion.

### Log Scale

An amount that compounds, such as the value of a growing business, can leave one model several times ahead of the next. Linear scaling would then place every other model near 0, however clearly they differ from each other. Such a benchmark is scored on the natural logarithm of its result, so equal ratios give equal score differences. With $\ell_b$ as the benchmark's floor, the logarithm takes the place of the result and of both observed bounds in the normalization above:

$$
x_{m,b}\;\rightarrow\;\ln\bigl(\max(x_{m,b},\ell_b)\bigr).
$$

A result below the floor counts as the floor. Zero has no logarithm, and a result close to zero would stretch the scale until the other models bunch together at the top. The [source notes](../benchmarks.md#source-notes) give each floor and its reason.

## Weights and the Benchmark Mean

A benchmark's weight in a capability comes from its allocation, the split between Intelligence and Agentic according to what success on it requires: 100/0, 75/25, 50/50, 25/75, or 0/100. Its base weight $\omega_{b,d}$ is its allocation to capability $d$, as a fraction. Only frontier benchmarks, those that still separate current leading models, carry weight. The [benchmark portfolio](../benchmarks.md#reading-the-portfolio) lists them with their allocations.

The benchmark mean $\bar z_{m,d}$ is the [weighted mean](operations.md#weighted-mean) of a variant's benchmark scores in capability $d$:

$$
\bar z_{m,d}=\frac{\sum_{b}\omega_{b,d}\,z_{m,b}}{\sum_{b}\omega_{b,d}}.
$$

The sums run over the frontier benchmarks for which the variant has a result. A missing result drops out instead of counting as zero, and the remaining weights keep their proportions.

One kind of estimate can fill a gap in the mean: a [score carried over from another reasoning effort](imputation.md#benchmark-results-across-reasoning-efforts) of the same model, which starts from an observed result on the missing benchmark itself. An estimate drawn from the variant's other benchmarks cannot, because those results already count in the mean.

Each capability then refines its mean, and the refined mean is written $\bar z'_{m,d}$. For :score[Agentic], every benchmark score is replaced by its [token-adjusted score](#agentic-token-efficiency) before averaging. For :score[Intelligence], the mean is blended with [comparisons on shared benchmarks](#shared-benchmark-comparisons-for-intelligence).

Every variant uses the same base weights, with one exception. When a lab replaces a model under the same name, results published under that name may still describe the old model. Benchmarks and indexes whose results come from Artificial Analysis or Vals therefore count double for the [updated release](sources.md#updated-releases), because the listings of those two sources confirm the update.

## Combining Benchmarks and Aggregate Indexes

An aggregate index is one published score that combines several benchmarks, called its components. It adds evidence from benchmarks a variant may lack as separate results, so each index result joins the benchmark mean in one combined score. Two things are settled first: how much an index counts beside individual benchmarks, and what its result means on the scale of the benchmark mean.

### Represented Breadth and Overlap

An index's represented breadth is the number of benchmarks it stands for, and the index counts in proportion to it. Counting an index in full beside its own components would count those benchmarks twice, so each component that the variant already has as a frontier benchmark is taken off.

In an index with fixed components, each component's share is one benchmark. What the index keeps of it depends on where else the component counts:

| The component is | What the index keeps of its share |
| --- | --- |
| Also an observed frontier benchmark of the variant, with weight in the capability | Nothing, in any index that contains it |
| Not such a benchmark, but contained in several of the variant's indexes | An equal part, divided among those indexes, whether or not the variant has a result on it |
| Neither of these | All of it |

A baseline benchmark has no weight of its own in the score, so it falls under the last two rows even when the variant has a result on it. A component outside the portfolio always counts in full, because its overlap cannot be established.

![An observed component is removed from each index that contains it. A shared component that is not removed this way is split equally among its indexes.](../assets/methodology/index-overlap.svg)

What is left is the index's remaining breadth $n_{m,k,d}$ for variant $m$, index $k$, and capability $d$, never below zero. The deductions change only the index's weight; its published result is used as it is. The Vals Index is an exception: nothing is deducted for its components, so one that is also scored individually counts in both places.

Some indexes combine different components for different models. Such an index takes one fixed breadth, the median breadth of the indexes whose components are fixed, so a model tested on more components gains no weight. That breadth is divided equally among the components listed for the model, and it shrinks in proportion to the components already counted.

The [benchmark portfolio](../benchmarks.md#aggregate-indexes) records each index's breadth and components.

### Index Results on the Benchmark-Mean Scale

An index result cannot be averaged with a benchmark mean directly. Each index is normalized over its own observed population, which usually reaches back to much older models than the frontier benchmarks do, so a model's index result tends to sit above its benchmark mean. Averaging the two would favor the variants that have an index over those that do not.

An index result is therefore read by its standing, the share of models it is ahead of, and counts as the benchmark mean that has the same standing. Both standings are taken over the variants that have the index and a benchmark mean, using their [reference weights](overview.md#reference-weight): [weightedQuantileRank](operations.md#weighted-ranks) gives the standing of the index result, and [weightedQuantile](operations.md#weighted-median-and-quantiles) reads the benchmark mean at that standing.

An index that orders models the way the benchmarks do therefore returns each variant's own benchmark mean, however high the index's scale reads. It moves a score mainly where its order disagrees. An index that no variant has beside a benchmark mean cannot be converted and is left out.

For :score[Agentic], both sides of the conversion include [token efficiency](#agentic-token-efficiency): the benchmark means are token-adjusted, and an index that reports token counts orders variants by its own token-adjusted result.

### The Combined Score

The combined score is a weighted mean of the variant's refined benchmark mean and its converted index results. The benchmark side has a fixed weight in each capability:

$$
W^{\text{bench}}_d=1.5\sum_b\omega_{b,d}.
$$

The sum covers every frontier benchmark in the capability, including those the variant has not run, so the results a variant does have carry the full benchmark weight however few they are. If the weight shrank with each missing result instead, the indexes would decide most of a thinly benchmarked variant's score. Thin benchmark evidence is discounted afterwards, by [score retention](#score-retention). The multiplier 1.5 gives a result on a specific benchmark more say than one unit of an index's breadth.

Each index counts at its base weight $\omega_{k,d}$ times its remaining breadth. With $z_{m,k,d}$ as the converted index result, the combined score is:

$$
S_{m,d}=\frac{W^{\text{bench}}_d\,\bar z'_{m,d}+\sum_k\omega_{k,d}\,n_{m,k,d}\,z_{m,k,d}}{W^{\text{bench}}_d+\sum_k\omega_{k,d}\,n_{m,k,d}}.
$$

![Illustrative scores, with width as weight and height as score. The combined score is the level at which the parts above the line fill the gaps below it.](../assets/methodology/score-combination.svg)

A variant without an index keeps its refined benchmark mean. :score[Intelligence] requires at least one frontier benchmark. :score[Agentic] can also be formed from indexes alone: the benchmark side then drops out, and the score is the breadth-weighted mean of the converted index results.

### Indexes Across Reasoning Efforts

An index often reports only one effort of a model. The model's other efforts then share its effect: when the index places the reported effort above or below its benchmark mean, it moves the others by the same distance from theirs.

Each reporting effort has an offset, its converted index result minus its own benchmark mean. An effort without the index adds the mean of those offsets to its own benchmark mean, clamps the result to 0–100, and counts it at the mean of the reporting efforts' index weights. This carried value is not an observation, so it counts in the combined score but not in [evidence support or score retention](#evidence-support-and-score-retention).

Nothing forces a higher effort to score higher overall. Offsets, clamping, shared-benchmark comparisons, token efficiency, and score retention can all differ between a model's efforts.

An index result reported for a model as a whole counts on the model's [source-default variant](sources.md#the-source-default-variant), the one that stands for the model as a source ran it by default.

## Evidence Support and Score Retention

A score built on few results leaves most of a model's performance unknown. Two quantities deal with that, and they answer different questions.

**Evidence support** is shown beside a score. It is the share of the whole benchmark portfolio that evidence backs, so every benchmark a variant has not run lowers it.

**Score retention** acts inside the score. It keeps 85% of a score that little benchmark weight supports and rises to 100% as support grows. It reads the supported amount alone, so a variant can reach full retention while results are still missing, and a new benchmark in the portfolio does not increase its discount.

Both count frontier benchmarks and indexes. Baseline results add no support of their own, although they can help estimate a missing frontier result.

### Evidence Factors

The evidence factor $f_{m,b}$ of benchmark $b$, or $f_{m,k}$ of index $k$, is the fraction of its base weight that counts as evidence for variant $m$:

$$
f_{m,b}=
\begin{cases}
1 & \text{observed result or accepted source crosswalk}\\
c^{\text{other}}_{m,b}\operatorname{clamp}_{0}^{1}(1-e_b/25) & \text{validated estimate from other benchmarks}\\
0 & \text{otherwise}.
\end{cases}
$$

An [estimate from the variant's other benchmarks](imputation.md#benchmark-results-from-other-benchmarks) never enters the benchmark mean, but it is checked on models whose result is known. That check shows how predictable the missing result is, and a predictable one earns partial evidence. How much depends on two things.

The first is $e_b$, the benchmark's typical prediction error in that check, in points on the 0–100 scale. The factor falls as the error grows and reaches zero at 25 points.

The second is $c^{\text{other}}_{m,b}$, how much the estimate had to draw on: the share of the other benchmarks and indexes on which the variant is observed. The factor grows in proportion to it. Each benchmark or index counts at its [allocation](#weights-and-the-benchmark-mean) to the capability, baseline benchmarks included. When the estimate draws on both capabilities, their shares combine by the benchmark's allocation.

An estimate carried over from another reasoning effort plays the opposite role. It fills the mean but has a factor of zero, so filling a gap that way never makes a variant count as better covered.

### Evidence Support

Evidence support $c_{m,d}$ is the supported share of the portfolio's base weight in capability $d$:

$$
c_{m,d}=\frac{\sum_{b}\omega_{b,d}f_{m,b}+\sum_{k}\omega_{k,d}f_{m,k}}{\sum_{b}\omega_{b,d}+\sum_{k}\omega_{k,d}}.
$$

The sums run over every frontier benchmark and index selected for the capability. An index counts here at its base weight alone; its breadth matters only in the combined score and in retention. The two capabilities have separate evidence support, and equal percentages can stand for different amounts of evidence, because their base weights differ. The API calls these fields `confidence`; they measure how much of the portfolio is covered, not a confidence interval or the probability that a rank is correct.

### Score Retention

Score retention reads the supported weight $W^{\text{sup}}_{m,d}$. It counts benchmarks and indexes with the same weights as the combined score, each multiplied by its evidence factor:

$$
W^{\text{sup}}_{m,d}=1.5\sum_{b}\omega_{b,d}f_{m,b}+\sum_{k}\omega_{k,d}\,n_{m,k,d}\,f_{m,k}.
$$

One observed benchmark allocated entirely to the capability supplies 1.5 units. An index supplies units only when its result is observed, because an estimated one has no breadth to count. The retention multiplier stays at 0.85 up to 1.2 units and rises along the [smoothstep curve](operations.md#smoothstep) to 1 at 12 units, the amount eight such benchmarks supply:

$$
M^{\text{ret}}_{m,d}=0.85+0.15\operatorname{smoothstep}\bigl(\operatorname{linearScale}_{1.2}^{12}(W^{\text{sup}}_{m,d})\bigr).
$$

![Evidence support is the supported share of the whole portfolio, drawn here as observed benchmarks. Retention reads the supported amount alone, so it reaches 100% while benchmarks are still not run.](../assets/methodology/confidence.svg)

The multiplier applies once, to the combined score, and lowers scores below 50 as well:

$$
S'_{m,d}=M^{\text{ret}}_{m,d}\,S_{m,d}.
$$

## Trust Me Bro and Slop Indexes

The benchmarks can miss differences that people notice in use. Two community indexes correct :score[Intelligence] for that: Trust Me Bro records judgments of overall practical capability, and Slop records judgments of the websites, interfaces, and visual work that models create. Each index places the leading models in an order, and each order implies the score that would agree with it. After score retention, a model's :score[Intelligence] moves up to halfway toward the average of those two scores, by at most five points. [Community Indexes](community.md) explains how the judgments are collected and turned into a correction.

## Shared-Benchmark Comparisons for :score[Intelligence]

Two models can earn similar benchmark means from different sets of benchmarks. The shared-benchmark comparison looks at each pair of models on the frontier benchmarks both actually report, then fits those comparisons together into one rating per variant. The order of those ratings supplies 20% of the blended benchmark score, and the benchmark mean supplies 80%.

### Comparing Shared Observations

Each pair of variants of different base models is compared by the gap between their benchmark scores $z_{m,b}$, so a wide gap counts for more than a narrow one. Accepted [source crosswalks](sources.md#source-crosswalks) count as benchmark results; aggregate indexes and estimates do not enter. A missing result creates no comparison and does not count as a loss.

The comparisons are weighted so that each base model receives a benchmark's weight exactly once, however many efforts it reports or opponents it meets. The comparison between variants $m$ and $j$ on benchmark $b$ has weight:

$$
\lambda_{m,j,b}=\frac{\omega_{b,I}\,w^{\text{ref}}_{m,b}\,w^{\text{ref}}_{j,b}}{n_b-1}.
$$

Here $\omega_{b,I}$ is the benchmark's Intelligence base weight, $w^{\text{ref}}_{m,b}$ the variant's [reference weight](overview.md#reference-weight), and $n_b$ the number of base models that report the benchmark. Reference weights keep extra reasoning efforts from adding influence. Dividing by the $n_b-1$ other base models keeps a widely reported benchmark from counting more because it offers more opponents. A benchmark reported by fewer than two base models supplies no comparison and still counts in the benchmark mean.

### Fitting the Comparison Graph

Each variant is a node, and each shared benchmark supplies a weighted edge between two variants. One rating $\theta_m$ per variant is fitted so that the gaps between ratings disagree as little as possible with the observed gaps between benchmark scores:

$$
\underset{\theta}{\operatorname{minimize}}\sum_{b}\sum_{m<j}\lambda_{m,j,b}\left[(\theta_m-\theta_j)-(z_{m,b}-z_{j,b})\right]^2.
$$

The comparisons need not agree: A may beat B, B may beat C, and C may beat A on different shared benchmarks. Least squares finds a compromise, with larger weights making disagreement more costly. It does not guarantee that every direct winner ranks higher overall.

![Each pair of models compares only the benchmark they share; the graph fit reconciles their conflicting gaps in one ordering.](../assets/methodology/graph-laplacian.svg)

The illustration shows three models from a larger normalization population; the models that define each benchmark's 0 and 100 are omitted. The observed gaps conflict: the A–B and B–C gaps add up to less than the A–C gap. With equal weights, least squares spreads that disagreement across all three comparisons, so no fitted gap matches its observation exactly.

Only gaps are fitted, so ratings can be compared only between variants linked to one another, directly or through other variants, by shared benchmarks. The fit covers the largest such group, and a variant outside it keeps its benchmark mean unblended.

### Blending the Fitted Order

The fit settles the gaps between ratings but not their level, so a rating cannot be averaged with a benchmark mean directly. It is read by its standing, as an [index result](#index-results-on-the-benchmark-mean-scale) is. The standing $r_m$ is the rating's [weightedQuantileRank](operations.md#weighted-ranks) among the fitted ratings, weighted by [reference weight](overview.md#reference-weight) and divided by 100, and $Q(r_m)$ is the benchmark mean held at that standing among the same variants, read with [weightedQuantile](operations.md#weighted-median-and-quantiles). The blended benchmark score is:

$$
\bar z'_{m,I}=0.8\,\bar z_{m,I}+0.2\,Q(r_m).
$$

The fitted part therefore takes its order from the comparisons and its spacing from the distribution of benchmark means.

![Illustrative fitted variants with equal weight. Each fitted rating becomes a percentile, and each percentile reads the benchmark mean held at that standing. A variant whose fitted order matches its own mean stays put; B and C, whose order differs, each move part of the way toward the mean they read.](../assets/methodology/fitted-ordering-mapping.svg)

### What the Laplacian Does

This section shows how the ratings are solved. The score uses only their order, and nothing later depends on this section. The fit is solved with a graph Laplacian, a table of coefficients for calculating weighted rating differences. Writing out Model A's comparisons with B and C shows why its diagonal is positive and its other entries are negative.

![Each link adds its weight to two diagonal cells and subtracts it from two mirrored cells; the stamps sum to the Laplacian.](../assets/methodology/laplacian-link.svg)

In the illustration, A's comparison with B has weight 2.5 and its comparison with C has weight 1. With A, B, and C standing for the ratings, the two weighted differences add up to:

$$
\begin{aligned}
2.5(A-B)+1(A-C)
&=2.5A-2.5B+A-C\\
&=3.5A-2.5B-1C.
\end{aligned}
$$

The matrix stores those coefficients in columns A, B, and C: **[3.5, −2.5, −1]**. The positive 3.5 combines the two own-rating terms, and the negative coefficients subtract the neighbors' ratings. They do not say who won. The rows of B and C follow the same recipe: each diagonal entry sums the weights touching that model, and each off-diagonal entry is the negative total weight between two models, zero where they share no benchmark.

The least-squares fit is at its minimum when moving any one rating can no longer reduce the disagreement. For Model A, that holds when its weighted fitted differences equal its weighted observed differences:

$$
2.5(A-B)+1(A-C)=2.5\,\Delta z_{AB}+1\,\Delta z_{AC},
$$

where $\Delta z_{AB}$ is A's score minus B's on the benchmark they share. The left side is A's row of coefficients applied to the ratings, and the right side is a single number, $h_A$. Every model has one such balance equation. The Laplacian $\mathbf{L}$ holds all the left sides and the vector $\mathbf{h}$ all the right sides, so the fitted ratings $\boldsymbol{\theta}$ solve:

$$
(\mathbf{L}+10^{-8}\mathbf{I})\boldsymbol{\theta}=\mathbf{h}.
$$

Adding the same amount to every rating changes no difference, so the balance equations alone leave the common level open. The small term $10^{-8}\mathbf{I}$ settles it; it is a numerical setting, too small to reorder ratings unless they are practically tied.

## :score[Agentic] Token Efficiency

:score[Agentic] rewards reaching comparable benchmark quality with fewer tokens and penalizes needing more. Token counts are an imperfect measure of efficiency, because a short run may have succeeded quickly or stopped early. The adjustment is therefore a multiplier on each benchmark score, limited to 0.85–1.15. It affects benchmark contributions to :score[Agentic] only, not :score[Intelligence] or the reported benchmark results.

### Actual and Expected Token Use

For variant $m$ on benchmark $b$, the actual tokens $R_{m,b}$ are compared with the expected tokens $\mu_{m,b}$, the amount that other base models of similar quality on the benchmark use. The method is the one that compares cost and time for :score[Speed] and :score[Value]. Other models count by how close their quality is to the variant's, and their token counts give the [expected amount](speed-value.md#expected-resource-use). [Peer support](speed-value.md#peer-support) $p_{m,b}$, between 0 and 1, says how many models of similar quality stand behind that comparison.

The log residual $\Delta_{m,b}$ expresses the ratio of actual to expected tokens:

$$
\Delta_{m,b}=\ln\left(\frac{R_{m,b}}{\mu_{m,b}}\right).
$$

It is negative for fewer tokens than expected and positive for more, and the log treats half and twice the expected use symmetrically.

### Comparable Token Measurements

A token count must come from the same benchmark and reasoning effort as the quality it accompanies. Only benchmarks whose portfolio entry declares usable resource measurements take part; every other benchmark keeps a multiplier of 1.

Total tokens are tried first: a model's input plus output count, or its reported total where the two are not both published. If fewer than three base models supply them, output-only counts are tried on their own. The two measures are never mixed. An aggregate index's token counts belong only to that index.

Only a score with observed quality is adjusted. Its token count may be an estimate, in which case the adjustment is discounted. Expected use rests on observed quality and observed token counts alone, whether or not the dashboard lists the model, so an estimate never shapes what is expected of others.

Where a benchmark has several sources whose token counts [do not agree](sources.md#resources-across-sources), the adjustment is calculated for each source separately, against that source's own quality and token counts, and each source supplies an equal share of it.

### Token Multiplier

Whether a residual is small or large depends on how much token use varies on the benchmark. The spread $s_b$ measures that variation as the [scaled median absolute deviation](operations.md#median-absolute-deviation) of the log token counts of every variant with observed quality, weighted by their [reference weights](overview.md#reference-weight):

$$
s_b=\operatorname{scaledMAD}_j\bigl(\ln R_{j,b};w^{\text{ref}}_{j,b}\bigr).
$$

The token multiplier $M^{\text{tok}}_{m,b}$ is above 1 for fewer tokens than expected and below 1 for more. It moves in proportion to the residual, reaches its limit at two spread units, and is scaled by peer support, so a comparison against few or distant models cannot move the score much:

$$
M^{\text{tok}}_{m,b}=1-0.15\,p_{m,b}\operatorname{clamp}_{-1}^{1}\left(\frac{\Delta_{m,b}}{2s_b}\right).
$$

The multiplier stays at 1 when any of these holds:

- The variant's tokens are neither observed nor estimated.
- Fewer than three base models report total tokens, and fewer than three report output tokens.
- Every model has the same quality on the benchmark, or the spread $s_b$ is zero.
- Peer support is zero.

[Estimated tokens](imputation.md#resources-from-other-models) shrink the bonus or penalty in proportion to the estimate's evidence factor $f^{\text{res}}$:

$$
M^{\text{tok}}_{m,b}\leftarrow1+f^{\text{res}}\left(M^{\text{tok}}_{m,b}-1\right).
$$

The arrow replaces the multiplier with the discounted one. Observed tokens skip this step.

![Peer support scales the adjustment; observed tokens need no additional evidence discount.](../assets/methodology/agentic-token-modifier.svg)

### Rescaling Adjusted Scores

Multiplying can push a strong result above 100. Clamping would erase the difference between results pushed past it, so the benchmark's scores are rescaled instead whenever an adjusted score with observed tokens falls outside 0–100. The bounds $L_b$ and $U_b$ come from those observed adjusted scores $z'_{j,b}$:

$$
\begin{aligned}
z'_{m,b}&=z_{m,b}M^{\text{tok}}_{m,b},\\
L_b&=\min(0,\min_jz'_{j,b}),\qquad U_b=\max(100,\max_jz'_{j,b}),\\
z^{\text{tok}}_{m,b}&=100\operatorname{linearScale}_{L_b}^{U_b}(z'_{m,b}).
\end{aligned}
$$

The token-adjusted score $z^{\text{tok}}_{m,b}$ enters the :score[Agentic] benchmark mean and the [estimates across reasoning efforts](imputation.md#benchmark-results-across-reasoning-efforts). Rescaling can also move scores whose multiplier is 1, so the ±15% limit applies to the multiplier, not to the final change in a score. A score adjusted with estimated tokens does not set the bounds and is clamped to 0–100 after rescaling.

![Two scores pushed past 100 by different amounts would tie if clamped. Rescaling maps L to 0 and U to 100, which keeps them apart and also moves the scores with a neutral multiplier.](../assets/methodology/token-rescale.svg)

Evidence support is unaffected, and dashboard inclusion changes only if the adjustment carries :score[Agentic] across the [score floor](leaderboard-rules.md#dashboard-inclusion). :score[Value] can change indirectly, because it uses :score[Agentic] as part of its quality reference.

## Parameter Choices

These values are scoring-policy choices, not fitted claims about model behavior.

| Parameter | Value | Why it exists |
| --- | ---: | --- |
| Benchmarks that carry weight | Frontier benchmarks only | Focuses both scores on benchmarks selected for separating leading models. |
| Elo conversion endpoints | 500 and 2500 | Follows the convention of the source that publishes those ratings. |
| Benchmark multiplier | 1.5 | Gives a specific benchmark result modestly more influence than one unit of an index's breadth. |
| Index breadth | Represented benchmark count after known overlap | Gives broad indexes influence in proportion to their published evidence while counting known overlap once. |
| Breadth of an index with varying components | 8.5, the median breadth of the indexes with fixed components | Gives a typical breadth instead of a count that differs by model. |
| Score retention | 85% through 1.2 units of supported weight; smooth rise to 100% at 12 | Discounts thin evidence while letting eight benchmarks' worth of observed weight earn full retention. |
| Shared-benchmark blend | 20% fitted order, 80% benchmark mean | Gives comparisons on shared benchmarks explicit influence, while sparsely shared benchmarks still count through the mean. |
| :score[Agentic] token multiplier | ±15%, reached at two spread units | Limits how much token efficiency can alter a benchmark score before rescaling. |
