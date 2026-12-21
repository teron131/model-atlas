---
name: community-indexes
description: "Run or integrate the shared TMB and Slop Index research for Model Atlas: fetch candidates and the last published graphs, research Reddit through Codex and YouTube and X through subagents in staged passes tracked on a coverage grid, update the judgments of overall practical capability and visual output quality, and publish both graphs with a verified receipt."
---

# Community Indexes

One research run explores Reddit, YouTube, and X and judges the same candidates twice: TMB for overall practical capability, including design, and Slop for the quality of websites, interfaces, and 2D or 3D visual work.
Each judgment is a graph of compatible inequalities that need not resolve every pair; the backend turns it into a bounded Intelligence correction.
Each run updates the last published graphs rather than rebuilding them, so the graphs change when opinion changes rather than with what one run happened to read.
Its value lies in the comparisons people actually make, and the first thing a run loses is a pair it calls unsupported without ever searching the two models against each other.
The run is complete when every cell of its coverage grid has a verdict, not when a ranking can be written.

## Setup

Any agent harness can run the research.
Reddit is read through Codex on GPT-6.1 Terra, YouTube through the YouTube toolkit, and X through web search and FxTwitter, as [the research standard](references/research.md) describes.
The main researcher hands the searching to units, as [Search units](#search-units) assigns, and keeps the scope, the draft, the final judgment, and the coverage verdicts, so raw search output never fills its context and its reasoning remains inspectable.

Read [the research standard](references/research.md) before searching, since its evidence and judgment rules define what each stage looks for, and [the contract](references/contract.md) before writing or submitting the ranking.
Keep the run's files in `.cache/community-research/<as_of>/`, verified Git-ignored: the candidate response, source archives, the units' notes, the coverage grid, the report, and the ranking JSON.
Record `prompt_version` in the run log as `community-research-` followed by one SHA-256 over this file and the research standard, concatenated in that order.

## Stages

1. **Scope:** fetch `GET /api/community/candidates` and the baseline from `GET /api/community/rankings/current`, resolve latest versions, and update the baseline by the research standard's rules: remove models that are no longer retained candidates, reopen comparisons that ran only through them, and mark which models are new to each index. This opens the grid's rows.
2. **Field search:** split the retained models into three groups of equal workload, counting a model new to either index as 2 and any other as 1, and mix providers within each group. For each group, a Reddit and a YouTube unit search its models against the whole field: general use, visual work, and the comparisons people make with other candidates, so every cross-group pair is searched from both sides and no search runs per pair; one X unit searches all the models, only by comparison and each pair once. In an index where a model holds baseline relationships, search only sources since the baseline's `ranked_at`, which mainly check those relationships, except a comparison the baseline left open, which is searched directly in the full window.
3. **Draft:** judge both graphs from the stage 2 notes, starting from the retained baseline relationships.
4. **Targeted pairs:** list the open comparisons that matter, namely each new model against its neighbors in the draft, comparisons reopened in Scope, and any relationship the draft would revise; a comparison the baseline left open joins them only when stage 2 found new evidence on it, and otherwise closes on stage 2's searches. One unit per lane searches the list directly, including the models' common shorthand; split a list too long for one unit into up to three groups.
5. **Judge and report:** settle both graphs from every unit's notes, opening the source itself where a consequential relationship rests on it alone, then write the report and ranking JSON by the research standard and the contract.
6. **Publish:** a configured publishing run fetches the candidates again, submits with `pnpm community:submit`, and verifies the read-back as [the contract](references/contract.md) describes; a rehearsal stops after the local report and ranking and never turns a trial into a published ranking.

## Notes

Every search unit in stages 2 and 4 ends with written notes of what people said, and nothing about what it adds up to.
The main researcher does all the judging, and a unit that ranks or labels its sources hides the wording that judgment needs.

For each thread, video, or post, give its link, title, and date, then what each person said about the models:

- Keep their own words closely, with which models they ran, on what work, at what settings, which result they preferred, and how strongly they put it.
- Name the author and date, with a comment link or video timestamp, and include everyone who says how a model did for them, however briefly, above all those who disagree.
- Clean lightly: fix typos and caption errors, cut filler and anything not about the models, and spell out a model's name where shorthand could confuse.
- Never change a claim, how strongly it is put, or a number.
- Add no winner, lean, category, or remark on the evidence, and do not list what a person left out.
- Leave out what the research standard excludes, such as benchmark restatements and arguments about price, speed, or limits.

```markdown
### [TITLE](LINK) · r/SUBREDDIT · DATE

- AUTHOR (DATE, [comment](LINK)): Gave MODEL A and MODEL B the same game brief at medium effort. "B made a fairly good first pass. A was considerably worse overall, though more accurate in some mechanical details."
- AUTHOR (DATE): Disagrees: "..."
```

End with the searches run and anything that could not be opened.
Keep the notes within about 2,500 words, so the judgment can read all of them whole.

## Search units

Each search unit covers one lane: in stage 2, Reddit and YouTube take one per group and X takes one, so the stage runs seven, and in stage 4 each lane takes one unless its list is split.
A Reddit unit is one Codex run on GPT-6.1 Terra, and a YouTube or X unit is one subagent, all run as [the research standard](references/research.md#sources-and-window) describes.
YouTube searches run at once compete for the toolkit's lookup slots, so search the whole field once before the units need it: during Scope, run one `youtube search` from `sources/youtube/`, where its output stays, with the field's names and comparisons as separate query arguments.
A YouTube unit takes the list's entries that name its models, one naming models of several groups going to the lowest-numbered group and one naming none to group 1, and runs further searches, one at a time, for what the list misses.
Each unit's notes go to `stage-<n>/<lane>-<group>.md` in the run folder and its other outputs to `sources/<lane>-<group>/`, both without the group where a lane has one unit; it leaves nothing else in the run folder and returns only its notes' path.
Brief each with its lane, its models or comparisons, the candidate list with `as_of`, the source window for each, the notes format above, and an expected size of about ten minutes.
Have a YouTube or X unit read [the research standard](references/research.md) before searching, and fill in the prompt there for a Reddit unit.
Launch a stage's units together: the slowest one sets the stage's length, so their expected size, not a source quota, keeps the run near half an hour.

## Coverage

Keep the grid in `coverage.md` in the run folder as two tables:

- **Models:** a row per retained candidate, with Use and Visual closed in stage 2 and TMB and Slop in stage 5.
- **Pairs:** a row per targeted comparison and index from stage 4, and per comparison the baseline left open.

Close every cell as one of:

- **Covered:** what the notes show for that cell.
- **Thin:** too little found after searching the ordinary names, their shorthand, and a direct comparison, with the queries tried.
- **Placed:** the model's relationships in that index, each marked as kept from the baseline, new, or revised with the newer evidence.
- **Omitted:** why no comparative placement is supportable after the targeted search.
- **Settled:** the relationship, or the genuine split the sources show; a relationship implied through other settled ones counts when no direct account contradicts it, and says so.
- **Open:** the targeted queries in every lane and what they found.
- **Not examined:** an access failure or limit that stopped the work, with the reason.

Use and Visual cells close as covered, thin, or not examined; TMB and Slop cells as placed or omitted; Pairs rows as settled, open, or not examined.
The draft waits for every stage 2 cell, and stage 5 for every Pairs row; when later evidence belongs to an earlier cell, reopen it and close it again.
When the baseline's run log carries a grid, start from its thin, open, and not examined cells.
Copy the closed grid's text, not its path, into the run log, so the next run can start from it on any machine.

## Finish

A drafted ranking returns the run to the targeted pairs, not to the report; a written ranking does not establish that the run is complete.
A cell is closed when its question is resolved with evidence, not when it has been searched once, and a comparison counts as lacking evidence only after its targeted search.
Before finishing, revisit the consequential comparisons, namely the leading models, every new model, and every revision, and check that each ended in a verdict.
Stop when every cell is closed; do not set source quotas or repeat exhausted searches to fill the grid.

## References

- [The research standard](references/research.md) owns latest-version and baseline rules, the source window and preferences, evidence standards, both judgments, and the report and log.
- [The contract](references/contract.md) owns the candidate and ranking APIs, the numerical boundary, submission and publication, and server configuration.
