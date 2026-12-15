export const delay = (min = 250, max = 650) =>
  new Promise<void>((r) => setTimeout(r, min + Math.random() * (max - min)));

export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function paginate<T>(all: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize;
  return { items: all.slice(start, start + pageSize), total: all.length };
}

export const daysAgo = (d: number, h = 0) =>
  new Date(Date.now() - d * 86_400_000 - h * 3_600_000).toISOString();
