/**
 * DoD ↔ task sync helpers.
 *
 * `quest.definitionOfDone` is a textual mirror of the names of linked active tasks.
 * These pure helpers compute the new DoD string for the three reverse-sync ops
 * (append / remove / rename); they return `null` when the change is a no-op so
 * callers can skip the state write — that idempotence is also what prevents a
 * loop with the forward sync inside `updateQuest`.
 */

const PREFIX_RE = /^[-*•]\s*|^\d+\.\s*/;

// Trim FIRST then strip prefix — matches `parseDefinitionOfDone` in
// `season-utils.ts`. Otherwise leading whitespace before a bullet (e.g.
// `"  - Foo"`) leaves the prefix in place and creates a parser asymmetry
// that the forward and reverse syncs would disagree about.
function lineContent(line: string): string {
    return line.trim().replace(PREFIX_RE, '').trim();
}

export function appendNameToDod(currentDod: string | undefined, name: string): string | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const lines = (currentDod || '').split('\n');
    if (lines.some((line) => lineContent(line) === trimmed)) return null;
    if (!currentDod || !currentDod.trim()) return `- ${trimmed}`;
    return `${currentDod.replace(/\n+$/, '')}\n- ${trimmed}`;
}

export function removeNameFromDod(currentDod: string | undefined, name: string): string | null {
    if (!currentDod) return null;
    const target = name.trim();
    if (!target) return null;
    let removed = false;
    const newLines = currentDod.split('\n').filter((line) => {
        if (removed) return true;
        if (lineContent(line) === target) {
            removed = true;
            return false;
        }
        return true;
    });
    return removed ? newLines.join('\n') : null;
}

export function renameNameInDod(
    currentDod: string | undefined,
    oldName: string,
    newName: string,
): string | null {
    if (!currentDod) return null;
    const oldTrim = oldName.trim();
    const newTrim = newName.trim();
    if (!oldTrim || !newTrim || oldTrim === newTrim) return null;
    let renamed = false;
    const newLines = currentDod.split('\n').map((line) => {
        if (renamed) return line;
        if (lineContent(line) !== oldTrim) return line;
        // Match prefix off the trimmed line so leading whitespace before a
        // bullet doesn't hide the prefix from us.
        const prefixMatch = line.trim().match(PREFIX_RE);
        const prefix = prefixMatch ? prefixMatch[0] : '- ';
        renamed = true;
        return `${prefix}${newTrim}`;
    });
    return renamed ? newLines.join('\n') : null;
}
