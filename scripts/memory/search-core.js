// scripts/memory/search-core.js
// Pure ranking core: cosine similarity, structured filtering, top-k.
// No IO, no embedding — deterministic and fully unit-testable.

export function cosineSim(a, b) {
  if (!a || !b || a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function applyFilters(cases, filters = {}) {
  return cases.filter((c) => {
    if (filters.kind && c.kind !== filters.kind) return false;
    if (filters.period && c.period !== filters.period) return false;
    if (filters.outcome && c.meta?.outcome !== filters.outcome) return false;
    if (filters.dateFrom && c.date < filters.dateFrom) return false;
    if (filters.dateTo && c.date > filters.dateTo) return false;
    if (filters.valueTags?.length) {
      const tags = c.meta?.valueTags || [];
      if (!filters.valueTags.some((t) => tags.includes(t))) return false;
    }
    if (filters.questIds?.length) {
      const qs = c.meta?.questIds || [];
      if (!filters.questIds.some((q) => qs.includes(q))) return false;
    }
    return true;
  });
}

const shape = (c, score) => ({
  id: c.id, kind: c.kind, date: c.date, period: c.period,
  situationText: c.situationText, decisionText: c.decisionText,
  outcomeText: c.outcomeText, meta: c.meta, score,
});

/**
 * @param {{queryEmbedding:number[]|null, cases:object[], filters?:object, k?:number}} args
 * @returns {{results:object[], degraded:boolean}}
 */
export function rankCases({ queryEmbedding, cases, filters = {}, k = 3 }) {
  const survivors = applyFilters(cases, filters);
  const anyNull = survivors.some((c) => !c.embedding);
  if (!queryEmbedding || anyNull) {
    const byRecency = [...survivors].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return { results: byRecency.slice(0, k).map((c) => shape(c, null)), degraded: true };
  }
  const scored = survivors
    .map((c) => ({ c, score: cosineSim(queryEmbedding, c.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ c, score }) => shape(c, score));
  return { results: scored, degraded: false };
}
