export const TRIAL_DURATION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type BillingProfileRole = 'seeker' | 'service' | 'business';

export interface BankTransferDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  branchCode: string;
  referenceNote: string;
}

export interface PlatformBillingSettings {
  seekerMonthlyFee: number;
  serviceMonthlyFee: number;
  businessMonthlyFee: number;
  bankDetails: BankTransferDetails;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_PLATFORM_BILLING_SETTINGS: PlatformBillingSettings = {
  seekerMonthlyFee: 9.99,
  serviceMonthlyFee: 19.99,
  businessMonthlyFee: 29.99,
  bankDetails: {
    bankName: '',
    accountName: '',
    accountNumber: '',
    branchCode: '',
    referenceNote: 'Use your registered account email as the bank transfer reference.',
  },
};

export interface PaymentProofRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  profileType: BillingProfileRole;
  amount: number;
  currencyCode: string;
  currencySymbol: string;
  reference: string;
  fileName: string;
  fileUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export type EffectiveBillingPhase =
  | 'admin'
  | 'active'
  | 'trial'
  | 'pending_review'
  | 'rejected'
  | 'expired';

export interface UserBillingState {
  role: BillingProfileRole;
  monthlyFee: number;
  phase: EffectiveBillingPhase;
  requiresPaymentGate: boolean;
  trialStartedAt: string;
  trialEndsAt: string;
  trialDaysLeft: number;
  paidUntil?: string;
  paidDaysLeft: number;
  rejectionReason?: string;
  latestProofName?: string;
  latestProofSubmittedAt?: string;
}

export function normalizeRoleForBilling(rawRole: unknown): BillingProfileRole {
  const s = typeof rawRole === 'string' ? rawRole.trim().toLowerCase() : '';
  if (s === 'service') return 'service';
  if (s === 'business') return 'business';
  return 'seeker';
}

export function normalizeBillingSettings(raw: any): PlatformBillingSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_PLATFORM_BILLING_SETTINGS;
  }
  const toPositiveFee = (val: unknown, fallback: number) => {
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : fallback;
  };
  const bankRaw = raw.bankDetails && typeof raw.bankDetails === 'object' ? raw.bankDetails : {};
  return {
    seekerMonthlyFee: toPositiveFee(
      raw.seekerMonthlyFee,
      DEFAULT_PLATFORM_BILLING_SETTINGS.seekerMonthlyFee
    ),
    serviceMonthlyFee: toPositiveFee(
      raw.serviceMonthlyFee,
      DEFAULT_PLATFORM_BILLING_SETTINGS.serviceMonthlyFee
    ),
    businessMonthlyFee: toPositiveFee(
      raw.businessMonthlyFee,
      DEFAULT_PLATFORM_BILLING_SETTINGS.businessMonthlyFee
    ),
    bankDetails: {
      bankName: typeof bankRaw.bankName === 'string' ? bankRaw.bankName : '',
      accountName: typeof bankRaw.accountName === 'string' ? bankRaw.accountName : '',
      accountNumber: typeof bankRaw.accountNumber === 'string' ? bankRaw.accountNumber : '',
      branchCode: typeof bankRaw.branchCode === 'string' ? bankRaw.branchCode : '',
      referenceNote:
        typeof bankRaw.referenceNote === 'string' && bankRaw.referenceNote.trim()
          ? bankRaw.referenceNote
          : DEFAULT_PLATFORM_BILLING_SETTINGS.bankDetails.referenceNote,
    },
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}

export function getFeeForRole(
  role: BillingProfileRole,
  settings: PlatformBillingSettings
): number {
  if (role === 'business') return settings.businessMonthlyFee;
  if (role === 'service') return settings.serviceMonthlyFee;
  return settings.seekerMonthlyFee;
}

export function isBankDetailsConfigured(bank: BankTransferDetails): boolean {
  return Boolean(
    bank.bankName.trim() && bank.accountName.trim() && bank.accountNumber.trim()
  );
}

