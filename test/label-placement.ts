/** Verify measured label bounds, dense-family readability, and deterministic chart placement. */

import assert from "node:assert/strict";

import {
  boxesMeet,
  calloutLabelPlacements,
  NAME_CLEARANCE,
  placeInSky,
} from "../app/dashboard/graphs/plot/label-placement";

const labels = [
  { key: "low", label: "Low", cx: 25, cy: 130, radius: 5 },
  { key: "medium", label: "Medium", cx: 90, cy: 65, radius: 5 },
  { key: "high", label: "High", cx: 140, cy: 62, radius: 5 },
  { key: "xhigh", label: "Xhigh", cx: 195, cy: 59, radius: 5 },
  { key: "max", label: "Max", cx: 250, cy: 56, radius: 5 },
].map((label, index) => ({
  ...label,
  size: { width: label.label.length * 8, ascent: 12, descent: 4 },
  priority: 5 - index,
}));
const bounds = { left: 0, right: 280, top: 0, bottom: 170 };
const inputs = {
  labels,
  obstacles: labels,
  bounds,
  segments: labels.slice(1).map((label, index) => ({
    x1: labels[index]!.cx,
    y1: labels[index]!.cy,
    x2: label.cx,
    y2: label.cy,
  })),
};
const positions = calloutLabelPlacements(inputs);
assert.deepEqual(
  positions,
  calloutLabelPlacements(inputs),
  "Identical hover-family states must retain the same label positions",
);
const boxes = labels.map((label) => {
  const position = positions.get(label.key)!;
  assert.ok(position, "Every highlighted variant must retain its label");
  const box = {
    left: position.x,
    right: position.x + label.size.width,
    top: position.y - label.size.ascent,
    bottom: position.y + label.size.descent,
  };
  assert.ok(
    box.left >= bounds.left &&
      box.right <= bounds.right &&
      box.top >= bounds.top &&
      box.bottom <= bounds.bottom,
    "Measured text must stay inside the chart",
  );
  return box;
});
for (let i = 0; i < boxes.length; i++) {
  for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]!,
      b = boxes[j]!;
    assert.ok(
      a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
      "Readable family labels must not overlap",
    );
  }
}
const adjacent = calloutLabelPlacements({ labels: [labels[2]!], obstacles: [labels[2]!], bounds });
assert.equal(
  adjacent.get("high")?.line,
  undefined,
  "An immediately adjacent label should not need a leader",
);

// The lower-left callout must not route through the upper-left model's marker.
const crowded = (
  [
    [94, 82],
    [165, 103],
    [197, 141],
    [97, 128],
  ] as const
).map(([cx, cy], index) => ({
  key: String(index),
  label: `Model variant ${index}`,
  cx,
  cy,
  radius: 6,
  size: { width: 140, ascent: 14, descent: 4 },
}));
const routed = calloutLabelPlacements({
  labels: crowded,
  obstacles: crowded,
  bounds: { left: 0, right: 450, top: 0, bottom: 260 },
});
for (const label of crowded) {
  const line = routed.get(label.key)?.line;
  if (!line) continue;
  for (const point of crowded.filter((point) => point.key !== label.key)) {
    const dx = line.x2 - line.x1,
      dy = line.y2 - line.y1;
    const projection = Math.max(
      0,
      Math.min(1, ((point.cx - line.x1) * dx + (point.cy - line.y1) * dy) / (dx * dx + dy * dy)),
    );
    const distance = Math.hypot(
      point.cx - line.x1 - projection * dx,
      point.cy - line.y1 - projection * dy,
    );
    assert.ok(
      distance >= point.radius + 5,
      "A leader must leave clearance around an unrelated model's marker",
    );
  }
}

