import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  db,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
} from '../lib/supabaseData';

export interface ProfitEntry {
  id: string;
  title: string;
  amount: number;
  clientName?: string;
  date: string;
  type: 'gig' | 'service' | 'payout' | 'manual';
  note?: string;
}

export interface UserProfitSummary {
  totalProfit: number;
  completedCount: number;
  inProgressCount: number;
  averageProfit: number;
  entries: ProfitEntry[];
  loading: boolean;
  addProfitEntry: (entry: {
    title: string;
    amount: number;
    clientName?: string;
    note?: string;
    date?: string;
    type?: 'gig' | 'service' | 'manual';
  }) => Promise<void>;
}

function parseCurrencyAmount(raw: any): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return 0;
  // Extract first floating/decimal number from strings like "$150 / day" or "R 2,500.00"
  const clean = raw.replace(/,/g, '');
  const match = clean.match(/(\d+(?:\.\d+)?)/);
  if (match) {
    const val = parseFloat(match[1]);
    return Number.isFinite(val) ? val : 0;
  }
  return 0;
}

export function useUserProfitBalance(
  userId: string | undefined,
  roleContext: 'seeker' | 'service'
): UserProfitSummary {
  const [totalProfit, setTotalProfit] = useState<number>(0);
  const [completedCount, setCompletedCount] = useState<number>(0);
  const [inProgressCount, setInProgressCount] = useState<number>(0);
  const [entries, setEntries] = useState<ProfitEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!userId) {
      setTotalProfit(0);
      setCompletedCount(0);
      setInProgressCount(0);
      setEntries([]);
      setLoading(false);
      return;
    }

    let active = true;

    // Listen to marketRequests to compute completed jobs & profit entries
    const unsub = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      if (!active) return;

      const userEntries: ProfitEntry[] = [];
      let completed = 0;
      let inProgress = 0;
      let calculatedSum = 0;

      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;

        const buyerId = typeof raw.buyerId === 'string' ? raw.buyerId : raw.buyer_id;
        const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : raw.owner_id;
        const reqType = typeof raw.type === 'string' ? raw.type : '';
        const status = typeof raw.status === 'string' ? raw.status : 'pending';

        // Check if this is a custom logged profit entry for this user
        if (reqType === 'profit_entry' && (buyerId === userId || ownerId === userId)) {
          const amt = Number(raw.amount) || 0;
          calculatedSum += amt;
          userEntries.push({
            id: d.id,
            title: typeof raw.title === 'string' ? raw.title : 'Logged Job Payout',
            amount: amt,
            clientName: typeof raw.clientName === 'string' ? raw.clientName : 'Client',
            date: typeof raw.date === 'string' ? raw.date : new Date().toISOString(),
            type: 'manual',
            note: typeof raw.note === 'string' ? raw.note : undefined,
          });
          completed += 1;
          return;
        }

        // For Seekers: applications they submitted as buyer
        if (roleContext === 'seeker' && buyerId === userId) {
          if (status === 'completed' || (typeof raw.rating === 'number' && raw.rating >= 1)) {
            completed += 1;
            const parsedAmt = parseCurrencyAmount(raw.pay || raw.amount) || 120;
            calculatedSum += parsedAmt;
            userEntries.push({
              id: d.id,
              title: typeof raw.gigTitle === 'string' ? raw.gigTitle : 'Completed GiG',
              amount: parsedAmt,
              clientName: typeof raw.posterName === 'string' ? raw.posterName : 'GiG Owner',
              date: typeof raw.updatedAt === 'string' ? raw.updatedAt : (raw.createdAt || new Date().toISOString()),
              type: 'gig',
              note: raw.ratingComment ? `Rated ${raw.rating}★: "${raw.ratingComment}"` : undefined,
            });
          } else if (status === 'approved') {
            inProgress += 1;
          }
        }

        // For Services: hire service bookings or gig applications where they were hired
        if (roleContext === 'service' && (ownerId === userId || buyerId === userId)) {
          if (status === 'completed' || (typeof raw.rating === 'number' && raw.rating >= 1)) {
            completed += 1;
            const parsedAmt = parseCurrencyAmount(raw.pay || raw.rate || raw.amount) || 180;
            calculatedSum += parsedAmt;
            userEntries.push({
              id: d.id,
              title: typeof raw.gigTitle === 'string' ? raw.gigTitle : (raw.serviceTitle || 'Completed Service Booking'),
              amount: parsedAmt,
              clientName: typeof raw.applicantName === 'string' ? raw.applicantName : (raw.clientName || 'Client'),
              date: typeof raw.updatedAt === 'string' ? raw.updatedAt : (raw.createdAt || new Date().toISOString()),
              type: 'service',
              note: raw.ratingComment ? `Rated ${raw.rating}★: "${raw.ratingComment}"` : undefined,
            });
          } else if (status === 'approved') {
            inProgress += 1;
          }
        }
      });

      // Also check user's base manual profit balance if any stored on user profile
      getDoc(doc(db, 'users', userId)).then((uSnap) => {
        if (!active) return;
        const uData = uSnap.exists() ? uSnap.data() : null;
        const baseProfit = Number(uData?.profitBalance) || 0;
        const finalTotal = calculatedSum + baseProfit;

        // Sort entries by date descending
        userEntries.sort((a, b) => Date.parse(b.date || '0') - Date.parse(a.date || '0'));

        setTotalProfit(finalTotal);
        setCompletedCount(completed);
        setInProgressCount(inProgress);
        setEntries(userEntries);
        setLoading(false);
      }).catch(() => {
        if (!active) return;
        setTotalProfit(calculatedSum);
        setCompletedCount(completed);
        setInProgressCount(inProgress);
        setEntries(userEntries);
        setLoading(false);
      });
    });

    return () => {
      active = false;
      unsub();
    };
  }, [userId, roleContext]);

  const addProfitEntry = async (entry: {
    title: string;
    amount: number;
    clientName?: string;
    note?: string;
    date?: string;
    type?: 'gig' | 'service' | 'manual';
  }) => {
    if (!userId) return;
    const now = new Date().toISOString();
    await addDoc(collection(db, 'marketRequests'), {
      type: 'profit_entry',
      buyerId: userId,
      ownerId: userId,
      title: entry.title.trim(),
      amount: entry.amount,
      clientName: entry.clientName?.trim() || 'Client',
      note: entry.note?.trim() || '',
      date: entry.date || now,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    });
  };

  const averageProfit = completedCount > 0 ? Math.round(totalProfit / completedCount) : 0;

  return {
    totalProfit,
    completedCount,
    inProgressCount,
    averageProfit,
    entries,
    loading,
    addProfitEntry,
  };
}
