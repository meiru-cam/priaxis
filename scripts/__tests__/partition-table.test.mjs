import { describe, it, expect } from 'vitest';
import { checkPartition, isAgentOrigin, ENTITY_PATHS, AGENT_OWNED } from '../bridge/partition-table.js';

describe('isAgentOrigin', () => {
  it('treats cli and agent:* as agent origins; user is not', () => {
    expect(isAgentOrigin('cli')).toBe(true);
    expect(isAgentOrigin('agent:review')).toBe(true);
    expect(isAgentOrigin('agent')).toBe(true);
    expect(isAgentOrigin('user')).toBe(false);
  });
});

describe('checkPartition', () => {
  it('lets the user write non-agent fields', () => {
    expect(checkPartition('quest', 'user', ['title', 'status', 'deadline'])).toEqual({ ok: true });
  });

  it('rejects a user writing an agent-owned field', () => {
    const r = checkPartition('quest', 'user', ['title', 'lockState']);
    expect(r.ok).toBe(false);
    expect(r.offending).toEqual(['lockState']);
  });

  it('lets an agent write only agent-owned fields', () => {
    expect(checkPartition('quest', 'agent:controller', ['lockState', 'lockReason'])).toEqual({ ok: true });
  });

  it('rejects an agent writing a user-owned field', () => {
    const r = checkPartition('quest', 'agent:controller', ['title']);
    expect(r.ok).toBe(false);
    expect(r.offending).toEqual(['title']);
  });

  it('exposes entity paths for season/quest/task/habit', () => {
    expect(ENTITY_PATHS.quest).toEqual(['entities', 'quests']);
    expect(ENTITY_PATHS.habit).toEqual(['recurring', 'habits']);
    expect(AGENT_OWNED.habit).toEqual([]);
  });
});
