import { doc, type Transaction, type WriteBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ActivityAction, ActivityLogRecord, AppUserProfile } from '../types/domain';
import { COLLECTIONS, createClientId, nowIso } from './collections';

export interface ActivityPayload {
  action: ActivityAction;
  entityType: ActivityLogRecord['entityType'];
  entityId: string;
  entityLabel: string;
  previousValue?: unknown;
  newValue?: unknown;
  details: string;
}

function serializeAuditValue(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string') return val.slice(0, 600);
  try {
    return JSON.stringify(val).slice(0, 600);
  } catch {
    return String(val).slice(0, 600);
  }
}

export function buildActivityDoc(actor: AppUserProfile, payload: ActivityPayload): ActivityLogRecord {
  return {
    id: createClientId('log'),
    actorUid: actor.uid,
    actorEmail: actor.email.toLowerCase(),
    actorName: actor.name,
    actorRole: actor.role,
    action: payload.action,
    entityType: payload.entityType,
    entityId: payload.entityId,
    entityLabel: payload.entityLabel.slice(0, 140),
    previousValue: serializeAuditValue(payload.previousValue),
    newValue: serializeAuditValue(payload.newValue),
    details: payload.details.slice(0, 500),
    createdAt: nowIso(),
  };
}

export function appendActivityToBatch(
  batch: WriteBatch,
  actor: AppUserProfile,
  payload: ActivityPayload
): void {
  const entry = buildActivityDoc(actor, payload);
  batch.set(doc(db, COLLECTIONS.activityLogs, entry.id), entry);
}

export function appendActivityToTransaction(
  tx: Transaction,
  actor: AppUserProfile,
  payload: ActivityPayload
): void {
  const entry = buildActivityDoc(actor, payload);
  tx.set(doc(db, COLLECTIONS.activityLogs, entry.id), entry);
}
