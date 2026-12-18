"use client";

/** The frontier sky maps the filtered models. The finder and frontier roles open sheets across the full snapshot. */

import { RotateCcw, Search, X } from "lucide-react";
import dynamic from "next/dynamic";
import {
  type CSSProperties,
  memo,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import { canonicalModelKey } from "../../../src/model-atlas/identity/normalization";
import { SCORE_ICONS } from "../../shared/DashboardMarks";
import { SkyStar } from "../graphs/plot/SkyPlot";
import { openModelSheet } from "../model-sheet/open";
import { ResearchLinks } from "../ResearchRegions";
import { modelCount } from "../shared/model-display";
import {
  catalogSuggestions,
  ModelSuggestionList,
  modelSuggestionRow,
  SuggestionField,
  useModelSuggestions,
} from "../shared/ModelSuggestions";
import { formatCost, formatRefreshDate, formatScore } from "../table/format";
import {
  type SignatureMetric,
  signatureModels,
  type SignaturePopulation,
  signatureStars,
} from "./models";
import type { SkyStar as ModelStar } from "./sky-scene";

import styles from "./signature.module.css";

// Server-render the field's markup so its graphics chunk loads with the page; WebGL still starts only in the client effect.
// Keep a separate loading boundary so the dashboard can hydrate while the graphics module loads.
const FrontierField = dynamic(
  () => import("./FrontierField").then((module) => module.FrontierField),
  { loading: () => null },
);

const FINDER_ID = "horizon-finder";

export function ModelSearchButton() {
  return (
    <button
      type="button"
      className="header-icon-button"
      aria-label="Find a model"
      title="Find a model"
      popoverTarget={FINDER_ID}
    >
      <Search aria-hidden="true" />
    </button>
  );
}

/** The fixed sky layers share the dashboard's stacking context so the header and every research plane stay above them. */
export const ModelSignature = memo(function ModelSignature({
  loading,
  retry,
  ...population
}: SignaturePopulation & { loading: boolean; retry: (() => Promise<void>) | null }) {
  const heroRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const finderRef = useRef<HTMLDivElement>(null);
  // Keep the last reading during fade-out while releasing the matching row immediately.
  const [{ star: inspected, visible }, inspect] = useReducer(
    (previous: { star: ModelStar | null; visible: boolean }, star: ModelStar | null) => ({
      star: star ?? previous.star,
      visible: star != null,
    }),
    { star: null, visible: false },
  );
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [horizon, setHorizon] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const count = useMemo(() => modelCount(population.referenceModels), [population.referenceModels]);
  const suggestions = useMemo(
    () => catalogSuggestions(population.referenceModels, query),
    [population.referenceModels, query],
  );
  const finder = useModelSuggestions("horizon-suggestions", suggestions, (model) => {
    finderRef.current?.hidePopover();
    openModelSheet(model);
  });
  const preview = finder.listOpen ? suggestions[finder.listProps.active] : null;
  const highlighted = preview == null ? focusKey : canonicalModelKey(preview);
  const signatureModelRows = useMemo(
    () =>
      signatureModels(population.referenceModels).map((model) => ({
        ...model,
        metric: selectionMetricPresentation(model.metric),
      })),
    [population.referenceModels],
  );
  const stars = useMemo(
    () =>
      signatureStars(
        population.models,
        population.referenceModels,
        new Map(signatureModelRows.map((model) => [model.family, model.name])),
      ),
    [population.models, population.referenceModels, signatureModelRows],
  );

  // Both the static sky and the canvas put the apex at the foot of the title, in document coordinates.
  useLayoutEffect(() => {
    const hero = heroRef.current;
    const title = titleRef.current;
    if (hero == null || title == null) return;
    const measure = () =>
      setHorizon(Math.round(title.getBoundingClientRect().bottom + window.scrollY));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(hero);
    for (const row of Array.from(hero.children)) observer.observe(row);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={heroRef}
      className={styles.signature}
      style={horizon == null ? undefined : ({ "--horizon": `${horizon}px` } as CSSProperties)}
      aria-labelledby="model-signature-title"
    >
      <div className={styles.atmosphere} aria-hidden="true" />
      <div className={styles.grain} aria-hidden="true" />
      <FrontierField
        stars={loading ? null : stars}
        focusKey={highlighted}
        onInspect={inspect}
        horizon={horizon}
        heroRef={heroRef}
        onSelectStar={(family) => {
          const model = population.referenceModels.find(
            (candidate) => canonicalModelKey(candidate) === family,
          );
          if (model != null) openModelSheet({ ...model, reasoning_effort: null });
        }}
      />
      {inspected && (
        <div className={styles.starReadout} data-visible={visible} aria-hidden="true">
          <span>
            {inspected.provider}
            <span className={styles.releaseDate}>
              {formatRefreshDate(inspected.releaseEpochSeconds)}
            </span>
          </span>
          <strong>{inspected.name}</strong>
          <span>
            Intelligence <b>{formatScore(inspected.intelligence)}</b>
          </span>
        </div>
      )}
      <h2 ref={titleRef} id="model-signature-title" className={styles.title}>
        <span className={styles.titleWord}>Horizon</span>
      </h2>
      <div
        id={FINDER_ID}
        ref={finderRef}
        className={styles.finder}
        popover="auto"
        onToggle={(event) => {
          if (event.newState === "open") event.currentTarget.querySelector("input")?.focus();
          else {
            finder.hide();
            setQuery("");
          }
        }}
      >
        <SuggestionField
          className={styles.fieldLabel}
          iconSize={18}
          aria-label="Search all models"
          placeholder={`Search all ${count} models`}
          suggestion={finder}
          value={query}
          onQueryChange={setQuery}
          showOnFocus
        />
        <button
          className="header-icon-button"
          type="button"
          aria-label="Close search"
          popoverTarget={FINDER_ID}
          popoverTargetAction="hide"
        >
          <X aria-hidden="true" />
        </button>
        <ModelSuggestionList
          suggestion={finder}
          describe={modelSuggestionRow}
          empty="No matches. Try another model or lab."
        />
      </div>
      {signatureModelRows.length === 0 ? (
        <div className={styles.status}>
          {retry != null ? (
            <div role="alert">
              Rankings unavailable
              <button type="button" onClick={() => void retry()}>
                <RotateCcw size={15} aria-hidden="true" />
                Try again
              </button>
            </div>
          ) : (
            <p role="status">{loading ? "Loading rankings…" : "No models in this snapshot."}</p>
          )}
        </div>
      ) : (
        <ol className={styles.register} aria-label="Frontier roles">
          {signatureModelRows.map((model) => (
            <li
              className={styles.registerItem}
              key={model.family}
              style={
                {
                  "--provider": model.color,
                  "--score": `${model.metric.primary.value}%`,
                } as CSSProperties
              }
              data-focused={(visible ? inspected?.key : highlighted) === model.family}
              onPointerEnter={() => setFocusKey(model.family)}
              onPointerLeave={() => setFocusKey(null)}
            >
              <button
                type="button"
                className={styles.registerOpen}
                aria-label={`Show details for ${model.name}, ${model.role}`}
                aria-description={model.metric.accessible}
                title={model.metric.accessible}
                aria-haspopup="dialog"
                onClick={() => openModelSheet(model.sheet)}
                onFocus={() => setFocusKey(model.family)}
                onBlur={() => setFocusKey(null)}
              />
              <span className={styles.registerModel}>
                <span className={styles.registerIcon} aria-hidden="true">
                  {model.logo ? <img src={model.logo} alt="" width={18} height={18} /> : null}
                </span>
                <strong>{model.name}</strong>
              </span>
              <span className={styles.registerDetails}>
                <span className={styles.registerRole}>{model.role}</span>
                <span className={styles.registerExtras} aria-hidden="true">
                  {model.metric.secondary.map((score) => (
                    <RegisterScore key={score.kind} {...score} />
                  ))}
                  {model.metric.price != null ? (
                    <span className={styles.registerPrice}>{model.metric.price}/1M</span>
                  ) : null}
                </span>
              </span>
              <span className={styles.trail}>
                <SkyStar color={model.color} role="frontier" className={styles.registerStar} />
              </span>
              <RegisterScore {...model.metric.primary} />
            </li>
          ))}
        </ol>
      )}
      {signatureModelRows.length > 0 && <ResearchLinks />}
    </section>
  );
});

const METRIC_SCORES = [
  ["intelligence", "Intelligence"],
  ["agentic", "Agentic"],
  ["value", "Value"],
] as const;

function RegisterScore({ kind, text }: { kind: (typeof METRIC_SCORES)[number][0]; text: string }) {
  const Icon = SCORE_ICONS[kind];
  return (
    <span className={styles.registerScore} aria-hidden="true">
      <Icon />
      {text}
    </span>
  );
}

/** Keep the register's visual metric and its accessible label on one score-and-price presentation. */
function selectionMetricPresentation(metric: SignatureMetric) {
  const scores = METRIC_SCORES.flatMap(([kind, label]) => {
    const score = metric[kind];
    return score == null ? [] : [{ kind, label, value: score, text: score.toFixed(1) }];
  });
  const accessible = scores.map(({ label, text }) => `${label} ${text}`).join(" · ");
  const price = metric.price == null ? undefined : formatCost(metric.price);
  return {
    primary: scores[0]!,
    secondary: scores.slice(1),
    price,
    accessible:
      price == null ? accessible : `${accessible} · Blended price ${price} per million tokens`,
  };
}
