import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_BUSINESS_SETTINGS,
  DEFAULT_INCENTIVE_RULES,
  DEFAULT_WEBSITE_PACKAGES,
} from '../lib/defaults';
import { db } from '../lib/firebase';
import { sanitizeLeadMojibake } from '../lib/text';
import { COLLECTIONS } from '../services/collections';
import type {
  ActivityLogRecord,
  AppUserProfile,
  CalendarEventRecord,
  CallLogRecord,
  ClientProjectRecord,
  DealRecord,
  DomainRecord,
  FollowUpRecord,
  ImportBatchRecord,
  IncentivePaymentRecord,
  IncentiveRecord,
  IncentiveRuleConfig,
  LeadRecord,
  StaffDirectoryItem,
  StaffInvite,
  WebsitePackage,
  BusinessSettings,
} from '../types/domain';

export interface CrmDataState {
  loading: boolean;
  settings: BusinessSettings;
  incentiveRules: IncentiveRuleConfig;
  packages: WebsitePackage[];
  staffDirectory: StaffDirectoryItem[];
  invites: StaffInvite[];
  leads: LeadRecord[];
  callLogs: CallLogRecord[];
  followUps: FollowUpRecord[];
  deals: DealRecord[];
  projects: ClientProjectRecord[];
  domains: DomainRecord[];
  calendarEvents: CalendarEventRecord[];
  incentives: IncentiveRecord[];
  incentivePayments: IncentivePaymentRecord[];
  imports: ImportBatchRecord[];
  activityLogs: ActivityLogRecord[];
}

