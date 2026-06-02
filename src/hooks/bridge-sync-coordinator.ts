/**
 * Coordinates between `useBridgePatchListener` (inbound SSE → loadFromJSON)
 * and `useBridgeSync` (outbound subscribe → POST). After we apply a bridge
 * patch locally, the store subscriptions in `useBridgeSync` would otherwise
 * schedule a push that just echoes the same state back to the bridge — which
 * bumps the bridge version and triggers another SSE patch, looping.
 *
 * Within `BRIDGE_APPLY_SUPPRESS_MS` of a `markBridgeApply()` call, the next
 * pushes scheduled by `useBridgeSync` are suppressed.
 *
 * Also tracks the highest bridge state-version we've either received or
 * (more importantly) caused via a push, so the patch listener can ignore
 * echoes of our own pushes and refuse to load a state-snapshot that's older
 * than what we just sent. Without this guardrail, a stale bridge snapshot
 * (from a period when state-export was hung) could clobber fresher local
 * state on the first state-patch after recovery.
 */

const BRIDGE_APPLY_SUPPRESS_MS = 500;

let lastBridgeApplyAt = 0;
let knownGameVersion = 0;
let knownKGVersion = 0;

export function markBridgeApply(): void {
  lastBridgeApplyAt = Date.now();
}

export function shouldSuppressBridgePush(): boolean {
  return Date.now() - lastBridgeApplyAt < BRIDGE_APPLY_SUPPRESS_MS;
}

export function recordKnownGameVersion(version: number): void {
  if (typeof version === 'number' && version > knownGameVersion) {
    knownGameVersion = version;
  }
}

export function getKnownGameVersion(): number {
  return knownGameVersion;
}

export function recordKnownKGVersion(version: number): void {
  if (typeof version === 'number' && version > knownKGVersion) {
    knownKGVersion = version;
  }
}

export function getKnownKGVersion(): number {
  return knownKGVersion;
}
