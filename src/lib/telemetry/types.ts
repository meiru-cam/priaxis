export type TelemetryActor = 'user' | `agent:${string}` | 'system';
export type TelemetryAction =
  | 'created' | 'updated' | 'deleted' | 'completed' | 'paused' | 'resumed'
  | 'started' | 'archived' | 'unarchived' | 'checkin' | 'redeemed' | 'restored' | 'written';
export interface TelemetryEntityRef {
  type: 'task' | 'quest' | 'season' | 'habit' | 'reward' | 'review' | 'system';
  id: string;
  name: string;
}
export interface TelemetryEvent {
  schemaVersion: 1;
  id: string;
  ts: string;            // ISO-8601
  seq: number;           // monotonic same-ms tiebreaker (per session)
  actor: TelemetryActor;
  entity: TelemetryEntityRef;
  action: TelemetryAction;
  diff?: Record<string, { from: unknown; to: unknown }>;
  snapshot?: unknown;
  provenance?: { source: string; aiSuggested?: boolean; [k: string]: unknown };
  meta?: Record<string, unknown>;
}
export interface RecordEventInput {
  actor: TelemetryActor;
  entity: TelemetryEntityRef;
  action: TelemetryAction;
  id?: string;
  diff?: TelemetryEvent['diff'];
  snapshot?: unknown;
  provenance?: TelemetryEvent['provenance'];
  meta?: Record<string, unknown>;
}
