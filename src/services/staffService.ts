import type { User } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_BUSINESS_SETTINGS,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  DEFAULT_INCENTIVE_RULES,
  DEFAULT_WEBSITE_PACKAGES,
  OWNER_PERMISSIONS,
} from '../lib/defaults';
import { normalizePhoneNumber } from '../lib/phone';
import type {
  AccountStatus,
  AppUserProfile,
  StaffDirectoryItem,
  StaffInvite,
  StaffPermissions,
  UserRole,
} from '../types/domain';
import { appendActivityToBatch } from './auditService';
import { COLLECTIONS, nowIso } from './collections';

export interface WorkspaceOwnerDoc {
  ownerEmails: string[];
  primaryOwnerEmail: string;
  primaryOwnerUid: string;
  claimedAt: string;
  updatedAt: string;
}

export interface ResolveAuthResult {
  status: 'authorized' | 'claim_owner' | 'not_invited' | 'deactivated' | 'unverified' | 'rules_missing';
  profile: AppUserProfile | null;
  invite: StaffInvite | null;
}

const OWNER_META_REF = () => doc(db, COLLECTIONS.settings, 'workspace_owner');

export async function claimWorkspaceOwner(firebaseUser: User): Promise<AppUserProfile> {
  const email = firebaseUser.email?.trim().toLowerCase() ?? '';
  if (!email || !firebaseUser.emailVerified) {
    throw new Error('Please sign in with a verified Google email.');
  }

  const now = nowIso();
  const ownerDoc: WorkspaceOwnerDoc = {
    ownerEmails: [email],
    primaryOwnerEmail: email,
    primaryOwnerUid: firebaseUser.uid,
    claimedAt: now,
    updatedAt: now,
  };

  const ownerInvite: StaffInvite = {
    id: email,
    email,
    name: firebaseUser.displayName?.trim() || 'Mayank Sen',
    phone: '',
    role: 'owner',
    status: 'active',
    uid: firebaseUser.uid,
    joiningDate: now.slice(0, 10),
    permissions: OWNER_PERMISSIONS,
    createdAt: now,
    updatedAt: now,
    createdByEmail: email,
  };

  const ownerProfile: AppUserProfile = {
    uid: firebaseUser.uid,
    email,
    name: ownerInvite.name,
    phone: '',
    photoURL: firebaseUser.photoURL || '',
    role: 'owner',
    status: 'active',
    joiningDate: ownerInvite.joiningDate,
    permissions: OWNER_PERMISSIONS,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  const dirItem: StaffDirectoryItem = {
    id: email,
    uid: firebaseUser.uid,
    name: ownerInvite.name,
    role: 'owner',
    status: 'active',
  };

  const batch = writeBatch(db);
  batch.set(OWNER_META_REF(), ownerDoc);
  batch.set(doc(db, COLLECTIONS.invites, email), ownerInvite);
  batch.set(doc(db, COLLECTIONS.users, firebaseUser.uid), ownerProfile);
  batch.set(doc(db, COLLECTIONS.staffDirectory, email), dirItem);
  await batch.commit();

  await seedInitialOwnerWorkspaceDefaults(email);
  return ownerProfile;
}

export async function resolveAndSyncUserAccess(firebaseUser: User): Promise<ResolveAuthResult> {
  const rawEmail = firebaseUser.email?.trim().toLowerCase() ?? '';
  if (!rawEmail || !firebaseUser.emailVerified) {
    return { status: 'unverified', profile: null, invite: null };
  }

  let ownerMetaSnap;
  try {
    ownerMetaSnap = await getDoc(OWNER_META_REF());
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'permission-denied') {
      return { status: 'rules_missing', profile: null, invite: null };
    }
    throw err;
  }

  // First-time workspace setup: whichever Gmail signs in first can claim Owner!
  if (!ownerMetaSnap.exists()) {
    return { status: 'claim_owner', profile: null, invite: null };
  }

  const now = nowIso();
  const ownerMeta = ownerMetaSnap.data() as WorkspaceOwnerDoc;
  const isListedOwner = (ownerMeta.ownerEmails || []).includes(rawEmail);

  const inviteRef = doc(db, COLLECTIONS.invites, rawEmail);
  const userRef = doc(db, COLLECTIONS.users, firebaseUser.uid);
  const inviteSnap = await getDoc(inviteRef);

  if (!inviteSnap.exists()) {
    if (!isListedOwner) {
      return { status: 'not_invited', profile: null, invite: null };
    }
    // Restore owner invite if listed in workspace_owner
    const ownerInvite: StaffInvite = {
      id: rawEmail,
      email: rawEmail,
      name: firebaseUser.displayName?.trim() || 'Owner',
      phone: '',
      role: 'owner',
      status: 'active',
      uid: firebaseUser.uid,
      joiningDate: now.slice(0, 10),
      permissions: OWNER_PERMISSIONS,
      createdAt: now,
      updatedAt: now,
      createdByEmail: rawEmail,
    };
    const ownerProfile: AppUserProfile = {
      uid: firebaseUser.uid,
      email: rawEmail,
      name: ownerInvite.name,
      phone: '',
      photoURL: firebaseUser.photoURL || '',
      role: 'owner',
      status: 'active',
      joiningDate: ownerInvite.joiningDate,
      permissions: OWNER_PERMISSIONS,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    const batch = writeBatch(db);
    batch.set(inviteRef, ownerInvite);
    batch.set(userRef, ownerProfile);
    batch.set(doc(db, COLLECTIONS.staffDirectory, rawEmail), {
      id: rawEmail,
      uid: firebaseUser.uid,
      name: ownerInvite.name,
      role: 'owner',
      status: 'active',
    });
    await batch.commit();
    return { status: 'authorized', profile: ownerProfile, invite: ownerInvite };
  }

  const invite = inviteSnap.data() as StaffInvite;
  if (invite.status !== 'active') {
    return { status: 'deactivated', profile: null, invite };
  }

  if (!invite.uid) {
    await updateDoc(inviteRef, { uid: firebaseUser.uid, updatedAt: now });
    invite.uid = firebaseUser.uid;
  }

  const userSnap = await getDoc(userRef);
  let profile: AppUserProfile;

  if (!userSnap.exists()) {
    profile = {
      uid: firebaseUser.uid,
      email: rawEmail,
      name: invite.name || firebaseUser.displayName?.trim() || rawEmail,
      phone: invite.phone || '',
      photoURL: firebaseUser.photoURL || '',
      role: invite.role,
      status: invite.status,
      joiningDate: invite.joiningDate || now.slice(0, 10),
      permissions: invite.permissions || DEFAULT_EMPLOYEE_PERMISSIONS,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    await setDoc(userRef, profile);
  } else {
    const existing = userSnap.data() as AppUserProfile;
    await updateDoc(userRef, {
      photoURL: firebaseUser.photoURL || existing.photoURL || '',
      lastLoginAt: now,
      updatedAt: now,
    });
    profile = {
      ...existing,
      name: invite.name || existing.name,
      phone: invite.phone || existing.phone,
      role: invite.role,
      status: invite.status,
      permissions: invite.permissions || existing.permissions,
      photoURL: firebaseUser.photoURL || existing.photoURL || '',
      lastLoginAt: now,
      updatedAt: now,
    };
  }

  if (invite.role === 'owner') {
    await seedInitialOwnerWorkspaceDefaults(rawEmail);
  }

  return { status: 'authorized', profile, invite };
}

export async function seedInitialOwnerWorkspaceDefaults(ownerEmail: string): Promise<void> {
  const generalRef = doc(db, COLLECTIONS.settings, 'general');
  const incentiveRulesRef = doc(db, COLLECTIONS.settings, 'incentive_rules');
  const generalSnap = await getDoc(generalRef);

  const batch = writeBatch(db);
  let hasWrites = false;

  if (!generalSnap.exists()) {
    batch.set(generalRef, {
      ...DEFAULT_BUSINESS_SETTINGS,
      updatedAt: nowIso(),
      updatedByEmail: ownerEmail,
    });
    hasWrites = true;
  }

  const rulesSnap = await getDoc(incentiveRulesRef);
  if (!rulesSnap.exists()) {
    batch.set(incentiveRulesRef, {
      ...DEFAULT_INCENTIVE_RULES,
      updatedAt: nowIso(),
    });
    hasWrites = true;
  }

  for (const pkg of DEFAULT_WEBSITE_PACKAGES) {
    const pkgRef = doc(db, COLLECTIONS.packages, pkg.id);
    const pkgSnap = await getDoc(pkgRef);
    if (!pkgSnap.exists()) {
      batch.set(pkgRef, { ...pkg, updatedAt: nowIso() });
      hasWrites = true;
    }
  }

  if (hasWrites) {
    await batch.commit();
  }
}

export interface SaveEmployeeInput {
  email: string;
  name: string;
  phone: string;
  role?: UserRole;
  status: AccountStatus;
  joiningDate: string;
  permissions: StaffPermissions;
}

export async function saveEmployeeInvite(
  actor: AppUserProfile,
  input: SaveEmployeeInput,
  isNew: boolean
): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const parsedPhone = input.phone.trim() ? normalizePhoneNumber(input.phone) : null;
  const normalizedPhone = parsedPhone?.isValid ? parsedPhone.normalized : input.phone.trim();
  const now = nowIso();

  const inviteRef = doc(db, COLLECTIONS.invites, email);
  const existingSnap = await getDoc(inviteRef);
  const existing = existingSnap.exists() ? (existingSnap.data() as StaffInvite) : null;
  const role: UserRole = input.role ?? existing?.role ?? 'employee';
  const permissions = role === 'owner' ? OWNER_PERMISSIONS : input.permissions;

  const inviteDoc: StaffInvite = {
    id: email,
    email,
    name: input.name.trim(),
    phone: normalizedPhone,
    role,
    status: email === actor.email ? 'active' : input.status,
    uid: existing?.uid ?? null,
    joiningDate: input.joiningDate || existing?.joiningDate || now.slice(0, 10),
    permissions,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    createdByEmail: existing?.createdByEmail ?? actor.email,
  };

  const dirDoc: StaffDirectoryItem = {
    id: email,
    uid: inviteDoc.uid,
    name: inviteDoc.name,
    role: inviteDoc.role,
    status: inviteDoc.status,
  };

  const batch = writeBatch(db);
  batch.set(inviteRef, inviteDoc);
  batch.set(doc(db, COLLECTIONS.staffDirectory, email), dirDoc);

  // Sync ownerEmails list cleanly if adding/removing owner role
  const ownerMetaSnap = await getDoc(OWNER_META_REF());
  if (ownerMetaSnap.exists()) {
    const meta = ownerMetaSnap.data() as WorkspaceOwnerDoc;
    const nextOwners = new Set(meta.ownerEmails || []);
    if (role === 'owner' && inviteDoc.status === 'active') {
      nextOwners.add(email);
    } else if (email !== meta.primaryOwnerEmail) {
      nextOwners.delete(email);
    }
    batch.update(OWNER_META_REF(), {
      ownerEmails: Array.from(nextOwners),
      updatedAt: now,
    });
  }

  if (inviteDoc.uid) {
    batch.update(doc(db, COLLECTIONS.users, inviteDoc.uid), {
      name: inviteDoc.name,
      phone: inviteDoc.phone,
      role: inviteDoc.role,
      status: inviteDoc.status,
      permissions: inviteDoc.permissions,
      joiningDate: inviteDoc.joiningDate,
      updatedAt: now,
    });
  }

  appendActivityToBatch(batch, actor, {
    action: 'employee_updated',
    entityType: 'employee',
    entityId: email,
    entityLabel: inviteDoc.name,
    previousValue: existing ? { status: existing.status, role: existing.role } : null,
    newValue: { status: inviteDoc.status, role: inviteDoc.role, permissions: inviteDoc.permissions },
    details: isNew
      ? `Added ${inviteDoc.role} ${inviteDoc.name} (${email})`
      : `Updated ${inviteDoc.role} ${inviteDoc.name} (${inviteDoc.status})`,
  });

  await batch.commit();
}
