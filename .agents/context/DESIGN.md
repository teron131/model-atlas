---
name: Model Atlas
description: Live model evidence charted as a frontier sky, with charcoal research planes floating among the stars
colors:
  paper-light: "#f2f4f2"
  paper-dark: "#0b1016"
  ink-light: "#202724"
  ink-dark: "#f2f3ed"
  muted-light: "#505a70"
  muted-dark: "#bbc1b7"
  faint-light: "#646e82"
  faint-dark: "#969f93"
  horizon-cobalt: "#4a72ff"
  horizon-violet: "#8f6bff"
  horizon-rose: "#ff92bd"
typography:
  display:
    fontFamily: '"Iowan Old Style", Georgia, "Times New Roman", serif'
    fontSize: "clamp(72px, min(15vw, 21svh), 256px)"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-0.036em"
  region:
    fontFamily: '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif'
    fontSize: "clamp(26px, 17px + 3vw, 58px)"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.045em"
  readout:
    fontFamily: '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif'
    fontSize: "24px"
    fontWeight: 620
    letterSpacing: "-0.035em"
  body:
    fontFamily: '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif'
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.5
  model-name:
    fontFamily: '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif'
    fontSize: "15px"
    fontWeight: 600
    letterSpacing: "-0.015em"
  data:
    fontFamily: '"SFMono-Regular", "SF Mono", Menlo, Consolas, monospace'
    fontSize: "13px"
    fontWeight: 500
  label:
    fontFamily: '"SFMono-Regular", "SF Mono", Menlo, Consolas, monospace'
    fontSize: "12px"
    fontWeight: 650
    letterSpacing: "0.035em"
  caption:
    fontFamily: '"SFMono-Regular", "SF Mono", Menlo, Consolas, monospace'
    fontSize: "11px"
    fontWeight: 650
    letterSpacing: "0.035em"
  micro:
    fontFamily: '"SFMono-Regular", "SF Mono", Menlo, Consolas, monospace'
    fontSize: "10px"
    fontWeight: 650
    letterSpacing: "0.035em"
  note:
    fontFamily: '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif'
    fontSize: "15px"
    fontWeight: 500
  document-heading:
    fontFamily: '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif'
    fontSize: "27px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  document-subheading:
    fontFamily: '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif'
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.02em"
rounded:
  square: "0"
  icon: "3px"
  research: "0"
spacing:
  page-gutter: "clamp(24px, 4.2vw, 72px)"
  research-inset: "clamp(14px, 2vw, 28px)"
  research-gap: "clamp(48px, 7svh, 80px)"
components:
  research-plane:
    backgroundColor: "{colors.paper-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.research}"
  research-plane-light:
    backgroundColor: "{colors.paper-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.research}"
---

# Design System: Model Atlas

## Overview

**Creative North Star: "Frontier Sky"**

Model Atlas is a star atlas for language models. Every displayed model is a star over a glowing planetary horizon, placed by release date and Intelligence, and the frontier roles are named like stars on a chart. Scrolling scopes the camera past the horizon into the star field, where each research region opens with its name set large on the sky above an opaque charcoal plane holding dense, factual tables and charts. Inside the planes the same physics holds: every frontier is drawn as a lit horizon and every model is a star. The methodology pages share the sky as a still reading page.

The sky carries the drama and the planes carry the evidence. The sky may move, glow, and leave its mapping implicit; nothing in a plane depends on it, so planes stay opaque, factual, and explicit about how values become marks.

**Key Characteristics:**

- One continuous column of research regions under a full-bleed sky
- Models as round stars everywhere: in the sky, in every chart, and on the leaderboard's score tracks
- Provider colour and icon as each model's persistent identity
- Frontiers drawn as lit horizons over the region they reach
- Region names at display size on the sky, above their planes
- Measurement typography for labels and data
- Opaque research planes with fine, neutral borders against the sky

## Colors

Dark is the default: blue-charcoal planes with chalk ink, kept neutral against the navy sky so every content boundary reads at a glance. The light theme sets mineral-paper planes under the same night sky. Both are real surfaces, not a darkened or inverted illustration.

### Primary

