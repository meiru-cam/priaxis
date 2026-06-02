/**
 * Authority-partition table for bridge-authoritative sync.
 * Lists AGENT-owned fields per entity kind. The user may write any field
 * except these; an agent/CLI origin may write ONLY these. See
 * docs/superpowers/specs/2026-05-24-bridge-authoritative-substrate-design.md.
 */

// Maps an entity kind to its location inside the nested AppState (v24).
export const ENTITY_PATHS = {
  season: ['entities', 'seasons'],
  quest: ['entities', 'quests'],
  task: ['entities', 'tasks'],
  habit: ['recurring', 'habits'],
};

// Forward-looking: these are the fields the controller/forecaster will write.
// `lockState` is deliberately separate from `status` (which stays user-owned).
export const AGENT_OWNED = {
  season: ['forecast', 'draftRefs'],
  quest: ['lockState', 'lockReason', 'unlockCondition', 'forecast', 'draftRefs'],
  task: ['forecast', 'draftRefs'],
  habit: [],
};

export function isAgentOrigin(origin) {
  return origin === 'cli' || (typeof origin === 'string' && origin.startsWith('agent'));
}

/**
 * @returns {{ok:true} | {ok:false, offending:string[]}}
 */
export function checkPartition(kind, origin, fields) {
  const agentFields = AGENT_OWNED[kind] || [];
  if (isAgentOrigin(origin)) {
    const offending = fields.filter((f) => !agentFields.includes(f));
    return offending.length ? { ok: false, offending } : { ok: true };
  }
  // user (or any non-agent origin): may write anything except agent-owned fields
  const offending = fields.filter((f) => agentFields.includes(f));
  return offending.length ? { ok: false, offending } : { ok: true };
}
