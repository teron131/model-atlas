"use client";

/** One fixed WebGL layer renders the frontier sky behind the dashboard and runs its scroll-driven camera. */

import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { clamp01, smoothstep } from "../../../src/model-atlas/math-utils";
import { readSkyClock, restartSkyClock, skyPixelRatio } from "../shared/sky-light";
import {
  CAMERA_DISTANCE,
  createSky,
  FIELD_OF_VIEW,
  type SkyFrame,
  type SkyLabel,
  type SkyStar,
  skyUnitsPerPixel,
} from "./sky-scene";

import styles from "./signature.module.css";

const INTRO_SECONDS = 3.6;
// Let wheel steps settle over a few frames without dragging the sky behind a jump to another region.
const CAMERA_EASE = 0.065;
// Half the space a named star's rays occupy on screen, and the gap between those rays and its name.
const STAR_CLEARANCE = 12;
const LABEL_GAP = 5;
const LABEL_HEIGHT = 12;
// The clear sky names keep around each other, beside and above; a crowded sky settles for the tighter room before it leaves a name out.
const LABEL_ROOM = [
  { beside: 22, above: 9 },
  { beside: 8, above: 3 },
] as const;
// Names keep this far inside the window's sides and the hero's top.
const LABEL_EDGE = 8;
// The share of a title line's box above its capitals, which a name may enter.
const TITLE_HEADROOM = 0.14;
// How close the pointer must come to a star to identify it, and how far into the scroll stars stay explorable.
const STAR_REACH = 16;
const EXPLORE_UNTIL = 0.35;
// Ambient twinkle is slow, while scrolling, the opening, and settling transitions render at full rate.
const TWINKLE_INTERVAL = 1000 / 24;
// The page behind the first draw has finished building once this many frames in a row arrive this close together, in milliseconds.
const STEADY_FRAMES = 4;
const STEADY_GAP = 34;
// A region still waiting for its data, or a device that cannot keep that pace, holds the opening back no longer than this. A frame counts for `STEADY_GAP` at most, so the building itself never uses the time up.
const LONGEST_HOLD = 1500;
// Dashboard controls own the pointer even where the sky shows through them.
const SKY_COVER =
  '.dashboard-research-section, [role="dialog"], [popover], .dashboard-header, nav, ol, button';

type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

/**
 * Scroll scopes the camera from the hero horizon into plain night and back; the sky rests, drawing nothing, while the page is hidden or the reader is past the hero.
 *
 * Stars and motes near the pointer lean toward it. Pointing near a star identifies its model, clicking it reports its key through `onSelectStar`, and `focusKey` lets the register light a role's star.
 * `horizon` is where the hero places its horizon, in CSS pixels from the top of the viewport at rest.
 * Reduced motion keeps the hero composition still: no camera travel, pointer pull, or twinkle.
 *
 * `data-sky` tells the style sheet how far the first frame has come: `drawn` once it stands on the canvas behind a page that is still being built, and `webgl` when the opening starts, or `static` where the CSS sky stands in.
 */