export function useCrmData(profile: AppUserProfile | null): CrmDataState {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
  const [incentiveRules, setIncentiveRules] = useState<IncentiveRuleConfig>(DEFAULT_INCENTIVE_RULES);
  const [packages, setPackages] = useState<WebsitePackage[]>(DEFAULT_WEBSITE_PACKAGES);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryItem[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [callLogs, setCallLogs] = useState<CallLogRecord[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([]);
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [projects, setProjects] = useState<ClientProjectRecord[]>([]);
  const [domains, setDomains] = useState<DomainRecord[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventRecord[]>([]);
  const [incentives, setIncentives] = useState<IncentiveRecord[]>([]);
  const [incentivePayments, setIncentivePayments] = useState<IncentivePaymentRecord[]>([]);
  const [imports, setImports] = useState<ImportBatchRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);

  useEffect(() => {
    if (!profile || profile.status !== 'active') {
      setLoading(false);
      setLeads([]);
      setCallLogs([]);
      setFollowUps([]);
      setDeals([]);
      setProjects([]);
      setDomains([]);
      setCalendarEvents([]);
      setIncentives([]);
      setIncentivePayments([]);
      setImports([]);
      setActivityLogs([]);
      setInvites([]);
      return;
    }

    setLoading(true);
    const unsubs: Unsubscribe[] = [];
    const isOwner = profile.role === 'owner';
    const canViewAllLeads = isOwner || profile.permissions.canViewAllLeads;
    const canImport = isOwner || profile.permissions.canImportLeads;

    unsubs.push(
      onSnapshot(
        doc(db, COLLECTIONS.settings, 'general'),
        (snap) => {
          if (snap.exists()) {
            setSettings({ ...DEFAULT_BUSINESS_SETTINGS, ...(snap.data() as Partial<BusinessSettings>) });
          }
        },
        () => {}
      )
    );

    if (isOwner) {
      unsubs.push(
        onSnapshot(
          doc(db, COLLECTIONS.settings, 'incentive_rules'),
          (snap) => {
            if (snap.exists()) {
              setIncentiveRules({
                ...DEFAULT_INCENTIVE_RULES,
                ...(snap.data() as Partial<IncentiveRuleConfig>),
              });
            }
          },
          () => {}
        )
      );
    }

    unsubs.push(
      onSnapshot(
        query(collection(db, COLLECTIONS.packages), orderBy('sortOrder', 'asc')),
        (snap) => {
          if (!snap.empty) {
            setPackages(snap.docs.map((d) => d.data() as WebsitePackage));
          }
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, COLLECTIONS.staffDirectory),
        (snap) => {
          setStaffDirectory(snap.docs.map((d) => d.data() as StaffDirectoryItem));
        },
        () => {}
      )
    );

    if (isOwner) {
      unsubs.push(
        onSnapshot(
          collection(db, COLLECTIONS.invites),
          (snap) => {
            setInvites(snap.docs.map((d) => d.data() as StaffInvite));
          },
          () => {}
        )
      );
    }

    const leadsQuery = canViewAllLeads
      ? query(
          collection(db, COLLECTIONS.leads),
          where('isDeleted', '==', false),
          orderBy('dateAdded', 'desc')
        )
      : query(
          collection(db, COLLECTIONS.leads),
          where('assignedEmployeeEmail', '==', profile.email),
          where('isDeleted', '==', false),
          orderBy('dateAdded', 'desc')
        );

    unsubs.push(
      onSnapshot(
        leadsQuery,
        (snap) => {
          setLeads(snap.docs.map((d) => sanitizeLeadMojibake(d.data() as LeadRecord)));
          setLoading(false);
        },
        () => {
          setLoading(false);
        }
      )
    );

    const callsQuery = canViewAllLeads
      ? query(collection(db, COLLECTIONS.callLogs), orderBy('callDate', 'desc'), limit(400))
      : query(
          collection(db, COLLECTIONS.callLogs),
          where('employeeEmail', '==', profile.email),
          orderBy('callDate', 'desc'),
          limit(300)
        );
    unsubs.push(
      onSnapshot(
        callsQuery,
        (snap) => setCallLogs(snap.docs.map((d) => d.data() as CallLogRecord)),
        () => {}
      )
    );

    const followUpsQuery = canViewAllLeads
      ? query(collection(db, COLLECTIONS.followUps), orderBy('dueDate', 'asc'))
      : query(
          collection(db, COLLECTIONS.followUps),
          where('assignedEmployeeEmail', '==', profile.email),
          orderBy('dueDate', 'asc')
        );
    unsubs.push(
      onSnapshot(
        followUpsQuery,
        (snap) => setFollowUps(snap.docs.map((d) => d.data() as FollowUpRecord)),
        () => {}
      )
    );

    const dealsQuery = isOwner
      ? query(collection(db, COLLECTIONS.deals), orderBy('dealDate', 'desc'))
      : query(
          collection(db, COLLECTIONS.deals),
          where('assignedEmployeeEmail', '==', profile.email),
          orderBy('dealDate', 'desc')
        );
    unsubs.push(
      onSnapshot(
        dealsQuery,
        (snap) => setDeals(snap.docs.map((d) => d.data() as DealRecord)),
        () => {}
      )
    );

    const projectsQuery =
      isOwner || profile.permissions.canEditAllAssignedProjects
        ? isOwner
          ? query(
              collection(db, COLLECTIONS.projects),
              where('isDeleted', '==', false),
              orderBy('createdAt', 'desc')
            )
          : query(
              collection(db, COLLECTIONS.projects),
              where('assignedEmployeeEmail', '==', profile.email),
              where('isDeleted', '==', false),
              orderBy('createdAt', 'desc')
            )
        : query(
            collection(db, COLLECTIONS.projects),
            where('assignedEmployeeEmail', '==', profile.email),
            where('isDeleted', '==', false),
            orderBy('createdAt', 'desc')
          );
    unsubs.push(
      onSnapshot(
        projectsQuery,
        (snap) => setProjects(snap.docs.map((d) => d.data() as ClientProjectRecord)),
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, COLLECTIONS.domains),
          where('isDeleted', '==', false),
          orderBy('expiryDate', 'asc')
        ),
        (snap) => setDomains(snap.docs.map((d) => d.data() as DomainRecord)),
        () => {}
      )
    );

    if (isOwner) {
      unsubs.push(
        onSnapshot(
          query(collection(db, COLLECTIONS.calendarEvents), orderBy('date', 'asc')),
          (snap) => setCalendarEvents(snap.docs.map((d) => d.data() as CalendarEventRecord)),
          () => {}
        )
      );
    } else {
      let ownEvents: CalendarEventRecord[] = [];
      let sharedEvents: CalendarEventRecord[] = [];
      const mergeEvents = () => {
        const merged = new Map<string, CalendarEventRecord>();
        [...ownEvents, ...sharedEvents].forEach((e) => merged.set(e.id, e));
        setCalendarEvents(
          Array.from(merged.values()).sort((a, b) => a.date.localeCompare(b.date))
        );
      };

      unsubs.push(
        onSnapshot(
          query(
            collection(db, COLLECTIONS.calendarEvents),
            where('assignedEmployeeEmail', '==', profile.email),
            orderBy('date', 'asc')
          ),
          (snap) => {
            ownEvents = snap.docs.map((d) => d.data() as CalendarEventRecord);
            mergeEvents();
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, COLLECTIONS.calendarEvents),
            where('assignedEmployeeEmail', '==', null),
            orderBy('date', 'asc')
          ),
          (snap) => {
            sharedEvents = snap.docs.map((d) => d.data() as CalendarEventRecord);
            mergeEvents();
          },
          () => {}
        )
      );
    }

    const incentivesQuery = isOwner
      ? query(collection(db, COLLECTIONS.incentives), orderBy('dealDate', 'desc'))
      : query(
          collection(db, COLLECTIONS.incentives),
          where('employeeEmail', '==', profile.email),
          orderBy('dealDate', 'desc')
        );
    unsubs.push(
      onSnapshot(
        incentivesQuery,
        (snap) => setIncentives(snap.docs.map((d) => d.data() as IncentiveRecord)),
        () => {}
      )
    );

    const paymentsQuery = isOwner
      ? query(collection(db, COLLECTIONS.incentivePayments), orderBy('paymentDate', 'desc'))
      : query(
          collection(db, COLLECTIONS.incentivePayments),
          where('employeeEmail', '==', profile.email),
          orderBy('paymentDate', 'desc')
        );
    unsubs.push(
      onSnapshot(
        paymentsQuery,
        (snap) => setIncentivePayments(snap.docs.map((d) => d.data() as IncentivePaymentRecord)),
        () => {}
      )
    );

    if (canImport) {
      unsubs.push(
        onSnapshot(
          query(collection(db, COLLECTIONS.imports), orderBy('importedAt', 'desc'), limit(100)),
          (snap) => setImports(snap.docs.map((d) => d.data() as ImportBatchRecord)),
          () => {}
        )
      );
    }

    const activityQuery = isOwner
      ? query(collection(db, COLLECTIONS.activityLogs), orderBy('createdAt', 'desc'), limit(400))
      : query(
          collection(db, COLLECTIONS.activityLogs),
          where('actorEmail', '==', profile.email),
          orderBy('createdAt', 'desc'),
          limit(200)
        );
    unsubs.push(
      onSnapshot(
        activityQuery,
        (snap) => setActivityLogs(snap.docs.map((d) => d.data() as ActivityLogRecord)),
        () => {}
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [profile]);

  return {
    loading,
    settings,
    incentiveRules,
    packages,
    staffDirectory,
    invites,
    leads,
    callLogs,
    followUps,
    deals,
    projects,
    domains,
    calendarEvents,
    incentives,
    incentivePayments,
    imports,
    activityLogs,
  };
}
