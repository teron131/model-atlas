# Community Indexes

Benchmarks can miss differences that people notice when they use a model: taste, composition, and coherent behavior over a long piece of work. The two community indexes record what people report and correct :score[Intelligence] where that contradicts the benchmark order.

| Index | What it judges |
| --- | --- |
| Trust Me Bro (TMB) | Overall practical capability across substantive work, design included. |
| Slop | The quality of the websites, interfaces, and 2D or 3D visual work a model creates. |

Each index is an order of models, not a score. The two share one correction, split equally between them and limited to five points. :score[Agentic], :score[Speed], and :score[Value] do not change.

An AI agent researches both indexes in one run. It settles which models are candidates, reads what people report about them, and writes one judgment for each index.

## Candidates

Both indexes start from the 15 models with the highest :score[Intelligence] before any community correction. Models hidden from the dashboard and models without a release date are left out.

The agent then leaves out superseded models, those whose provider has released a newer one in the same series and capability tier. A tier is a model's place in its line, such as the large model or the small one. Releases are checked in the full catalog, so a successor outside the top 15 still excludes the older model, and no lower-ranked model takes the empty place. Distinct tiers, parameter sizes, and product variants stay separate.

Age alone excludes nothing. Most models older than about 90 days have been replaced, so the agent checks whether people still compare such a model with current ones. If it is the latest in its tier, it stays for as long as they do.

## Judgments

The agent reads Reddit, YouTube, and X sources from the preceding 60 days and forms a separate judgment for each index. TMB follows direct comparisons, in which people run both models on the same work and report which did better. Impressions from sustained use decide a relationship only where no comparison exists or the comparisons leave it level. Slop follows the visual results the models produced.

Neither order depends on how many people voice a preference. A recent release has few users, so counting would favor the models people have used longer. Benchmark rankings and preferences driven by cost or speed do not count either.

Each run starts from the most recent published judgments. It removes models that are no longer candidates, places new ones, and changes an existing relationship only when sources published since then contradict it, so the order moves with opinion rather than with what one run happened to read.

## Judgments as a Graph

People rarely compare every pair of models, so a judgment is a graph that states only the relationships the sources support. It is written as chains of inequalities:

| Link | Meaning |
| --- | --- |
| A = B | Comparable. |
| A ≥ B | A close preference for A; comparable standing is plausible. |
| A > B | A clear preference for A. |
| A ≫ B | A large perceived gap. |

An uncertain relationship is left out; it never becomes equality or last place. The chains A > B > C and B > D, for example, place D below A and B and leave C and D open. Each graph must be free of contradictions, but the two indexes can prefer different models.

The leaderboard's TMB and Slop columns show the place each graph gives a model: an exact place, or a range such as #3–4 where the graph leaves the order open. Models joined by = show the same place.

## From Judgment to Correction

Each graph is turned into a target score for every candidate: the scores that satisfy all of the graph's relationships while staying as close as possible to the benchmark-based ones. The method is isotonic regression, a least-squares fit under order constraints that counts each model once.

Models whose scores already agree with the graph keep them. When the graph places A above B but B has the higher score, both take the mean of their two scores, the smallest change that removes the contradiction.

A contradiction among more models is settled the same way. The models that have to move are grouped, and each group meets at the mean of its scores. The groups are chosen to change the scores least, so a model keeps its score whenever moving the others is enough to put it in order.

The links >, ≥, and ≫ all require only that the lower model's target does not exceed the upper one's. The strength of a preference stays visible in the graph but is never turned into a distance in points. An equality link (=) requires equal targets, and a pair the graph leaves open adds no constraint.

Both fits start from the same scores. For base model $g$, $S_g$ is the :score[Intelligence] of its [best-effort](leaderboard-rules.md#best-effort-and-listed-efforts) variant after [score retention](intelligence-agentic.md#score-retention). The two graphs give the model targets $S^{\text{TMB}}_g$ and $S^{\text{Slop}}_g$. If one graph leaves it out, that graph's target is $S_g$ itself. The two differences are averaged:

$$
\Delta_g=\tfrac12\bigl(S^{\text{TMB}}_g-S_g\bigr)+\tfrac12\bigl(S^{\text{Slop}}_g-S_g\bigr).
$$

The correction applies only part of that difference. Every base model moves by the same fraction $r$ of its own difference: one half, or less when the largest move would otherwise exceed five points. One large contradiction therefore shrinks every model's move, which keeps the moves in proportion:

$$
S^{\text{final}}_g=S_g+r\Delta_g,\qquad
r=\min\!\left(0.5,\ \frac{5}{\max_g|\Delta_g|}\right).
$$

![Illustrative case where both graphs agree: the targets coincide, purple points show where the single pull leaves each model, and unresolved comparisons retain place ranges.](../assets/methodology/community-joint-target.svg)

The correction only moves points between models: each fit preserves the sum of the scores $S_g$ and keeps them within their original range, so community judgment cannot raise or lower the field as a whole. A base model's other efforts take the same shift, which can carry their scores outside that range.

The correction is applied when the site reads the benchmark snapshot, always to the benchmark-based scores. A new judgment therefore takes effect without a benchmark refresh, and repeated refreshes do not compound it.

## Parameter Choices

These values are scoring-policy choices, not fitted claims about model behavior.

| Parameter | Value | Why it exists |
| --- | ---: | --- |
| Candidates | Top 15 by :score[Intelligence], latest version per series and tier | Focuses both judgments on current leading models, including one that outlasts its peers. |
| Release age that prompts a review | About 90 days | Flags a model that has probably been replaced without removing it automatically. |
| Source window | 60 days | Keeps the evidence current. |
| Blend | 50% TMB, 50% Slop | Gives the two judgments equal influence. Because TMB also weighs design, visual quality can influence both. |
| Pull | 50% toward the averaged targets | Lets benchmarks and community judgment count equally within the limit. |
| Largest move | 5 points per model | Keeps the benchmarks as the main evidence. |
