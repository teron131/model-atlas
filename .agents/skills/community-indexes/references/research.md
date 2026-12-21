# Community index research

Complete one shared research run and return two judgments expressed as separate graphs of compatible inequalities, plus the structured ranking defined in [the contract](contract.md).
TMB judges overall practical capability, including design; Slop judges the quality of delivered websites, interfaces, and code-generated 2D or 3D visual work.
Search units find and read the sources as the skill assigns; a unit follows the source rules here, reports what people said, and stops at its notes.
The main researcher owns the draft, both final judgments, and the final check; do not delegate a second opinion, combine separately generated rankings, or leave the judgment to another editor.
Start from the candidate response returned by `GET /api/community/candidates`, fetching it unless the run supplies one.
Update the published baseline described below; do not read Atlas scores, unpublished drafts or reports, or an expected answer.
Collect and interpret the evidence first, then judge from that record; do not choose an order and make the evidence fit it.

## Resolve latest versions

Before comparative research, retain only the latest released version within each candidate's provider, model series, and capability tier.
Use the response's full `catalog` to check for successors even outside `models`; an outside model can supersede a candidate but cannot become a candidate, and omitted versions are not backfilled.
Resolve succession from model identity and release evidence, keeping distinct capability tiers, parameter sizes, and product variants separate.
Renamed models require evidence that one replaces the other; different codenames and later release dates alone do not establish succession.
Only a successor released by `as_of` can supersede a candidate; verify ambiguous identities or record an unresolved omission.
Release age is guidance, not a limit: most models older than about 90 days have been replaced, so check those for a successor with extra care.
Keep an older model that is still the latest in its tier while people still weigh it against current models, and exclude it as outdated only when they no longer do.
Record every excluded candidate, its successor if it has one, and the reason in the report and ranking log; an excluded model is omitted from both indexes.
The evidence requirements below apply to every retained candidate.

## Update the baseline

The baseline is the published ranking from `GET /api/community/rankings/current`: its two graphs and the reasons its log gives for each relationship.
It is the standing judgment, so this run extends and corrects it rather than rebuilding the field; with no baseline, every retained candidate is new.

- Remove every model that is not a retained candidate, whether superseded, outdated, or out of the pool; a successor starts unplaced and never inherits its predecessor's relationships.
- Reopen comparisons that the baseline implied only through a removed model, such as A versus C after B leaves `A > B > C`.
- A retained candidate with no relationship left in an index's baseline graph, whether it was never placed or every edge ran through a removed model, is new to that index and receives full research.
- A retained baseline relationship stands unless sources published after the baseline's `ranked_at` contradict it; revise it only with that newer evidence.
- A comparison the baseline left open between retained models is a question this run can settle, not a settled gap.
- The baseline is a judgment, not evidence: a new or revised relationship rests on sources within the window.

## TMB: overall practical capability

The ranking expresses which model is the stronger main partner across substantive work: understanding the request, making sound judgments, and carrying it through to a useful outcome.
Direct comparisons decide it: people running both models on the same work and reporting which did better, and the outcomes they observed or measured.
The impressions and recurring reasons people give for trusting or being disappointed by a model explain those results, and decide a relationship only where no direct comparison exists or the comparisons leave it level.
A main-model preference counts when it reflects capability, not usage frequency, price, speed, usage limits, habit, or presentation.
One thorough comparison is more informative than many brief reactions, and this is not a popularity poll: how many people voice a preference, likes, comment counts, and repeated endorsements are not votes or weights.
Counting misleads most for a recent release, whose few users weigh days of experience with it against months with the models they compare it to.
Read across communities and independent people so that no single creator, launch narrative, or repeated story becomes the whole picture.
Form one view of the whole field; it can be useful without resolving every pair or giving every candidate an exact position.

## Edge cases explain TMB; they do not decide it

Each of the following can explain or qualify a placement, but none can set or reverse a relationship on its own:

