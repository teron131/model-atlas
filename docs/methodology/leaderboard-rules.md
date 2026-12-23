# Leaderboard Rules

These rules decide what the dashboard shows from the calculated scores: which models are listed, which reasoning effort stands for a model, how rows are ranked, and which scores appear. They apply after scoring and change no score. [Charts](charts.md) explains what each chart draws from the listed models.

## Dashboard Inclusion

The dashboard lists only models with enough observed evidence to compare. A score built on a handful of benchmarks can land almost anywhere, and estimates cannot stand in for observations. A [variant](overview.md#key-terms) is listed when it meets all of these requirements:

- An [identified model](../matching.md), a name, and confirmed text output.
- Observed results that stand for at least seven benchmarks, [counted](#counting-observed-benchmarks) as described below.
- At least one observed frontier benchmark or aggregate index in each of Intelligence and Agentic. A benchmark or an index belongs to a capability when its [allocation](../benchmarks.md#reading-the-portfolio) there is above zero.
- At least two observed aggregate indexes, or one observed Artificial Analysis Intelligence Index or Epoch Capabilities Index.
- :score[Intelligence] and :score[Agentic] scores above 10 each, before any [community correction](community.md#from-judgment-to-correction).

The eligible indexes are the Artificial Analysis Intelligence Index, CAIS Capabilities Index, Epoch Capabilities Index, Surge Intelligence Index, and Vals Index. No particular publisher, release age, or earlier listing is required, and a model that public catalogs do not list yet is included when its results qualify. A missing specification, such as the context window, release date, or token prices, does not matter either and is shown as empty.

Inclusion counts observations matched to the exact variant, including observed zeros. It is separate from [score retention](intelligence-agentic.md#evidence-support-and-score-retention), which discounts thin evidence inside the score.

### Counting Observed Benchmarks

The count is the number of different benchmarks that a variant's observed results stand for. An observed frontier benchmark counts one, whatever its allocation. An observed aggregate index counts its [represented breadth](intelligence-agentic.md#represented-breadth-and-overlap), the number of benchmarks the index stands for. A baseline benchmark observed as a separate result adds nothing.

The threshold of seven is the smallest breadth among the indexes that publish how many benchmarks they contain, so one sufficiently broad index can satisfy the count by itself.

Known overlap counts once. Where an index's components are tracked by name, each counts once, even when it is also observed directly or belongs to a second observed index. A tracked component counts whether it is a frontier benchmark, a baseline benchmark, or not in the portfolio at all.

The part of an index's breadth that cannot be matched to named benchmarks is added in full. The Epoch Capabilities Index and the Vals Index always count in full, at 8.5 and 8. Each passes the threshold of seven alone, so deducting their overlap could not change which models are listed.

### Hidden Model Groups

The table, frontier roles, charts, and ranked API results exclude OpenAI Pro, Gemini Deep Think, and Claude Mythos models because of their specialized resourcing, operating policies, or assets. They also exclude OpenAI’s GPT Healthcare configurations because these are tailored to healthcare work. The general-purpose GPT models, ordinary Gemini Pro models, and other high-reasoning variants remain visible. Hidden models keep their scores, stay in the reference population, and remain available through the API’s single-model endpoint.

## Best Effort and Listed Efforts

The dashboard's effort choice sets which reasoning efforts its rows show. **Best effort**, the default, shows one row per base model: the variant with the highest :score[Intelligence] among those with an effort from low through max or no stated effort, with all of that variant's scores. **Listed efforts** show a row for each variant at the chosen efforts, or at every effort with All efforts. A model that reports no reasoning effort has one variant, listed as unspecified.

A setting outside the range from low through max, such as persistent, which can work on one task for up to a day, is scored and listed as its own effort. It stands for its base model only when the model has no variant in that range and none without a stated effort.

The best-effort variant can differ from the [source-default variant](sources.md#the-source-default-variant), the one that takes a model's results without a named effort in scoring.

The table, its bars, and the Pareto and Effort charts follow the choice. [Charts](charts.md) lists what each chart shows.

### Results From Other Efforts

A best-effort row's benchmark cells can show results from other efforts of the same model, so that a benchmark run at only one effort is still visible in the row. When the shown variant has no result for a benchmark, the cell shows the result observed at the highest reasoning effort that has one. A result without a stated effort ranks above every named one.

On a benchmark that [combines its sources](sources.md#combining-sources), the cell combines each source's result at the highest effort that source reports for the model, where such a combination exists. One cell can therefore mix efforts, and only here does a cell replace a result the shown variant has. In both cases, an effort outside the range from `low` through `max` counts as the highest only when there is no result within the range and none without a stated effort.

Neither case changes the row's scores. A filled-in result does bring the cost, time, and tokens recorded with it, sometimes the cost alone, into the row's [relative task resources](charts.md#relative-task-resources). The row's [estimates](imputation.md#shown-on-the-leaderboard) are those of its shown variant, and a result or amount observed at another effort takes precedence over them.

## Ranks

Every row has a rank by :score[Intelligence], and rows with equal scores share a rank. With Best effort, each base model is ranked once, at its shown variant. With efforts listed, every reasoning effort is ranked as its own row.

The API offers the same two rankings: its default lists rank base models, and its `efforts=all` option ranks every reasoning effort. Its page for a single model lists all of that model's efforts without ranks.

## Resource Score Availability

A listed token price or serving speed does not show what it takes to complete useful work. :score[Speed] and :score[Value] are therefore shown only for a variant with observed quality paired with observed resources per task on at least four benchmarks. Time qualifies :score[Speed] and cost qualifies :score[Value], independently.

Each benchmark counts one when the variant has observed quality paired with a positive cost, or with directly reported seconds. The Artificial Analysis Intelligence Index counts its [represented breadth](intelligence-agentic.md#represented-breadth-and-overlap) when its observed result is paired with its own cost or runtime per task, less the components already counted as benchmarks for that resource. Its cost does not establish runtime coverage, and its measurements never fill in for a benchmark's own.

Estimated quality, estimated resources, runtime derived from output tokens, token prices, throughput, and latency do not count.

A variant that qualifies on quality stays in the table with an unavailable resource score left blank, and its prices and provider speed remain visible. Charts show a variant wherever its plotted values exist and never replace a missing score with zero. A withheld score changes no other model's scores, because the variant's observations stay in the reference population.

## Preserved Rows

A refresh can lose a source for a while, and a leading model's score would then fall for a reason that has nothing to do with the model. Each refresh therefore compares every listed variant with its row in the previous refresh, and shows the previous row instead when all of these hold:

- The previous :score[Intelligence] was at least 90.
- The new :score[Intelligence] is at least 10 points lower.
- The previous row rests on more values than the new one. The values counted are the observed frontier benchmark and index results, once for each capability they are allocated to, the :score[Speed] score, and the three [provider speed](speed-value.md#provider-speed) measurements.

The preserved row is shown unchanged, with all four scores and its benchmark results. Those scores were calculated against the earlier population, so they are not strictly relative to the models currently observed.

Preservation has no time limit. The preserved row becomes the previous row for the next refresh, so it stays until the conditions no longer hold or the scoring method changes. A variant that no longer qualifies for the list is not preserved.

## Frontier Roles

The dashboard's opening view names a few models by role. Each role is filled from all listed models, whatever the dashboard's filters show, so the roles describe the whole field rather than a filtered view. Two of them use the Pareto frontier, which is unrelated to frontier benchmarks: a model is on it when no other model is at least as good in both :score[Intelligence] and :score[Value] and better in one of them.

| Role | Selection rule |
| --- | --- |
| Best Intelligence | Highest :score[Intelligence], taking each base model at its best-effort variant. |
| Best Agentic | Highest :score[Agentic] across every listed reasoning effort. |
| Another Lab | Highest :score[Intelligence] from a lab other than those holding the two roles above. |
| Best Open Weight | Highest :score[Intelligence] among open-weight models. |
| Pareto Balance | Largest :score[Intelligence] × :score[Value] product on the Pareto frontier, which favors strength in both. Ties prefer higher :score[Intelligence]. |
| Pareto Value | Highest :score[Value] on the Pareto frontier among models strictly above the median :score[Intelligence]. Ties prefer higher :score[Intelligence]. |

The Pareto roles take each base model at its best-effort variant and need that variant to have a :score[Value]. The median counts each such base model once, and a model exactly at the median does not qualify for Pareto Value.

![Illustrative frontier: Pareto Balance touches the highest curve of equal :score[Intelligence] × :score[Value], and Pareto Value has the highest :score[Value] among frontier models above the median :score[Intelligence].](../assets/methodology/pareto-highlights.svg)

A model that wins several roles appears once, under all of its role names joined together. A Pareto role that no model qualifies for is left out. Any other role without a model goes to the highest model among the top five by :score[Intelligence] that holds no role yet, labelled with its place, such as Intelligence #3. Labels omit the reasoning effort, but the scores shown are those of the selected variant.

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