export function FrontierField({
  stars,
  focusKey,
  horizon,
  heroRef,
  onSelectStar,
  onInspect,
}: {
  /** Null while waiting for rankings. An empty result or a failed request can still show the sky. */
  stars: SkyStar[] | null;
  focusKey: string | null;
  horizon: number | null;
  heroRef: RefObject<HTMLElement | null>;
  onSelectStar: (key: string) => void;
  onInspect: (star: SkyStar | null) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const starsRef = useRef(stars);
  const focusKeyRef = useRef(focusKey);
  const onSelectStarRef = useRef(onSelectStar);
  const horizonRef = useRef(horizon);
  const skyRef = useRef<ReturnType<typeof createSky> | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);
  const labelElements = useRef(new Map<string, HTMLSpanElement>());
  const [mode, setMode] = useState<"loading" | "drawn" | "webgl" | "static">("loading");
  const labels = useMemo(
    () => stars?.flatMap((star) => (star.label == null ? [] : [star.label])) ?? [],
    [stars],
  );

  useLayoutEffect(() => {
    starsRef.current = stars;
    if (stars != null) skyRef.current?.setStars(stars);
    invalidateRef.current?.();
  }, [stars]);

  useEffect(() => {
    onSelectStarRef.current = onSelectStar;
  }, [onSelectStar]);

  useEffect(() => {
    focusKeyRef.current = focusKey;
    invalidateRef.current?.();
  }, [focusKey]);

  useLayoutEffect(() => {
    horizonRef.current = horizon;
    skyRef.current?.setHorizon(horizon);
    invalidateRef.current?.();
  }, [horizon]);

  useEffect(() => {
    const host = hostRef.current;
    const hero = heroRef.current;
    const title = hero?.querySelector("h2");
    const word = title?.querySelector("span");
    if (!host || !hero || !title || !word) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: false, antialias: true });
    } catch {
      setMode("static");
      return;
    }
    renderer.setPixelRatio(skyPixelRatio());
    renderer.setClearColor(0x02040f, 1);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 200);
    camera.position.set(0, 0, CAMERA_DISTANCE);
    const sky = createSky(scene, camera);
    sky.setHorizon(horizonRef.current);
    if (starsRef.current != null) sky.setStars(starsRef.current);
    skyRef.current = sky;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const frameState: SkyFrame = {
      time: 0,
      elapsed: Infinity,
      intro: 0,
      progress: 0,
      unitsPerPixel: 1,
      width: 1,
      height: 1,
      pointer: null,
    };
    let cameraScroll = 0;
    let lastRender = 0;
    let animating = false;
    let frame = 0;
    let dirty = true;
    let lost = false;
    let compiled = false;
    let opened = false;
    // The frame request of a drawn hero that waits for the page behind it.
    let hold = 0;
    let sizeChanged = false;
    // The mouse wherever it is on the page; frames pass it to the sky as `pointer` only while it is over open sky.
    let mouse: { x: number; y: number } | null = null;
    let inspected: SkyStar | null = null;
    const labelHits: (Box & { index: number })[] = [];
    const labelSlots = new Map<string, number>();
    let exploring = false;
    // The scroll position by which the sky has left the hero, and whether its last frame there is drawn.
    let heroEnd = Infinity;
    let resting = false;
    // The title's glyphs occupy only part of the full-width heading.
    const titleRange = document.createRange();
    titleRange.selectNodeContents(word);

    const ambient = () => !motion.matches && !document.hidden;
    const showsSky = (element: Element | null) =>
      element != null && element.closest(SKY_COVER) == null;

    /** Draw one frame and report whether the opening or a transition still needs frames. */
    const render = (now: number) => {
      // Resizing clears the drawing buffer. Resize and paint together, even on a still sky.
      if (sizeChanged) {
        renderer.setSize(frameState.width, frameState.height, false);
        sizeChanged = false;
      }
      if (!opened) restartSkyClock(now);
      const clock = readSkyClock(now);
      frameState.time = ambient() ? clock : 0;
      const firstFrame = lastRender === 0;
      frameState.elapsed = motion.matches || firstFrame ? Infinity : (now - lastRender) / 1000;
      lastRender = now;
      const bounds = hero.getBoundingClientRect();
      const scroll = Math.max(0, window.scrollY);
      heroEnd = Math.max(1, (bounds.bottom + scroll) * 0.85);
      // The sky clock takes a late frame as a short step, so a stall delays the stars it would otherwise light all at once.
      frameState.intro = motion.matches ? 1 : clamp01(clock / INTRO_SECONDS);
      const target = motion.matches ? 0 : Math.min(scroll, heroEnd);
      const gap = target - cameraScroll;
      cameraScroll =
        Math.abs(gap) > frameState.height || Math.abs(gap) < 0.25
          ? target
          : target - gap * Math.exp(-frameState.elapsed / CAMERA_EASE);
      frameState.unitsPerPixel = skyUnitsPerPixel(frameState.height);
      const progress = clamp01(scroll / heroEnd);
      exploring = progress < EXPLORE_UNTIL;
      // A stationary sky cannot carry its rim away, so it goes out before the first region's name reaches it.
      if (motion.matches)
        host.style.setProperty("--still-light", String(1 - smoothstep(progress / 0.6)));
      frameState.progress = clamp01(cameraScroll / heroEnd);
      // Hit-tested each frame rather than on each move, since scrolling carries surfaces under a resting pointer.
      const pointer =
        mouse != null && showsSky(document.elementFromPoint(mouse.x, mouse.y)) ? mouse : null;
      frameState.pointer = motion.matches ? null : pointer;
      sky.update(frameState);
      placeLabels(sky.labels(), bounds);
      exploreStars(pointer);
      renderer.render(scene, camera);
      // The dashboard can reveal this frame only after the draw, including after a graphics reset.
      if (firstFrame && opened) setMode("webgl");
      const unsettled = frameState.intro < 1 || cameraScroll !== target || sky.settling();
      resting = progress === 1 && !unsettled;
      return unsettled;
    };

    const placeLabels = (entries: SkyLabel[], bounds: Box) => {
      labelHits.length = 0;
      if (entries.every((entry) => entry.opacity === 0)) {
        for (const label of labelElements.current.values()) label.style.opacity = "0";
        return;
      }
      if (window.scrollY === 0 && cameraScroll === 0) labelSlots.clear();
      const titleBox = titleRange.getBoundingClientRect();
      const titleTop = titleBox.top + (titleBox.bottom - titleBox.top) * TITLE_HEADROOM;
      const limits = {
        left: LABEL_EDGE,
        right: frameState.width - LABEL_EDGE,
        top: bounds.top + LABEL_EDGE,
        bottom: bounds.bottom - LABEL_EDGE,
      };
      const names: Box[] = [];
      const occupied = [
        ...entries.map(({ x, y }) => ({
          left: x - STAR_CLEARANCE,
          top: y - STAR_CLEARANCE,
          right: x + STAR_CLEARANCE,
          bottom: y + STAR_CLEARANCE,
        })),
        { left: titleBox.left, right: titleBox.right, top: titleTop, bottom: titleBox.bottom },
        ...Array.from(hero.querySelectorAll("ol, nav"), (entry) => entry.getBoundingClientRect()),
      ];
      for (const entry of [...entries].sort((left, right) => left.y - right.y)) {
        const element = labelElements.current.get(entry.label);
        if (element == null) continue;
        const width = element.offsetWidth;
        if (width === 0) continue;
        const free = labelPosition(entry, width, {
          limits,
          occupied,
          names,
          preferred: labelSlots.get(entry.label),
        });
        if (free == null) {
          element.style.opacity = "0";
          continue;
        }
        labelSlots.set(entry.label, free.slot);
        const opacity = entry.opacity * smoothstep((titleTop - free.bottom) / 36);
        names.push(free);
        if (opacity > 0.5) labelHits.push({ ...free, index: entry.index });
        element.style.transform = `translate3d(${free.left.toFixed(1)}px, ${free.top.toFixed(1)}px, 0)`;
        element.style.opacity = opacity.toFixed(3);
      }
    };

    // Test the same rectangles we painted. The sky sits behind the page and its labels never receive DOM pointer events.
    const starAt = (x: number, y: number) => {
      const label = labelHits.find(
        (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
      );
      return label?.index ?? sky.nearest(x, y, STAR_REACH);
    };

    const exploreStars = (pointer: SkyFrame["pointer"]) => {
      const hovered = exploring && pointer != null ? starAt(pointer.x, pointer.y) : null;
      hero.style.cursor = hovered == null ? "" : "pointer";
      const linked =
        exploring && focusKeyRef.current != null
          ? sky.stars().findIndex((star) => star.key === focusKeyRef.current)
          : -1;
      const index = hovered ?? (linked === -1 ? null : linked);
      sky.setFocus(index, frameState.elapsed);
      const next = index == null ? null : sky.stars()[index]!;
      if (next !== inspected) {
        if (inspected?.label)
          labelElements.current.get(inspected.label)?.removeAttribute("data-focused");
        if (next?.label) labelElements.current.get(next.label)?.setAttribute("data-focused", "");
        inspected = next;
        onInspect(next);
      }
    };

    /** Draw the first frame, then open on it once the charts below have been built, which would freeze the opening halfway. */
    const prepare = (now: number) => {
      render(now);
      setMode("drawn");
      const page = hero.closest("main")!;
      let last = now;
      let steady = 0;
      let held = 0;
      const wait = (at: number) => {
        steady = at - last <= STEADY_GAP ? steady + 1 : 0;
        held += Math.min(at - last, STEADY_GAP);
        last = at;
        const built = steady >= STEADY_FRAMES && page.querySelector('[aria-busy="true"]') == null;
        if (!built && held < LONGEST_HOLD) {
          hold = requestAnimationFrame(wait);
          return;
        }
        hold = 0;
        render(at);
        opened = true;
        setMode("webgl");
        invalidate();
      };
      hold = requestAnimationFrame(wait);
    };

    const loop = (now: number) => {
      frame = 0;
      if (document.hidden || lost || hold !== 0) return;
      if (!opened) {
        prepare(now);
        return;
      }
      const moving = ambient() && !resting;
      if (dirty || animating || (moving && now - lastRender >= TWINKLE_INTERVAL)) {
        dirty = false;
        animating = render(now);
      }
      if (moving || animating) frame = requestAnimationFrame(loop);
    };
    const invalidate = () => {
      dirty = true;
      if (!compiled || frame !== 0 || document.hidden || lost) return;
      if (starsRef.current == null || horizonRef.current == null) return;
      frame = requestAnimationFrame(loop);
    };
    const resize = () => {
      labelSlots.clear();
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      if (width !== frameState.width || height !== frameState.height) sizeChanged = true;
      frameState.width = width;
      frameState.height = height;
      camera.aspect = frameState.width / frameState.height;
      camera.updateProjectionMatrix();
      // Measure the line box at rest. The word itself translates during the opening.
      const top = hero.getBoundingClientRect().top + window.scrollY;
      const bottom = title.getBoundingClientRect().bottom + window.scrollY - word.offsetHeight;
      sky.resize(frameState.width, frameState.height, {
        top: top + Math.max(STAR_CLEARANCE + LABEL_GAP, (bottom - top) * 0.12),
        bottom,
      });
      invalidate();
    };
    const scrolled = () => {
      if (!resting || window.scrollY < heroEnd) invalidate();
    };
    const track = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      mouse = { x: event.clientX, y: event.clientY };
      if (resting) return;
      // Moving over a covering surface needs a frame only on arriving there, to let the pull fade.
      const target = event.target instanceof Element ? event.target : null;
      if (frameState.pointer != null || (motion.matches && exploring) || showsSky(target))
        invalidate();
    };
    const leave = () => {
      mouse = null;
      invalidate();
    };
    // A tap has no previous hover. Hit-test the click itself, never through the finder or another control.
    const select = (event: MouseEvent) => {
      if (event.button !== 0 || !exploring || lost) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.isConnected || !showsSky(target)) return;
      if (target.closest("a, button, input, label")) return;
      const index = starAt(event.clientX, event.clientY);
      if (index != null) onSelectStarRef.current(sky.stars()[index]!.key);
    };
    const contextLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      lastRender = 0;
      cancelAnimationFrame(hold);
      hold = 0;
      // The CSS sky opens the page itself.
      opened = true;
      onInspect(null);
      hero.style.cursor = "";
      cancelAnimationFrame(frame);
      frame = 0;
      setMode("static");
    };
    // Three rebuilds its graphics state on restoration. Keep the complete CSS sky until the next draw.
    const contextRestored = () => {
      lost = false;
      invalidate();
    };
    invalidateRef.current = invalidate;
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    observer.observe(hero);
    observer.observe(title);
    window.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("pointermove", track, { passive: true });
    window.addEventListener("click", select);
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", invalidate);
    motion.addEventListener("change", invalidate);
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    renderer.domElement.addEventListener("webglcontextrestored", contextRestored);
    resize();
    // Finish shader compilation before starting the reveal, so its first frames do not pay for graphics setup.
    void renderer
      .compileAsync(scene, camera)
      .then(() => {
        if (skyRef.current !== sky) return;
        compiled = true;
        invalidate();
      })
      .catch((error: unknown) => {
        if (skyRef.current !== sky) return;
        console.error("Unable to prepare the dashboard sky", error);
        setMode("static");
      });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(hold);
      observer.disconnect();
      window.removeEventListener("scroll", scrolled);
      window.removeEventListener("pointermove", track);
      window.removeEventListener("click", select);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", invalidate);
      motion.removeEventListener("change", invalidate);
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", contextRestored);
      invalidateRef.current = null;
      skyRef.current = null;
      sky.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      setMode("loading");
    };
  }, [heroRef, onInspect]);

  // Frontier names are decorative here; the register below carries the same roles accessibly.
  return (
    <div className={styles.field} ref={hostRef} data-sky={mode} aria-hidden="true">
      {labels.map((label) => (
        <span
          key={label}
          className={styles.starLabel}
          ref={(element) => {
            if (element == null) return;
            labelElements.current.set(label, element);
            return () => {
              labelElements.current.delete(label);
            };
          }}
        >
          {label}
        </span>
      ))}
    </div>
  );
}