export function computeUserBillingState(
  userData: Record<string, any> | null | undefined,
  settings: PlatformBillingSettings,
  isAdmin: boolean,
  nowMs = Date.now()
): UserBillingState {
  const role = normalizeRoleForBilling(userData?.profileType);
  const monthlyFee = getFeeForRole(role, settings);

  const rawStart =
    (typeof userData?.trialStartedAt === 'string' && userData.trialStartedAt) ||
    (typeof userData?.createdAt === 'string' && userData.createdAt) ||
    (typeof userData?.termsAcceptedAt === 'string' && userData.termsAcceptedAt) ||
    new Date(nowMs).toISOString();

  const parsedStart = Date.parse(rawStart);
  const startMs = Number.isFinite(parsedStart) ? parsedStart : nowMs;
  const trialEndMs = startMs + TRIAL_DURATION_DAYS * DAY_MS;
  const trialEndsAt = new Date(trialEndMs).toISOString();
  const trialDaysLeft = Math.max(0, Math.ceil((trialEndMs - nowMs) / DAY_MS));

  const paidUntilRaw =
    typeof userData?.subscriptionPaidUntil === 'string'
      ? userData.subscriptionPaidUntil
      : undefined;
  const paidUntilMs = paidUntilRaw ? Date.parse(paidUntilRaw) : NaN;
  const subStatus =
    typeof userData?.subscriptionStatus === 'string'
      ? userData.subscriptionStatus.trim().toLowerCase()
      : '';
  const hasActivePaidSub =
    subStatus === 'active' && Number.isFinite(paidUntilMs) && paidUntilMs > nowMs;
  const paidDaysLeft = hasActivePaidSub
    ? Math.max(1, Math.ceil((paidUntilMs - nowMs) / DAY_MS))
    : 0;

  const latestProof =
    userData?.latestPaymentProof && typeof userData.latestPaymentProof === 'object'
      ? userData.latestPaymentProof
      : null;

  if (isAdmin) {
    return {
      role,
      monthlyFee,
      phase: 'admin',
      requiresPaymentGate: false,
      trialStartedAt: new Date(startMs).toISOString(),
      trialEndsAt,
      trialDaysLeft: TRIAL_DURATION_DAYS,
      paidUntil: paidUntilRaw,
      paidDaysLeft,
    };
  }

  if (hasActivePaidSub) {
    return {
      role,
      monthlyFee,
      phase: 'active',
      requiresPaymentGate: false,
      trialStartedAt: new Date(startMs).toISOString(),
      trialEndsAt,
      trialDaysLeft: 0,
      paidUntil: paidUntilRaw,
      paidDaysLeft,
      latestProofName: typeof latestProof?.fileName === 'string' ? latestProof.fileName : undefined,
      latestProofSubmittedAt:
        typeof latestProof?.submittedAt === 'string' ? latestProof.submittedAt : undefined,
    };
  }

  if (nowMs < trialEndMs) {
    return {
      role,
      monthlyFee,
      phase: 'trial',
      requiresPaymentGate: false,
      trialStartedAt: new Date(startMs).toISOString(),
      trialEndsAt,
      trialDaysLeft,
      paidDaysLeft: 0,
      latestProofName: typeof latestProof?.fileName === 'string' ? latestProof.fileName : undefined,
      latestProofSubmittedAt:
        typeof latestProof?.submittedAt === 'string' ? latestProof.submittedAt : undefined,
    };
  }

  if (subStatus === 'pending_payment_review') {
    return {
      role,
      monthlyFee,
      phase: 'pending_review',
      requiresPaymentGate: true,
      trialStartedAt: new Date(startMs).toISOString(),
      trialEndsAt,
      trialDaysLeft: 0,
      paidDaysLeft: 0,
      latestProofName: typeof latestProof?.fileName === 'string' ? latestProof.fileName : undefined,
      latestProofSubmittedAt:
        typeof latestProof?.submittedAt === 'string' ? latestProof.submittedAt : undefined,
    };
  }

  if (subStatus === 'rejected') {
    return {
      role,
      monthlyFee,
      phase: 'rejected',
      requiresPaymentGate: true,
      trialStartedAt: new Date(startMs).toISOString(),
      trialEndsAt,
      trialDaysLeft: 0,
      paidDaysLeft: 0,
      rejectionReason:
        typeof userData?.paymentRejectionReason === 'string'
          ? userData.paymentRejectionReason
          : undefined,
      latestProofName: typeof latestProof?.fileName === 'string' ? latestProof.fileName : undefined,
      latestProofSubmittedAt:
        typeof latestProof?.submittedAt === 'string' ? latestProof.submittedAt : undefined,
    };
  }

  return {
    role,
    monthlyFee,
    phase: 'expired',
    requiresPaymentGate: true,
    trialStartedAt: new Date(startMs).toISOString(),
    trialEndsAt,
    trialDaysLeft: 0,
    paidDaysLeft: 0,
  };
}