- one spectacular success, embarrassing failure, niche breakthrough, or exceptional task;
- usefulness as an orchestrator, advisor, reviewer, or specialist, since a model can excel in a supporting role while being a poor main model;
- repairing, reviewing, or rescuing another model's work, which starts from an existing artifact with exposed mistakes and clarified requirements, an asymmetry that repeated rescues keep;
- doing work previously reserved for another model;
- recommendations or switches driven by price, speed, usage limits, or presentation;
- superficial website, 3D-scene, and game demonstrations, launch reactions, and hearsay as evidence of overall practical superiority;
- a "best available" claim made before a newer candidate existed;
- speculative nerfing, routing, or quantization explanations, and bot- or model-written thread summaries.

Before keeping any consequential or surprising placement, set aside its most dramatic story and its price or speed arguments and check that the broader comparisons still support the direction.
If the direction depends on that material, it rests on an edge case: resolve the coverage gap where possible, or revise the relationship.
Apply this symmetrically: do not treat one model's sustained task experience as overall intelligence while dismissing comparable experience with another model as a niche exception.
Do not build best-case and worst-case profiles to cancel broader preferences, soften a clear preference because exceptions exist, or manufacture a tie to appear cautious.

## Slop: quality of visual output

Judge people's overall preference for the finished visual experience, including taste, composition, typography, spatial coherence, motion, interaction, and completeness where relevant.
These qualities explain a judgment; they are not separate numerical sub-scores or a checklist every source must satisfy.
Judge whether the result coherently realizes its intended design, including how it behaves: an attractive still does not establish good animation, and a strong hero section can coexist with a weaker complete page.

Substantive demonstrations can support Slop even when they do not establish a main-model preference for TMB.
A longer build-and-repair session may inform both indexes, but Slop follows the resulting quality rather than rewarding session length or tool use.
Retain descriptions of which output looked or behaved better while excluding winners chosen for cost or speed.
Do not transfer general coding praise or disappointment into a visual position.
Account for the actual model version, subagents, prompts, skills, reference assets, effort, iterations, and human edits; repairing an existing artifact remains an asymmetric comparison.
Judge recurring visual preferences and their strength across sources rather than averaging tasks or letting one striking example determine the order.
Same-prompt comparisons of finished outputs carry the most weight; how many people praise a model's visuals is not evidence of its direction.
When websites and motion or 3D work support different preferences, explain that disagreement, then still judge which finished visual work people prefer overall.

Transcripts and substantive Reddit posts and comments are the primary evidence.
Retain concrete passages about the outputs and their model attribution; images can corroborate a claim when available, and missing images do not count against a model.
Do not claim to have visually inspected an output from its transcript alone.

## Sources and window

Use YouTube, Reddit, and X only: video passages and creators' experiences on YouTube, posts, comments, and replies on Reddit, and posts on X; YouTube comment sections are not read.
Web search may discover these sources, but other pages are not evidence, because many merely restate benchmark results such as Artificial Analysis; benchmark or leaderboard rankings are not evidence either, and a leaderboard conclusion repeated in a video or post remains a leaderboard conclusion.
Posts that restate benchmarks, announce launches, or list prompts and resources are excluded for the same reason.
Retain only sources published in the 60 days ending at the supplied `as_of` date; verify and record original publication dates, and exclude older parent threads and videos together with their newer replies.

Give deliberate attention to these verified channels, inspecting their uploads through the source window and their later follow-ups as well as launch reviews:

- Theo – t3.gg: `@theo`, channel `UCbRP3c757lWg9M-U7TyEkXA`.
- Arena: `@ArenaAIOfficial`, channel `UCKHVXTuahhhZFhhu_SfTyWA`; its discussions are eligible, its leaderboard scores are not, and the unrelated `@AI-ARENA-YT` is not this source.
- AI Search: `@theAIsearch`, channel `UCIgnGlGkVRhd4qNFcEwLL4A`; each of its reviews covers one new model and repeats many of the same tests, so the comparison comes from reading several of them.

