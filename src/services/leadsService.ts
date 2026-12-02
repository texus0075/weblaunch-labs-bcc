import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AnalyzedImportRow, ExistingPhoneEntry, LeadImportTargetField } from '../lib/excel';
import { extractNormalizedPhones } from '../lib/phone';
import type {
  AppUserProfile,
  ImportBatchRecord,
  ImportRowSummary,
  LeadRecord,
  LeadStatusHistoryRecord,
  LeadStatusKey,
  StaffDirectoryItem,
} from '../types/domain';
import { appendActivityToBatch, appendActivityToTransaction } from './auditService';
import { COLLECTIONS, createClientId, nowIso } from './collections';

export interface LeadFormInput {
  businessName: string;
  contactName: string;
  mobile: string;
  alternateMobile: string;
  businessCategory: string;
  fullAddress: string;
  city: string;
  gbpInfo: string;
  rating: number | null;
  reviewCount: number | null;
  gbpUrl: string;
  websiteUrl: string;
  leadSource: string;
  assignedEmployeeEmail: string | null;
  nextFollowUpDate: string | null;
  nextFollowUpTime: string | null;
  expectedPackageId: string | null;
  expectedPackageName: string | null;
  status: LeadStatusKey;
  additionalNotes: string;
}

export async function fetchAllPhoneIndex(): Promise<Map<string, ExistingPhoneEntry>> {
  const snap = await getDocs(collection(db, COLLECTIONS.phoneIndex));
  const map = new Map<string, ExistingPhoneEntry>();
  snap.forEach((docSnap) => {
    const data = docSnap.data() as { phone: string; leadId: string; businessName: string };
    if (data?.phone && data?.leadId) {
      map.set(data.phone, { leadId: data.leadId, businessName: data.businessName || '' });
    }
  });
  return map;
}

export async function createManualLead(
  actor: AppUserProfile,
  input: LeadFormInput,
  staffList: StaffDirectoryItem[]
): Promise<string> {
  const phones = extractNormalizedPhones(input.mobile, input.alternateMobile);
  if (phones.allNormalized.length === 0) {
    throw new Error(phones.primary.reason || 'Please enter a valid 10-digit mobile number.');
  }

  const leadId = createClientId('lead');
  const now = nowIso();
  const assignee = input.assignedEmployeeEmail
    ? staffList.find((s) => s.id === input.assignedEmployeeEmail?.toLowerCase()) ?? null
    : null;

  const newLead: LeadRecord = {
    id: leadId,
    businessName: input.businessName.trim(),
    businessNameLower: input.businessName.trim().toLowerCase(),
    contactName: input.contactName.trim(),
    mobile: phones.primary.normalized,
    mobileDisplay: phones.primary.display,
    alternateMobile: phones.alternate?.normalized ?? '',
    allNormalizedPhones: phones.allNormalized,
    businessCategory: input.businessCategory.trim(),
    fullAddress: input.fullAddress.trim(),
    city: input.city.trim(),
    gbpInfo: input.gbpInfo.trim(),
    rating: input.rating,
    reviewCount: input.reviewCount,
    gbpUrl: input.gbpUrl.trim(),
    websiteUrl: input.websiteUrl.trim(),
    leadSource: input.leadSource.trim() || 'Manual Entry',
    assignedEmployeeEmail: assignee?.id ?? (actor.role === 'employee' ? actor.email : null),
    assignedEmployeeUid: assignee?.uid ?? (actor.role === 'employee' ? actor.uid : null),
    assignedEmployeeName: assignee?.name ?? (actor.role === 'employee' ? actor.name : null),
    dateAdded: now,
    lastCallDate: null,
    lastCallDurationSec: null,
    callNotes: '',
    nextFollowUpDate: input.nextFollowUpDate || null,
    nextFollowUpTime: input.nextFollowUpTime || null,
    expectedPackageId: input.expectedPackageId || null,
    expectedPackageName: input.expectedPackageName || null,
    status: input.status || 'new',
    notInterestedReason: '',
    notInterestedBy: null,
    notInterestedAt: null,
    dealPackageId: null,
    dealPackageName: null,
    dealDate: null,
    agreedPrice: null,
    additionalNotes: input.additionalNotes.trim(),
    importBatchId: null,
    isDeleted: false,
    deletedAt: null,
    deletedBy: null,
    createdAt: now,
    updatedAt: now,
    createdByEmail: actor.email,
    updatedByEmail: actor.email,
  };

  await runTransaction(db, async (tx) => {
    for (const phone of phones.allNormalized) {
      const idxRef = doc(db, COLLECTIONS.phoneIndex, phone);
      const idxSnap = await tx.get(idxRef);
      if (idxSnap.exists()) {
        const existing = idxSnap.data() as ExistingPhoneEntry;
        throw new Error(
          `Duplicate mobile number ${phone} already belongs to "${existing.businessName}".`
        );
      }
    }

    tx.set(doc(db, COLLECTIONS.leads, leadId), newLead);

    for (let i = 0; i < phones.allNormalized.length; i++) {
      const phone = phones.allNormalized[i];
      tx.set(doc(db, COLLECTIONS.phoneIndex, phone), {
        phone,
        leadId,
        businessName: newLead.businessName,
        isPrimary: i === 0,
        updatedAt: now,
      });
    }

    const hist: LeadStatusHistoryRecord = {
      id: createClientId('lsh'),
      leadId,
      businessName: newLead.businessName,
      previousStatus: null,
      newStatus: newLead.status,
      reason: 'Lead created',
      changedByUid: actor.uid,
      changedByEmail: actor.email,
      changedByName: actor.name,
      changedAt: now,
    };
    tx.set(doc(db, COLLECTIONS.leadStatusHistory, hist.id), hist);

    appendActivityToTransaction(tx, actor, {
      action: 'lead_added',
      entityType: 'lead',
      entityId: leadId,
      entityLabel: newLead.businessName,
      newValue: { mobile: newLead.mobile, status: newLead.status },
      details: `Added lead "${newLead.businessName}" (${newLead.mobileDisplay})`,
    });
  });

  return leadId;
}

