import { useEffect, useState } from 'react';
import { collection, db, onSnapshot } from '../lib/supabaseData';

export interface UserRatingSummary {
  avg: number;
  count: number;
}

export type UserRatingsMap = Record<string, UserRatingSummary>;

export function useUserRatings(enabled: boolean): UserRatingsMap {
  const [ratings, setRatings] = useState<UserRatingsMap>({});

  useEffect(() => {
    if (!enabled) {
      setRatings({});
      return;
    }

    const unsub = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const totals: Record<string, { sum: number; count: number }> = {};

      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        const type = typeof raw.type === 'string' ? raw.type : '';
        if (type !== 'gig_application') return;

        const score = Number(raw.rating);
        if (!Number.isFinite(score) || score < 1 || score > 5) return;

        const targetUserId =
          typeof raw.buyerId === 'string'
            ? raw.buyerId
            : typeof raw.buyer_id === 'string'
              ? raw.buyer_id
              : '';
        if (!targetUserId) return;

        if (!totals[targetUserId]) {
          totals[targetUserId] = { sum: 0, count: 0 };
        }
        totals[targetUserId].sum += score;
        totals[targetUserId].count += 1;
      });

      const next: UserRatingsMap = {};
      Object.entries(totals).forEach(([uid, { sum, count }]) => {
        if (count > 0) {
          next[uid] = {
            avg: Math.round((sum / count) * 10) / 10,
            count,
          };
        }
      });

      setRatings(next);
    });

    return () => unsub();
  }, [enabled]);

  return ratings;
}
