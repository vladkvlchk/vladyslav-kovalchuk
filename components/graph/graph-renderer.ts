import type { KnowledgeGraph } from "@/lib/knowledge-graph/types";
import { isPage } from "./node-text";

/**
 * Draws the knowledge graph into a 2D canvas with a hand-rolled perspective
 * projection: no WebGL and no 3D library. At a few hundred nodes a 2D context
 * is more than fast enough, text stays as sharp as the rest of the page, and
 * the colours come straight from CSS variables, so the theme toggle just works.
 *
 * The renderer lives outside React. It owns the camera, the pointer handling
 * and the frame loop, and it only draws when something changed: an idle graph
 * costs nothing.
 */

/** How far overlays reach into the canvas from each edge, in CSS pixels. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** A rectangle on the canvas, in CSS pixels. */
export type Box = [left: number, top: number, right: number, bottom: number];

export interface GraphRenderer {
  /** The node whose details are open, or `null`. */
  setSelected(node: number | null): void;
  /** Nodes that match the current search; `null` when there is no search. */
  setHits(nodes: readonly number[] | null): void;
  /** A node to point at without selecting it, e.g. the active search result. */
  setPreview(node: number | null): void;
  /** The parts of the canvas that overlays cover. The graph centres in the rest. */
  setInsets(insets: Insets): void;
  /** The overlays themselves. A label is never placed under one. */
  setCovered(boxes: readonly Box[]): void;
  /** Moves the camera to look at a node. */
  focusNode(node: number): void;
  zoomBy(factor: number): void;
  /** Moves the camera back until the whole graph is in view. The rotation stays. */
  showAll(): void;
  destroy(): void;
}

interface RendererOptions {
  onSelect(node: number | null): void;
  /** Called once, the first time the visitor moves the graph. */
  onInteract?(): void;
}

// --- camera ------------------------------------------------------------------
const FIELD_OF_VIEW = (38 * Math.PI) / 180;
const DEFAULT_YAW = 0.5;
const DEFAULT_PITCH = 0.22;
/** From here the whole graph just fits the smaller side of the canvas. */
const DEFAULT_DISTANCE = 3.3;
const FOCUS_DISTANCE = 2.4;
const MIN_DISTANCE = 0.9;
const MAX_DISTANCE = 7;
const MAX_PITCH = 1.45;
const NEAR_PLANE = 0.15;

// --- motion ------------------------------------------------------------------
const ROTATE_PER_PIXEL = 0.005;
/** Radians per millisecond: one turn takes about two minutes. */
const AUTO_ROTATE_SPEED = 0.00005;
/** Ambient rotation stops by itself, so a forgotten tab does not keep drawing. */
const AUTO_ROTATE_MS = 60_000;
const FLY_MS = 650;
const INTRO_MS = 900;
/** Share of the drag velocity that survives each millisecond after release. */
const INERTIA_KEEP = 0.996;
/** Time constant of the dim/undim fade. */
const EMPHASIS_MS = 70;
const INSET_MS = 120;

// --- marks -------------------------------------------------------------------
const PAGE_RADIUS = 7;
const IDEA_RADIUS = 4;
const TOPIC_RADIUS = 4.5;
const SURFACE_RING = 2;
/** A pointer within this many pixels of a node hits it (24 px target at least). */
const MIN_HIT_RADIUS = 12;
const CLICK_SLOP = 5;
/** How far the farthest nodes fade towards the background. */
const FOG = 0.62;
/** The fade is complete this far behind the point the camera looks at. */
const FOG_DEPTH = 1.2;
const SHADES = 24;
/** Emphasis of a node that is not part of the current focus or search. */
const DIM_BESIDE_ACTIVE = 0.4;
const DIM_BESIDE_HITS = 0.14;
/** Ideas and one-page topics show their label once the camera is this close to them. */
const CLOSE_LABEL_SCALE = 1.45;

/** Dots have their full size once the graph has this much room, in CSS pixels. */
const FULL_DOT_SIZE = 480;
/** On a canvas smaller than this, labels are shorter and never cover a dot. */
const COMPACT_SIZE = 520;
const COMPACT_LABEL_LENGTH = 22;

const SIDES = ["top", "right", "bottom", "left"] as const;

