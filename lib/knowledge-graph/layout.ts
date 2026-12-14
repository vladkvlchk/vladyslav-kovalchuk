import { FRONT_YAW } from "./front";

/**
 * Places the nodes of a graph in 3D.
 *
 * Two steps. First the nodes that have an embedding are projected onto the
 * three directions in which the embeddings vary most (PCA), so that the overall
 * shape of the layout follows meaning. Then a force simulation pulls linked
 * nodes together and pushes all nodes apart, which gives each page room for
 * the ideas around it.
 *
 * Only the largest group of linked nodes takes part in that. A node that no
 * link ties to it has nothing to hold it, and the simulation would push it far
 * away. Such nodes get a fixed place instead: a ring above the graph.
 *
 * Everything is deterministic: the same content gives the same layout on
 * every build, and the server and the browser never disagree about where a
 * node is.
 */

export interface LayoutLink {
  source: number;
  target: number;
  /** Length the link relaxes to, in layout units. */
  distance: number;
  /** 0–1: how hard the link pulls towards that length. */
  strength: number;
}

export interface LayoutInput {
  count: number;
  links: LayoutLink[];
  /** Embedding per node, or `null` for a node placed from its neighbours. */
  vectors: (Float32Array | null)[];
}

export type Point3 = [x: number, y: number, z: number];

const TICKS = 400;
const REPULSION = 0.9;
const MIN_DISTANCE = 0.05;
const CENTER_PULL = 0.03;
const VELOCITY_KEEP = 0.6;

/**
 * The ring of loose nodes, in units of the radius of the graph: how far each
 * node is from the next one around the ring. On a phone the graph is small,
 * and closer than this the marks of two profiles touch.
 */
const RING_SPACING = 0.4;
/** How far the lower nodes of the ring float above the highest node of the graph. */
const RING_RISE = 0.115;
/**
 * How far every second node of the ring is above the others. The camera sees
 * the ring almost from its side, so while the graph turns, one node passes in
 * front of the next one. At one height the front node would hide the other.
 */
const RING_STEP = 0.1;

/** Small deterministic PRNG (mulberry32), so a layout never depends on Math.random. */
function createRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The top three principal components of `rows`, by power iteration with
 * deflation. Returns each row's coordinates along them.
 */
function projectToThreeAxes(rows: Float32Array[], random: () => number): Point3[] {
  const n = rows.length;
  const dim = rows[0]?.length ?? 0;
  const mean = new Float64Array(dim);
  for (const row of rows) for (let j = 0; j < dim; j++) mean[j] += row[j] / n;
  const centered = rows.map((row) => Float64Array.from(row, (x, j) => x - mean[j]));

  const out: Point3[] = rows.map(() => [0, 0, 0]);
  const scores = new Float64Array(n);
  for (let axis = 0; axis < 3; axis++) {
    let v = Float64Array.from({ length: dim }, () => random() - 0.5);
    for (let iteration = 0; iteration < 80; iteration++) {
      // next = Xᵀ(Xv): one step of power iteration on the covariance matrix
      const next = new Float64Array(dim);
      for (let i = 0; i < n; i++) {
        let score = 0;
        for (let j = 0; j < dim; j++) score += centered[i][j] * v[j];
        for (let j = 0; j < dim; j++) next[j] += centered[i][j] * score;
      }
      let norm = 0;
      for (let j = 0; j < dim; j++) norm += next[j] * next[j];
      norm = Math.sqrt(norm) || 1;
      for (let j = 0; j < dim; j++) next[j] /= norm;
      v = next;
    }
    for (let i = 0; i < n; i++) {
      let score = 0;
      for (let j = 0; j < dim; j++) score += centered[i][j] * v[j];
      scores[i] = score;
      out[i][axis] = score;
      // Deflate: remove this component so the next axis finds a new direction.
      for (let j = 0; j < dim; j++) centered[i][j] -= score * v[j];
    }
  }
  return out;
}

