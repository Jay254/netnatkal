/** Counts failed attempts per key in memory (one server process), to slow down password and code guessing. */
export function attemptLimiter(max: number, windowMs: number) {
  const failures = new Map<string, { count: number; until: number }>();
  return {
    blocked(key: string): boolean {
      const f = failures.get(key);
      return !!f && f.until > Date.now() && f.count >= max;
    },
    fail(key: string): void {
      const now = Date.now();
      if (failures.size > 5000) for (const [k, f] of failures) if (f.until <= now) failures.delete(k);
      const f = failures.get(key);
      if (f && f.until > now) f.count++;
      else failures.set(key, { count: 1, until: now + windowMs });
    },
    clear(key: string): void {
      failures.delete(key);
    },
    /** Forgets failures from everywhere for this sign-in name. For limiters whose keys are `address|name`. */
    clearName(name: string): void {
      for (const key of failures.keys()) if (key.endsWith(`|${name}`)) failures.delete(key);
    },
  };
}