For a channel that reviews one model at a time, read its review of each model being compared and set the same test side by side, reporting what the creator said about each result.
Its older review of a model still in the field may serve as the other side, even from before the source window.
Weigh such a comparison below one made within a single video, since the prompts, settings, and the creator's standards can change between reviews, and never read a test that only one review ran as a win or a tie.

Deprioritize Bijan Bowen and superficial launch-demo coverage.
These are soft attention preferences, not an exclusive list, weights, or an instruction to agree with a creator; detailed firsthand Reddit experiences can outweigh a polished review.
Repeated posts, videos, quotes, or agreement about the same person's experience are not independent support.

Read Reddit through Codex on GPT-6.1 Terra, which finds and opens threads with its web search:

```bash
codex exec -m gpt-6.1-terra -c 'model_reasoning_effort="medium"' -c 'web_search="live"' -s read-only --skip-git-repo-check -C <unit's source folder> --color never -o <notes file> - < <brief file>
```

Run it outside a command sandbox, with absolute paths and at most three at once; a run takes about four minutes and writes its notes to the `-o` file.
Codex sees only its prompt, so fill in this one and save it as the brief file:

```markdown
Read Reddit with your web search and report what people say about the models below.
Edit no file and read nothing in this repository.
Reddit pages often fail to open: try www.reddit.com, then old.reddit.com, then the thread's link with `.json` added, then the search result's text.

<the rules and example from Notes in SKILL.md>

Models: <each name with its release date and shorthand>
Dates: <first day> to <as_of>, except <models or pairs with another first day>
Leave out benchmark and leaderboard results, launch news, resource lists, arguments about price, speed, or usage limits, and claims that a model was nerfed.

Read these threads: <[title](full link), one per line, or none>
Then search for: <comparisons and kinds of work, one per line>

Stop when new threads only repeat what you have, after about ten minutes.
```

Access varies between runs on the same links, so run a brief once more when its notes say that threads it needed stayed closed.
For YouTube, use the `youtube` toolkit CLI: `youtube search` finds videos, `youtube channel` lists a channel's uploads, and `youtube video <id> --transcript --timestamps` fetches captions.
It archives each request in its working directory, so run it from the unit's source folder, and pass `youtube video` the full watch URL, since a bare id starting with `-` parses as an option.
Never filter or sort by date (`--days`, `--uploaded-after`, `--uploaded-before`, `--sort recency`): the toolkit then looks up every result, and YouTube refuses the machine for hours.
Fetch one video at a time and check its date on the transcript's `Published:` line.

Find X posts with your own web search limited to `x.com`, by a domain filter or `site:x.com`, and not through Codex.
Search by comparison, such as `<model> vs <model>`, adding a kind of work where the results are thin: topic searches return mostly launch posts and resource lists.
The search cuts long posts short, so open every post you use through FxTwitter, a free copy of public posts, with the number at the end of its link:

```bash
curl -sS --fail --max-time 20 https://api.fxtwitter.com/status/<post id>
```

`tweet.text` holds the whole post, `tweet.created_at` its date, and `tweet.quote` any post it quotes; replies are only counted.
FxTwitter cannot be searched, but `https://api.fxtwitter.com/2/profile/<username>/statuses` lists an author's recent posts, for what they said later.
If it stops working, use only posts that the search shows whole, and say so in the notes.

## Searching

For a model's general use, search its ordinary name alone, with using, experience, or impressions, and with research, analysis, writing, or documents; for its visual work, add terms such as frontend, website, UI, design, animation, 3D, or game.
These and the skill's stage searches start the search; they are not the whole search.
Inspect promising titles, descriptions, and discussions, then follow their useful leads; a title is a discovery clue, not verified evidence.
Do not rely on incidental frontend mentions from a TMB search for Slop, or require an A-versus-B title to exist.
If a query returns little, simplify quotation, provider prefixes, or punctuation and try the usual short name; if exact date operators block discovery, use the tool's recency filter and still verify each source's date.
Follow useful discussion into model communities and communities covering the actual work, including outside the model's vendor community, and count useful single-model experiences without requiring an explicit comparison.
Broaden a candidate's search while it rests on one discussion, one creator, launch reactions, or an access failure.
For a consequential source that cannot be retrieved, make one bounded alternative attempt, record the gap, and broaden other reading; failed access never downgrades a model.
Finish when additional reading mainly repeats the represented impressions and disagreement, or report the limit that prevented it; do not stop merely because a ranking can be written, and do not set source quotas.

