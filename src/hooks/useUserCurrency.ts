import { useEffect, useState } from 'react';
import {
  detectBrowserCountryCode,
  getCurrencyForCountryCode,
  type CountryCurrencyInfo,
} from '../lib/currency';

let resolvedCurrency: CountryCurrencyInfo = getCurrencyForCountryCode(
  detectBrowserCountryCode()
);
let fetchPromise: Promise<void> | null = null;
const listeners = new Set<(info: CountryCurrencyInfo) => void>();

function publishCurrency(next: CountryCurrencyInfo): void {
  if (
    next.countryCode === resolvedCurrency.countryCode &&
    next.currencyCode === resolvedCurrency.currencyCode
  ) {
    return;
  }
  resolvedCurrency = next;
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function ensureCountryDetected(): void {
  if (typeof window === 'undefined' || fetchPromise) return;
  fetchPromise = (async () => {
    try {
      const res = await fetch('/api/user-country', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        const code =
          typeof data?.countryCode === 'string'
            ? data.countryCode.trim().toUpperCase()
            : '';
        if (/^[A-Z]{2}$/.test(code)) {
          publishCurrency(getCurrencyForCountryCode(code));
          return;
        }
      }
    } catch {
      // Fall back silently to browser timezone/locale country
    }
  })();
}

export function useUserCurrency(): CountryCurrencyInfo {
  const [currency, setCurrency] = useState<CountryCurrencyInfo>(() => resolvedCurrency);

  useEffect(() => {
    listeners.add(setCurrency);
    if (resolvedCurrency.countryCode !== currency.countryCode) {
      setCurrency(resolvedCurrency);
    }
    ensureCountryDetected();
    return () => {
      listeners.delete(setCurrency);
    };
  }, [currency.countryCode]);

  return currency;
}
