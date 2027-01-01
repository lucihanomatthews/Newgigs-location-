import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  ShieldAlert,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  doc,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';
import { useUserCurrency } from '../hooks/useUserCurrency';
import { ToolsWallpaper } from './ToolsWallpaper';
import {
  computeUserBillingState,
  DEFAULT_PLATFORM_BILLING_SETTINGS,
  normalizeBillingSettings,
  normalizeRoleForBilling,
  type PaymentProofRecord,
  type PlatformBillingSettings,
} from '../lib/subscriptionBilling';

interface AdminDashboardProps {
  open: boolean;
  onClose: () => void;
  adminUser: AppAuthUser;
}

type AdminTabId = 'signups' | 'services' | 'businesses' | 'subscriptions' | 'pricing';
type ReviewFilter = 'all' | 'pending' | 'approved' | 'rejected';

interface UserSignupItem {
  id: string;
  email: string;
  displayName?: string;
  profileType?: 'seeker' | 'service' | 'business' | string;
  primaryTrade?: string;
  supportingDoc?: string;
  docStatus?: 'pending_review' | 'approved' | 'rejected' | string;
  onboardingCompleted?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string;
  trialStartedAt?: string;
  subscriptionStatus?: string;
  subscriptionPaidUntil?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ServiceApprovalItem {
  id: string;
  userId: string;
  title: string;
  businessName: string;
  category: string;
  location: string;
  phone: string;
  email: string;
  supportingDoc?: string;
  status: 'pending' | 'approved' | 'rejected';
  updatedAt?: string;
}

interface BusinessApprovalItem {
  id: string;
  userId: string;
  source: 'listing' | 'user';
  name: string;
  title?: string;
  category: string;
  location: string;
  phone: string;
  email: string;
  website: string;
  supportingDoc?: string;
  status: 'pending' | 'approved' | 'rejected';
  updatedAt?: string;
}

interface SubscriptionLedgerItem {
  id: string;
  entityName: string;
  entityType: 'business' | 'service' | 'seeker';
  planName: string;
  amount: number;
  status: 'active' | 'paid' | 'overdue';
  date: string;
  invoiceId: string;
}

function normalizeApprovalStatus(raw: any): 'pending' | 'approved' | 'rejected' {
  if (raw?.status === 'approved' || raw?.approved === true || raw?.docStatus === 'approved') {
    return 'approved';
  }
  if (raw?.status === 'rejected' || raw?.approved === false || raw?.docStatus === 'rejected') {
    return 'rejected';
  }
  return 'pending';
}

export function AdminDashboard({ open, onClose, adminUser }: AdminDashboardProps) {
  const userCurrency = useUserCurrency();
  const [activeTab, setActiveTab] = useState<AdminTabId>('businesses');
  const [searchQuery, setSearchQuery] = useState('');
  const [signupRoleFilter, setSignupRoleFilter] = useState<string>('all');
  const [serviceStatusFilter, setServiceStatusFilter] = useState<ReviewFilter>('all');
  const [businessStatusFilter, setBusinessStatusFilter] = useState<ReviewFilter>('all');
  const [proofStatusFilter, setProofStatusFilter] = useState<ReviewFilter>('all');
  const [docModalItem, setDocModalItem] = useState<{
    name: string;
    docName: string;
    docUrl?: string;
  } | null>(null);

  const [usersList, setUsersList] = useState<UserSignupItem[]>([]);
  const [servicesList, setServicesList] = useState<ServiceApprovalItem[]>([]);
  const [listingBusinesses, setListingBusinesses] = useState<BusinessApprovalItem[]>([]);
  const [subscriptionsList, setSubscriptionsList] = useState<SubscriptionLedgerItem[]>([]);
  const [paymentProofs, setPaymentProofs] = useState<PaymentProofRecord[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformBillingSettings>(
    DEFAULT_PLATFORM_BILLING_SETTINGS
  );
  const [loading, setLoading] = useState(true);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Editable Fees & Bank Transfer form states
  const [seekerFeeInput, setSeekerFeeInput] = useState('9.99');
  const [serviceFeeInput, setServiceFeeInput] = useState('19.99');
  const [businessFeeInput, setBusinessFeeInput] = useState('29.99');
  const [bankNameInput, setBankNameInput] = useState('');
  const [accountNameInput, setAccountNameInput] = useState('');
  const [accountNumberInput, setAccountNumberInput] = useState('');
  const [branchCodeInput, setBranchCodeInput] = useState('');
  const [referenceNoteInput, setReferenceNoteInput] = useState(
    DEFAULT_PLATFORM_BILLING_SETTINGS.bankDetails.referenceNote
  );
  const [savingPricing, setSavingPricing] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [pricingSavedMsg, setPricingSavedMsg] = useState<string | null>(null);
  const [bankSavedMsg, setBankSavedMsg] = useState<string | null>(null);

  const [showAddSubModal, setShowAddSubModal] = useState(false);
  const [newSubEntity, setNewSubEntity] = useState('');
  const [newSubAmount, setNewSubAmount] = useState('29.99');
  const [newSubPlan, setNewSubPlan] = useState('Business Monthly Pro');

  const formatMoney = (amount: number) => {
    return `${userCurrency.symbol}${amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !docModalItem && !showAddSubModal) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, docModalItem, showAddSubModal]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);

    const unsubBilling = onSnapshot(doc(db, 'platform', 'billingSettings'), (snap) => {
      const normalized = snap.exists()
        ? normalizeBillingSettings(snap.data())
        : DEFAULT_PLATFORM_BILLING_SETTINGS;
      setPlatformSettings(normalized);
      setSeekerFeeInput(normalized.seekerMonthlyFee.toFixed(2));
      setServiceFeeInput(normalized.serviceMonthlyFee.toFixed(2));
      setBusinessFeeInput(normalized.businessMonthlyFee.toFixed(2));
      setBankNameInput(normalized.bankDetails.bankName);
      setAccountNameInput(normalized.bankDetails.accountName);
      setAccountNumberInput(normalized.bankDetails.accountNumber);
      setBranchCodeInput(normalized.bankDetails.branchCode);
      setReferenceNoteInput(normalized.bankDetails.referenceNote);
    });

    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      const uList: UserSignupItem[] = [];
      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw) return;
        uList.push({
          id: d.id,
          email:
            typeof raw.email === 'string'
              ? raw.email
              : raw.email_address || 'member@casually.app',
          displayName: typeof raw.displayName === 'string' ? raw.displayName : raw.name || '',
          profileType: raw.profileType || raw.role || 'member',
          primaryTrade: raw.primaryTrade || raw.category || 'General',
          supportingDoc: raw.supportingDoc || (raw.docFileName ? raw.docFileName : undefined),
          docStatus: raw.docStatus || (raw.supportingDoc ? 'pending_review' : 'approved'),
          onboardingCompleted: Boolean(raw.onboardingCompleted),
          isOnline: Boolean(raw.isOnline),
          lastSeenAt: raw.lastSeenAt,
          trialStartedAt: raw.trialStartedAt,
          subscriptionStatus: raw.subscriptionStatus,
          subscriptionPaidUntil: raw.subscriptionPaidUntil,
          createdAt: raw.createdAt || raw.updatedAt,
          updatedAt: raw.updatedAt,
        });
      });
      uList.sort(
        (a, b) =>
          Date.parse(b.updatedAt || b.createdAt || '0') -
          Date.parse(a.updatedAt || a.createdAt || '0')
      );
      setUsersList(uList);
    });

    const unsubServices = onSnapshot(collection(db, 'services'), (snap) => {
      const sList: ServiceApprovalItem[] = [];
      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw) return;
        sList.push({
          id: d.id,
          userId: raw.userId || raw.user_id || '',
          title: raw.title || 'Service Listing',
          businessName: raw.businessName || raw.serviceName || 'Local Provider',
          category: raw.category || 'General Service',
          location: raw.location || 'Local Area',
          phone: raw.phone || '',
          email: raw.email || '',
          supportingDoc: raw.supportingDoc || 'Service_License_Verification.pdf',
          status: normalizeApprovalStatus(raw),
          updatedAt: raw.updatedAt || raw.createdAt,
        });
      });
      sList.sort((a, b) => Date.parse(b.updatedAt || '0') - Date.parse(a.updatedAt || '0'));
      setServicesList(sList);
    });

    const unsubMarketBusinesses = onSnapshot(collection(db, 'marketListings'), (snap) => {
      const bList: BusinessApprovalItem[] = [];
      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        if (raw.type !== 'business') return;
        if (raw.status === 'draft') return;
        bList.push({
          id: d.id,
          userId:
            typeof raw.userId === 'string'
              ? raw.userId
              : typeof raw.user_id === 'string'
                ? raw.user_id
                : '',
          source: 'listing',
          name:
            (typeof raw.businessName === 'string' && raw.businessName.trim()) ||
            (typeof raw.name === 'string' && raw.name.trim()) ||
            (typeof raw.title === 'string' && raw.title.trim()) ||
            'Business Page',
          title: typeof raw.title === 'string' ? raw.title.trim() : undefined,
          category: typeof raw.category === 'string' && raw.category.trim() ? raw.category : 'Business',
          location:
            typeof raw.location === 'string' && raw.location.trim()
              ? raw.location
              : 'Local Area',
          phone: typeof raw.phone === 'string' ? raw.phone : '',
          email: typeof raw.email === 'string' ? raw.email : '',
          website: typeof raw.website === 'string' ? raw.website : '',
          supportingDoc:
            typeof raw.supportingDoc === 'string' && raw.supportingDoc.trim()
              ? raw.supportingDoc
              : 'Business_Registration_Document.pdf',
          status: normalizeApprovalStatus(raw),
          updatedAt: raw.updatedAt || raw.createdAt,
        });
      });
      bList.sort((a, b) => Date.parse(b.updatedAt || '0') - Date.parse(a.updatedAt || '0'));
      setListingBusinesses(bList);
    });

    const unsubRequests = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const subs: SubscriptionLedgerItem[] = [];
      const proofs: PaymentProofRecord[] = [];
      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        if (raw.type === 'subscription_fee') {
          subs.push({
            id: d.id,
            entityName: raw.entityName || 'Subscriber',
            entityType:
              raw.entityType === 'service'
                ? 'service'
                : raw.entityType === 'seeker'
                  ? 'seeker'
                  : 'business',
            planName: raw.planName || 'Monthly Subscription',
            amount: Number(raw.amount) || 29.99,
            status: raw.status || 'paid',
            date: raw.date || raw.createdAt || new Date().toISOString(),
            invoiceId: raw.invoiceId || `INV-${d.id.substring(0, 6).toUpperCase()}`,
          });
        } else if (raw.type === 'payment_proof') {
          proofs.push({
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : '',
            userEmail: typeof raw.userEmail === 'string' ? raw.userEmail : '',
            userName: typeof raw.userName === 'string' ? raw.userName : raw.userEmail || 'Member',
            profileType: normalizeRoleForBilling(raw.profileType),
            amount: Number(raw.amount) || 0,
            currencyCode: typeof raw.currencyCode === 'string' ? raw.currencyCode : 'USD',
            currencySymbol: typeof raw.currencySymbol === 'string' ? raw.currencySymbol : '$',
            reference: typeof raw.reference === 'string' ? raw.reference : '',
            fileName: typeof raw.fileName === 'string' ? raw.fileName : 'Proof_of_Payment.pdf',
            fileUrl: typeof raw.fileUrl === 'string' ? raw.fileUrl : '',
            status:
              raw.status === 'approved' || raw.status === 'rejected'
                ? raw.status
                : 'pending',
            rejectionReason:
              typeof raw.rejectionReason === 'string' ? raw.rejectionReason : undefined,
            createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
            updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
          });
        }
      });
      subs.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      proofs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      setSubscriptionsList(subs);
      setPaymentProofs(proofs);
      setLoading(false);
    });

    return () => {
      unsubBilling();
      unsubUsers();
      unsubServices();
      unsubMarketBusinesses();
      unsubRequests();
    };
  }, [open]);

  const businessesList = useMemo(() => {
    const userDocById = new Map(usersList.map((u) => [u.id, u]));
    const listingOwnerIds = new Set(listingBusinesses.map((b) => b.userId).filter(Boolean));

    const enrichedListings = listingBusinesses.map((b) => {
      const ownerDoc = b.userId ? userDocById.get(b.userId) : undefined;
      return {
        ...b,
        supportingDoc: ownerDoc?.supportingDoc || b.supportingDoc,
      };
    });

    const businessUsersWithoutListing: BusinessApprovalItem[] = usersList
      .filter(
        (u) =>
          String(u.profileType || '').toLowerCase() === 'business' &&
          !listingOwnerIds.has(u.id)
      )
      .map((u) => ({
        id: u.id,
        userId: u.id,
        source: 'user',
        name: u.displayName || u.email,
        category: u.primaryTrade || 'Business',
        location: 'Registered Business Account',
        phone: '',
        email: u.email,
        website: '',
        supportingDoc: u.supportingDoc || 'Business_Document.pdf',
        status: normalizeApprovalStatus(u),
        updatedAt: u.updatedAt || u.createdAt,
      }));

    return [...enrichedListings, ...businessUsersWithoutListing].sort(
      (a, b) => Date.parse(b.updatedAt || '0') - Date.parse(a.updatedAt || '0')
    );
  }, [listingBusinesses, usersList]);

  const pendingServicesCount = servicesList.filter((s) => s.status === 'pending').length;
  const approvedServicesCount = servicesList.filter((s) => s.status === 'approved').length;
  const rejectedServicesCount = servicesList.filter((s) => s.status === 'rejected').length;

  const pendingBusinessesCount = businessesList.filter((b) => b.status === 'pending').length;
  const approvedBusinessesCount = businessesList.filter((b) => b.status === 'approved').length;
  const rejectedBusinessesCount = businessesList.filter((b) => b.status === 'rejected').length;

  const pendingProofsCount = paymentProofs.filter((p) => p.status === 'pending').length;

  const totalSubFeeBalance = useMemo(() => {
    return subscriptionsList.reduce((acc, curr) => acc + curr.amount, 0);
  }, [subscriptionsList]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return usersList.filter((u) => {
      if (
        signupRoleFilter !== 'all' &&
        (u.profileType || '').toLowerCase() !== signupRoleFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.displayName && u.displayName.toLowerCase().includes(q)) ||
        (u.primaryTrade && u.primaryTrade.toLowerCase().includes(q))
      );
    });
  }, [usersList, signupRoleFilter, searchQuery]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return servicesList.filter((s) => {
      if (serviceStatusFilter !== 'all' && s.status !== serviceStatusFilter) return false;
      if (!q) return true;
      return [s.title, s.businessName, s.category, s.location, s.email, s.phone]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [servicesList, serviceStatusFilter, searchQuery]);

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return businessesList.filter((b) => {
      if (businessStatusFilter !== 'all' && b.status !== businessStatusFilter) return false;
      if (!q) return true;
      return [b.name, b.title || '', b.category, b.location, b.email, b.phone]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [businessesList, businessStatusFilter, searchQuery]);

  const filteredProofs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return paymentProofs.filter((p) => {
      if (proofStatusFilter !== 'all' && p.status !== proofStatusFilter) return false;
      if (!q) return true;
      return [p.userName, p.userEmail, p.profileType, p.reference, p.fileName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [paymentProofs, proofStatusFilter, searchQuery]);

  const filteredSubscriptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subscriptionsList;
    return subscriptionsList.filter((item) =>
      [item.entityName, item.planName, item.invoiceId].join(' ').toLowerCase().includes(q)
    );
  }, [subscriptionsList, searchQuery]);

  const handleServiceDecision = async (
    service: ServiceApprovalItem,
    decision: 'approved' | 'rejected'
  ) => {
    setActionBusyId(service.id);
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'services', service.id),
        { status: decision, approved: decision === 'approved', updatedAt: now },
        { merge: true }
      );
      if (service.userId) {
        await setDoc(
          doc(db, 'users', service.userId),
          { docStatus: decision, updatedAt: now },
          { merge: true }
        );
      }
    } catch {
      // Ignored
    } finally {
      setActionBusyId(null);
    }
  };

  const handleBusinessDecision = async (
    business: BusinessApprovalItem,
    decision: 'approved' | 'rejected'
  ) => {
    setActionBusyId(business.id);
    try {
      const now = new Date().toISOString();
      if (business.source === 'listing') {
        await setDoc(
          doc(db, 'marketListings', business.id),
          {
            status: decision,
            approved: decision === 'approved',
            updatedAt: now,
          },
          { merge: true }
        );
      }
      if (business.userId) {
        await setDoc(
          doc(db, 'users', business.userId),
          {
            docStatus: decision,
            businessStatus: decision,
            updatedAt: now,
          },
          { merge: true }
        );
      }
    } catch {
      // Ignored
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePaymentProofDecision = async (
    proof: PaymentProofRecord,
    decision: 'approved' | 'rejected'
  ) => {
    setActionBusyId(proof.id);
    try {
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const paidUntil = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();

      await setDoc(
        doc(db, 'marketRequests', proof.id),
        {
          status: decision,
          rejectionReason:
            decision === 'rejected'
              ? 'Bank transfer could not be verified. Please upload a clearer proof of payment.'
              : '',
          updatedAt: now,
        },
        { merge: true }
      );

      if (proof.userId) {
        await setDoc(
          doc(db, 'users', proof.userId),
          {
            subscriptionStatus: decision === 'approved' ? 'active' : 'rejected',
            ...(decision === 'approved' ? { subscriptionPaidUntil: paidUntil } : {}),
            paymentRejectionReason:
              decision === 'rejected'
                ? 'Bank transfer could not be verified. Please upload a clearer proof of payment.'
                : '',
            latestPaymentProof: {
              requestId: proof.id,
              fileName: proof.fileName,
              fileUrl: proof.fileUrl,
              amount: proof.amount,
              role: proof.profileType,
              reference: proof.reference,
              submittedAt: proof.createdAt,
              status: decision,
            },
            updatedAt: now,
          },
          { merge: true }
        );
      }

      if (decision === 'approved') {
        await addDoc(collection(db, 'marketRequests'), {
          type: 'subscription_fee',
          entityName: proof.userName || proof.userEmail,
          entityType: proof.profileType,
          planName: `${proof.profileType.charAt(0).toUpperCase() + proof.profileType.slice(1)} Monthly (Bank Transfer)`,
          amount: proof.amount,
          status: 'paid',
          date: now,
          invoiceId: `INV-${proof.id.substring(0, 6).toUpperCase()}`,
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch {
      // Ignored
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSaveSubscriptionFees = async (e: React.FormEvent) => {
    e.preventDefault();
    const sFee = Math.max(0, Number.parseFloat(seekerFeeInput) || 0);
    const svFee = Math.max(0, Number.parseFloat(serviceFeeInput) || 0);
    const bFee = Math.max(0, Number.parseFloat(businessFeeInput) || 0);
    setSavingPricing(true);
    setPricingSavedMsg(null);
    try {
      await setDoc(
        doc(db, 'platform', 'billingSettings'),
        {
          seekerMonthlyFee: Math.round(sFee * 100) / 100,
          serviceMonthlyFee: Math.round(svFee * 100) / 100,
          businessMonthlyFee: Math.round(bFee * 100) / 100,
          updatedAt: new Date().toISOString(),
          updatedBy: adminUser.email,
        },
        { merge: true }
      );
      setPricingSavedMsg('Monthly subscription fees updated for Seekers, Services, and Businesses.');
      window.setTimeout(() => setPricingSavedMsg(null), 3500);
    } finally {
      setSavingPricing(false);
    }
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBank(true);
    setBankSavedMsg(null);
    try {
      await setDoc(
        doc(db, 'platform', 'billingSettings'),
        {
          bankDetails: {
            bankName: bankNameInput.trim(),
            accountName: accountNameInput.trim(),
            accountNumber: accountNumberInput.trim(),
            branchCode: branchCodeInput.trim(),
            referenceNote:
              referenceNoteInput.trim() ||
              DEFAULT_PLATFORM_BILLING_SETTINGS.bankDetails.referenceNote,
          },
          updatedAt: new Date().toISOString(),
          updatedBy: adminUser.email,
        },
        { merge: true }
      );
      setBankSavedMsg('Bank transfer details saved and live for all users.');
      window.setTimeout(() => setBankSavedMsg(null), 3500);
    } finally {
      setSavingBank(false);
    }
  };

  const handleAddSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(newSubAmount);
    if (!newSubEntity.trim() || !Number.isFinite(amt) || amt <= 0) return;

    const now = new Date().toISOString();
    await addDoc(collection(db, 'marketRequests'), {
      type: 'subscription_fee',
      entityName: newSubEntity.trim(),
      entityType: 'business',
      planName: newSubPlan,
      amount: amt,
      status: 'paid',
      date: now,
      invoiceId: `INV-${Date.now().toString().slice(-6)}`,
      createdAt: now,
      updatedAt: now,
    });
    setNewSubEntity('');
    setShowAddSubModal(false);
  };

  if (!open) return null;

  const bottomNavItems: Array<{
    id: AdminTabId;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badgeCount?: number;
    badgeTone?: 'amber' | 'slate';
  }> = [
    {
      id: 'signups',
      label: 'Signups',
      icon: Users,
      badgeCount: usersList.length,
      badgeTone: 'slate',
    },
    {
      id: 'services',
      label: 'Services',
      icon: Briefcase,
      badgeCount: pendingServicesCount,
      badgeTone: 'amber',
    },
    {
      id: 'businesses',
      label: 'Businesses',
      icon: Building2,
      badgeCount: pendingBusinessesCount,
      badgeTone: 'amber',
    },
    {
      id: 'subscriptions',
      label: 'Billing',
      icon: CreditCard,
      badgeCount: pendingProofsCount,
      badgeTone: 'amber',
    },
    {
      id: 'pricing',
      label: 'Fees & Bank',
      icon: Landmark,
    },
  ];

  const docUrlIsImage = Boolean(
    docModalItem?.docUrl &&
      (docModalItem.docUrl.startsWith('data:image/') ||
        /\.(png|jpe?g|webp|gif)(\?|$)/i.test(docModalItem.docUrl))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Dashboard"
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-slate-950 text-slate-100 antialiased animate-in fade-in duration-150"
    >
      <ToolsWallpaper />
      <div className="relative z-10 flex h-full min-h-0 w-full flex-col">
        {/* Top Admin Header */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 backdrop-blur-md sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/20 text-amber-300">
              <ShieldAlert className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display truncate text-sm font-bold tracking-tight text-white sm:text-base">
                  Casually Admin
                </h1>
                <span className="hidden items-center rounded-full border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 sm:inline-flex">
                  Super Admin
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">
                <span className="font-mono font-semibold text-emerald-400">{adminUser.email}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">Exit Admin</span>
          </button>
        </header>

        {/* Main Active Feature Content */}
        <main className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {activeTab !== 'pricing' && (
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                placeholder={
                  activeTab === 'signups'
                    ? 'Search signups by name, trade, or email...'
                    : activeTab === 'services'
                      ? 'Search services by title, provider, trade, or area...'
                      : activeTab === 'businesses'
                        ? 'Search businesses by name, trade, location, or email...'
                        : 'Search proofs or invoices by user, reference, or ID...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-700 bg-slate-900/90 pr-8 pl-9 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {loading && (
            <div className="flex h-64 items-center justify-center gap-2 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              <span>Loading admin records...</span>
            </div>
          )}

          {/* FEATURE 1: APPLICATION SIGNUPS */}
          {!loading && activeTab === 'signups' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Total Signups
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-white tabular-nums">
                    {usersList.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Seekers
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-emerald-400 tabular-nums">
                    {usersList.filter((u) => String(u.profileType || '').toLowerCase() === 'seeker').length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Services
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-blue-400 tabular-nums">
                    {usersList.filter((u) => String(u.profileType || '').toLowerCase() === 'service').length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Businesses
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-purple-400 tabular-nums">
                    {usersList.filter((u) => String(u.profileType || '').toLowerCase() === 'business').length}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-white sm:text-base">
                    Application Signups &amp; 30-Day Trial Status
                  </h2>
                  <p className="text-xs text-slate-400">
                    Registered accounts, 30-day free trial countdowns, and supporting document verification.
                  </p>
                </div>
                <select
                  value={signupRoleFilter}
                  onChange={(e) => setSignupRoleFilter(e.target.value)}
                  aria-label="Filter signups by role"
                  className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="all">All Profile Roles</option>
                  <option value="seeker">Seekers</option>
                  <option value="service">Hire Services</option>
                  <option value="business">Businesses</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70 shadow-md">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="border-b border-slate-800 bg-slate-900 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">User &amp; Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Trial / Plan</th>
                      <th className="px-4 py-3">Supporting Doc</th>
                      <th className="px-4 py-3">Doc Status</th>
                      <th className="px-4 py-3">Online</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {filteredUsers.map((userItem) => {
                      const billing = computeUserBillingState(
                        userItem,
                        platformSettings,
                        userItem.email.toLowerCase() === 'lucihanomatthews@gmail.com'
                      );
                      return (
                        <tr key={userItem.id} className="transition hover:bg-slate-800/50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-white">
                              {userItem.displayName || 'Casually Member'}
                            </div>
                            <div className="font-mono text-[11px] text-slate-400">
                              {userItem.email}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                userItem.profileType === 'seeker'
                                  ? 'border border-emerald-400/20 bg-emerald-500/15 text-emerald-300'
                                  : userItem.profileType === 'service'
                                    ? 'border border-blue-400/20 bg-blue-500/15 text-blue-300'
                                    : userItem.profileType === 'business'
                                      ? 'border border-purple-400/20 bg-purple-500/15 text-purple-300'
                                      : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {userItem.profileType || 'Seeker'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {billing.phase === 'admin' ? (
                              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                Admin Exempt
                              </span>
                            ) : billing.phase === 'active' ? (
                              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Active ({billing.paidDaysLeft}d left)
                              </span>
                            ) : billing.phase === 'trial' ? (
                              <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                                30d Trial ({billing.trialDaysLeft}d left)
                              </span>
                            ) : billing.phase === 'pending_review' ? (
                              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                Proof Pending
                              </span>
                            ) : (
                              <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                                Trial Ended
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {userItem.supportingDoc ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDocModalItem({
                                    name: userItem.displayName || userItem.email,
                                    docName: userItem.supportingDoc!,
                                  })
                                }
                                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 hover:underline"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span className="max-w-[140px] truncate">{userItem.supportingDoc}</span>
                              </button>
                            ) : (
                              <span className="italic text-slate-500">None required</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                userItem.docStatus === 'approved'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : userItem.docStatus === 'rejected'
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {userItem.docStatus === 'approved' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : userItem.docStatus === 'rejected' ? (
                                <XCircle className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              <span>
                                {userItem.docStatus === 'approved'
                                  ? 'Approved'
                                  : userItem.docStatus === 'rejected'
                                    ? 'Rejected'
                                    : 'Pending Review'}
                              </span>
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {userItem.isOnline ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                                <span className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20" />
                                Online
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-500">Offline</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              {userItem.docStatus !== 'approved' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await setDoc(
                                      doc(db, 'users', userItem.id),
                                      { docStatus: 'approved' },
                                      { merge: true }
                                    );
                                  }}
                                  className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                                >
                                  Approve
                                </button>
                              )}
                              {userItem.docStatus !== 'rejected' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await setDoc(
                                      doc(db, 'users', userItem.id),
                                      { docStatus: 'rejected' },
                                      { merge: true }
                                    );
                                  }}
                                  className="rounded border border-red-800 bg-red-950/60 px-2 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-900"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* FEATURE 2: APPROVE / REJECT SERVICES */}
          {!loading && activeTab === 'services' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Total Services
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-white tabular-nums">
                    {servicesList.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    Pending Review
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-amber-300 tabular-nums">
                    {pendingServicesCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                    Approved
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-emerald-400 tabular-nums">
                    {approvedServicesCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-red-400">
                    Rejected
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-red-400 tabular-nums">
                    {rejectedServicesCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-white sm:text-base">
                    Service Provider Approvals
                  </h2>
                  <p className="text-xs text-slate-400">
                    Inspect submitted services and approve or reject listings.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setServiceStatusFilter(status)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize transition ${
                        serviceStatusFilter === status
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {filteredServices.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-slate-400">
                  <Briefcase className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                  <p className="font-semibold text-slate-200">No Matching Service Listings</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Submitted hire services matching your filters will appear here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredServices.map((service) => (
                    <div
                      key={service.id}
                      className="flex flex-col justify-between space-y-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-md"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded border border-blue-400/20 bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                            {service.category}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              service.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : service.status === 'rejected'
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {service.status === 'approved'
                              ? 'Approved'
                              : service.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Review'}
                          </span>
                        </div>

                        <h3 className="font-display mt-2 text-sm font-bold text-white">
                          {service.title}
                        </h3>
                        <p className="text-xs font-medium text-slate-300">{service.businessName}</p>

                        <div className="mt-2.5 space-y-1 text-xs text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-500" />
                            <span>{service.location}</span>
                          </div>
                          {service.email && (
                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                              <Mail className="h-3.5 w-3.5 text-slate-500" />
                              <span>{service.email}</span>
                            </div>
                          )}
                          {service.phone && (
                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                              <Phone className="h-3.5 w-3.5 text-slate-500" />
                              <span>{service.phone}</span>
                            </div>
                          )}
                        </div>

                        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                          <p className="text-[10px] font-semibold uppercase text-slate-500">
                            Supporting Trade Document
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setDocModalItem({
                                name: service.businessName,
                                docName: service.supportingDoc || 'Trade_License_Document.pdf',
                              })
                            }
                            className="mt-1 flex items-center gap-1.5 text-xs text-emerald-400 hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span className="truncate">
                              {service.supportingDoc || 'Trade_License_Document.pdf'}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 border-t border-slate-800 pt-2">
                        <button
                          type="button"
                          disabled={actionBusyId === service.id || service.status === 'rejected'}
                          onClick={() => void handleServiceDecision(service, 'rejected')}
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-800 bg-red-950/50 text-xs font-semibold text-red-300 hover:bg-red-900 disabled:opacity-45"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{service.status === 'rejected' ? 'Rejected' : 'Reject'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionBusyId === service.id || service.status === 'approved'}
                          onClick={() => void handleServiceDecision(service, 'approved')}
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45"
                        >
                          {actionBusyId === service.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>{service.status === 'approved' ? 'Approved' : 'Approve'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* FEATURE 3: APPROVE / REJECT BUSINESSES */}
          {!loading && activeTab === 'businesses' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Total Businesses
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-white tabular-nums">
                    {businessesList.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    Pending Review
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-amber-300 tabular-nums">
                    {pendingBusinessesCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                    Approved
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-emerald-400 tabular-nums">
                    {approvedBusinessesCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-red-400">
                    Rejected
                  </p>
                  <p className="font-display mt-1 text-xl font-bold text-red-400 tabular-nums">
                    {rejectedBusinessesCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-white sm:text-base">
                    Business Approvals &amp; Rejections
                  </h2>
                  <p className="text-xs text-slate-400">
                    Review business pages and corporate documents, then approve or reject businesses.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setBusinessStatusFilter(status)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize transition ${
                        businessStatusFilter === status
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {filteredBusinesses.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-slate-400">
                  <Building2 className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                  <p className="font-semibold text-slate-200">No Matching Businesses</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Registered business accounts and business pages will appear here for approval or rejection.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredBusinesses.map((biz) => (
                    <div
                      key={`${biz.source}-${biz.id}`}
                      className="flex flex-col justify-between space-y-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-md"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded border border-purple-400/20 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                            {biz.category}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              biz.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : biz.status === 'rejected'
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {biz.status === 'approved'
                              ? 'Approved'
                              : biz.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Review'}
                          </span>
                        </div>

                        <h3 className="font-display mt-2 text-sm font-bold text-white">{biz.name}</h3>
                        {biz.title && biz.title !== biz.name && (
                          <p className="text-xs font-medium text-slate-300">{biz.title}</p>
                        )}

                        <div className="mt-2.5 space-y-1 text-xs text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-500" />
                            <span>{biz.location}</span>
                          </div>
                          {biz.phone && (
                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                              <Phone className="h-3.5 w-3.5 text-slate-500" />
                              <span>{biz.phone}</span>
                            </div>
                          )}
                          {biz.email && (
                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                              <Mail className="h-3.5 w-3.5 text-slate-500" />
                              <span className="truncate">{biz.email}</span>
                            </div>
                          )}
                        </div>

                        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                          <p className="text-[10px] font-semibold uppercase text-slate-500">
                            Supporting Business Document
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setDocModalItem({
                                name: biz.name,
                                docName: biz.supportingDoc || 'Business_Registration_Document.pdf',
                              })
                            }
                            className="mt-1 flex items-center gap-1.5 text-xs text-emerald-400 hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span className="truncate">
                              {biz.supportingDoc || 'Business_Registration_Document.pdf'}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 border-t border-slate-800 pt-2">
                        <button
                          type="button"
                          disabled={actionBusyId === biz.id || biz.status === 'rejected'}
                          onClick={() => void handleBusinessDecision(biz, 'rejected')}
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-800 bg-red-950/50 text-xs font-semibold text-red-300 hover:bg-red-900 disabled:opacity-45"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{biz.status === 'rejected' ? 'Rejected' : 'Reject'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionBusyId === biz.id || biz.status === 'approved'}
                          onClick={() => void handleBusinessDecision(biz, 'approved')}
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45"
                        >
                          {actionBusyId === biz.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>{biz.status === 'approved' ? 'Approved' : 'Approve'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* FEATURE 4: PROOF OF PAYMENT REVIEWS & SUBSCRIPTION BILLING */}
          {!loading && activeTab === 'subscriptions' && (
            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-white sm:text-base">
                    Bank Transfer Proof Reviews &amp; Subscription Balance
                  </h2>
                  <p className="text-xs text-slate-400">
                    Verify uploaded bank transfer proof documents after 30-day trials end and track revenue.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddSubModal(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>Record Subscription Fee</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/70 to-slate-900 p-5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      Total Subscription Balance
                    </p>
                    <DollarSign className="h-5 w-5 text-emerald-400" />
                  </div>
                  <p className="mt-2 text-3xl font-extrabold text-white tabular-nums">
                    {formatMoney(totalSubFeeBalance)}
                  </p>
                  <p className="mt-1 text-xs text-emerald-300">
                    {subscriptionsList.length} paid records ({userCurrency.currencyCode})
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                      Pending Payment Proofs
                    </p>
                    <Clock className="h-5 w-5 text-amber-400" />
                  </div>
                  <p className="mt-2 text-3xl font-extrabold text-amber-300 tabular-nums">
                    {pendingProofsCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Bank transfer proofs awaiting verification.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Monthly Plan Rates
                    </p>
                    <TrendingUp className="h-5 w-5 text-blue-400" />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-200 tabular-nums">
                    Seekers: <strong className="text-emerald-400">{formatMoney(platformSettings.seekerMonthlyFee)}</strong> · Services:{' '}
                    <strong className="text-blue-400">{formatMoney(platformSettings.serviceMonthlyFee)}</strong> · Businesses:{' '}
                    <strong className="text-purple-400">{formatMoney(platformSettings.businessMonthlyFee)}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pricing')}
                    className="mt-2 text-[11px] font-semibold text-emerald-400 hover:underline"
                  >
                    Edit fees &amp; bank details &rarr;
                  </button>
                </div>
              </div>

              {/* Uploaded Proof of Payment Documents */}
              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Uploaded Proof of Payment Documents
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setProofStatusFilter(status)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                          proofStatusFilter === status
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredProofs.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-xs text-slate-400">
                    No proof of payment uploads match the current filter.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {filteredProofs.map((proof) => (
                      <div
                        key={proof.id}
                        className="flex flex-col justify-between space-y-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-md"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <span className="rounded border border-emerald-400/20 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                              {proof.profileType}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                proof.status === 'approved'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : proof.status === 'rejected'
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {proof.status === 'approved'
                                ? 'Approved'
                                : proof.status === 'rejected'
                                  ? 'Rejected'
                                  : 'Pending Verification'}
                            </span>
                          </div>

                          <div>
                            <h4 className="font-display text-sm font-bold text-white">
                              {proof.userName}
                            </h4>
                            <p className="font-mono text-[11px] text-slate-400">{proof.userEmail}</p>
                          </div>

                          <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2 text-xs">
                            <span className="text-slate-400">Amount</span>
                            <span className="font-bold text-emerald-400 tabular-nums">
                              {proof.currencySymbol}
                              {proof.amount.toFixed(2)} ({proof.currencyCode})
                            </span>
                          </div>

                          {proof.reference && (
                            <p className="text-[11px] text-slate-300">
                              <span className="text-slate-500">Ref:</span>{' '}
                              <span className="font-mono">{proof.reference}</span>
                            </p>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setDocModalItem({
                                name: proof.userName || proof.userEmail,
                                docName: proof.fileName,
                                docUrl: proof.fileUrl,
                              })
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-emerald-400 hover:border-emerald-500/50 hover:underline"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <FileText className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{proof.fileName}</span>
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2 border-t border-slate-800 pt-2">
                          <button
                            type="button"
                            disabled={actionBusyId === proof.id || proof.status === 'rejected'}
                            onClick={() => void handlePaymentProofDecision(proof, 'rejected')}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-800 bg-red-950/50 text-xs font-semibold text-red-300 hover:bg-red-900 disabled:opacity-45"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>{proof.status === 'rejected' ? 'Rejected' : 'Reject'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyId === proof.id || proof.status === 'approved'}
                            onClick={() => void handlePaymentProofDecision(proof, 'approved')}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45"
                          >
                            {actionBusyId === proof.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            <span>{proof.status === 'approved' ? 'Approved' : 'Approve'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Subscription Transactions Table */}
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 shadow-md">
                <div className="border-b border-slate-800 bg-slate-900 px-4 py-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Subscription Transactions &amp; Invoices
                  </h3>
                </div>
                {filteredSubscriptions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No subscription transactions recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="border-b border-slate-800 bg-slate-900/80 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-4 py-3">Invoice ID</th>
                          <th className="px-4 py-3">Member / Business</th>
                          <th className="px-4 py-3">Subscription Plan</th>
                          <th className="px-4 py-3">Fee Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Date Collected</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {filteredSubscriptions.map((item) => (
                          <tr key={item.id} className="transition hover:bg-slate-800/50">
                            <td className="px-4 py-3 font-mono font-medium text-emerald-400">
                              {item.invoiceId}
                            </td>
                            <td className="px-4 py-3 font-semibold text-white">
                              {item.entityName}
                            </td>
                            <td className="px-4 py-3 text-slate-300">{item.planName}</td>
                            <td className="px-4 py-3 font-bold text-emerald-300 tabular-nums">
                              {formatMoney(item.amount)}
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                <Check className="h-3 w-3" />
                                <span>Paid</span>
                              </span>
                            </td>
                            <td className="px-4 py-3 tabular-nums text-slate-400">
                              {new Date(item.date).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* FEATURE 5: SUBSCRIPTION FEES & BANK TRANSFER DETAILS */}
          {!loading && activeTab === 'pricing' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-sm font-bold text-white sm:text-base">
                  Monthly Subscription Fees &amp; Bank Transfer Details
                </h2>
                <p className="text-xs text-slate-400">
                  Set monthly subscription rates for Seekers, Hire Services, and Businesses after their 30-day free trial, and configure the bank account for transfers.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Monthly Fees Editor */}
                <form
                  onSubmit={(e) => void handleSaveSubscriptionFees(e)}
                  className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg"
                >
                  <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      <DollarSign className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Monthly Subscription Fees</h3>
                      <p className="text-[11px] text-slate-400">
                        Applied automatically when each 30-day free trial ends.
                      </p>
                    </div>
                  </div>

                  {pricingSavedMsg && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{pricingSavedMsg}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Seekers Monthly Fee ({userCurrency.symbol} / month)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={seekerFeeInput}
                        onChange={(e) => setSeekerFeeInput(e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-white tabular-nums focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Hire Services Monthly Fee ({userCurrency.symbol} / month)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={serviceFeeInput}
                        onChange={(e) => setServiceFeeInput(e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-white tabular-nums focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Businesses Monthly Fee ({userCurrency.symbol} / month)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={businessFeeInput}
                        onChange={(e) => setBusinessFeeInput(e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-white tabular-nums focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingPricing}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {savingPricing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Save Monthly Fees</span>
                  </button>
                </form>

                {/* Bank Transfer Details Editor */}
                <form
                  onSubmit={(e) => void handleSaveBankDetails(e)}
                  className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg"
                >
                  <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
                      <Landmark className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Bank Transfer Details</h3>
                      <p className="text-[11px] text-slate-400">
                        Shown to Seekers, Services, and Businesses to pay by bank transfer.
                      </p>
                    </div>
                  </div>

                  {bankSavedMsg && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{bankSavedMsg}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Bank Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={bankNameInput}
                        onChange={(e) => setBankNameInput(e.target.value)}
                        placeholder="e.g. First National Bank"
                        className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Account Holder Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={accountNameInput}
                        onChange={(e) => setAccountNameInput(e.target.value)}
                        placeholder="e.g. Casually Pty Ltd"
                        className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">
                          Account Number *
                        </label>
                        <input
                          type="text"
                          required
                          value={accountNumberInput}
                          onChange={(e) => setAccountNumberInput(e.target.value)}
                          placeholder="e.g. 62819044210"
                          className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 font-mono text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-300">
                          Branch / Routing Code
                        </label>
                        <input
                          type="text"
                          value={branchCodeInput}
                          onChange={(e) => setBranchCodeInput(e.target.value)}
                          placeholder="e.g. 250655"
                          className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 font-mono text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Payment Reference Instructions
                      </label>
                      <input
                        type="text"
                        value={referenceNoteInput}
                        onChange={(e) => setReferenceNoteInput(e.target.value)}
                        placeholder="Use your registered email as payment reference"
                        className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingBank}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {savingBank ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Save Bank Transfer Details</span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>

        {/* Admin Bottom Menu Bar */}
        <nav
          aria-label="Admin navigation"
          className="relative z-20 shrink-0 border-t border-slate-800 bg-slate-900/95 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="mx-auto grid h-16 max-w-2xl grid-cols-5 items-center px-0.5 sm:px-1">
            {bottomNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex h-full flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 transition active:scale-95 ${
                    active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div
                    className={`relative flex h-7 w-10 items-center justify-center rounded-full transition ${
                      active ? 'bg-emerald-500/15' : ''
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 2} />
                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span
                        className={`absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none tabular-nums ${
                          item.badgeTone === 'amber'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-700 text-slate-100'
                        }`}
                      >
                        {item.badgeCount > 99 ? '99+' : item.badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="truncate text-[10px] font-semibold tracking-tight">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Document Inspection Modal */}
        {docModalItem && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setDocModalItem(null)}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Document Preview</h3>
                    <p className="text-xs text-slate-400">{docModalItem.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDocModalItem(null)}
                  aria-label="Close document inspection"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-4 text-center">
                {docUrlIsImage && docModalItem.docUrl ? (
                  <img
                    src={docModalItem.docUrl}
                    alt={docModalItem.docName}
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-64 w-full rounded-lg object-contain"
                  />
                ) : (
                  <FileText className="mx-auto h-10 w-10 text-emerald-400" />
                )}
                <p className="truncate font-mono text-xs font-semibold text-white">
                  {docModalItem.docName}
                </p>
                {docModalItem.docUrl && (
                  <a
                    href={docModalItem.docUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open / Download Document</span>
                  </a>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDocModalItem(null)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  Close Inspection
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Manual Add Subscription Fee Modal */}
        {showAddSubModal && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setShowAddSubModal(false)}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Record Subscription Payment</h3>
                  <p className="text-xs text-slate-400">
                    Manually log a seeker, service, or business subscription fee.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddSubModal(false)}
                  aria-label="Close record subscription modal"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleAddSubscription} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-slate-400">
                    Member / Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Metro Electrical Ltd"
                    value={newSubEntity}
                    onChange={(e) => setNewSubEntity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-400">
                      Fee Amount ({userCurrency.symbol}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newSubAmount}
                      onChange={(e) => setNewSubAmount(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-white tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-400">
                      Subscription Tier
                    </label>
                    <select
                      value={newSubPlan}
                      onChange={(e) => setNewSubPlan(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-2 text-white focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="Business Monthly Pro">Business Monthly</option>
                      <option value="Service Premium Tier">Service Monthly</option>
                      <option value="Seeker Monthly Plan">Seeker Monthly</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal(false)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-500"
                  >
                    Record Fee
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
