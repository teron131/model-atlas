/** The small marks a value or a control carries across the dashboard: the score track, the ratio bar, input modalities, and the screenshot icon. Their layout is in table.css. */

import { AudioLines, Camera, FileText, Image as ImageSymbol, Video } from "lucide-react";
import type { CSSProperties } from "react";

import { clamp } from "../../../src/model-atlas/math-utils";
import { ratioTrackStyle } from "./resource-ratio";

export function ScreenshotIcon() {
  return <Camera aria-hidden="true" />;
}

function TextInputIcon() {
  return <FileText aria-hidden="true" />;
}

function ImageInputIcon() {
  return <ImageSymbol aria-hidden="true" />;
}

function AudioInputIcon() {
  return <AudioLines aria-hidden="true" />;
}

function VideoInputIcon() {
  return <Video aria-hidden="true" />;
}

const inputModalities = [
  { key: "text", label: "text", Icon: TextInputIcon },
  { key: "image", label: "image", Icon: ImageInputIcon },
  { key: "audio", label: "audio", Icon: AudioInputIcon },
  { key: "video", label: "video", Icon: VideoInputIcon },
] as const;

/** The input modalities as one mark each, dimmed where the model lacks it, read aloud as `prefix` and the available list. */
export function ModalityIcons({
  inputs,
  prefix = "",
}: {
  inputs: string[] | undefined;
  prefix?: string;
}) {
  const available = new Set((inputs ?? []).map((input) => input.toLowerCase()));
  const label = `${prefix}${
    inputModalities
      .filter(({ key }) => available.has(key))
      .map(({ label }) => label)
      .join(", ") || "none"
  }`;
  return (
    <span className="modality-icons" title={label}>
      <span className="visually-hidden">{label}</span>
      {inputModalities.map(({ Icon, key, label }) => (
        <span
          key={key}
          className={`modality-icon ${available.has(key) ? "" : "unavailable"}`}
          title={`${label} input is ${available.has(key) ? "available" : "unavailable"}`}
          aria-hidden="true"
        >
          <Icon />
        </span>
      ))}
    </span>
  );
}

/** The median-relative bar for a drawable ratio, in the row's provider colour unless `color` gives one. */
export function RatioTrack({ ratio, color }: { ratio: number; color?: string }) {
  const style: CSSProperties & { "--row-provider"?: string } =
    color == null ? ratioTrackStyle(ratio) : { ...ratioTrackStyle(ratio), "--row-provider": color };
  return (
    <span
      className="ratio-track"
      data-below={ratio < 1 || undefined}
      style={style}
      aria-hidden="true"
    />
  );
}

/** The 0–100 score track with the provider star at `score`, drawn in `color`. */
export function ScoreMeter({ score, color }: { score: number; color: string | undefined }) {
  return <span className="score-meter" style={scoreMeterStyle(score, color)} aria-hidden="true" />;
}

export function scoreMeterStyle(
  score: number,
  color: string | undefined,
): CSSProperties & { "--score": string; "--score-color": string | undefined } {
  return {
    "--score": String(clamp(score, 0, 100)),
    "--score-color": color,
  };
}
