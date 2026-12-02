import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import type {
  AppUserProfile,
  CallLogRecord,
  CallOutcome,
  CallRecordingRecord,
  FollowUpRecord,
  LeadRecord,
  LeadStatusHistoryRecord,
  LeadStatusKey,
  RecordingAttachmentType,
} from '../types/domain';
import { appendActivityToBatch } from './auditService';
import { COLLECTIONS, createClientId, nowIso } from './collections';

export interface LogCallInput {
  callDate: string; // YYYY-MM-DD
  callStartTime: string; // HH:mm
  durationSec: number;
  outcome: CallOutcome;
  notes: string;
  followUpDate: string | null;
  followUpTime: string | null;
  expectedPackageId?: string | null;
  expectedPackageName?: string | null;
  notInterestedReason?: string;
  audioFile?: File | null;
  externalRecordingUrl?: string;
  recordingConsentConfirmed: boolean;
  enableCloudStorageUploads: boolean;
  maxFirestoreAudioKb: number;
}

function fileToBase64DataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read audio file.'));
    reader.readAsDataURL(file);
  });
}

export async function logCallAndFollowUp(
  actor: AppUserProfile,
  lead: LeadRecord,
  input: LogCallInput
): Promise<CallLogRecord> {
  const now = nowIso();
  const callId = createClientId('call');
  const callTimestamp = input.callDate
    ? `${input.callDate}T${input.callStartTime || '12:00'}:00`
    : now;

  let recordingType: RecordingAttachmentType = 'none';
  let recordingId: string | null = null;
  let recordingUrl: string | null = null;
  let recordingFileName: string | null = null;

  if (input.audioFile) {
    if (!input.recordingConsentConfirmed) {
      throw new Error(
        'Please confirm call recording consent / legal disclosure before attaching a recording.'
      );
    }

    if (input.enableCloudStorageUploads && storage) {
      const storagePath = `wll_call_recordings/${lead.id}/${callId}/${input.audioFile.name}`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, input.audioFile, {
        contentType: input.audioFile.type || 'audio/mpeg',
      });
      recordingUrl = await getDownloadURL(storageRef);
      recordingType = 'storage_audio';
      recordingFileName = input.audioFile.name;
    } else {
      const maxBytes = input.maxFirestoreAudioKb * 1024;
      if (input.audioFile.size > maxBytes) {
        throw new Error(
          `Audio file is ${(input.audioFile.size / 1024).toFixed(0)} KB. On the Spark plan without Cloud Storage, direct audio uploads are capped at ${input.maxFirestoreAudioKb} KB — use a compressed voice memo or paste a Google Drive link instead.`
        );
      }
      const dataUrl = await fileToBase64DataUrl(input.audioFile);
      recordingId = createClientId('rec');
      recordingType = 'firestore_audio';
      recordingFileName = input.audioFile.name;

      const recDoc: CallRecordingRecord = {
        id: recordingId,
        callId,
        leadId: lead.id,
        employeeEmail: actor.email,
        fileName: input.audioFile.name,
        mimeType: input.audioFile.type || 'audio/mpeg',
        sizeBytes: input.audioFile.size,
        base64Data: dataUrl,
        createdAt: now,
      };
      // Write recording in its own document first
      const recBatch = writeBatch(db);
      recBatch.set(doc(db, COLLECTIONS.callRecordings, recordingId), recDoc);
      await recBatch.commit();
    }
  } else if (input.externalRecordingUrl?.trim()) {
    if (!input.recordingConsentConfirmed) {
      throw new Error(
        'Please confirm call recording consent / legal disclosure before attaching a recording link.'
      );
    }
    recordingType = 'external_url';
    recordingUrl = input.externalRecordingUrl.trim();
    recordingFileName = 'External Audio Link';
  }

  const callDoc: CallLogRecord = {
    id: callId,
    leadId: lead.id,
    leadBusinessName: lead.businessName,
    leadPhone: lead.mobile,
    employeeUid: actor.uid,
    employeeEmail: actor.email,
    employeeName: actor.name,
    callDate: callTimestamp,
    callStartTime: input.callStartTime || '',
    durationSec: Math.max(0, Math.round(input.durationSec || 0)),
    outcome: input.outcome,
    notes: input.notes.trim(),
    followUpDate: input.followUpDate || null,
    followUpTime: input.followUpTime || null,
    recordingType,
    recordingId,
    recordingUrl,
    recordingFileName,
    recordingConsentConfirmed: input.recordingConsentConfirmed,
    createdAt: now,
    updatedAt: now,
  };

  // Determine next lead status cleanly without overriding already-closed deals/completed
  let nextStatus: LeadStatusKey = lead.status;
  if (input.outcome === 'not_interested') {
    nextStatus = 'not_interested';
  } else if (input.outcome === 'deal_closed') {
    nextStatus = lead.status === 'completed' ? 'completed' : 'deal';
  } else if (input.outcome === 'interested') {
    if (lead.status !== 'deal' && lead.status !== 'completed') {
      nextStatus = 'pending';
    }
  } else if (lead.status === 'new') {
    nextStatus = 'contacted';
  }

  const batch = writeBatch(db);
  batch.set(doc(db, COLLECTIONS.callLogs, callId), callDoc);

  const leadPatch: Partial<LeadRecord> = {
    lastCallDate: callTimestamp,
    lastCallDurationSec: callDoc.durationSec,
    callNotes: input.notes.trim() || lead.callNotes,
    status: nextStatus,
    updatedAt: now,
    updatedByEmail: actor.email,
  };

  if (input.followUpDate) {
    leadPatch.nextFollowUpDate = input.followUpDate;
    leadPatch.nextFollowUpTime = input.followUpTime || null;
  }
  if (input.expectedPackageId) {
    leadPatch.expectedPackageId = input.expectedPackageId;
    leadPatch.expectedPackageName = input.expectedPackageName || null;
  }
  if (nextStatus === 'not_interested') {
    leadPatch.notInterestedReason = input.notInterestedReason?.trim() || input.notes.trim() || 'Not interested on call';
    leadPatch.notInterestedBy = actor.name;
    leadPatch.notInterestedAt = now;
  }

  batch.update(doc(db, COLLECTIONS.leads, lead.id), leadPatch);

  if (nextStatus !== lead.status) {
    const hist: LeadStatusHistoryRecord = {
      id: createClientId('lsh'),
      leadId: lead.id,
      businessName: lead.businessName,
      previousStatus: lead.status,
      newStatus: nextStatus,
      reason: `Call outcome: ${input.outcome.replace(/_/g, ' ')}`,
      changedByUid: actor.uid,
      changedByEmail: actor.email,
      changedByName: actor.name,
      changedAt: now,
    };
    batch.set(doc(db, COLLECTIONS.leadStatusHistory, hist.id), hist);
  }

  if (input.followUpDate) {
    const fuId = createClientId('fu');
    const fuDoc: FollowUpRecord = {
      id: fuId,
      leadId: lead.id,
      businessName: lead.businessName,
      phone: lead.mobile,
      assignedEmployeeEmail: lead.assignedEmployeeEmail || actor.email,
      assignedEmployeeName: lead.assignedEmployeeName || actor.name,
      dueDate: input.followUpDate,
      dueTime: input.followUpTime || null,
      status: 'scheduled',
      expectedPackage: input.expectedPackageName || lead.expectedPackageName || null,
      notes: input.notes.trim(),
      lastContactDate: callTimestamp,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      createdByEmail: actor.email,
    };
    batch.set(doc(db, COLLECTIONS.followUps, fuId), fuDoc);
    appendActivityToBatch(batch, actor, {
      action: 'followup_scheduled',
      entityType: 'followup',
      entityId: fuId,
      entityLabel: lead.businessName,
      newValue: { dueDate: input.followUpDate, dueTime: input.followUpTime },
      details: `Scheduled follow-up for "${lead.businessName}" on ${input.followUpDate}`,
    });
  }

  appendActivityToBatch(batch, actor, {
    action: 'call_logged',
    entityType: 'call',
    entityId: callId,
    entityLabel: lead.businessName,
    newValue: { outcome: input.outcome, durationSec: callDoc.durationSec },
    details: `Logged ${input.outcome.replace(/_/g, ' ')} call (${callDoc.durationSec}s) for "${lead.businessName}"`,
  });

  await batch.commit();
  return callDoc;
}