- **Horizon Cobalt** (#4a72ff), **Horizon Violet** (#8f6bff), **Horizon Rose** (#ff92bd): the environment's light, usually together as the horizon gradient. They colour the planet's rim, navigation flight paths, selection stars, and the horizons that draw analytical frontiers.

### Neutral

- **Blue Charcoal** (#0b1016) and **Mineral Paper** (#f2f4f2): dark and light research planes and chart fields.
- **Chalk Ink** (#f2f3ed) and **Carbon Ink** (#202724): primary text, numbers, and structural marks.
- **Muted** (#bbc1b7 dark, #505a70 light): secondary text and idle controls.
- **Faint** (#969f93 dark, #646e82 light): placeholders and values that step back, such as the weaker side of a comparison.

### Named Rules

**The Evidence Chroma Rule.** Provider colours are data: they stay on every model's star, mark, icon, label, and row, selected or not. Horizon colours belong to the environment, chrome, and frontiers, which mark where the data reaches, so they never identify a model or provider. Selection and orientation marks inside the data stay ink.

**The Distinct Planes Rule.** Planes are never tinted toward the sky, so content boundaries always read against it.

## Typography

**Horizon and frontier roles** use Iowan Old Style, with Georgia and Times New Roman fallbacks.
**Region names and body** use Avenir Next, with Segoe UI, Helvetica, and Arial fallbacks.
**Labels and data** use SFMono-Regular, with SF Mono, Menlo, and Consolas fallbacks.

**Character:** a wide, calm sans sets the field and names things; compact monospace carries measurements, parameters, and state.

### Hierarchy

- **Display** sets Horizon on one centred line above the rim. At 720px and below, use `min(18.5vw, 17svh, 108px)` with a line height of 1.25 so the word leaves sky on both sides and clears the light beneath it.
- **Region** sets dashboard headings and document titles on one continuous scale. At 390px wide the heading is about 29px, reaching 58px on a wide desktop. Keep the data legible independently of the heading size. Image exports set region names at 30px.
- **Readout** (620, 24px, tabular): the headline figure of an analysis, such as a duel's score, and the model sheet's name at 600. One size keeps the headline numbers in agreement.
- **Figure** (mono 600, 18px, 14px on phones, tabular): the values on a chart's instrument readout, each followed by what it measures in the label size.
- **Body** (500, 16px, 1.5): factual prose.
- **Note** (500, 15px): panel copy, figure captions, and tooltip prose.
- **Model name** (600, 15px): leaderboard model names; ranks share the size at 500, and the slug beneath is mono at 11px.
- **Data** (mono, 13px, tabular): scores, prices, and model metadata in tables; the model sheet sets its readouts at 600.
- **Label** (mono, 650, 12px, 0.035em, usually uppercase): parameters, axes, column headers, and compact controls.
- **Caption** (mono, 650, 11px): secondary annotations.
- **Micro** (mono, 650, 10px): the floor for dense annotations; nothing is set smaller.
- **Document heading and subheading** (600, 27px and 19px): methodology sections inside the plane, on the text's own left edge. A rule and a wide gap open a section.

### Named Rules

**The Shrinking Planes Rule.** A phone plane is about a third of the desktop's width, so type steps down with it rather than holding desktop sizes in less room. At 720px and below the readout drops to 20px, notes to 14px (13px in the model sheet and graph captions), data to 12px, and model names to 14px. At 520px and below the sky plots' model names scale from 10px to 11px in medium weight with a 1.5px outline. The ticks, axis titles, and median and direction labels use the micro size. Choice strips use the caption size on 10px gaps.

## Layout

The dashboard is one column. Header, hero text, research rail, leaderboard, and analysis planes share one content width, and only the sky is full-bleed. Content may scroll sideways where its density requires it, but the page itself never overflows.

The hero opens with Horizon, the frontier register and links to the three research regions. Each link keeps its arrow beside the name, even on a phone. The register lists models in frontier role order (Best Intelligence, Best Agentic, Another Lab, Best Open Weight, Pareto Balance, Pareto Value). Roles held by the same model share one row. A role without a distinct model falls back to the next strongest by Intelligence, while the Pareto roles drop out instead. Each row starts with the model's logo and name. The first score places a star on a common 0–100 scale. A fine line picks up the lab’s colour as it approaches the star, then continues in neutral dots to the end of the scale. At 720px and below the role, additional scores and price sit on a second line.

A sticky research rail follows the hero and links the current view in each of three regions, initially Leaderboard, Pareto and Timeline. Where views share a region, their names form a fixed vertical index next to the title. A glowing star marks the selected view. The capture and link actions sit at the far edge on wide screens and beneath the title beside the index on phones.

Responsive changes keep the model evidence visible:

- At 820px and below, a chart's instrument readout takes two lines: the model with its lab and evidence, then its first three figures in their short words. At 640px and below a plain readout sets the model's name on its own line above its facts.
- At 760px and below, pin the rank, provider mark and model name while the measurements scroll. Stack the mark under the rank and let the name wrap. Keep rows 54px high and fit all four sortable scores with their star tracks beside the name on the first screen.

## Elevation & Depth

Depth comes from the sky behind and opaque planes floating in it.

### The sky

One fixed WebGL layer renders the sky behind the dashboard. The rim shares the charts’ cobalt, violet and rose gradient. The pink edge and scattered rose flecks stay visible between passes of the amber sun. The colour fades into indigo above the rim. A flare marks the model star being explored, and faint nebulae strengthen as the camera scopes in. A CSS film grain sits above it. The planet hides dust below the rim.

Model stars and fainter motes share one volume of sky. Each has a sharp core, a fine corona and its own slow twinkle. Nearer points drift farther across the screen and respond more to the pointer. The camera carries both through the same perspective, with short streaks on moving motes. Model stars carry their provider’s colour and frontier roles add long rays with light running slowly outward along them. Names keep to their stars’ resting places.

Stars and motes near the pointer lean toward it at their own pace. Named stars move less to stay close to their labels. A star can be explored as soon as it lights. Its drift settles and its rays extend while the previous star’s rays recede. A glint runs along the matching score track in the register.

A small amber spark and its halo travel together along the rim from left to right. Stars briefly brighten in their own colours as the spark passes below them. Each four-second crossing is followed by twelve seconds without a spark.

**First visible frame.** Keep the dashboard dark until the rankings have settled, the layout is measured and the background has drawn its first frame. Shader compilation alone is too early, and so is that first frame while the charts below it are still being built, since their work would freeze the opening halfway: hold it, unseen, until they are done, but wait no longer than 1.5 seconds for a region whose data is late. Reveal the header, title, register and sky together over 1.2 seconds, with the rim at full strength beneath the fade. Start the opening motion with that frame. With reduced motion, show the complete still frame immediately. If a load stalls for ten seconds, show a reload link while the page stays hidden. If rankings fail, show the retry control.

**Charts.** Reveal each chart with its axes, labels, curve and marks together at the measured width. Open a direct link on its requested region. While a separate dataset is pending, show a loading state without partial controls or provisional counts. Where WebGL is unavailable or lost, use the complete CSS sky and SVG plots. On restoration, replace each fallback only after drawing its replacement.

**Opening motion.** Stars light scattered across the sky, each at its own moment with a brief flash, its rays extending and its name appearing as it lights, while the rim's first pulse crosses on its own path.

**Scroll.** The camera eases into the star field as the reader scrolls. The horizon tightens from a shallow arc into a limb, then drops away as the stars spread with perspective. Names stay on the same side of each star and fade as the title approaches. The rim passes behind the register and dims before it reaches the research headings. Past the hero the camera continues a slow flight that ends before the nearest star.

**Dawn.** A section's horizon and stars wait in low light below the window and dawn once, when the reader reaches them: the edge kindles, its light climbs the sky, and the stars come out scattered. Scrolling only starts the dawn, so it never stands half risen, and names, axes and controls read in full throughout. Reduced motion shows every section fully lit.

**Change of view.** When a sky plot changes its measure or its range preset, each star flies from its old place to its new one while the horizon bends into its new shape. Each lit name rides with its star, so a reader can follow a model to its new place, and new names come up as their stars land. The axes fade to their new values where they stand, and lines between stars return once the stars have landed. In Effort the rows travel to the new measure's order as their lines stretch to its values, and a model that changes place shows its names and values as it lands, so no text crosses other text. Switching a section's chart, or the leaderboard between table and bars, fades in only what it opens. Never fade the whole page for a choice, which stops the motion it starts. Reduced motion changes the view at once.

**Following the pointer.** Pointing at another model bends Spectra's line from the last model's shape into the new one, and pointing at another duel stretches Duels' lines from the last duel's lengths, both within a third of a second and from wherever the last move had reached. Names and numbers never wait for a line. What a focus dims, stars and horizon included, fades down and back instead of switching. Reduced motion draws each at once.

**Cost.** The sky renders at 24 FPS in the hero and 12 FPS past it, at full rate while scrolling, during the opening, and while a flare settles, with a capped pixel ratio, and ambient motion stops while the page is hidden. Reduced motion keeps the hero still, with no camera travel, pointer pull, twinkle, drift, rim pulses, or staggered opening, while hovering still identifies stars.

### Planes and floating surfaces

Research planes use opaque paper and a fine neutral border on all four sides. In the dark theme, a faint violet shadow separates the plane from the sky. Hover cards, column tooltips, filter menus and the model sheet share the same plain edge. The sticky research rail is the one frosted surface, blurred over whatever passes beneath it. Controls and data cells stay flat.

## Shapes

Research planes and everything in them have square corners, controls are square and compact, and provider icons keep a 3px radius. Models are round stars everywhere. In the Pareto chart a star's area tracks the mean of the model's available scores, while the leaderboard carries the individual scores.

## Components

### Selection and buttons

The selected option turns full ink with a small violet star beneath it. On charcoal the star casts a soft glow toward the label. On paper a tight halo keeps the star distinct and the lettering sharp. Hover previews a dimmer star. No underline, track, or pill marks selection. Buttons are square, borderless or 1px ruled, and keyboard focus draws a 2px ring without moving the layout.

### Inputs

Fields are transparent. Focusing the model or table search brightens its icon and lights a thin rule along the bottom. The row count strengthens its own rule on focus.

Checklists for benchmarks, organizations, and efforts open from a ruled summary into one shared menu, and the provider list in the filters menu takes the same form: sentence-case options with square marks and a right-aligned count, a search field and sortable column heads on the longer lists, and a first row that restores the full list. A press outside or Escape closes the menus.

### Navigation

Navigation is a flight path. The research rail draws a hairline track with a waypoint under each region link and a selection star that travels with the scroll; the stretch already flown is lit in horizon light and passed waypoints turn violet. No tab underline, divider, pill, or filled background marks the current region.

The global model search fills the middle of the rail and opens over the links on a phone. Pressing / reaches it from anywhere, bringing the leaderboard up first when the reader is in the hero. Typing filters every view and suggests matching models. The arrow keys select a match and Enter opens its sheet. As space narrows, Filters reveals a second row for effort, profiles and additional filters. A violet dot marks an active profile or a change from the default filters.

The leaderboard's horizontal scrollbar is a second flight path above its headers, drawn as the rail is. Each column group's name sits where the group starts, with its waypoint beneath it, and each group's stretch follows what it counts (benchmarks for benchmark groups, columns otherwise), so its length reads as its size. On phones, Scores returns to the four scores beside the pinned name. When the full labels would crowd one another, the rail uses the smaller sans labels of the phone score headers and keeps counts in the accessible names. Names nudge apart to stay legible, a crowded name gives way to the group being read unless it has keyboard focus, a name scrolls its group to just past the pinned columns, and dragging along the track scrolls to the pointer.

### Leaderboard

The leaderboard toolbar puts search first, then a column preset menu (All columns, Scores, Cost, Time), the row count and the Table and Bars icons. The row count applies only to the table. The active sort header shows one violet arrow, and the other sortable headers reveal their arrows on hover or keyboard focus. In the search field, comma-separated parts that name labels or columns pick columns and the rest narrow the listed models. A label selects every benchmark carrying a share of it. The line beneath the toolbar gives the label and benchmark count, and the matching headers show its chip. The field suggests labels followed by benchmarks. The arrow keys choose a suggestion and Enter accepts it. Without an arrow-key choice, Enter keeps the typed text even when the pointer rests on a suggestion.

Rows read as a measurement table:

- Ranks are set in the sans at the model-name size, bright for the leading three, and model names lead each row with the slug beneath.
- Score cells keep the number primary at 700 with its meter directly beneath: a track from 0 to 100 with the provider-coloured star at the score and a trail brightening toward it. Tracks share one width and a half-way tick, so reading down a column still shows gaps and clusters.
- Resource ratios (Cost×, Time×, Tokens×) draw a provider-coloured bar from a 1× median tick on one fixed doubling scale that reaches the track's ends at 16× and 1/16×, so a wide tail never shrinks everyone else and the same factor draws the same length in every column. No star marks a ratio. Cost× and Time× carry a down arrow because lower is better there; Tokens× carries none because fewer tokens are not plainly better.
- Every other measured amount, from prices, throughput, latency, and context to each benchmark's own cost, time, and tokens, keeps its value as the readout and draws the same bar against its column's median, with the ratio on hover. Position always means amount, never goodness.
- Evidence and Change use the same score icons as the headers and model sheet. Both header cards pair the icons with their full names.
- Hairline rules close each column group so the wide table never reads as one band; they never box a single column.
- The caption beneath the table opens with the snapshot's time in UTC, the one place the dashboard dates its data, before noting that italic values are estimated.
- Row hover blends 6% of the row's provider colour into the ink wash, and the row whose model sheet is open keeps 12% with a provider rule at its leading edge. The tint is always the model's own data colour.
- A new sort carries the rows in view to their new places and fades in the ones from outside, in step with the edge of stars beside them, and leaves the table scrolled where the reader had it.
- The table answers a scroll at once and stops where the reader stops it. The edge of stars and the headings move with the rows as one surface, never a frame behind.

### Analytical figures

Each analysis reads as a published figure. The chart leads the plane, and each axis control sits on the axis it controls: Pareto performance above the y-axis beside the score summary, resources beneath the x-axis, and the Timeline's organization picker and find field above its plot and beneath its time axis its window choices, replay controls, and an overview of the whole span whose window drags to pan and whose edges drag to zoom, as a video editor's timeline does. Each chart's readout runs beneath its top controls. A chart's find field holds each located model as a ruled chip that removes only itself, a single model's chip keeping its lab's mark and a partial name's showing how many models it names. Controls, legend, readout, and caption share the graph's own width and edges. On phones a sky plot takes the page gutters for room, while a chart whose names stand at its edge, a row chart or a plot with a pinned strip, starts at the plane's text inset, so its logos and names line up under its head and readout; a row chart's stems pass behind the names they cross, and a score with no room over or under its trail reads beside its star. The region's description, evidence note, and axis note become a caption beneath the chart, followed by the evidence disclosure. Each disclosure opens on one plain sentence of its signal before any detail: Pareto's names the benchmarks the whole comparison shares, then a legend for its field of marks, which heads each benchmark with its count of models, sorts by rank or any summary column, lights the pointer's row and column together, and keeps only the models sharing every clicked benchmark until a click elsewhere; the Timeline's names how many models reach the reference scale and through how many benchmarks, then keys its relay, which sets every benchmark and index, across its versions and records, as one thread over the months it measured the charted models, under the reference scale and its months, above each model's typical miss on the same time axis, so pointing reads a star, or anywhere along a thread that thread with the model measured on it nearest the pointer, in the charts' readout lines, one for the thread and one for the model, pinned under the dashboard rail, a focused model's plumb line dots each benchmark it was measured on at its release, and the chart's picked model lights its benchmarks and tables its results, one row per benchmark with its evidence and its path to the scale, sortable like the Pareto field.

Frontiers follow the sky's horizon. A fine luminous line sheds light into the sky above and a soft reflection into the region below. In the dark sky, a narrow peach spark follows the curve in time with the hero’s amber light. It stretches along the line so it stays distinct from model stars. The colour changes continuously across the width, even at a steep turn. The line extends from the outermost model to the plot edge on the side where the reached region continues. Every model the frontier outperforms sits inside the lit region. Each Pareto frontier step answers the pointer: its stretch of rim lights, and the readout names the model it reaches with the trade from the frontier model before it. The Timeline's record frontier joins each record directly to the next, a rising ridge rather than a staircase.

A mark that stands for a model is a star; a mark that is one field among a model's many, or a place on the page, is round. Every star is the plots' own star, one shader drawn live in the skies and as a still image wherever HTML needs one, so only its colour, size, and position change. The hero register's role rules carry the frontier star with its rays, and the Timeline's lab standings carry each lab's leader as the frontier star and its next models as plain stars; in the light theme the standings, like the plots, draw solid dots of the provider colour. On the leaderboard and model sheet, a hairline trail leads to the round score mark. The mark glows on charcoal and has a crisp edge on paper.

In the dark sky, Pareto's frontier stars carry rays while the stars below them vary in size with the model's mean score. The selected star flares and its guides show the same values as the readout. The SVG fallback draws each star with a lit centre and a ring in the provider colour. Index-only Timeline models are hollow rings. On paper, solid stars and their dotted guides keep the lab hue but limit lightness so pale marks stay visible. No floating card covers a chart's stars: the model under the pointer is named in the chart's readout.

Spectra traces the Intelligence leader across the domains until the reader points at a model or locates models together. Each trace passes through measured scores in its lab’s colour. A pair gets equal emphasis, including the glow in each lab’s colour in the dark theme. With more than two models, only the model in the readout gets that emphasis and score labels. A dashed line crosses missing results, and an asterisk marks a score with too little evidence to rank. Where the domains scroll, a miniature of the readout model’s range frames the visible columns. Swiping the sky or dragging the frame moves both views together. A domain’s card maps its benchmarks with frontier on the left and baseline on the right whichever weighs more, since Frontier comes before Baseline wherever both are named.

The leaderboard’s Bars view joins the stars in rank order with a single luminous rim, rose at the top through violet to cobalt at the bottom. As in the frontier register, each model’s horizontal line takes on the lab’s colour near its star. Pointing at the name, trail, star or value flares the star and brings the name and value to full contrast across panels. The preview holds as the pointer crosses the gap between the star and the value. Panels narrower than 420px use 32px rows with room for two lines of text. The tap area follows the row so adjacent ranks stay distinct.

The shading behind the ranked stars fades toward the start of the horizontal scale, keeping the lab colours visible along the trails.

Effort draws horizontal trails from the axis to each value. Duels draws leads outward from the centre. Each bar starts at 2px in the lab’s colour and widens to 3px as it brightens towards its star. In the dark theme, a faint halo gathers near the star, leaving the tail clear. Rays mark the highest effort shown in each family and the biggest lead on each side of a duel.

Labs shares the luminous rim and horizontal trails of Bars. Each trail brightens toward the lab’s leading model. Lookback’s arcs catch the light at both stars and fade between them. In both charts, the selected path takes on the lab’s colour. Closely spaced models in Labs use smaller stars until selected so the points remain distinct. Lookback orders the records reached by the top models and search results by release date, newest first. Each record anchors a group of later releases, shown in the order they arrived. The stars sit at their release dates. Pointing at a record lights the group, and pointing along a branch isolates the two releases and reads their dates on the axis. Both figures place the names and scores at the stars.

A name or a nearby star previews a row. Clicking or tapping holds the pick until a click or tap in empty sky. Bars and Pareto also offer an unpin button beside the model’s name. Evenly spaced dots in the lab’s colour connect the star to a short lit tick on each axis. The guides cross other stars without gaps and run beneath the text. Active model names and readings use the theme’s main text colour, including on Spectra. Effort lists settings from highest to lowest, lets the reader pick anywhere on a trail, and keeps the other settings of the same model legible.

In Duels, stars mark wins, rings mark losses and small dots mark draws. An empty slot has no duel. A short violet glint marks the selected cell, and a winning star flares there. The selected pair’s score sits above one light per shared benchmark. Each model’s wins run from its end of the line towards the middle, with tied results in between. Benchmarks go by their full names, each over its result and line, so the lines start beside the centre at every width. A benchmark’s card lights its place on the line.

The Timeline's field points as Pareto's does: a shown name picks its star, as does the nearest star within reach; its guides read both axes. Other stars and names dim unless a pointed Labs row keeps its whole lab lit.

Each Pareto axis carries a box-and-whisker spread mark in the axis's own grey, on the side away from its ticks and labels: hairline whiskers to the lowest and highest model, an outlined quartile box, and a stronger median tick that the median guide carries across the plot to its readout.

Charts name their frontier models on phones as on a desktop. The Pareto plot names its whole frontier, and the Timeline names as many curve models as fit: its leaders and GPT-4 first, then the newest records, each clear of the inset scale anchors, and no two stars by the same name. Those names stand still as the pointer moves: a pointed or selected star keeps its name where it has one, and one left unnamed is named around them. On a phone a name sits in the sky above the frontier, never nearer another named star than its own: a name with no such room drops just under the frontier beside its star, except that the Timeline's remaining curve names give way, keeping its field clear.

Each chart reserves space for the selected model beneath its controls so following the pointer never moves the plot. Pareto, the main Timeline, Effort, Spectra, and Duels share one instrument readout: one line with the model's lab mark and name, its lab and evidence in plain words, then its figures, each value in data type followed by what it measures. Where a chart's only control is its find field, the readout shares the field's line. Figures sit in columns wide enough for their longest values, so a figure never moves as the pointer reads its neighbours. A step from the frontier model before it is set in the frontier's light: Pareto's is the trade in score and resource, and a Timeline record's is its gain over the record it beat, with the days between them. Pareto's evidence is the measured benchmark count, the Timeline's its support with an index-only basis, Effort's the efforts it spans, and Duels' the opponent. Spectra's figures are the domains the model leads, or its standing in the pointed domain, then its strongest and weakest domains; Duels' are the record, the median lead, and the shared benchmarks. The two sky plots, Pareto and the main Timeline, name their stars in the same semibold text face. Tapping a Pareto star pins it, and the unpin button beside the name clears it. At rest Pareto shows the highest scoring frontier model, and the Timeline the picked model or else the newest record. The Bars view and the Timeline's evidence panel keep a plain readout: the name, then facts in plain words. A replay control sweeps the window from start to end in eleven seconds: models appear as their release dates pass, the record frontier draws itself to the date reached, and the readout follows each new record. The axes hold still, reduced motion steps through still frames, and changing the window or preset stops it.

Scores have one model: the backend score contract is the source of truth for Intelligence, Agentic, Speed, and Value, charts translate it only in their star-mark geometry, and the sky maps it through its own adapter.

### Model sheet

A model's full catalogue entry opens as an opaque plane at the viewport's right edge below the header. It is non-modal, so the header and rail stay usable. Leaderboard rows, chart stars, frontier roles, hero stars, and the Timeline entry open it; the URL names it (`model`, `effort`), so a sheet is shareable, and Back, Escape, or its close button return focus to whatever opened it. Choosing another model switches it in place, and a click elsewhere hides it. It slides in from its side and leaves the same way; on phones it rises from the foot of the screen, and pulling its head down closes it.

The sheet measures the model against the leaderboard's own population (collapsed models, or every reasoning variant for a variant) and reuses the table's marks: identity and facts, the four scores on star tracks with rank and support, resources on ratio bars, a frontier-position plot of Intelligence against Cost×, the reasoning efforts as a curve of Intelligence against cost, benchmark evidence in the table's groups with each benchmark behind its primary label's chip, and the latest material change. On wide screens, hovering or focusing a benchmark name opens its card beside the sheet where space allows. At 720px and below, activating a benchmark name expands its details below the result. The details scroll with the sheet and stay out of exported images. Activating the same name again collapses it. Escape closes an open card first. Section titles use the display face above a hairline. Benchmark groups use smaller labels, and field names and column heads stay muted. Its plots draw models as the leaderboard's score star, a solid core with a soft bloom on the lit model, never a chart's ringed mark. Each effort curve is a thin line in the lab’s colour, with the sky tint confined to the background. It places variants as the Pareto chart does, each effort's cost taken from the benchmarks all of the family's efforts share, so a step compares like with like; the readings below the curve follow a star or focused choice, and selecting an effort keeps the plot in view. Each model's choices sit below its own score, cost and change from the previous measured effort. The collapsed choice is the leaderboard's own row.

Every sheet's head opens with a compare search, which lists the models nearest in Intelligence before a name is typed; the model chosen opens beside the current one, the kept model on the left with every row aligned, one frontier plot lighting both stars and one effort plot drawing both curves. The search stays in a comparison, where a choice replaces the model on the right, as opening a model anywhere on the page does; beside it one control swaps the sides, so the other model becomes the one replaced, and Compare, lit, ends the comparison and leaves the right model's sheet. The leaderboard starts one without the sheet: a row under the pointer shows a compare control at the model column's trailing edge, the first model chosen is kept, its row lit, its control lit by the selection star, and its slug giving way to what to do next, and the next model chosen or opened anywhere appears beside it. With a sheet already open the control opens its row's model beside the sheet's, and the kept row's control ends the comparison. A touch screen, which has no pointer to reveal the control, starts from the sheet's search. Each row's better value keeps full ink and states its margin while the other steps back; tokens and descriptive facts mark neither. In Resources, a bar runs from the 1× benchmark median to a bright cap at the model's ratio in its lab's colour. A single sheet sets the blended price between the prices for long sessions and short tasks, with token rates and response speeds in matching rows of three. A comparison gives each model its own column and draws each listed rate, blended price and speed from the corresponding leaderboard column's median, dimming the trailing bar. A comparison's benchmarks are one row each: the two models' star tracks face each other across a small gap at the row's centre and run outward from it in their labs' colours, a star further out the higher the result, to each model's value and its margin where it leads, the trailing star dimmed with its value. No line marks the centre, so the list reads as one column of rows, and the image's two columns are parted only by the gap between them. The tally above the benchmark groups counts each model’s leads on shared benchmarks. The list opens in the table’s groups and order. Lead and Label rearrange it, as each model's leads largest first, then results that read the same and benchmarks only one measured, or by primary label, each label's chip moving from its rows to its group's heading. Group headings show the same counts within each group. On phones these counts and the tally line up under the pinned names. Two efforts of one model are named with their effort in brackets, as a variant's name carries it, wherever the comparison's benchmarks and the image's title name a model, so two headings never read the same. The search suggests partners from the whole snapshot, whatever the dashboard's filters hide, never the two models already shown. The URL's `compare` and `compare-effort` make a comparison shareable, and `compare-by` keeps its benchmarks' arrangement until the comparison ends. A click elsewhere hides the sheet but keeps the kept model, while Escape and close let it go.

Benchmark cards in the table, Duels and model sheets draw one lit edge for the benchmark, the only card that carries a horizon. The top five stand in rows, value and name at the left and a bar in the lab’s colour out to a star on the edge, and every other result in view is a small star on the slope beneath them, so a runaway leader or a crowded top shows in the edge’s shape. Leaders and slope share one linear scale of the results, whose left end starts as far left as the names allow, so distances compare within a card and never between cards. These bars and the leaderboard’s are Effort’s own at the table’s 2px, since a hairline is lost beside the lit edge and a thicker one outweighs its star, and their stars are drawn larger than Effort’s to hold against them. The leaderboard’s bars run level with the table’s small bars, so each row’s line carries on to its star. Pointing at a leader flares its star and dims the other rows, and moving to another benchmark bends the edge into the new shape. A note states how many models in view have a result and the lowest of them. The standard error is stated once among the facts, never as whiskers on the stars. Beneath the edge, the domain bar comes first, then one sentence naming the scores the benchmark counts toward, with its table group at the right: Frontier, Baseline or Index. A benchmark without published leaders keeps the note and drops the edge. When Atlas rescales the results for display, the card explains the difference. A comparison draws no edge and no line from one benchmark to another, since unrelated benchmarks have no order to join.

The sheet is 496px wide, or 880px when comparing. The head's controls take a row above the names at every width, so a name keeps its column's full width; on phones a comparison's Compare control keeps its mark and drops its word, and the single sheet's head folds to mark, name, and actions once the evidence scrolls. The score tracks run beneath the numbers on all screen sizes. Narrow comparisons keep the score and its margin, place resource bars under the values, hide support and drop rank below 350px. Each benchmark name sits above the two results to leave room for their tracks.

### Image exports

Every image export is 1200px wide, or 1440px for a comparison card, rendered at twice that resolution so text stays sharp. Each is laid out at that width whatever the screen, its plots redrawn to match, so an image saved from a phone matches one saved from a desktop. A region capture holds its heading and figure without the plane's decorative edge, shadow, border, or rounding; captions, evidence disclosures, actions, and other interactive parts stay out and leave no gap. The model card is laid out wide, with the identity across the top, facts, scores, and resources beside the two plots, and benchmark groups in columns below, where a benchmark's name too long for its column takes a second line, since an image has no hover to give a cut name back.

### Hero sky

Each displayed model family has one star. Release order runs left to right, with more room for recent launches and distinct positions for models released on the same day. Height blends Intelligence with its percentile to separate scores in the middle of the field. Size still follows Intelligence alone. The full catalogue sets both scales, so filtering keeps the remaining stars in place. Stars carry their provider's tint, and filter changes redraw the sky from the displayed models.

The sky carries no key or legend. Pointing at a star or its name lights the star and shows the model's name, provider, release date and Intelligence in the open sky on the left. The matching register row responds to the same selection. Hovering or focusing a register entry lights its star and name in turn. Stars and visible names open the model sheet, with the register providing a keyboard and touch target for each frontier model.

Frontier role stars carry rays and a small mixed-case name. Names stay clear of the other frontier stars, each other, the title and the register, and fade as the camera scopes in. A name with no room gives way. Touch phones keep the sky clear of labels and show the names in the register.

### Methodology

The documentation sits under a still CSS sky, sparse stars over the dashboard's night gradient with a faint dawn at the top, in both themes. The title uses the shared region style on the sky and balances across lines when it wraps. One opaque charcoal plane holds the bar, the contents, and the Markdown text, so reading stays on one surface. The bar is the only thing pinned over the text: under the title it says what the page covers, and once the title has scrolled away it names the page, section, and subsection being read as links, beside a way back to the leaderboard. Headings scroll with their text. Document tables read in the body face under measurement-label headers, which stay beneath the bar while a table that fits its column is read, and prose, tables, and figures share both edges. Inline math is set at 1.1em, matching the text's x-height, and display formulas a step under it so long ones fit.

The contents are one list of every page in reading order. The current page's sections open beneath its name, and only the section being read opens its subsections, so the list stays about one window tall. Its outline is the rail's flight path turned vertical, with one star gliding with the scroll. From 720px the contents sit beside the text, and the reader's choice to hide them carries across documents and gives their space to the text within the same frame. On phones the whole bar names the current section and opens the contents over the full screen, so dismissing them leaves the passage where it was. Each page ends on the previous and next pages with what they cover.

On phones display formulas drop their side padding and step down to 90% so fewer scroll sideways. Narrow parameter tables pair each name with its value above a full-width explanation. Wide equations, tables and figures fade at the edges that still have content to scroll into view. Figures shrink to the column's width, and a tap opens one full-screen at three quarters of its size, its labels at about the caption size, scrolling sideways; a phone turned sideways shows it whole.

## Do's and Don'ts

### Do:

- **Do** keep provider colours and icons on every model mark, in both themes.
- **Do** keep analytical copy in the planes factual and explicit about how values map to marks; only the hero sky's mapping stays implicit.
- **Do** give every dashboard region the shared content width.
- **Do** preserve the wide leaderboard, chart axes, the frontier register, both themes, and one sky drawn from the displayed models.

### Don't:

- **Don't** add a key, legend, or explanatory caption to the hero, or name stars beyond the frontier roles.
- **Don't** let a redesign or loading optimization expose an unfinished frame. Check a cold load with delayed rankings, a direct chart link and a graphics reset in Firefox. Watch the first visible frame as well as the settled result.
- **Don't** sweep the opening in one direction or make the rim's light follow the stars as they light.
- **Don't** restyle the horizon with glints, floating airglow arcs, limb bands, or banded stipple.
- **Don't** pan the whole sky with the pointer; pointer effects stay local to nearby stars.
- **Don't** mark models with rings, sights, or reticles, change the cursor to a crosshair, or follow it with a plain white circle.
- **Don't** tint planes toward the sky, let the sky show through data, or trade table and chart density for decorative whitespace.
- **Don't** use horizon colours to identify a model or provider, replace provider identity with one accent colour, or give role text generic blue or a selected-row wash.
