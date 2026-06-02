// scripts/memory/embed.js
// Ollama embedding seam. Local, self-hosted. Never throws: returns null per
// text on any failure so the caller can store `embedding: null` and continue.

export function getEmbedConfig() {
  return {
    url: process.env.OLLAMA_URL || 'http://localhost:11434',
    model: process.env.EMBED_MODEL || 'nomic-embed-text',
    dim: Number(process.env.EMBED_DIM || 768),
  };
}

/**
 * @param {string[]} texts
 * @returns {Promise<(number[]|null)[]>} one entry per input, in order
 */
export async function embed(texts) {
  if (!texts || texts.length === 0) return [];
  const { url, model } = getEmbedConfig();
  const out = [];
  for (const prompt of texts) {
    try {
      const res = await fetch(`${url}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt }),
      });
      if (!res.ok) { out.push(null); continue; }
      const data = await res.json();
      out.push(Array.isArray(data?.embedding) ? data.embedding : null);
    } catch {
      out.push(null);
    }
  }
  return out;
}