export async function updateLeadDetails(
  actor: AppUserProfile,
  existing: LeadRecord,
  input: LeadFormInput,
  staffList: StaffDirectoryItem[]
): Promise<void> {
  const phones = extractNormalizedPhones(input.mobile, input.alternateMobile);
  if (phones.allNormalized.length === 0) {
    throw new Error(phones.primary.reason || 'Please enter a valid mobile number.');
  }

  const now = nowIso();
  const assignee = input.assignedEmployeeEmail
    ? staffList.find((s) => s.id === input.assignedEmployeeEmail?.toLowerCase()) ?? null
    : null;

  await runTransaction(db, async (tx) => {
    const oldPhones = new Set(existing.allNormalizedPhones);
    const newPhones = new Set(phones.allNormalized);

    for (const phone of newPhones) {
      if (!oldPhones.has(phone)) {
        const idxRef = doc(db, COLLECTIONS.phoneIndex, phone);
        const idxSnap = await tx.get(idxRef);
        if (idxSnap.exists()) {
          const hit = idxSnap.data() as ExistingPhoneEntry;
          if (hit.leadId !== existing.id) {
            throw new Error(
              `Duplicate mobile number ${phone} already belongs to "${hit.businessName}".`
            );
          }
        }
      }
    }

    for (const oldPhone of oldPhones) {
      if (!newPhones.has(oldPhone)) {
        tx.delete(doc(db, COLLECTIONS.phoneIndex, oldPhone));
      }
    }

    for (let i = 0; i < phones.allNormalized.length; i++) {
      const phone = phones.allNormalized[i];
      tx.set(doc(db, COLLECTIONS.phoneIndex, phone), {
        phone,
        leadId: existing.id,
        businessName: input.businessName.trim(),
        isPrimary: i === 0,
        updatedAt: now,
      });
    }

    const updatedFields: Partial<LeadRecord> = {
      businessName: input.businessName.trim(),
      businessNameLower: input.businessName.trim().toLowerCase(),
      contactName: input.contactName.trim(),
      mobile: phones.primary.normalized,
      mobileDisplay: phones.primary.display,
      alternateMobile: phones.alternate?.normalized ?? '',
      allNormalizedPhones: phones.allNormalized,
      businessCategory: input.businessCategory.trim(),
      fullAddress: input.fullAddress.trim(),
      city: input.city.trim(),
      gbpInfo: input.gbpInfo.trim(),
      rating: input.rating,
      reviewCount: input.reviewCount,
      gbpUrl: input.gbpUrl.trim(),
      websiteUrl: input.websiteUrl.trim(),
      leadSource: input.leadSource.trim() || existing.leadSource,
      assignedEmployeeEmail:
        actor.role === 'owner'
          ? assignee?.id ?? null
          : existing.assignedEmployeeEmail,
      assignedEmployeeUid:
        actor.role === 'owner'
          ? assignee?.uid ?? null
          : existing.assignedEmployeeUid,
      assignedEmployeeName:
        actor.role === 'owner'
          ? assignee?.name ?? null
          : existing.assignedEmployeeName,
      nextFollowUpDate: input.nextFollowUpDate || null,
      nextFollowUpTime: input.nextFollowUpTime || null,
      expectedPackageId: input.expectedPackageId || null,
      expectedPackageName: input.expectedPackageName || null,
      additionalNotes: input.additionalNotes.trim(),
      updatedAt: now,
      updatedByEmail: actor.email,
    };

    tx.update(doc(db, COLLECTIONS.leads, existing.id), updatedFields);

    appendActivityToTransaction(tx, actor, {
      action: 'record_edited',
      entityType: 'lead',
      entityId: existing.id,
      entityLabel: input.businessName.trim(),
      previousValue: { businessName: existing.businessName, mobile: existing.mobile },
      newValue: { businessName: updatedFields.businessName, mobile: updatedFields.mobile },
      details: `Edited lead "${input.businessName.trim()}"`,
    });
  });
}

