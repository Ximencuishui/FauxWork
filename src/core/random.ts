export function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailyRandom(key: string, salt = ''): () => number {
  return mulberry32(hashString(`${key}:${salt}`));
}

export function pickBySeed<T>(items: readonly T[], key: string, salt = ''): T {
  const random = dailyRandom(key, salt);
  return items[Math.floor(random() * items.length)];
}

export function shuffleBySeed<T>(items: readonly T[], key: string, salt = ''): T[] {
  const result = [...items];
  const random = dailyRandom(key, salt);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