## Read what people mean

Open promising discussions rather than stopping at search excerpts, and read substantive replies, corrections, and follow-ups, including prominent and recent replies and those favoring the other model.
Preserve the difference between a general judgment and an account of one unusual task, and the reported exposure: a few chats, repeated tasks in one project, and sustained use across projects are different kinds of experience.
Preserve the scope of each claim: comparable results, sufficient capability for someone's work, better value, and greater overall capability are different assessments.
A remark about a model the source did not test or show in that comparison is recollection, not a direct comparison; weigh it as that person's general impression.
In judging, separate direct comparisons from accounts of one model and from impressions; for a comparison, weigh its tasks and whether the prompts were the same and the grading blind.
Treat several posts or videos from one person as an evolving view when the versions, question, and context are comparable, and keep both scopes when they are not; recency alone does not let a narrow assessment replace a broader one or one person's opinion supersede others'.
Record relevant effort, harness, help supplied, and corrections without inventing explanations for inconvenient outcomes, and label private outcomes as reported.
Prefer assessments grounded in meaningful use, including research, analysis, technical documents, and difficult work beyond coding, and state when coverage is developer-heavy or concentrated in a few people's projects.

Interpret model mentions against the candidate list using the surrounding discussion rather than exact catalog spelling.
Resolve product names, abbreviations, omitted providers or versions, version-format variations, and typing or caption errors from the surrounding discussion; leave identities unresolved when context cannot distinguish candidates.
Current shorthand means the corresponding current candidate; explicit older versions, conflicting dates or context, and separately named products override that default.
Distinguish product variants from effort settings using the source's own explanation.
A clearly identified preview within the window can be useful evidence when its qualification is recorded.
Keep the source's wording beside your resolved identity when the interpretation matters, and do not discard a useful account because its naming is informal.

## Keep the evidence record

Record every promising source found as read and retained, excluded, not read, or inaccessible, with the reason; do not silently drop a substantive discussion.
Keep original passages, dates, model identities, consequential replies, and access details separate from your interpretation, so a reader can tell what people said from what you concluded.
Distinguish direct access, search-exposed text, partial reading, and inaccessible content: a title is not content verification, a few caption windows are not a complete video, and search text is not a fully read thread.
Record consequential comment permalinks or identifying passages and video timestamps, and use captions without starting paid transcription or media downloads.
Previously retrieved original material can fill an access gap if its date and identity remain eligible; never substitute a previous index ranking or a researcher summary for original material.
Use one shared source record, retaining the passages relevant to either or both indexes rather than assigning whole sources to mutually exclusive categories.
Freeze the record before the final judgment; reading after the draft, such as the targeted-pair searches, is appended with the gap it addresses.

## Form both judgments

Judge new placements, reopened comparisons, and revisions against the whole field, including the retained baseline relationships; a new relationship cannot contradict a retained one unless newer evidence revises that one.
For TMB, settle each relationship from its direct comparisons, weighing each by how much substantive work it covers, how close that work is to real use, whether the prompts were the same and the grading blind, and independent corroboration; a set of same-prompt builds compares build work, while one superficial demonstration remains an edge case.
When comparisons conflict, explain which are more informative and why, using the same standard whichever model they favor.
Where no direct comparison exists or the comparisons leave a pair level, judge from the overall assessments people express after meaningful use, weighed by the breadth and duration of firsthand experience and the substance of the reasons.
When comparisons divide by type of work, still answer which model is the stronger main partner across substantive work, and say how the kinds of work were weighed.
Do not crown a model because you personally prioritize one quality.
A relationship may rest on synthesis without a head-to-head account, but trace it to people's general assessments rather than a capability ranking you built from selected strengths.
Check each graph as a whole, including relationships implied across chains, against relevant current direct comparisons; do not keep an implied relationship that chains preferences from different tasks, people, or periods when current direct accounts contradict it, unless you explain why.
An account published before a newer candidate existed can describe the older model but cannot rank the two.
Distinguish broad agreement, recurring tendencies, and genuinely divided views, and check whether a surprising placement rests on a version mistake or narrow coverage.
For Slop, apply its visual-quality standard to the same source record and the design-specific reading, separately from the TMB conclusion.
Use the same standards for all candidates and examine credible contrary evidence for consequential placements in each graph; a clear relationship in one index does not establish it in the other.
The two conclusions may agree or differ naturally; neither is derived by rearranging the other.
These are consistency checks on two whole-field judgments, not a tournament, a requirement for every pair, or numerical aggregation.

