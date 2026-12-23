# Timeline

A model released years ago and one released today often share no benchmark, because benchmarks are replaced as models outgrow them. The Timeline's Intelligence Index compares the two anyway. Benchmarks of neighboring generations share models, so each can be converted to the scale of the next, and a chain of such conversions carries results of any age to one fixed scale.

That fixed scale, the reference scale, is set by the leaderboard's :score[Intelligence] scores as they stood at one refresh, saved once and never updated. These snapshot scores only fix the scale. Models with and without one are placed on it the same way, through their own benchmark results. For display, the saved positions of two anchor models set the units: GPT-4 (March 2023) reads 100 and Claude Opus 4.5 reads 150. Scores order models and size the gaps between them; they are neither benchmark success rates nor ratios of capability.

The index is Model Atlas's own. It combines the observed results behind the leaderboard, archived source records of older benchmarks, and published aggregate indexes, an approach taken from the [Epoch Capabilities Index (ECI)](https://epoch.ai/eci). It is separate from the leaderboard's :score[Intelligence], which is [relative](../methodology/overview.md#how-to-read-the-scores) to the models currently observed, and from the Artificial Analysis Intelligence Index, which is one of the indexes it reads. It changes no leaderboard score or [dashboard inclusion](../methodology/leaderboard-rules.md#dashboard-inclusion) decision. :score[Agentic] has no such index. Base model, variant, observed result, estimate, and aggregate index have the meanings given in the methodology's [Key Terms](../methodology/overview.md#key-terms).

## Reading the Chart

The chart plots Intelligence Index scores against release dates, one point per base model. Pointing at a model shows its score, its release date, and its [Timeline evidence support](#evidence-support), and says “index only” when aggregate indexes alone place it. A point's look shows neither its evidence support nor whether indexes alone place it.

The chart starts at GPT-4's March 2023 release. It leaves out scores below 70, models without a release date, and the [model groups hidden from the leaderboard](../methodology/leaderboard-rules.md#hidden-model-groups). Leaving a model off the chart changes neither its score nor any other model's.

### Frontier

The frontier is the run of record-high scores in release order. Only a model with at least 60% Timeline evidence support can set a record, so a thinly measured model does not define it. A supported model that equals the standing record at the shown one-decimal precision also sits on the frontier. For a model that set a record, the readout adds the gain over the record it beat and the days between the two releases.

### Evidence Support

The Timeline's evidence support answers how much evidence stands behind a position. It decides which models can set a record and takes no part in the position itself. It is not the leaderboard's [evidence support](../methodology/intelligence-agentic.md#evidence-support), which is a share of the leaderboard's benchmark portfolio. The Timeline also counts results on benchmarks outside that portfolio.

It is the largest of up to four shares. They are never added, because they can describe the same results:

| Share from | How it is measured |
| --- | --- |
| The leaderboard | The leaderboard evidence support saved with the model's snapshot score, when it has one. |
| The model's benchmarks | How many benchmarks place the model, by [effective count](../methodology/operations.md#effective-count), which falls when one outweighs the rest. The number is then converted to a share. |
| One index's breadth | How many benchmarks an index that places the model stands for, its [represented breadth](../methodology/intelligence-agentic.md#represented-breadth-and-overlap), converted the same way. |
| One index's components | How much of an index the model was also measured on directly, by base weight. The model needs a result on the index and on at least three of its known components. |

A number of benchmarks becomes a share along the [smoothstep curve](../methodology/operations.md#smoothstep). It is zero up to 0.85 benchmarks and reaches 100% at 8.5, the median represented breadth of the indexes whose components are fixed.

### Representative Variant

Each variant is placed separately, and one of them stands for its base model on the chart. The first rule that applies chooses it:

1. When the leaderboard lists the base model, the chart uses the reasoning effort that the table shows, as [Best effort](../methodology/leaderboard-rules.md#best-effort-and-listed-efforts) chooses it. If the Timeline cannot place that effort, Best effort chooses among the listed ones it can place. A sparsely measured effort the leaderboard leaves out therefore cannot stand for the model.
2. When no listed variant can be placed but some placed variant appears in the latest refresh, only those in the refresh are considered.
3. Otherwise every placed variant is considered.

Under the second and third rules, the variant with the highest Intelligence Index score is taken, among those with a reasoning effort from low through max or no stated effort, or among all of them when there are none.

### Labs

Labs, beneath the chart, shows how long after the frontier each leading lab's strongest model arrived. A lab qualifies when more than five of its models are charted. Qualifying labs are ordered by their strongest model released by the end of the shown period, and the top ten are the leading labs. Only models with enough Timeline evidence support to set a record can be a lab's strongest, although every charted model counts toward qualifying.

A bright line, the edge, joins the frontier's records at their release dates. Each leading lab's strongest model is matched with the record it caught up with: the highest one that its score equals or exceeds, among those released no later than the model.

The model stands at its own release date beneath that record. The path between them spans the time between the two releases, which is how much later than the frontier the lab got there.

![Each lab's strongest model is joined to the latest record its score reaches. The horizontal run of the path is the delay; a lab that set a record itself has none. Height below the edge has no scale.](../assets/timeline/timeline-labs.svg)

A lab whose strongest model set a record itself stands on the edge with no delay, and a lab still short of the first record is left out. Records older than the earliest one matched to a lab are not drawn. Each star has a row of its own, so its place on the date axis carries meaning and its height does not.

Labs reads the organizations chosen on the chart and appears only when at least two of them are leading labs.

### Evidence Panel

The Evidence & validation panel, closed until opened, shows what stands behind the positions.

Each benchmark or index is one thread across the release dates of the charted models it measured, and all of its versions share it. Pointing at a thread shows how well that benchmark can be predicted from other benchmarks and indexes. The readout counts the predictions that were considered and those that passed their [test](calculation.md#validate-the-connection) on models left out of the fit. It also shows the smallest accepted error beside the error of simply guessing the median, both as a share of the benchmark's range. When none was accepted, it says only “no validated prediction”.

A second plot marks each model at its release date and, on the vertical axis, its [typical miss](calculation.md#estimate-the-typical-miss): how far off its position is likely to be, judged by how much benchmarks disagree, in points on the reference scale. Models without one sit in a row of their own below.

A picked model gets a table of its results. Observed results are listed with the [route](calculation.md#the-route-shown) of benchmarks each passes through to reach the reference scale. Estimated results are listed too, though they never place a model or connect benchmarks.

## From Evidence to Index

A benchmark joins the reference scale through a conversion, a line from its reported units to reference-scale points, fitted on the models it shares with benchmarks already on the scale. A benchmark with no chain to the scale places no model.

A model's position on the reference scale is calculated again at every refresh in which the model appears, from its own observed results, so results that arrive or are corrected after its release still reach its score. A model absent from a refresh keeps its last position, and the two anchor models always keep the positions that define the units.

> [!FLOW]
>
> 1. **Match the records**
>
>    Assign each source record to its model release, reasoning effort, and benchmark version, keeping distinct ones apart.
>
> 2. **[Freeze the initial reference](calculation.md#freeze-the-initial-reference)**
>
>    Take the reference scale from the snapshot scores that had at least 60% of the leaderboard's [evidence support](../methodology/intelligence-agentic.md#evidence-support).
>
> 3. **[Connect benchmark generations](calculation.md#connect-benchmark-generations)**
>
>    Convert each benchmark's results to the reference scale through the models it shares with benchmarks already connected, and keep every saved conversion fixed at later refreshes.
>
> 4. **[Combine the evidence](calculation.md#combine-the-evidence)**
>
>    Place each variant at one [weighted mean](../methodology/operations.md#weighted-mean) of its converted benchmark and index results, with each index weighted by its remaining [represented breadth](../methodology/intelligence-agentic.md#represented-breadth-and-overlap), the number of benchmarks it stands for less its overlap with results already counted.
>
> 5. **[Apply the dated-successor assumption](calculation.md#apply-the-dated-successor-assumption)**
>
>    Keep a later dated release at least level with earlier releases of the same model at the same reasoning effort.
>
> 6. **[Set index units with fixed anchors](calculation.md#set-index-units-with-fixed-anchors)**
>
>    Read the two saved anchor positions as 100 and 150.

[Calculation](calculation.md) gives the equations, the checks each connection has to pass, the rules for which results count, and the [typical miss](calculation.md#estimate-the-typical-miss) of a position.

## Uncertainty and Limitations

Fixed anchors preserve the units, not the accuracy of every position. Errors can add up along a chain of conversions, and a conversion is less reliable beyond the range of results it was fitted on. A new benchmark may also test abilities the connecting models never showed, so passing validation on shared models does not establish how well the connection carries over to later ones.

The Timeline's evidence support is not a probability that a score is correct. A typical miss is a checked median, not a confidence interval: half of the results held out in its check fall within it. The check leaves out each benchmark in turn, which shows only how a model's benchmarks disagree with each other. An error they all share, such as a drift in the one conversion that carries a whole era, never appears, so the typical miss understates it. Small score differences can therefore be inconclusive even when every connection involved passed validation.

A connection's [validation error](calculation.md#validate-the-connection) and a model's typical miss are different quantities. The first is a percentage of the predicted benchmark's range among the training models and tests a single conversion; the second is in reference-scale points and tests a combined position. Neither measures distance from true capability, and agreement with a publisher's index does not establish it.

The [dated-successor assumption](calculation.md#apply-the-dated-successor-assumption) can hide a real decline between releases.

## Parameter Choices

These values are policy choices, not fitted claims about model behavior. [Calculation](calculation.md#parameter-choices) lists the ones behind a position.

| Parameter | Value | Why it exists |
| --- | ---: | --- |
| Count or breadth for Timeline evidence support | 0.85 to 8.5 benchmarks | Gives less than one benchmark's worth of evidence no support and treats the median breadth of an aggregate index as full support. |
| Observed components for an index's component share | 3 | Keeps one or two components from standing for an index. |
| Timeline evidence support to set a record | 60% | Keeps a thinly measured model from setting the frontier. |
| Lowest score on the chart | 70 | Starts the chart below the first anchor's 100 without drawing scores far under it. |
