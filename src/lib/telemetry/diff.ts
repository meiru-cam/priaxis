export function computeDiff<T extends Record<string, unknown>>(
  before: T,
  after: Partial<T>,
  fields: readonly (keyof T)[],
): Record<string, { from: unknown; to: unknown }> | undefined {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const f of fields) {
    if (!(f in after)) continue;
    const from = before[f];
    const to = (after as T)[f];
    if (!Object.is(from, to)) diff[f as string] = { from, to };
  }
  return Object.keys(diff).length > 0 ? diff : undefined;
}