// Full names in this cluster must not run a leader through another label.
const fullNames = (
  [
    [97, 107],
    [174, 128],
    [52, 104],
    [56, 67],
    [170, 127],
  ] as const
).map(([cx, cy], index) => ({
  key: String(index),
  label: `Full model name ${index}`,
  cx,
  cy,
  radius: 7,
  size: { width: 180, ascent: 14, descent: 4 },
}));
const fullPlacements = calloutLabelPlacements({
  labels: fullNames,
  obstacles: fullNames,
  bounds: { left: 0, right: 500, top: 0, bottom: 300 },
});
for (const owner of fullNames) {
  const line = fullPlacements.get(owner.key)?.line;
  if (!line) continue;
  for (const other of fullNames.filter((label) => label.key !== owner.key)) {
    const box = fullPlacements.get(other.key)!;
    let enter = 0,
      leave = 1;
    for (const [origin, delta, min, max] of [
      [line.x1, line.x2 - line.x1, box.x - 3, box.x + other.size.width + 3],
      [line.y1, line.y2 - line.y1, box.y - other.size.ascent - 3, box.y + other.size.descent + 3],
    ] as const) {
      if (Math.abs(delta) < 1e-8) {
        if (origin < min || origin > max) {
          enter = 2;
          break;
        }
      } else {
        const a = (min - origin) / delta,
          b = (max - origin) / delta;
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      }
    }
    assert.ok(enter > leave, "Full-name callouts must not route a leader through another label");
  }
}

// Corner captions reserve their full area, including against callout leaders.
const corner = { left: 0, right: 100, top: 0, bottom: 32 };
const cornerLabel = {
  key: "corner",
  label: "Top model",
  cx: 75,
  cy: 48,
  radius: 7,
  size: { width: 90, ascent: 12, descent: 4 },
};
const cornerPlacement = calloutLabelPlacements({
  bounds,
  labels: [cornerLabel],
  obstacles: [cornerLabel],
  reservedBoxes: [corner],
}).get("corner")!;
assert.ok(cornerPlacement);
assert.ok(cornerPlacement.x >= corner.right || cornerPlacement.y - 12 >= corner.bottom);
if (cornerPlacement.line) {
  const line = cornerPlacement.line;
  for (let step = 0; step <= 100; step++) {
    const x = line.x1 + ((line.x2 - line.x1) * step) / 100;
    const y = line.y1 + ((line.y2 - line.y1) * step) / 100;
    assert.ok(x > corner.right || y > corner.bottom || x < corner.left || y < corner.top);
  }
}

// A label whose every position crosses reserved space still gets a place instead of failing the layout.
const boxedLabel = { ...cornerLabel, key: "boxed", cx: 140, cy: 85 };
const boxedPlacement = calloutLabelPlacements({
  bounds,
  labels: [boxedLabel],
  obstacles: [boxedLabel],
  reservedBoxes: [bounds],
}).get("boxed");
assert.ok(boxedPlacement);

// Names set around a frontier keep the name clearance from reserved text, and a frontier that rises to the left is named as the mirror image of one that rises to the right.
const sky = { left: 0, right: 300, top: 0, bottom: 200 };
const skySize = { width: 80, ascent: 8, descent: 2 };
const skyStars = [
  { key: "early", cx: 60, cy: 150 },
  { key: "middle", cx: 150, cy: 100 },
  { key: "late", cx: 240, cy: 50 },
].map((star) => ({ ...star, label: star.key, size: skySize, radius: 2 }));
const horizon = skyStars.slice(1).map((star, index) => ({
  x1: skyStars[index]!.cx,
  y1: skyStars[index]!.cy,
  x2: star.cx,
  y2: star.cy,
}));
const clearance = NAME_CLEARANCE.compact;
const skyRequest = { labels: skyStars, bounds: sky, segments: horizon, clearance };
const textBox = ({ x, y }: { x: number; y: number }) => ({
  left: x,
  right: x + skySize.width,
  top: y - skySize.ascent,
  bottom: y + skySize.descent,
});
const unreserved = placeInSky({ ...skyRequest, rises: "right" });
const reservedText = textBox(unreserved.get("middle")!);
const nearReserved = (placements: ReturnType<typeof placeInSky>) =>
  [...placements.values()].filter((placement) => {
    const { left, right, top, bottom } = textBox(placement);
    return boxesMeet(
      {
        left: left - clearance.x,
        right: right + clearance.x,
        top: top - clearance.y,
        bottom: bottom + clearance.y,
      },
      reservedText,
    );
  });