/** Try the sides first, then above and below, first where the name stands well clear of the others. In flight a blocked label fades instead of switching sides. */
function labelPosition(
  { x, y }: SkyLabel,
  width: number,
  {
    limits,
    occupied,
    names,
    preferred,
  }: {
    limits: Box;
    occupied: readonly Box[];
    names: readonly Box[];
    preferred: number | undefined;
  },
) {
  const beside = STAR_CLEARANCE + LABEL_GAP;
  const row = LABEL_HEIGHT + LABEL_ROOM[0].above;
  const middle = -LABEL_HEIGHT / 2;
  const offsets = [
    [beside, middle],
    [-beside - width, middle],
    [LABEL_GAP, beside],
    [LABEL_GAP, -beside - LABEL_HEIGHT],
    [-LABEL_GAP - width, beside],
    [-LABEL_GAP - width, -beside - LABEL_HEIGHT],
    [beside, middle - row],
    [beside, middle + row],
    [-beside - width, middle - row],
    [-beside - width, middle + row],
  ] as const;
  // A name already placed keeps its side while the tighter room holds, so a passing neighbour never blinks it out.
  for (const room of preferred == null ? LABEL_ROOM : LABEL_ROOM.slice(1)) {
    for (const [slot, [dx, dy]] of offsets.entries()) {
      if (preferred != null && preferred !== slot) continue;
      const left = x + dx;
      const top = y + dy;
      const box = { left, top, right: left + width, bottom: top + LABEL_HEIGHT };
      if (
        left >= limits.left &&
        box.right <= limits.right &&
        top >= limits.top &&
        box.bottom <= limits.bottom &&
        occupied.every((other) => clearOf(box, other, 0, 0)) &&
        names.every((other) => clearOf(box, other, room.beside, room.above))
      )
        return { slot, ...box };
    }
  }
  return null;
}

function clearOf(box: Box, other: Box, beside: number, above: number): boolean {
  return (
    box.right + beside <= other.left ||
    box.left - beside >= other.right ||
    box.bottom + above <= other.top ||
    box.top - above >= other.bottom
  );
}