/** The nodes that links tie together, as groups of node indices; the largest group first. */
function linkedGroups(count: number, links: LayoutLink[]): number[][] {
  const parent = Array.from({ length: count }, (_, i) => i);
  const rootOf = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (const { source, target } of links) parent[rootOf(source)] = rootOf(target);

  const groups = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const root = rootOf(i);
    const group = groups.get(root);
    if (group) group.push(i);
    else groups.set(root, [i]);
  }
  // On a tie the group with the lowest node index goes first.
  return [...groups.values()].sort((a, b) => b.length - a.length || a[0] - b[0]);
}

/**
 * The angle of the first node of a ring of `count` nodes, measured from the
 * right of the front view.
 *
 * The front view shows the ring from its side, as a line, and the nodes as
 * points on that line. This is the angle that leaves the widest gap between
 * two neighbours on the line. Of the angles that do, it is the one with the
 * first node at the left end and the second node next to it.
 */
function turnOfRing(count: number): number {
  const STEPS = 720;
  let best = Math.PI;
  let widest = -Infinity;
  for (let step = 0; step <= STEPS; step++) {
    const turn = Math.PI - ((Math.PI / count) * step) / STEPS;
    const places = Array.from({ length: count }, (_, k) => Math.cos(turn + (2 * Math.PI * k) / count));
    places.sort((a, b) => a - b);
    let gap = Infinity;
    for (let k = 1; k < count; k++) gap = Math.min(gap, places[k] - places[k - 1]);
    if (gap > widest) {
      widest = gap;
      best = turn;
    }
  }
  return best;
}

/** Moves the centroid to the origin and scales the farthest node to radius 1. */
function fitToUnitSphere(points: Point3[]): void {
  const n = points.length || 1;
  const center: Point3 = [0, 0, 0];
  for (const p of points) for (let k = 0; k < 3; k++) center[k] += p[k] / n;
  let radius = 0;
  for (const p of points) {
    for (let k = 0; k < 3; k++) p[k] -= center[k];
    radius = Math.max(radius, Math.hypot(p[0], p[1], p[2]));
  }
  if (radius === 0) return;
  for (const p of points) for (let k = 0; k < 3; k++) p[k] /= radius;
}