## Express the relationships

For each index, use one or more strongest-to-weakest inequalities, choosing each symbol for the perceived relationship under that index's standard without a default operator or quota:

- `≥` a genuinely close overall preference, with comparable standing plausible;
- `>` a clear overall preference, compatible with exceptions on particular tasks;
- `≫` a large overall gap in the comparisons and informed impressions, without claiming a ratio or superiority on every task;
- `=` positively supported comparable overall standing; parity on routine work is sufficiency, not `=`.

When preferences divide by type of work, a model ahead on some work and level on the rest has a clear preference, `≥` is a lean that stays close once each side's wins are weighed, and only evidence with no lean leaves the pair open.
Uncertainty is not closeness: thin evidence takes the symbol its lean shows, with the thinness reported, and `≥` is neither an unknown comparison nor an asserted tie.
Keep supported relationships even when a model's exact position is unclear: if the evidence supports `A > B > C` and `B > D` but not C versus D, return those two chains, and do not omit D or invent a relation between C and D.
Use several chains only where they express the judgment clearly, not to split a supported complete order into pairs; a model may appear in several chains, chain order means nothing, and all chains within an index express the same judgment.
Resolve conflicting directions within each graph from the evidence or leave the unsupported relationship unspecified, so neither graph contains a contradiction.
An opposing preference between TMB and Slop is valid when their different standards explain it.
Among retained candidates, omit a model only when no comparative placement is supportable, saying whether discussion was absent, inaccessible, insufficient, or inconclusive; missing evidence is not last place.
Do not calculate averages, source weights, ratings, or numerical distances; the backend owns every number.

## Report and log

Lead the report with what changed from the baseline in each index, namely removed models and why, new placements, reopened comparisons, and revised relationships with the newer evidence, then the coverage grid's thin, open, and not examined cells.
Then give both sets of inequalities, the recurring reasons people give, representative experiences, meaningful disagreement, and material coverage gaps.
For each close or disputed comparison that matters, give the credible view on each side and what tipped the preference, distinguishing what users say from your synthesis and calling a judgment call one.
Explain when preferences divide by type of work or collaboration style, and keep the language proportional to the coverage.
If access prevents a supportable result, report the missing evidence rather than inventing a ranking.

Write the ranking JSON from [the contract](contract.md) with the actual UTC completion `ranked_at` to the second, ending in `Z`.
Put the TMB chains in `indexes.tmb` and the Slop chains in `indexes.slop`; both arrays share the same `ranked_at`.
Give every placed model a nickname under `nicknames`, following the contract's naming rule.
Keep in the log the baseline's `ranked_at`, the shared candidate list and `as_of`, the `prompt_version`, the queries and discovery paths, and the dated passages behind consequential claims.
For each index separately, record each relationship's reasons and sources marked as direct comparison or synthesis, consequential unresolved comparisons, reasons for omitted candidates, and material disagreements.
When one index has no supported relationship, return an empty array with the evidence gap; when both are unsupported, report the gap without publication.
In a rehearsal, save the report and JSON locally and stop; a configured publishing run follows the skill's Publish stage and verifies the read-back.
