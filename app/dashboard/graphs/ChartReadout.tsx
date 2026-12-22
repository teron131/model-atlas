"use client";

/** A fixed-height readout keeps the plot still while the highlighted model changes. Charts can show either short facts or aligned figures. */

import { ArrowUpRight, PinOff } from "lucide-react";
import { createContext, Fragment, useContext, useId } from "react";
import { createPortal } from "react-dom";

import { useMediaQuery } from "../../shared/use-media-query";
import { COMPACT_CHART_MEDIA_QUERY } from "./use-chart-layout";

import styles from "./graphs.module.css";
import instrument from "./readout.module.css";

/** The place beside a section's name where its chart's readout stands on wide screens; `null` outside a section. */
export const SectionReading = createContext<HTMLElement | null>(null);

type ReadoutModel = {
  name: string;
  logo: string;
  /** Historical models can be absent from the current snapshot and have no sheet to open. */
  open?: () => void;
  unpin?: () => void;
};

export type ReadoutEntry = ReadoutModel & { facts: readonly string[] };

export function ChartReadout({ label, entry }: { label: string; entry: ReadoutEntry | null }) {
  return (
    <div className={styles.readout} aria-live="polite" aria-label={label}>
      {entry == null ? null : <ReadoutLine entry={entry} />}
    </div>
  );
}

/** Words set in full on a wide plane and in their short form beneath the compact breakpoint, where an empty short form drops them. */
type Words = string | { full: string; short: string };

/** A measured value with what it measures; a step is the change from the model before it, set in the frontier's light. */
export type ReadoutFigure = { value: string; label: Words; step?: true };

/**
 * A model's figures: its name and lab with its evidence, then each figure's value in data type with what it measures beside it.
 * On a wide screen they stand beside the section's name; a phone sets them over the plot.
 * Each chart sets `--readout-figures` (and `--readout-compact-figures` on phones) through `className`, columns wide enough for its longest values, so a figure never moves as the pointer reads its neighbours.
 */
export function InstrumentReadout({
  label,
  name,
  logo,
  detail,
  figures,
  open,
  unpin,
  className,
}: ReadoutModel & {
  label: string;
  detail: readonly Words[];
  figures: readonly ReadoutFigure[];
  className?: string;
}) {
  const detailId = useId();
  const besideName = useContext(SectionReading);
  const compact = useMediaQuery(COMPACT_CHART_MEDIA_QUERY);
  const identity = (
    <>
      {logo ? <img className="provider-logo" src={logo} alt="" width={22} height={22} /> : null}
      <strong className={instrument.name}>
        <span>{name}</span>
        {open && <ArrowUpRight aria-hidden="true" size={14} />}
      </strong>
      <span id={detailId} className={instrument.detail}>
        {detail.map((words, index) => (
          <Fragment key={index}>
            {index > 0 ? " · " : null}
            <WordsFor words={words} />
          </Fragment>
        ))}
      </span>
    </>
  );
  const readout = (
    <div
      className={className == null ? instrument.readout : `${instrument.readout} ${className}`}
      aria-label={label}
      aria-live="polite"
    >
      <div className={instrument.identity}>
        {open == null ? (
          <div className={instrument.model} title={name}>
            {identity}
          </div>
        ) : (
          <button
            className={instrument.model}
            type="button"
            aria-haspopup="dialog"
            aria-label={`Show details for ${name}`}
            aria-describedby={detailId}
            title={name}
            onClick={open}
          >
            {identity}
          </button>
        )}
        {unpin && <UnpinModel name={name} unpin={unpin} />}
      </div>
      <div className={instrument.figures}>
        {figures.map((figure, index) => (
          <span
            key={index}
            className={figure.step ? `${instrument.figure} ${instrument.step}` : instrument.figure}
          >
            <strong>{figure.value}</strong>
            <WordsFor words={figure.label} titled />
          </span>
        ))}
      </div>
    </div>
  );
  return besideName == null || compact ? readout : createPortal(readout, besideName);
}

/** `titled` names the words in full on hover, for a column narrow enough to cut them short. */
function WordsFor({ words, titled = false }: { words: Words; titled?: boolean }) {
  const full = typeof words === "string" ? words : words.full;
  const title = titled ? full : undefined;
  if (typeof words === "string") return <span title={title}>{words}</span>;
  return (
    <>
      <span className={instrument.full} title={title}>
        {words.full}
      </span>
      {words.short === "" ? null : (
        <span className={instrument.short} title={title}>
          {words.short}
        </span>
      )}
    </>
  );
}

function UnpinModel({ name, unpin }: { name: string; unpin: () => void }) {
  return (
    <button
      type="button"
      className={styles.unpin}
      aria-label={`Unpin ${name}`}
      title="Unpin model"
      onClick={unpin}
    >
      <PinOff aria-hidden="true" size={16} />
    </button>
  );
}

function ReadoutLine({ entry }: { entry: ReadoutEntry }) {
  return (
    <>
      {entry.logo ? (
        <img
          className={`provider-logo ${styles.readoutLogo}`}
          src={entry.logo}
          alt=""
          width={14}
          height={14}
        />
      ) : null}
      {entry.open == null ? (
        <strong className={styles.readoutName} title={entry.name}>
          {entry.name}
        </strong>
      ) : (
        <button
          type="button"
          className={styles.readoutOpen}
          aria-haspopup="dialog"
          aria-label={`Show details for ${entry.name}`}
          title={entry.name}
          onClick={entry.open}
        >
          <strong className={styles.readoutName}>{entry.name}</strong>
          <ArrowUpRight aria-hidden="true" />
        </button>
      )}
      {entry.unpin && <UnpinModel name={entry.name} unpin={entry.unpin} />}
      <span className={styles.readoutFacts}>
        {entry.facts.map((fact, index) => (
          <Fragment key={index}>
            {index > 0 ? " " : null}
            <span>{index < entry.facts.length - 1 ? `${fact} ·` : fact}</span>
          </Fragment>
        ))}
      </span>
    </>
  );
}