export async function changeLeadStatus(
  actor: AppUserProfile,
  lead: LeadRecord,
  newStatus: LeadStatusKey,
  options?: {
    reason?: string;
    followUpDate?: string | null;
    followUpTime?: string | null;
    expectedPackageId?: string | null;
    expectedPackageName?: string | null;
    notes?: string;
  }
): Promise<void> {
  const now = nowIso();
  const batch = writeBatch(db);
  const leadRef = doc(db, COLLECTIONS.leads, lead.id);

  const updates: Partial<LeadRecord> = {
    status: newStatus,
    updatedAt: now,
    updatedByEmail: actor.email,
  };

  if (newStatus === 'not_interested') {
    updates.notInterestedReason = options?.reason?.trim() || 'Marked not interested';
    updates.notInterestedBy = actor.name;
    updates.notInterestedAt = now;
  }

  if (newStatus === 'pending') {
    if (options?.followUpDate !== undefined) updates.nextFollowUpDate = options.followUpDate;
    if (options?.followUpTime !== undefined) updates.nextFollowUpTime = options.followUpTime;
    if (options?.expectedPackageId !== undefined) updates.expectedPackageId = options.expectedPackageId;
    if (options?.expectedPackageName !== undefined) updates.expectedPackageName = options.expectedPackageName;
    if (options?.notes !== undefined) updates.additionalNotes = options.notes.trim();
  }

  batch.update(leadRef, updates);

  const history: LeadStatusHistoryRecord = {
    id: createClientId('lsh'),
    leadId: lead.id,
    businessName: lead.businessName,
    previousStatus: lead.status,
    newStatus,
    reason: options?.reason?.trim() || `Status changed from ${lead.status} to ${newStatus}`,
    changedByUid: actor.uid,
    changedByEmail: actor.email,
    changedByName: actor.name,
    changedAt: now,
  };
  batch.set(doc(db, COLLECTIONS.leadStatusHistory, history.id), history);

  if (newStatus === 'pending' && options?.followUpDate) {
    const fuId = createClientId('fu');
    batch.set(doc(db, COLLECTIONS.followUps, fuId), {
      id: fuId,
      leadId: lead.id,
      businessName: lead.businessName,
      phone: lead.mobile,
      assignedEmployeeEmail: lead.assignedEmployeeEmail || actor.email,
      assignedEmployeeName: lead.assignedEmployeeName || actor.name,
      dueDate: options.followUpDate,
      dueTime: options.followUpTime || null,
      status: 'scheduled',
      expectedPackage: options.expectedPackageName || lead.expectedPackageName || null,
      notes: options.notes?.trim() || lead.callNotes || '',
      lastContactDate: lead.lastCallDate || now,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      createdByEmail: actor.email,
    });
  }

  appendActivityToBatch(batch, actor, {
    action: 'lead_status_changed',
    entityType: 'lead',
    entityId: lead.id,
    entityLabel: lead.businessName,
    previousValue: lead.status,
    newValue: newStatus,
    details: `Changed status of "${lead.businessName}" from ${lead.status} to ${newStatus}${
      options?.reason ? ` (${options.reason.trim()})` : ''
    }`,
  });

  await batch.commit();
}