/**
 * Where a label may sit around its dot, in order of preference:
 * [side, level]. Side 1 is right of the dot, -1 left, 0 centred; a fraction
 * starts the text closer to the dot. Level 1 is the line below, -1 above.
 */
const LABEL_SPOTS: readonly (readonly [side: number, level: number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.4, 1],
  [0.4, -1],
];

type Role = "case" | "post" | "skill" | "topic" | "ink" | "muted" | "edge";
const ROLES: Role[] = ["case", "post", "skill", "topic", "ink", "muted", "edge"];

type Rgb = [number, number, number];

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function truncate(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

export function createGraphRenderer(
  canvas: HTMLCanvasElement,
  graph: KnowledgeGraph,
  { onSelect, onInteract }: RendererOptions
): GraphRenderer {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw to a 2D canvas.");
  const ctx = context;

  const { nodes, edges } = graph;
  const count = nodes.length;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const neighbours: Set<number>[] = nodes.map(() => new Set<number>());
  for (const edge of edges) {
    neighbours[edge.source].add(edge.target);
    neighbours[edge.target].add(edge.source);
  }
  const baseRadius = nodes.map((node) =>
    node.kind === "topic"
      ? TOPIC_RADIUS + Math.min(node.degree, 8) * 0.3
      : isPage(node)
        ? PAGE_RADIUS
        : IDEA_RADIUS
  );
  const hoverLabel = nodes.map((node) => truncate(node.title, 64));
  const compactLabel = nodes.map((node) => truncate(node.label.replace(/…$/, ""), COMPACT_LABEL_LENGTH));

  // --- state -----------------------------------------------------------------
  let width = 0;
  let height = 0;
  let pixelRatio = 1;

  const camera = {
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    distance: DEFAULT_DISTANCE,
    target: [0, 0, 0] as [number, number, number],
  };
  let fly: {
    start: number;
    from: { target: [number, number, number]; distance: number; yaw: number; pitch: number };
    to: { target: [number, number, number]; distance: number; yaw: number; pitch: number };
  } | null = null;
  const spin = { yaw: 0, pitch: 0 };
  let autoRotate = !reducedMotion.matches;
  let autoRotateLeft = AUTO_ROTATE_MS;
  let intro = reducedMotion.matches ? 1 : 0;
  let interacted = false;

  const inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const insetTarget: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let insetsKnown = false;
  let covered: readonly Box[] = [];

  let selected: number | null = null;
  let hovered: number | null = null;
  let preview: number | null = null;
  let hits: Set<number> | null = null;
  const emphasis = new Float32Array(count).fill(1);
  const emphasisTarget = new Float32Array(count).fill(1);

  // Screen-space result of the last frame; hit-testing reads it.
  const screenX = new Float32Array(count);
  const screenY = new Float32Array(count);
  const screenRadius = new Float32Array(count);
  const depthOf = new Float32Array(count);
  const scaleOf = new Float32Array(count);
  const order = Array.from({ length: count }, (_, i) => i);
  /** Where each label sat in the last frame: a position in `LABEL_SPOTS`. */
  const labelSpot = new Uint8Array(count);

  // --- colours ---------------------------------------------------------------
  let surface = "#ffffff";
  let shades = {} as Record<Role, string[]>;
  let fontFamily = "system-ui, sans-serif";
  const textWidths = new Map<string, number>();

  function readColor(name: string, probe: CanvasRenderingContext2D): Rgb {
    const value = getComputedStyle(canvas).getPropertyValue(name).trim() || "#888888";
    // Let the canvas normalise any CSS colour to #rrggbb.
    probe.fillStyle = "#000000";
    probe.fillStyle = value;
    const hex = String(probe.fillStyle);
    const parsed = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    return parsed
      ? [parseInt(parsed[1], 16), parseInt(parsed[2], 16), parseInt(parsed[3], 16)]
      : [136, 136, 136];
  }

  /** Shade 0 is the colour itself; shade `SHADES` is the background. */
  function refreshTheme() {
    const probe = document.createElement("canvas").getContext("2d");
    if (!probe) return;
    const background = readColor("--kg-surface", probe);
    surface = `rgb(${background.join(",")})`;
    shades = {} as Record<Role, string[]>;
    for (const role of ROLES) {
      const color = readColor(`--kg-${role}`, probe);
      shades[role] = Array.from({ length: SHADES + 1 }, (_, step) => {
        const t = step / SHADES;
        const mixed = color.map((c, k) => Math.round(c + (background[k] - c) * t));
        return `rgb(${mixed.join(",")})`;
      });
    }
    fontFamily = getComputedStyle(canvas).fontFamily || fontFamily;
    textWidths.clear();
  }

  /** `strength` 1 is the full colour, 0 is the background. */
  function shade(role: Role, strength: number): string {
    return shades[role][Math.round((1 - clamp(strength, 0, 1)) * SHADES)];
  }

  // --- pointer state -----------------------------------------------------------
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; moved: number; time: number } | null = null;
  let pinchDistance = 0;
  /** Where the mouse rests over the canvas, if it does. */
  let mouse: { x: number; y: number } | null = null;

  // --- frame loop ------------------------------------------------------------
  let frameId = 0;
  let lastFrame = 0;
  let destroyed = false;

  function invalidate() {
    if (!frameId && !destroyed) frameId = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    frameId = 0;
    const elapsed = lastFrame ? Math.min(now - lastFrame, 50) : 16;
    lastFrame = now;
    const moving = step(elapsed, now);
    draw();
    // The graph moved under a resting mouse: the node below it may be another one now.
    if (mouse && !drag) setHovered(nodeAt(mouse.x, mouse.y));
    if (moving) invalidate();
    else lastFrame = 0;
  }

  /** Advances every animation by `elapsed` ms. Returns whether any is still running. */
  function step(elapsed: number, now: number): boolean {
    let moving = false;

    if (intro < 1) {
      intro = Math.min(1, intro + elapsed / INTRO_MS);
      moving = true;
    }

    if (fly) {
      const t = clamp((now - fly.start) / FLY_MS, 0, 1);
      const k = easeInOut(t);
      for (let i = 0; i < 3; i++) {
        camera.target[i] = fly.from.target[i] + (fly.to.target[i] - fly.from.target[i]) * k;
      }
      camera.distance = fly.from.distance + (fly.to.distance - fly.from.distance) * k;
      camera.yaw = fly.from.yaw + (fly.to.yaw - fly.from.yaw) * k;
      camera.pitch = fly.from.pitch + (fly.to.pitch - fly.from.pitch) * k;
      if (t >= 1) fly = null;
      else moving = true;
    } else if (autoRotate) {
      autoRotateLeft -= elapsed;
      // The rotation waits while the pointer rests on a node: a moving target
      // is hard to click. It eases out over its last two seconds.
      if (hovered === null) {
        camera.yaw += AUTO_ROTATE_SPEED * elapsed * clamp(autoRotateLeft / 2000, 0, 1);
      }
      if (autoRotateLeft <= 0) autoRotate = false;
      else moving = true;
    }

    if (!drag && (spin.yaw !== 0 || spin.pitch !== 0)) {
      camera.yaw += spin.yaw * elapsed;
      camera.pitch = clamp(camera.pitch + spin.pitch * elapsed, -MAX_PITCH, MAX_PITCH);
      const keep = Math.pow(INERTIA_KEEP, elapsed);
      spin.yaw *= keep;
      spin.pitch *= keep;
      if (Math.abs(spin.yaw) + Math.abs(spin.pitch) < 0.00002) spin.yaw = spin.pitch = 0;
      else moving = true;
    }

    const insetBlend = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / INSET_MS);
    for (const side of SIDES) {
      const gap = insetTarget[side] - inset[side];
      if (Math.abs(gap) < 0.5) inset[side] = insetTarget[side];
      else {
        inset[side] += gap * insetBlend;
        moving = true;
      }
    }

    const emphasisBlend = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / EMPHASIS_MS);
    for (let i = 0; i < count; i++) {
      const gap = emphasisTarget[i] - emphasis[i];
      if (Math.abs(gap) < 0.01) emphasis[i] = emphasisTarget[i];
      else {
        emphasis[i] += gap * emphasisBlend;
        moving = true;
      }
    }

    return moving;
  }

  // --- projection ------------------------------------------------------------
  function project() {
    const freeWidth = Math.max(width - inset.left - inset.right, 1);
    const freeHeight = Math.max(height - inset.top - inset.bottom, 1);
    const focal = (0.5 * Math.min(freeWidth, freeHeight)) / Math.tan(FIELD_OF_VIEW / 2);
    const centerX = inset.left + freeWidth / 2;
    const centerY = inset.top + freeHeight / 2;
    // In a small space the dots shrink a little, or they would cover each other.
    const dotSize = clamp(Math.min(freeWidth, freeHeight) / FULL_DOT_SIZE, 0.7, 1);
    const cosYaw = Math.cos(camera.yaw);
    const sinYaw = Math.sin(camera.yaw);
    const cosPitch = Math.cos(camera.pitch);
    const sinPitch = Math.sin(camera.pitch);
    // The intro pulls the camera in from a little further away.
    const distance = camera.distance * (1 + 0.18 * (1 - easeOut(intro)));
    const referenceScale = focal / DEFAULT_DISTANCE;

    for (let i = 0; i < count; i++) {
      const node = nodes[i];
      const dx = node.x - camera.target[0];
      const dy = node.y - camera.target[1];
      const dz = node.z - camera.target[2];
      const x = dx * cosYaw + dz * sinYaw;
      const zYaw = -dx * sinYaw + dz * cosYaw;
      const y = dy * cosPitch - zYaw * sinPitch;
      const z = dy * sinPitch + zYaw * cosPitch;
      const depth = distance - z;
      depthOf[i] = depth;
      if (depth < NEAR_PLANE) {
        scaleOf[i] = 0;
        continue;
      }
      const scale = focal / depth;
      scaleOf[i] = scale / referenceScale;
      screenX[i] = centerX + x * scale;
      screenY[i] = centerY - y * scale;
      screenRadius[i] = baseRadius[i] * dotSize * clamp(Math.pow(scaleOf[i], 0.8), 0.5, 2.4);
    }
    return distance;
  }

  // --- drawing ---------------------------------------------------------------
  interface Label {
    node: number;
    priority: number;
    text: string;
    font: string;
    role: Role;
    strength: number;
  }

  function overlaps(boxes: readonly Box[], box: Box): boolean {
    for (const other of boxes) {
      if (box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]) return true;
    }
    return false;
  }

  function measure(font: string, text: string): number {
    const key = `${font}|${text}`;
    let value = textWidths.get(key);
    if (value === undefined) {
      ctx.font = font;
      value = ctx.measureText(text).width;
      textWidths.set(key, value);
    }
    return value;
  }

  function draw() {
    if (width === 0 || height === 0) return;
    const distance = project();
    const appear = easeOut(intro);
    const active = hovered ?? preview ?? selected;

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Depth cue: 0 up to the point the camera looks at, 1 far behind it. The
    // node in focus and everything in front of it keep their full colour.
    const fogOf = (depth: number) => clamp((depth - distance) / FOG_DEPTH, 0, 1);
    const strengthOf = (i: number) => (1 - FOG * fogOf(depthOf[i])) * emphasis[i] * appear;

    // Edges first, so nodes sit on top of them.
    ctx.lineCap = "round";
    for (const edge of edges) {
      const a = edge.source;
      const b = edge.target;
      if (scaleOf[a] === 0 || scaleOf[b] === 0) continue;
      const touchesActive = active !== null && (a === active || b === active);
      const weight = edge.kind === "part" ? 0.55 : edge.kind === "topic" ? 0.4 : 0.3;
      const strength = Math.min(strengthOf(a), strengthOf(b)) * (touchesActive ? 1 : weight);
      if (strength < 0.03) continue;
      ctx.strokeStyle = shade(touchesActive ? "ink" : "edge", touchesActive ? strength * 0.75 : strength);
      ctx.lineWidth = touchesActive ? 1.25 : 1;
      ctx.beginPath();
      ctx.moveTo(screenX[a], screenY[a]);
      ctx.lineTo(screenX[b], screenY[b]);
      ctx.stroke();
    }

    // Nodes, far to near.
    order.sort((a, b) => depthOf[b] - depthOf[a]);
    for (const i of order) {
      if (scaleOf[i] === 0) continue;
      const node = nodes[i];
      const radius = screenRadius[i] * (0.6 + 0.4 * appear);
      const strength = strengthOf(i);
      const x = screenX[i];
      const y = screenY[i];

      // A ring of background colour keeps overlapping nodes apart.
      ctx.fillStyle = surface;
      ctx.beginPath();
      ctx.arc(x, y, radius + SURFACE_RING, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      if (node.kind === "topic") {
        ctx.arc(x, y, radius - 0.75, 0, Math.PI * 2);
        ctx.strokeStyle = shade("topic", strength);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = shade(node.family, strength);
        ctx.fill();
      }

      if (i === selected || i === hovered || i === preview) {
        ctx.beginPath();
        ctx.arc(x, y, radius + SURFACE_RING + 2, 0, Math.PI * 2);
        ctx.strokeStyle = shade("ink", i === selected ? 1 : 0.55);
        ctx.lineWidth = i === selected ? 1.5 : 1;
        ctx.stroke();
      }
    }

    drawLabels(active, strengthOf);
  }

  function drawLabels(active: number | null, strengthOf: (i: number) => number) {
    const strong = `500 12px ${fontFamily}`;
    const regular = `400 11.5px ${fontFamily}`;
    const labels: Label[] = [];

    for (let i = 0; i < count; i++) {
      if (scaleOf[i] === 0) continue;
      const node = nodes[i];
      const page = isPage(node);
      const close = scaleOf[i] >= CLOSE_LABEL_SCALE;
      let priority = -1;
      if (i === selected || i === hovered || i === preview) priority = 0;
      else if (!hits && active !== null && neighbours[active].has(i)) priority = 1;
      else if (hits?.has(i)) priority = 2;
      else if (emphasis[i] < 0.9) priority = -1;
      else if (page) priority = 3;
      // Topics that link pages get their name before topics of one page.
      else if (node.kind === "topic") priority = node.degree > 1 ? 4 : 5;
      else if (close) priority = 6;
      if (priority < 0) continue;
      // A name next to an overlay, for a dot hidden under it, points at nothing.
      if (priority > 0 && overlaps(covered, [screenX[i], screenY[i], screenX[i], screenY[i]])) continue;

      labels.push({
        node: i,
        priority,
        text: priority === 0 && i !== selected ? hoverLabel[i] : node.label,
        font: page || priority === 0 ? strong : regular,
        role: page || priority <= 2 ? "ink" : "muted",
        strength: priority === 0 ? 1 : Math.max(strengthOf(i), priority <= 2 ? 0.75 : 0),
      });
    }
    labels.sort((a, b) => a.priority - b.priority || depthOf[a.node] - depthOf[b.node]);

    // A label keeps clear of the overlays, of the labels placed before it and
    // of the dots.
    const texts: Box[] = [...covered];
    const dots: Box[] = [];
    for (let i = 0; i < count; i++) {
      if (scaleOf[i] === 0 || emphasis[i] < 0.5) continue;
      const reach = screenRadius[i] + 1;
      dots.push([screenX[i] - reach, screenY[i] - reach, screenX[i] + reach, screenY[i] + reach]);
    }
    const minLeft = inset.left + 8;
    const maxRight = width - inset.right - 8;
    const compact =
      Math.min(width - inset.left - inset.right, height - inset.top - inset.bottom) < COMPACT_SIZE;

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.lineJoin = "round";
    for (const label of labels) {
      if (label.strength < 0.3) continue;
      const i = label.node;
      const text = compact && label.priority > 0 ? compactLabel[i] : label.text;
      const textWidth = measure(label.font, text);
      const gap = screenRadius[i] + SURFACE_RING + 5;

      /** The box of the label at one of its spots around the dot. */
      const boxAt = (spot: number): Box => {
        const [side, level] = LABEL_SPOTS[spot];
        const left =
          side > 0 ? screenX[i] + gap * side : side < 0 ? screenX[i] - gap - textWidth : screenX[i] - textWidth / 2;
        const middle = screenY[i] + level * (gap + 6);
        return [left - 2, middle - 8, left + textWidth + 2, middle + 8];
      };
      const find = (avoidDots: boolean): Box | null => {
        for (let k = 0; k < LABEL_SPOTS.length; k++) {
          // The spot of the last frame goes first, so a label does not jump
          // from side to side while the graph turns.
          const spot = (labelSpot[i] + k) % LABEL_SPOTS.length;
          const box = boxAt(spot);
          if (box[0] < minLeft || box[2] > maxRight) continue;
          if (overlaps(texts, box) || (avoidDots && overlaps(dots, box))) continue;
          labelSpot[i] = spot;
          return box;
        }
        return null;
      };

      let box = find(true);
      // The name of a page, or of a node in focus, matters more than a covered
      // dot. On a small canvas there are too many dots under every name for that.
      if (!box && label.priority <= (compact ? 2 : 3)) box = find(false);
      if (!box && label.priority === 0) box = boxAt(screenX[i] + gap + textWidth > maxRight ? 1 : 0);
      if (!box) continue;
      texts.push(box);

      ctx.font = label.font;
      // A halo in the background colour keeps text readable over edges.
      ctx.strokeStyle = surface;
      ctx.lineWidth = 3.5;
      ctx.strokeText(text, box[0] + 2, box[1] + 8);
      ctx.fillStyle = shade(label.role, label.strength);
      ctx.fillText(text, box[0] + 2, box[1] + 8);
    }
  }

  // --- focus state -----------------------------------------------------------
  function updateEmphasis() {
    const active = hovered ?? preview ?? selected;
    for (let i = 0; i < count; i++) {
      // The node whose details are open never fades, whatever else is in focus.
      if (i === active || i === selected) emphasisTarget[i] = 1;
      else if (hits) emphasisTarget[i] = hits.has(i) ? 1 : DIM_BESIDE_HITS;
      else if (active !== null) emphasisTarget[i] = neighbours[active].has(i) ? 1 : DIM_BESIDE_ACTIVE;
      else emphasisTarget[i] = 1;
    }
    invalidate();
  }

  function stopAmbientMotion() {
    autoRotate = false;
    intro = 1;
    if (!interacted) {
      interacted = true;
      onInteract?.();
    }
  }

  function flyTo(to: Partial<NonNullable<typeof fly>["to"]>) {
    const target = { ...camera, target: [...camera.target] as [number, number, number], ...to };
    if (reducedMotion.matches) {
      fly = null;
      camera.target = target.target;
      camera.distance = target.distance;
      camera.yaw = target.yaw;
      camera.pitch = target.pitch;
    } else {
      fly = {
        start: performance.now(),
        from: { ...camera, target: [...camera.target] as [number, number, number] },
        to: target,
      };
    }
    spin.yaw = spin.pitch = 0;
    invalidate();
  }

  // --- pointer ---------------------------------------------------------------
  function nodeAt(x: number, y: number): number | null {
    let best: number | null = null;
    let bestDistance = Infinity;
    for (let i = 0; i < count; i++) {
      if (scaleOf[i] === 0) continue;
      const reach = Math.max(screenRadius[i] + 4, MIN_HIT_RADIUS);
      const distance = Math.hypot(screenX[i] - x, screenY[i] - y);
      if (distance > reach) continue;
      // Among overlapping targets prefer the closest centre, then the node in focus.
      const rank = distance - emphasis[i] * 4;
      if (rank < bestDistance) {
        bestDistance = rank;
        best = i;
      }
    }
    return best;
  }

  function localPoint(event: PointerEvent | MouseEvent | WheelEvent) {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function setHovered(node: number | null) {
    if (node === hovered) return;
    hovered = node;
    canvas.style.cursor = node === null ? "grab" : "pointer";
    updateEmphasis();
  }

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    const point = localPoint(event);
    pointers.set(event.pointerId, point);
    fly = null;
    spin.yaw = spin.pitch = 0;
    if (pointers.size === 1) {
      drag = { ...point, moved: 0, time: performance.now() };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
      drag = null;
    }
  }

  function onPointerMove(event: PointerEvent) {
    const point = localPoint(event);
    if (event.pointerType !== "touch") mouse = point;
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType !== "touch") setHovered(nodeAt(point.x, point.y));
      return;
    }
    pointers.set(event.pointerId, point);

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance > 0 && distance > 0) {
        stopAmbientMotion();
        camera.distance = clamp(camera.distance * (pinchDistance / distance), MIN_DISTANCE, MAX_DISTANCE);
        invalidate();
      }
      pinchDistance = distance;
      return;
    }
    if (!drag) return;

    const dx = point.x - drag.x;
    const dy = point.y - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved < CLICK_SLOP) return;

    stopAmbientMotion();
    canvas.style.cursor = "grabbing";
    const now = performance.now();
    const elapsed = Math.max(now - drag.time, 1);
    camera.yaw += dx * ROTATE_PER_PIXEL;
    camera.pitch = clamp(camera.pitch + dy * ROTATE_PER_PIXEL, -MAX_PITCH, MAX_PITCH);
    // Remember the speed of the latest movement for the glide after release.
    spin.yaw = (dx * ROTATE_PER_PIXEL) / elapsed;
    spin.pitch = (dy * ROTATE_PER_PIXEL) / elapsed;
    drag.x = point.x;
    drag.y = point.y;
    drag.time = now;
    if (hovered !== null) {
      hovered = null;
      updateEmphasis();
    }
    invalidate();
  }

  function onPointerUp(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    pinchDistance = 0;
    const wasDrag = drag;
    drag = null;
    if (pointers.size > 0 || !wasDrag) {
      spin.yaw = spin.pitch = 0;
      return;
    }

    const point = localPoint(event);
    if (wasDrag.moved < CLICK_SLOP) {
      spin.yaw = spin.pitch = 0;
      if (event.type === "pointerup") {
        stopAmbientMotion();
        onSelect(nodeAt(point.x, point.y));
      }
    } else {
      // A pause before letting go means "stop here", not "throw".
      if (reducedMotion.matches || performance.now() - wasDrag.time > 80) spin.yaw = spin.pitch = 0;
      invalidate();
    }
    canvas.style.cursor = "grab";
    if (event.pointerType !== "touch") setHovered(nodeAt(point.x, point.y));
  }

  function onPointerLeave() {
    mouse = null;
    if (pointers.size === 0) setHovered(null);
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    stopAmbientMotion();
    fly = null;
    // Pinch on a trackpad arrives as ctrl+wheel with small deltas.
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1) * (event.ctrlKey ? 0.01 : 0.0015);
    camera.distance = clamp(camera.distance * Math.exp(delta), MIN_DISTANCE, MAX_DISTANCE);
    invalidate();
  }

  function onDoubleClick(event: MouseEvent) {
    const point = localPoint(event);
    if (nodeAt(point.x, point.y) === null) api.showAll();
  }

  // --- sizing ----------------------------------------------------------------
  function resize() {
    const box = canvas.getBoundingClientRect();
    width = box.width;
    height = box.height;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    // Draw in the same task: a resized canvas is blank until it is painted.
    draw();
  }

  const resizeObserver = new ResizeObserver(resize);
  const themeObserver = new MutationObserver(() => {
    refreshTheme();
    draw();
  });

  const api: GraphRenderer = {
    setSelected(node) {
      if (node === selected) return;
      selected = node;
      updateEmphasis();
    },
    setHits(next) {
      hits = next ? new Set(next) : null;
      updateEmphasis();
    },
    setPreview(node) {
      if (node === preview) return;
      preview = node;
      updateEmphasis();
    },
    setInsets(next) {
      for (const side of SIDES) {
        insetTarget[side] = next[side];
        // The first measurement is where the graph starts, not a move.
        if (!insetsKnown) inset[side] = next[side];
      }
      insetsKnown = true;
      invalidate();
    },
    setCovered(boxes) {
      covered = boxes;
      invalidate();
    },
    focusNode(node) {
      stopAmbientMotion();
      const { x, y, z } = nodes[node];
      flyTo({ target: [x, y, z], distance: Math.min(camera.distance, FOCUS_DISTANCE) });
    },
    zoomBy(factor) {
      stopAmbientMotion();
      flyTo({ distance: clamp(camera.distance * factor, MIN_DISTANCE, MAX_DISTANCE) });
    },
    showAll() {
      stopAmbientMotion();
      flyTo({ target: [0, 0, 0], distance: DEFAULT_DISTANCE });
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("dblclick", onDoubleClick);
    },
  };

  // --- start -----------------------------------------------------------------
  refreshTheme();
  canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("dblclick", onDoubleClick);
  resizeObserver.observe(canvas);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  // Labels are measured with the page font; redraw once it has loaded.
  document.fonts.ready.then(() => {
    if (destroyed) return;
    refreshTheme();
    draw();
  });
  resize();
  invalidate();

  return api;
}
