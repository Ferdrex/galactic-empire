import { civEmblem, type EmblemShape } from "@/game/emblem";
import { mulberry32 } from "@/game/rng";
import type { Civilizacion } from "@/game/types";

function polygonPoints(cx: number, cy: number, r: number, count: number, rotate: number, innerR?: number): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const a = rotate + i * step;
    const rad = innerR !== undefined && i % 2 === 1 ? innerR : r;
    pts.push(`${cx + Math.cos(a) * rad},${cy + Math.sin(a) * rad}`);
  }
  return pts.join(" ");
}

function Shape({ shape, color, ring, seed, points }: { shape: EmblemShape; color: string; ring: string; seed: number; points: number }) {
  const rng = mulberry32(seed);
  const rot = rng() * Math.PI * 2;
  const cx = 32;
  const cy = 32;

  if (shape === "sunburst") {
    const rays = 8 + Math.floor(rng() * 5);
    return (
      <g>
        {Array.from({ length: rays }, (_, i) => {
          const a = rot + (i / rays) * Math.PI * 2;
          return (
            <line key={i} x1={cx} y1={cy} x2={cx + Math.cos(a) * 26} y2={cy + Math.sin(a) * 26} stroke={color} strokeWidth={2} strokeLinecap="round" />
          );
        })}
        <circle cx={cx} cy={cy} r={9} fill={color} />
        <circle cx={cx} cy={cy} r={4} fill={ring} />
      </g>
    );
  }
  if (shape === "blade") {
    return (
      <g stroke={color} strokeWidth={3} strokeLinejoin="round" fill="none">
        <polyline points={`14,30 32,12 50,30`} />
        <polyline points={`14,42 32,24 50,42`} />
        <circle cx={cx} cy={cy} r={2.5} fill={ring} stroke="none" />
      </g>
    );
  }
  if (shape === "star") {
    return (
      <polygon
        points={polygonPoints(cx, cy, 24, points * 2, rot - Math.PI / 2, 10)}
        fill={color}
        stroke={ring}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    );
  }
  if (shape === "hexagon") {
    return (
      <g>
        <polygon points={polygonPoints(cx, cy, 23, 6, rot)} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
        <polygon points={polygonPoints(cx, cy, 10, 6, rot)} fill={ring} />
      </g>
    );
  }
  if (shape === "rings") {
    const offset = 9;
    return (
      <g fill="none" strokeWidth={2.5}>
        <circle cx={cx - offset * Math.cos(rot)} cy={cy - offset * Math.sin(rot)} r={15} stroke={color} />
        <circle cx={cx + offset * Math.cos(rot + 2.1)} cy={cy + offset * Math.sin(rot + 2.1)} r={15} stroke={ring} />
        <circle cx={cx + offset * Math.cos(rot - 2.1)} cy={cy + offset * Math.sin(rot - 2.1)} r={15} stroke={color} opacity={0.6} />
      </g>
    );
  }
  if (shape === "crown") {
    return (
      <g fill={color}>
        <polygon points="14,40 14,26 21,33 32,16 43,33 50,26 50,40" stroke={ring} strokeWidth={1.5} strokeLinejoin="round" />
      </g>
    );
  }
  if (shape === "network") {
    const nodeCount = 5 + Math.floor(rng() * 3);
    const nodes = Array.from({ length: nodeCount }, () => {
      const a = rng() * Math.PI * 2;
      const r = 12 + rng() * 12;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });
    return (
      <g>
        {nodes.map((n, i) =>
          nodes.slice(i + 1).map((m, j) => (
            <line key={`${i}-${j}`} x1={n.x} y1={n.y} x2={m.x} y2={m.y} stroke={color} strokeWidth={1} opacity={0.5} />
          )),
        )}
        <circle cx={cx} cy={cy} r={3} fill={ring} />
        {nodes.map((n, i) => (
          <circle key={i} cx={n.x} cy={n.y} r={2.4} fill={color} />
        ))}
      </g>
    );
  }
  if (shape === "concentric") {
    return (
      <g fill="none" strokeWidth={2}>
        <circle cx={cx} cy={cy} r={22} stroke={color} />
        <circle cx={cx} cy={cy} r={14} stroke={ring} />
        <circle cx={cx} cy={cy} r={6} fill={color} stroke="none" />
      </g>
    );
  }
  if (shape === "lattice") {
    const cells = [0, 1, 2];
    return (
      <g transform={`rotate(${(rot * 180) / Math.PI}, ${cx}, ${cy})`}>
        {cells.map((r) =>
          cells.map((c) => (
            <rect
              key={`${r}-${c}`}
              x={cx - 21 + c * 14}
              y={cy - 21 + r * 14}
              width={11}
              height={11}
              fill={(r + c) % 2 === 0 ? color : ring}
              opacity={0.9}
            />
          )),
        )}
      </g>
    );
  }
  // swarm
  const dots = 9 + Math.floor(rng() * 6);
  return (
    <g>
      {Array.from({ length: dots }, (_, i) => {
        const a = rng() * Math.PI * 2;
        const r = rng() * 22;
        return <circle key={i} cx={cx + Math.cos(a) * r} cy={cy + Math.sin(a) * r} r={2.2 + rng() * 1.6} fill={i % 3 === 0 ? ring : color} />;
      })}
    </g>
  );
}

/** A deterministic, procedurally generated badge for a civilization — see game/emblem.ts. Same civ, same emblem, every time. */
export function CivEmblem({ civ, size = 40 }: { civ: Civilizacion; size?: number }) {
  const spec = civEmblem(civ);
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <circle cx={32} cy={32} r={31} fill="none" stroke={spec.color} strokeOpacity={0.25} strokeWidth={1} />
      <Shape {...spec} />
    </svg>
  );
}
