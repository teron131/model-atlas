"use client";

/** The provider mark beside a model's name in a table row or the sheet, which keeps its slot when there is no image or it fails to load. */

import { useState } from "react";

import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import { modelLogo } from "./model-display";

export function ProviderLogo({ model }: { model: ModelAtlasModel }) {
  const [hidden, setHidden] = useState(false);
  const logoSrc = modelLogo(model);
  if (hidden || !logoSrc) return <span className="provider-logo provider-logo-empty" />;
  return (
    <img
      className="provider-logo"
      src={logoSrc}
      alt=""
      width={32}
      height={32}
      loading="lazy"
      decoding="async"
      onError={() => setHidden(true)}
    />
  );
}
