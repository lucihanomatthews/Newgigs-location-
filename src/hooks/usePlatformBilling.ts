import { useEffect, useState } from 'react';
import { db, doc, onSnapshot } from '../lib/supabaseData';
import {
  DEFAULT_PLATFORM_BILLING_SETTINGS,
  normalizeBillingSettings,
  type PlatformBillingSettings,
} from '../lib/subscriptionBilling';

export function usePlatformBilling(enabled = true) {
  const [settings, setSettings] = useState<PlatformBillingSettings>(
    DEFAULT_PLATFORM_BILLING_SETTINGS
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const unsub = onSnapshot(doc(db, 'platform', 'billingSettings'), (snap) => {
      if (snap.exists()) {
        setSettings(normalizeBillingSettings(snap.data()));
      } else {
        setSettings(DEFAULT_PLATFORM_BILLING_SETTINGS);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [enabled]);

  return { settings, loading };
}
