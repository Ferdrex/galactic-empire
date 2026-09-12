export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function derive(seed: number, salt: number): Rng {
  return mulberry32((Math.imul(seed ^ 0x9e3779b9, salt + 1) ^ (salt >>> 0)) >>> 0);
}

export function mix(a: number, b: number): number {
  return (Math.imul(a ^ b, 0x9e3779b9) ^ (b << 7)) >>> 0;
}

export function randInt(rng: Rng, min: number, max: number): number {
  if (max < min) return min;
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function randRange(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)] as T;
}

export function pickWeighted<T>(rng: Rng, items: readonly { item: T; w: number }[]): T {
  let total = 0;
  for (const it of items) total += it.w;
  let r = rng() * total;
  for (const it of items) {
    r -= it.w;
    if (r <= 0) return it.item;
  }
  return items[items.length - 1]!.item;
}

export function shuffle<T>(rng: Rng, arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

export function chance(rng: Rng, p: number): boolean {
  return rng() < p;
}

export function seedLabel(seed: number): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const n = seed >>> 0;
  const c1 = a[n % a.length]!;
  const c2 = a[Math.floor(n / a.length) % a.length]!;
  const c3 = a[Math.floor(n / (a.length * a.length)) % a.length]!;
  const num = (n % 9000) + 1000;
  return `${c1}${c2}${c3}-${num}`;
}

export function parseSeedLabel(s: string): number | null {
  const t = s.trim().toUpperCase();
  if (!t) return null;
  if (/^\d+$/.test(t)) return (Number(t) >>> 0) || 1;
  if (t.length >= 3) return hashString(t) || 1;
  return null;
}

/** Same label always yields the same numeric seed, so a copied universe code is replayable. */
export function canonicalSeed(input?: string): { seed: number; label: string } {
  const raw = input?.trim();
  if (raw) {
    const label = raw.toUpperCase();
    if (/^\d+$/.test(label)) {
      const seed = (Number(label) >>> 0) || 1;
      return { seed, label: seedLabel(seed) };
    }
    return { seed: hashString(label) || 1, label };
  }
  const n = ((Math.imul(Date.now() ^ 0x9e3779b9, 0x85ebca6b) >>> 0) || 1);
  const label = seedLabel(n);
  return { seed: hashString(label) || 1, label };
}
