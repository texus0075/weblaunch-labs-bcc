import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { COLLECTIONS } from '../services/collections';
import type { AppUserProfile, CallLogRecord, LeadStatusHistoryRecord } from '../types/domain';

export function useLeadDetailStreams(leadId: string | null, profile: AppUserProfile | null) {
  const [calls, setCalls] = useState<CallLogRecord[]>([]);
  const [statusHistory, setStatusHistory] = useState<LeadStatusHistoryRecord[]>([]);

  useEffect(() => {
    if (!leadId || !profile) {
      setCalls([]);
      setStatusHistory([]);
      return;
    }

    const canViewAll = profile.role === 'owner' || profile.permissions.canViewAllLeads;

    const callsQ = canViewAll
      ? query(
          collection(db, COLLECTIONS.callLogs),
          where('leadId', '==', leadId),
          orderBy('callDate', 'desc')
        )
      : query(
          collection(db, COLLECTIONS.callLogs),
          where('leadId', '==', leadId),
          where('employeeEmail', '==', profile.email),
          orderBy('callDate', 'desc')
        );

    const historyQ = canViewAll
      ? query(
          collection(db, COLLECTIONS.leadStatusHistory),
          where('leadId', '==', leadId),
          orderBy('changedAt', 'desc')
        )
      : query(
          collection(db, COLLECTIONS.leadStatusHistory),
          where('leadId', '==', leadId),
          where('changedByEmail', '==', profile.email),
          orderBy('changedAt', 'desc')
        );

    const unsubCalls = onSnapshot(
      callsQ,
      (snap) => setCalls(snap.docs.map((d) => d.data() as CallLogRecord)),
      () => {}
    );
    const unsubHist = onSnapshot(
      historyQ,
      (snap) => setStatusHistory(snap.docs.map((d) => d.data() as LeadStatusHistoryRecord)),
      () => {}
    );

    return () => {
      unsubCalls();
      unsubHist();
    };
  }, [leadId, profile]);

  return { calls, statusHistory };
}
