function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeValue(item));
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const prop = record[key];
      if (prop !== undefined) {
        sorted[key] = normalizeValue(prop);
      }
    }
    return sorted;
  }

  return value;
}

/**
 * Serialize any value into deterministic canonical JSON with lexicographically sorted keys.
 * Prevents hash drift caused by PostgreSQL JSONB key reordering.
 */
export function canonicalize(value: unknown): string {
  return JSON.stringify(normalizeValue(value));
}