export function layoutGraph({ count, links: allLinks, vectors }: LayoutInput): Point3[] {
  const random = createRandom(20261203);
  const position: Point3[] = Array.from({ length: count }, () => [0, 0, 0]);

  const [body = [], ...rest] = linkedGroups(count, allLinks);
  const loose = rest.flat().sort((a, b) => a - b);
  const inBody = new Array<boolean>(count).fill(false);
  for (const i of body) inBody[i] = true;
  body.sort((a, b) => a - b);
  const links = allLinks.filter((link) => inBody[link.source] && inBody[link.target]);

  // 1. Seed from meaning.
  const embedded = body.filter((i) => vectors[i]);
  if (embedded.length > 3) {
    const projected = projectToThreeAxes(
      embedded.map((i) => vectors[i]!),
      random
    );
    fitToUnitSphere(projected);
    embedded.forEach((i, k) => (position[i] = projected[k]));
  }
  // A node without an embedding starts between the nodes it links to.
  const neighbours: number[][] = Array.from({ length: count }, () => []);
  for (const link of links) {
    neighbours[link.source].push(link.target);
    neighbours[link.target].push(link.source);
  }
  for (const i of body) {
    if (vectors[i]) continue;
    const placed = neighbours[i].filter((j) => vectors[j]);
    const p: Point3 = [0, 0, 0];
    for (const j of placed) for (let k = 0; k < 3; k++) p[k] += position[j][k] / placed.length;
    position[i] = p;
  }
  // Two nodes on the same spot would repel in no particular direction.
  for (const i of body) for (let k = 0; k < 3; k++) position[i][k] += (random() - 0.5) * 0.02;

  // 2. Relax. A link moves its less connected end more, so hubs stay put.
  const degree = new Float64Array(count);
  for (const link of links) {
    degree[link.source]++;
    degree[link.target]++;
  }
  // Layout units: the seed fits in radius 1, so spread it to give links room.
  const spread = Math.cbrt(body.length);
  for (const i of body) for (let k = 0; k < 3; k++) position[i][k] *= spread;

  const velocity: Point3[] = Array.from({ length: count }, () => [0, 0, 0]);
  for (let tick = 0; tick < TICKS; tick++) {
    const alpha = 1 - tick / TICKS;

    for (const { source, target, distance, strength } of links) {
      const a = position[source];
      const b = position[target];
      const dx = b[0] + velocity[target][0] - a[0] - velocity[source][0];
      const dy = b[1] + velocity[target][1] - a[1] - velocity[source][1];
      const dz = b[2] + velocity[target][2] - a[2] - velocity[source][2];
      const length = Math.hypot(dx, dy, dz) || 1e-6;
      const pull = ((length - distance) / length) * alpha * strength;
      const targetShare = degree[source] / (degree[source] + degree[target]);
      velocity[target][0] -= dx * pull * targetShare;
      velocity[target][1] -= dy * pull * targetShare;
      velocity[target][2] -= dz * pull * targetShare;
      velocity[source][0] += dx * pull * (1 - targetShare);
      velocity[source][1] += dy * pull * (1 - targetShare);
      velocity[source][2] += dz * pull * (1 - targetShare);
    }

    for (let a = 0; a < body.length; a++) {
      const i = body[a];
      for (let b = a + 1; b < body.length; b++) {
        const j = body[b];
        const dx = position[j][0] - position[i][0];
        const dy = position[j][1] - position[i][1];
        const dz = position[j][2] - position[i][2];
        const d2 = Math.max(dx * dx + dy * dy + dz * dz, MIN_DISTANCE * MIN_DISTANCE);
        const push = (REPULSION * alpha) / (d2 * Math.sqrt(d2));
        velocity[i][0] -= dx * push;
        velocity[i][1] -= dy * push;
        velocity[i][2] -= dz * push;
        velocity[j][0] += dx * push;
        velocity[j][1] += dy * push;
        velocity[j][2] += dz * push;
      }
    }

    for (const i of body) {
      for (let k = 0; k < 3; k++) {
        velocity[i][k] -= position[i][k] * CENTER_PULL * alpha;
        velocity[i][k] *= VELOCITY_KEEP;
        position[i][k] += velocity[i][k];
      }
    }
  }

  fitToUnitSphere(body.map((i) => position[i]));

  // 3. Park the loose nodes on a ring above the graph. The ring lies around
  // the vertical axis: the graph turns about that axis, so the ring stays at
  // the top of the view whichever way the graph faces. Above, not below: the
  // camera looks down at the graph a little, so its near side reaches low in
  // the view and its far side leaves room over it. The ring is turned so that
  // the front view shows its nodes side by side.
  if (loose.length > 0) {
    // One node alone sits on the axis.
    const radius = loose.length > 1 ? RING_SPACING / (2 * Math.sin(Math.PI / loose.length)) : 0;
    let top = 0;
    for (const i of body) top = Math.max(top, position[i][1]);
    const height = top + RING_RISE;
    const turn = FRONT_YAW + turnOfRing(loose.length);
    let reach = 0;
    loose.forEach((i, k) => {
      const angle = turn + (2 * Math.PI * k) / loose.length;
      position[i] = [radius * Math.cos(angle), height + (k % 2) * RING_STEP, radius * Math.sin(angle)];
      reach = Math.max(reach, Math.hypot(...position[i]));
    });
    // The graph keeps its place and its size, unless the ring reaches out of radius 1.
    if (reach > 1) for (const p of position) for (let k = 0; k < 3; k++) p[k] /= reach;
  }

  return position;
}
