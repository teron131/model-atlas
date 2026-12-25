/** The mark each published score carries wherever it is named, on the dashboard and in the methodology pages. */

import { BrainCircuit, CircleDollarSign, Zap } from "lucide-react";
import type { ComponentType } from "react";
import { RiRobot3Line } from "react-icons/ri";

import type { ModelAtlasScoreKey } from "../../src/model-atlas/stats/types";

export function BrainIcon() {
  return <BrainCircuit aria-hidden="true" />;
}

function BotIcon() {
  return <RiRobot3Line aria-hidden="true" style={{ fill: "currentColor", stroke: "none" }} />;
}

function LightningIcon() {
  return <Zap aria-hidden="true" />;
}

function DollarIcon() {
  return <CircleDollarSign aria-hidden="true" />;
}

export const SCORE_ICONS = {
  intelligence: BrainIcon,
  agentic: BotIcon,
  speed: LightningIcon,
  value: DollarIcon,
} as const satisfies Record<ModelAtlasScoreKey, ComponentType>;
