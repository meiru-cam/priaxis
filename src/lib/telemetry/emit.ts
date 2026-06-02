import { recordEvent } from './record-event';
import type { RecordEventInput, TelemetryActor, TelemetryAction, TelemetryEntityRef } from './types';

export function emitEntityEvent(
  actor: TelemetryActor,
  entity: TelemetryEntityRef,
  action: TelemetryAction,
  extra: Omit<RecordEventInput, 'actor' | 'entity' | 'action'> = {},
): void {
  recordEvent({ actor, entity, action, ...extra });
}