export async function assignLeadsBulk(
  actor: AppUserProfile,
  leads: LeadRecord[],
  assignee: StaffDirectoryItem | null
): Promise<void> {
  if (leads.length === 0) return;
  const now = nowIso();
  const chunkSize = 150;

  for (let i = 0; i < leads.length; i += chunkSize) {
    const slice = leads.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const lead of slice) {
      batch.update(doc(db, COLLECTIONS.leads, lead.id), {
        assignedEmployeeEmail: assignee ? assignee.id : null,
        assignedEmployeeUid: assignee ? assignee.uid : null,
        assignedEmployeeName: assignee ? assignee.name : null,
        updatedAt: now,
        updatedByEmail: actor.email,
      });
      appendActivityToBatch(batch, actor, {
        action: 'lead_assigned',
        entityType: 'lead',
        entityId: lead.id,
        entityLabel: lead.businessName,
        previousValue: lead.assignedEmployeeName || 'Unassigned',
        newValue: assignee ? assignee.name : 'Unassigned',
        details: `Assigned "${lead.businessName}" to ${assignee ? assignee.name : 'Unassigned'}`,
      });
    }
    await batch.commit();
  }
}

export async function softDeleteLead(actor: AppUserProfile, lead: LeadRecord): Promise<void> {
  const now = nowIso();
  const batch = writeBatch(db);
  batch.update(doc(db, COLLECTIONS.leads, lead.id), {
    isDeleted: true,
    deletedAt: now,
    deletedBy: actor.email,
    updatedAt: now,
    updatedByEmail: actor.email,
  });

  for (const phone of lead.allNormalizedPhones) {
    batch.delete(doc(db, COLLECTIONS.phoneIndex, phone));
  }

  appendActivityToBatch(batch, actor, {
    action: 'record_deleted',
    entityType: 'lead',
    entityId: lead.id,
    entityLabel: lead.businessName,
    previousValue: { status: lead.status, mobile: lead.mobile },
    newValue: { isDeleted: true },
    details: `Archived/deleted lead "${lead.businessName}" (${lead.mobileDisplay})`,
  });

  await batch.commit();
}

