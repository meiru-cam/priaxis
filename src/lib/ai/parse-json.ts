/**
 * Parse AI response text into typed JSON. Tolerates:
 * - Markdown code fences (```json ... ```)
 * - Leading/trailing prose around JSON
 * - Truncated JSON (missing closing brackets/braces)
 * - Trailing commas
 * - Unclosed strings
 */
export function parseAIJson<T>(raw: string): T | null {
  if (!raw || !raw.trim()) return null;
  let text = raw.trim();

  // Strip markdown fences
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) text = fenceMatch[1].trim();

  // Extract JSON object
  const objectMatch = text.match(/\{[\s\S]*\}/);
  if (objectMatch) text = objectMatch[0];
  else return null;

  // Attempt 1: direct parse
  try {
    return JSON.parse(text) as T;
  } catch {
    // continue
  }

  // Attempt 2: close missing brackets/braces
  try {
    let repaired = text;
    const openBraces = (repaired.match(/\{/g) || []).length;
    const closeBraces = (repaired.match(/\}/g) || []).length;
    const openBrackets = (repaired.match(/\[/g) || []).length;
    const closeBrackets = (repaired.match(/\]/g) || []).length;
    repaired += ']'.repeat(Math.max(0, openBrackets - closeBrackets));
    repaired += '}'.repeat(Math.max(0, openBraces - closeBraces));
    return JSON.parse(repaired) as T;
  } catch {
    // continue
  }

  // Attempt 3: fix trailing commas + unclosed strings + close brackets
  try {
    let repaired = text.replace(/,(\s*[\]}])/g, '$1');
    const quoteCount = (repaired.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) repaired += '"';
    const openBraces = (repaired.match(/\{/g) || []).length;
    const closeBraces = (repaired.match(/\}/g) || []).length;
    const openBrackets = (repaired.match(/\[/g) || []).length;
    const closeBrackets = (repaired.match(/\]/g) || []).length;
    repaired += ']'.repeat(Math.max(0, openBrackets - closeBrackets));
    repaired += '}'.repeat(Math.max(0, openBraces - closeBraces));
    return JSON.parse(repaired) as T;
  } catch {
    // all repair attempts failed
  }

  return null;
}