const risingRight = placeInSky({ ...skyRequest, reserved: [reservedText], rises: "right" });
assert.equal(risingRight.size, skyStars.length, "Every frontier star must keep its name");
assert.deepEqual(nearReserved(risingRight), [], "Names must keep clear of reserved text");
const mirror = (x: number) => sky.left + sky.right - x;
const risingLeft = placeInSky({
  ...skyRequest,
  labels: skyStars.map((star) => ({ ...star, cx: mirror(star.cx) })),
  segments: horizon.map((segment) => ({
    ...segment,
    x1: mirror(segment.x1),
    x2: mirror(segment.x2),
  })),
  reserved: [
    { ...reservedText, left: mirror(reservedText.right), right: mirror(reservedText.left) },
  ],
  rises: "left",
});
for (const { key } of skyStars) {
  const right = risingRight.get(key)!;
  const left = risingLeft.get(key)!;
  assert.equal(left.x, mirror(right.x + skySize.width), `${key} must mirror across the plot`);
  assert.equal(left.y, right.y, `${key} must keep its height when mirrored`);
}

// A name never sits nearer another named star than its own: where a steep frontier meets the plot's edge and the sky beside a star has no room, its name drops beside its own star rather than hang over its neighbour's.
const edge = { left: 40, right: 350, top: 160, bottom: 500 };
const edgeStars = [
  { key: "edge", label: "Hy4 flash", cx: 66, cy: 423 },
  { key: "neighbour", label: "Muse Ember 1.1", cx: 82, cy: 365 },
  { key: "far", label: "GPT-6.2 Sol", cx: 198, cy: 273 },
].map((star) => ({
  ...star,
  radius: 3,
  size: { width: star.label.length * 6.6, ascent: 8, descent: 3 },
}));
const edgeRim = [
  { x: 40, y: 442 },
  ...edgeStars.map(({ cx, cy }) => ({ x: cx, y: cy })),
  { x: 350, y: 240 },
];
const edgePlacements = placeInSky({
  labels: edgeStars,
  bounds: edge,
  segments: edgeRim.slice(1).map((end, index) => ({
    x1: edgeRim[index]!.x,
    y1: edgeRim[index]!.y,
    x2: end.x,
    y2: end.y,
  })),
  rises: "right",
  clearance,
});
const gapTo = (
  x: number,
  y: number,
  box: { left: number; right: number; top: number; bottom: number },
) => Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
for (const star of edgeStars) {
  const { x, y } = edgePlacements.get(star.key)!;
  const box = {
    left: x,
    right: x + star.size.width,
    top: y - star.size.ascent,
    bottom: y + star.size.descent,
  };
  for (const other of edgeStars)
    assert.ok(
      gapTo(star.cx, star.cy, box) <= gapTo(other.cx, other.cy, box),
      `${star.label} must sit nearer its own star than ${other.label}'s`,
    );
}

// A name that may give way and finds no room in the sky near its star is left out, lowest priority first, while one that may not drops beneath the horizon.
const stacked = ["kept", "second", "dropped"].map((key, index) => ({
  key,
  label: key,
  cx: 150 + index * 2,
  cy: 40,
  radius: 2,
  priority: 3 - index,
  size: skySize,
}));
const stackedRequest = {
  bounds: sky,
  segments: [{ x1: 0, y1: 42, x2: 300, y2: 42 }],
  rises: "right" as const,
  clearance,
};
const yielding = placeInSky({
  ...stackedRequest,
  labels: stacked.map((label) => ({ ...label, mayGiveWay: true })),
});
assert.deepEqual(
  [...yielding.keys()].sort(),
  ["kept", "second"],
  "The lowest-priority name gives way",
);
assert.equal(
  placeInSky({ ...stackedRequest, labels: stacked }).size,
  stacked.length,
  "A name that may not give way keeps its place",
);
