"use strict";
const SVG_NS = "http://www.w3.org/2000/svg";
const MAIN = { x: 180, y: 207, radius: 118 };
// Seeded random number generation
function hashSeed(text) {
  let hash = 2166136261;
  for (const character of text) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function seededRandom(seed) {
  let value = hashSeed(seed);
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = Math.imul(value ^ (value >>> 15), value | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function range(random, min, max) {
  return min + (max - min) * random();
}
function integer(random, min, max) {
  return Math.floor(range(random, min, max + 1));
}
function choose(random, items) {
  return items[Math.floor(random() * items.length)];
}
function readRecipient() {
  const params = new URLSearchParams(window.location.search);
  if (params.has("random")) {
    const seed = Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) =>
      n.toString(16).padStart(8, "0"),
    ).join("");
    return { name: "", seed: "random-" + seed };
  }
  const input = params.get("name") || "";
  const name = Array.from(input.normalize("NFC").trim().replace(/\s+/gu, " "))
    .slice(0, 80)
    .join("");
  return { name, seed: name ? name.toLowerCase() : "winter" };
}
// SVG geometry helpers
function svgElement(tag, attributes = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}
function point(x, y) {
  return `${x.toFixed(3)} ${y.toFixed(3)}`;
}
function pathFrom(points, close = false) {
  return (
    points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${point(x, y)}`).join(" ") +
    (close ? " Z" : "")
  );
}
function hexagon(radius) {
  return pathFrom(
    Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3;
      return [Math.sin(a) * radius, -Math.cos(a) * radius];
    }),
    true,
  );
}
function addPath(group, d, weight, color) {
  group.append(svgElement("path", { d, "stroke-width": weight, stroke: color }));
}
// Keep every branch inside its 60-degree sector and within the crystal radius.
function sectorPoint(x, y) {
  x = Math.min(Math.max(x, 0), y * 0.55);
  const scale = Math.min(1, 98.5 / Math.hypot(x, y));
  return [x * scale, y * scale];
}
function mirroredBranch(arm, points, weight, color) {
  for (const side of [-1, 1])
    addPath(arm, pathFrom(points.map(([x, y]) => [side * x, -y])), weight, color);
}
// Draw one sector, then repeat at exact 60-degree intervals.
function makeClassicCrystal(random, color) {
  const crystal = svgElement("g", {
    fill: "none",
    stroke: color,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  const family = choose(random, ["fern", "stellar", "crystal", "spear", "plate"]);
  const density = choose(random, family === "fern" ? [1, 2, 2, 2] : [0, 0, 1, 2]);
  const weight = range(random, density === 2 ? 1.55 : 1.9, density === 2 ? 2.3 : 3.2);
  const arm = svgElement("g");
  const start = family === "crystal" ? range(random, 10, 17) : 0;
  const count =
    density === 2
      ? integer(random, 4, 5)
      : density === 1
        ? integer(random, 3, 4)
        : integer(random, 2, 3);
  const first = range(random, 22, 37);
  const last = family === "crystal" ? range(random, 58, 69) : range(random, 70, 83);
  const angle = (range(random, 33, 70) * Math.PI) / 180;
  const span = range(random, 16, 35);
  const profile = choose(random, ["taper", "bell", "flare", "alternating"]);
  addPath(
    arm,
    pathFrom([
      [0, -start],
      [0, -100],
    ]),
    weight,
    color,
  );
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const base = first + (last - first) * t;
    const factor =
      profile === "taper"
        ? 1.22 - 0.68 * t
        : profile === "flare"
          ? 0.64 + 0.6 * t
          : profile === "alternating"
            ? i % 2 === 0
              ? 1.15
              : 0.75
            : 0.66 + 0.53 * Math.sin(Math.PI * t);
    const length = Math.min(
      span * factor,
      (96 - base) / Math.cos(angle),
      (base * 0.54) / Math.max(0.08, Math.sin(angle) - 0.54 * Math.cos(angle)),
    );
    const [x, y] = sectorPoint(length * Math.sin(angle), base + length * Math.cos(angle));
    mirroredBranch(
      arm,
      [
        [0, base],
        [x, y],
      ],
      weight * 0.88,
      color,
    );
    if (density === 0 || length < 12) continue;
    // Secondary branches sprout from the main diagonals, not the central spoke.
    const q = range(random, 0.4, 0.57);
    const tx = x * q;
    const ty = base + (y - base) * q;
    const secondaryLength = Math.min(range(random, 9, 17), 99 - ty);
    const [sx, sy] = sectorPoint(tx + secondaryLength * 0.13, ty + secondaryLength);
    mirroredBranch(
      arm,
      [
        [tx, ty],
        [sx, sy],
      ],
      weight * 0.68,
      color,
    );
    if (density === 2 && secondaryLength > 7) {
      // Third-order twigs branch from the secondary branch itself.
      const fraction = range(random, 0.47, 0.68);
      const bx = tx + (sx - tx) * fraction;
      const by = ty + (sy - ty) * fraction;
      const twig = range(random, 4.5, 8.5);
      const [ox, oy] = sectorPoint(bx + twig * 0.9, by + twig * 0.6);
      const [ix, iy] = sectorPoint(bx - twig * 0.7, by + twig * 0.75);
      mirroredBranch(
        arm,
        [
          [bx, by],
          [ox, oy],
        ],
        weight * 0.46,
        color,
      );
      if (bx > 7)
        mirroredBranch(
          arm,
          [
            [bx, by],
            [ix, iy],
          ],
          weight * 0.46,
          color,
        );
      const ux = x * 0.76;
      const uy = base + (y - base) * 0.76;
      const [vx, vy] = sectorPoint(ux + 4, uy + range(random, 6, 10));
      mirroredBranch(
        arm,
        [
          [ux, uy],
          [vx, vy],
        ],
        weight * 0.58,
        color,
      );
    }
  }
  if (family === "crystal") {
    const shoulder = range(random, 8, 20);
    const base = range(random, 57, 69);
    const middle = range(random, 75, 87);
    addPath(
      arm,
      pathFrom(
        [
          [0, -base],
          [-shoulder, -middle],
          [0, -100],
          [shoulder, -middle],
        ],
        true,
      ),
      weight * 0.8,
      color,
    );
  } else if (family === "spear" || (family === "stellar" && random() < 0.48)) {
    const width = family === "spear" ? range(random, 7, 13) : range(random, 3, 7);
    const lower = range(random, 83, 92);
    addPath(
      arm,
      pathFrom([
        [-width, -lower],
        [0, -100],
        [width, -lower],
      ]),
      weight * 0.82,
      color,
    );
  }
  for (let i = 0; i < 6; i++) {
    const sector = arm.cloneNode(true);
    sector.setAttribute("transform", `rotate(${i * 60})`);
    crystal.append(sector);
  }
  if (family === "plate") {
    const ring = range(random, 32, 51);
    addPath(crystal, hexagon(ring), weight * 0.86, color);
    addPath(crystal, hexagon(ring * range(random, 0.46, 0.64)), weight * 0.69, color);
  } else if (family === "crystal" || family === "stellar" || random() < 0.48) {
    const ring = Math.max(start, range(random, 10, 25));
    addPath(crystal, hexagon(ring), weight * 0.87, color);
    if (family === "crystal") addPath(crystal, hexagon(ring * 0.52), weight * 0.58, color);
  }
  return {
    crystal,
    family,
    density,
    branchCount: count,
    branchAngle: (angle * 180) / Math.PI,
    branchSpan: span,
    weight,
  };
}
// Integrated crystals use broader branches and connected sectors.
function makeIntegratedCrystal(random, color) {
  const crystal = svgElement("g", {
    fill: "none",
    stroke: color,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  const family = choose(random, ["fern", "stellar", "crystal", "spear", "plate"]);
  const density = choose(random, family === "fern" ? [1, 1, 1, 2] : [0, 0, 1, 1, 1, 2, 2]);
  const weight = range(random, density === 2 ? 1.7 : 2.1, density === 2 ? 2.4 : 3.1);
  const count = density === 0 ? 3 : density === 2 ? 4 : integer(random, 3, 4);
  const first = range(random, 23, 34);
  const last = family === "crystal" ? range(random, 60, 71) : range(random, 72, 83);
  const angle = (range(random, density === 2 ? 59 : density === 1 ? 54 : 49, 73) * Math.PI) / 180;
  const span = range(random, density === 2 ? 27 : 24, 37);
  const profile = choose(random, ["taper", "bell", "flare", "alternating"]);
  const arm = svgElement("g");
  const join = family !== "plate" && random() < (density === 0 ? 0.2 : density === 1 ? 0.42 : 0.65);
  const joinIndex = join ? (random() < 0.7 ? 0 : 1) : -1;
  const sectorEdge = Math.tan(Math.PI / 6);
  addPath(
    arm,
    pathFrom([
      [0, 0],
      [0, -100],
    ]),
    weight,
    color,
  );
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const base = first + (last - first) * t;
    const factor =
      profile === "taper"
        ? 1.2 - 0.55 * t
        : profile === "flare"
          ? 0.9 + 0.22 * t
          : profile === "alternating"
            ? i % 2 === 0
              ? 1.13
              : 0.84
            : 0.82 + 0.4 * Math.sin(Math.PI * t);
    const length = Math.min(span * factor, (96 - base) / Math.cos(angle));
    let [x, y] = sectorPoint(length * Math.sin(angle), base + length * Math.cos(angle));
    // A single lower or middle tier may meet its neighbouring sector exactly,
    // forming a connected snow-crystal silhouette instead of six isolated feathers.
    if (i === joinIndex) {
      y = base + range(random, 10, 19);
      x = y * sectorEdge;
      const scale = Math.min(1, 98 / Math.hypot(x, y));
      x *= scale;
      y *= scale;
    } else if (i === 0 || (i === 1 && density > 0)) {
      // Preserve breathing room but make early branches span most of their sector.
      [x, y] = sectorPoint(Math.max(x, y * range(random, 0.4, 0.52)), y);
    }
    mirroredBranch(
      arm,
      [
        [0, base],
        [x, y],
      ],
      weight * 0.86,
      color,
    );
    // Keep the broad stems clear. Add finer offshoots only where there is space.
    if (
      density === 0 ||
      i === joinIndex ||
      x < 14 ||
      (i === count - 1 && random() < (density === 2 ? 0.3 : 0.7))
    )
      continue;
    const q = range(random, 0.53, 0.72);
    const tx = x * q;
    const ty = base + (y - base) * q;
    const secondaryLength = range(random, 8, 13);
    const [sx, sy] = sectorPoint(
      tx + secondaryLength * range(random, 0.36, 0.69),
      ty + secondaryLength * 0.85,
    );
    if (Math.hypot(sx - tx, sy - ty) < 4) continue;
    mirroredBranch(
      arm,
      [
        [tx, ty],
        [sx, sy],
      ],
      weight * 0.64,
      color,
    );
    if (density === 2 && x > 18 && Math.hypot(sx - tx, sy - ty) > 7) {
      const f = range(random, 0.53, 0.67);
      const bx = tx + (sx - tx) * f;
      const by = ty + (sy - ty) * f;
      const twig = range(random, 5, 8);
      const [ox, oy] = sectorPoint(bx + twig * 0.8, by + twig * 0.52);
      if (Math.hypot(ox - bx, oy - by) > 2.5)
        mirroredBranch(
          arm,
          [
            [bx, by],
            [ox, oy],
          ],
          weight * 0.46,
          color,
        );
      if (i > 0 && random() < 0.48) {
        const [ix, iy] = sectorPoint(bx - twig * 0.68, by + twig * 0.8);
        mirroredBranch(
          arm,
          [
            [bx, by],
            [ix, iy],
          ],
          weight * 0.46,
          color,
        );
      }
    }
  }
  // Distinct tips are retained, but kept clear of crowded outer branches.
  if (family === "crystal") {
    const shoulder = range(random, 8, 16);
    const base = range(random, 64, 74);
    const middle = range(random, 80, 87);
    addPath(
      arm,
      pathFrom(
        [
          [0, -base],
          [-shoulder, -middle],
          [0, -100],
          [shoulder, -middle],
        ],
        true,
      ),
      weight * 0.76,
      color,
    );
  } else if (family === "spear" || (family === "stellar" && random() < 0.36)) {
    const width = family === "spear" ? range(random, 6, 11) : range(random, 3, 7);
    const lower = range(random, 85, 92);
    addPath(
      arm,
      pathFrom([
        [-width, -lower],
        [0, -100],
        [width, -lower],
      ]),
      weight * 0.78,
      color,
    );
  }
  for (let i = 0; i < 6; i++) {
    const sector = arm.cloneNode(true);
    sector.setAttribute("transform", `rotate(${i * 60})`);
    crystal.append(sector);
  }
  if (family === "plate") {
    const ring = range(random, 35, 49);
    addPath(crystal, hexagon(ring), weight * 0.82, color);
    if (density === 0 || random() < 0.42)
      addPath(crystal, hexagon(ring * range(random, 0.45, 0.62)), weight * 0.67, color);
  } else if (family === "stellar" || family === "crystal" || (!join && random() < 0.74)) {
    addPath(crystal, hexagon(range(random, 13, 23)), weight * 0.77, color);
  }
  return crystal;
}
function positionCrystal(crystal, rotation) {
  crystal.setAttribute(
    "transform",
    `translate(${MAIN.x.toFixed(3)} ${MAIN.y.toFixed(3)}) rotate(${rotation.toFixed(3)}) scale(${(MAIN.radius / 100).toFixed(5)})`,
  );
  return crystal;
}
// Select the geometry best suited to the crystal’s structure.
function classicGeometryFits({ family, density, branchAngle, branchSpan, branchCount, weight }) {
  if (density === 0)
    return (
      (branchCount >= 3 && branchAngle >= 51 && weight >= 2.3) ||
      (family === "plate" && branchAngle >= 44)
    );
  if (density === 1) return branchAngle >= 54;
  return branchAngle >= 60 && branchSpan >= 26;
}
function mainCrystal(seed) {
  const classicRandom = seededRandom(seed + "|central");
  const classic = makeClassicCrystal(classicRandom, "#44749d");
  const classicRotation = range(classicRandom, -28, 28);
  if (classicGeometryFits(classic)) return { crystal: classic.crystal, rotation: classicRotation };
  const random = seededRandom(seed + "|integrated");
  const crystal = makeIntegratedCrystal(random, "#44749d");
  return { crystal, rotation: range(random, -28, 28) };
}