export async function fetchCallRecordingAudio(recordingId: string): Promise<CallRecordingRecord | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.callRecordings, recordingId));
  if (!snap.exists()) return null;
  return snap.data() as CallRecordingRecord;
}

export async function updateFollowUp(
  actor: AppUserProfile,
  followUp: FollowUpRecord,
  updates: {
    status: FollowUpRecord['status'];
    dueDate: string;
    dueTime: string | null;
    notes: string;
    expectedPackage?: string | null;
  }
): Promise<void> {
  const now = nowIso();
  const batch = writeBatch(db);
  batch.update(doc(db, COLLECTIONS.followUps, followUp.id), {
    status: updates.status,
    dueDate: updates.dueDate,
    dueTime: updates.dueTime || null,
    notes: updates.notes.trim(),
    expectedPackage: updates.expectedPackage ?? followUp.expectedPackage,
    completedAt: updates.status === 'completed' ? now : null,
    updatedAt: now,
  });

  if (followUp.leadId) {
    batch.update(doc(db, COLLECTIONS.leads, followUp.leadId), {
      nextFollowUpDate: updates.status === 'completed' || updates.status === 'cancelled' ? null : updates.dueDate,
      nextFollowUpTime: updates.status === 'completed' || updates.status === 'cancelled' ? null : updates.dueTime || null,
      additionalNotes: updates.notes.trim(),
      updatedAt: now,
      updatedByEmail: actor.email,
    });
  }

  appendActivityToBatch(batch, actor, {
    action: 'followup_scheduled',
    entityType: 'followup',
    entityId: followUp.id,
    entityLabel: followUp.businessName,
    previousValue: { status: followUp.status, dueDate: followUp.dueDate },
    newValue: { status: updates.status, dueDate: updates.dueDate },
    details: `Updated follow-up for "${followUp.businessName}" (${updates.status} · ${updates.dueDate})`,
  });

  await batch.commit();
}