export async function commitExcelImport(
  actor: AppUserProfile,
  fileName: string,
  mapping: Record<string, LeadImportTargetField>,
  rows: AnalyzedImportRow[],
  assignedEmployee: StaffDirectoryItem | null
): Promise<ImportBatchRecord> {
  const importId = createClientId('imp');
  const now = nowIso();

  // Re-verify existing phone index live immediately prior to commit
  const liveIndex = await fetchAllPhoneIndex();
  const leadDocsSnap = await getDocs(
    query(collection(db, COLLECTIONS.leads), where('isDeleted', '==', false))
  );
  const leadMap = new Map<string, LeadRecord>();
  leadDocsSnap.forEach((d) => {
    leadMap.set(d.id, d.data() as LeadRecord);
  });

  const previewRows: ImportRowSummary[] = [];
  const toCreate: AnalyzedImportRow[] = [];
  const toUpdateSafe: Array<{ row: AnalyzedImportRow; existingLead: LeadRecord }> = [];

  let validRows = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  const sessionSeenPhones = new Set<string>();

  for (const row of rows) {
    if (row.status === 'invalid') {
      invalidCount++;
      previewRows.push({
        rowNumber: row.rowNumber,
        businessName: row.businessName,
        rawPhone: row.rawPhone,
        normalizedPhone: row.normalizedPhone,
        outcome: 'invalid',
        reason: row.reason,
      });
      continue;
    }

    validRows++;

    if (row.status === 'duplicate_sheet') {
      duplicateCount++;
      previewRows.push({
        rowNumber: row.rowNumber,
        businessName: row.businessName,
        rawPhone: row.rawPhone,
        normalizedPhone: row.normalizedPhone,
        outcome: 'duplicate_skipped',
        reason: row.reason,
      });
      continue;
    }

    // Check live DB index + intra-commit set
    let liveMatchedLeadId: string | null = null;
    for (const phone of row.allNormalizedPhones) {
      const liveHit = liveIndex.get(phone);
      if (liveHit) {
        liveMatchedLeadId = liveHit.leadId;
        break;
      }
      if (sessionSeenPhones.has(phone)) {
        liveMatchedLeadId = '__intra__';
        break;
      }
    }

    if (liveMatchedLeadId === '__intra__') {
      duplicateCount++;
      previewRows.push({
        rowNumber: row.rowNumber,
        businessName: row.businessName,
        rawPhone: row.rawPhone,
        normalizedPhone: row.normalizedPhone,
        outcome: 'duplicate_skipped',
        reason: 'Duplicate inside uploaded batch',
      });
      continue;
    }

    if (liveMatchedLeadId) {
      duplicateCount++;
      const existingLead = leadMap.get(liveMatchedLeadId);
      if (row.resolution === 'update_safe_fields' && existingLead) {
        toUpdateSafe.push({ row, existingLead });
        previewRows.push({
          rowNumber: row.rowNumber,
          businessName: row.businessName,
          rawPhone: row.rawPhone,
          normalizedPhone: row.normalizedPhone,
          outcome: 'duplicate_updated',
          reason: `Updated empty details on existing lead "${existingLead.businessName}" (status & call history preserved)`,
        });
      } else {
        previewRows.push({
          rowNumber: row.rowNumber,
          businessName: row.businessName,
          rawPhone: row.rawPhone,
          normalizedPhone: row.normalizedPhone,
          outcome: 'duplicate_skipped',
          reason: row.reason || 'Skipped existing duplicate mobile number',
        });
      }
      continue;
    }

    row.allNormalizedPhones.forEach((p) => sessionSeenPhones.add(p));
    toCreate.push(row);
    previewRows.push({
      rowNumber: row.rowNumber,
      businessName: row.businessName,
      rawPhone: row.rawPhone,
      normalizedPhone: row.normalizedPhone,
      outcome: 'added',
      reason: 'Added as new lead',
    });
  }

  let addedCount = 0;
  let updatedCount = 0;
  let status: ImportBatchRecord['status'] = 'completed';
  let errorMessage: string | undefined;

  try {
    // Commit new leads in safe atomic batches (~80 leads * up to 4 docs = <= 320 ops per batch)
    const CREATE_CHUNK = 80;
    for (let i = 0; i < toCreate.length; i += CREATE_CHUNK) {
      const slice = toCreate.slice(i, i + CREATE_CHUNK);
      const batch = writeBatch(db);
      for (const row of slice) {
        const leadId = createClientId('lead');
        const leadDoc: LeadRecord = {
          id: leadId,
          businessName: row.businessName,
          businessNameLower: row.businessName.toLowerCase(),
          contactName: row.contactName,
          mobile: row.normalizedPhone,
          mobileDisplay: row.mobileDisplay,
          alternateMobile: row.alternatePhone,
          allNormalizedPhones: row.allNormalizedPhones,
          businessCategory: row.businessCategory,
          fullAddress: row.fullAddress,
          city: row.city,
          gbpInfo: row.gbpInfo,
          rating: row.rating,
          reviewCount: row.reviewCount,
          gbpUrl: row.gbpUrl,
          websiteUrl: row.websiteUrl,
          leadSource: row.leadSource || 'Excel Import',
          assignedEmployeeEmail: assignedEmployee?.id ?? null,
          assignedEmployeeUid: assignedEmployee?.uid ?? null,
          assignedEmployeeName: assignedEmployee?.name ?? null,
          dateAdded: row.dateAdded || now,
          lastCallDate: null,
          lastCallDurationSec: null,
          callNotes: '',
          nextFollowUpDate: null,
          nextFollowUpTime: null,
          expectedPackageId: null,
          expectedPackageName: row.expectedPackageName ?? null,
          status: row.leadStatus || 'new',
          notInterestedReason: '',
          notInterestedBy: null,
          notInterestedAt: null,
          dealPackageId: null,
          dealPackageName: null,
          dealDate: null,
          agreedPrice: null,
          additionalNotes: row.additionalNotes,
          importBatchId: importId,
          isDeleted: false,
          deletedAt: null,
          deletedBy: null,
          createdAt: now,
          updatedAt: now,
          createdByEmail: actor.email,
          updatedByEmail: actor.email,
        };
        batch.set(doc(db, COLLECTIONS.leads, leadId), leadDoc);

        row.allNormalizedPhones.forEach((phone, idx) => {
          batch.set(doc(db, COLLECTIONS.phoneIndex, phone), {
            phone,
            leadId,
            businessName: leadDoc.businessName,
            isPrimary: idx === 0,
            updatedAt: now,
          });
        });

        const hist: LeadStatusHistoryRecord = {
          id: createClientId('lsh'),
          leadId,
          businessName: leadDoc.businessName,
          previousStatus: null,
          newStatus: row.leadStatus || 'new',
          reason: `Imported from ${fileName}`,
          changedByUid: actor.uid,
          changedByEmail: actor.email,
          changedByName: actor.name,
          changedAt: now,
        };
        batch.set(doc(db, COLLECTIONS.leadStatusHistory, hist.id), hist);
      }
      await batch.commit();
      addedCount += slice.length;
    }

    // Commit explicitly approved safe conflict updates (fills missing contact info only; never overwrites status/history)
    const UPDATE_CHUNK = 150;
    for (let i = 0; i < toUpdateSafe.length; i += UPDATE_CHUNK) {
      const slice = toUpdateSafe.slice(i, i + UPDATE_CHUNK);
      const batch = writeBatch(db);
      for (const { row, existingLead } of slice) {
        const safePatch: Partial<LeadRecord> = {
          contactName: existingLead.contactName || row.contactName,
          businessCategory: existingLead.businessCategory || row.businessCategory,
          fullAddress: existingLead.fullAddress || row.fullAddress,
          city: existingLead.city || row.city,
          gbpInfo: existingLead.gbpInfo || row.gbpInfo,
          rating: existingLead.rating ?? row.rating,
          reviewCount: existingLead.reviewCount ?? row.reviewCount,
          gbpUrl: existingLead.gbpUrl || row.gbpUrl,
          websiteUrl: existingLead.websiteUrl || row.websiteUrl,
          additionalNotes:
            existingLead.additionalNotes ||
            row.additionalNotes,
          updatedAt: now,
          updatedByEmail: actor.email,
        };
        batch.update(doc(db, COLLECTIONS.leads, existingLead.id), safePatch);
      }
      await batch.commit();
      updatedCount += slice.length;
    }
  } catch (err) {
    status = addedCount > 0 || updatedCount > 0 ? 'partial_failed' : 'failed';
    errorMessage = err instanceof Error ? err.message : 'Batch write failed during import';
  }

  // Cap stored preview rows safely below Firestore 1 MiB limit while keeping rich report data
  const storedPreview = previewRows.slice(0, 600);
  const importDoc: ImportBatchRecord = {
    id: importId,
    fileName,
    importedAt: now,
    importedByUid: actor.uid,
    importedByEmail: actor.email,
    importedByName: actor.name,
    totalRows: rows.length,
    validRows,
    addedCount,
    duplicateCount,
    updatedCount,
    invalidCount,
    status,
    columnMapping: mapping,
    previewRows: storedPreview,
    ...(errorMessage ? { errorMessage } : {}),
  };

  const finalBatch = writeBatch(db);
  finalBatch.set(doc(db, COLLECTIONS.imports, importId), importDoc);
  appendActivityToBatch(finalBatch, actor, {
    action: 'excel_import',
    entityType: 'import',
    entityId: importId,
    entityLabel: fileName,
    newValue: {
      totalRows: rows.length,
      addedCount,
      duplicateCount,
      updatedCount,
      invalidCount,
      status,
    },
    details: `Imported "${fileName}": ${addedCount} added, ${duplicateCount} duplicates skipped, ${updatedCount} updated, ${invalidCount} invalid`,
  });
  await finalBatch.commit();

  if (status === 'failed' || status === 'partial_failed') {
    throw new Error(errorMessage || 'Import encountered an error while saving.');
  }

  return importDoc;
}
