export interface CurrencyInfo {
  code: string;
  symbol: string;
  locale: string;
  countryCode: string;
  countryName: string;
}

const CURRENCY_STORAGE_KEY = 'newgigs_user_currency_code';

export const SUPPORTED_CURRENCIES: Array<{ code: string; countryCode: string; countryName: string; locale: string }> = [
  { code: 'USD', countryCode: 'US', countryName: 'United States', locale: 'en-US' },
  { code: 'GBP', countryCode: 'GB', countryName: 'United Kingdom', locale: 'en-GB' },
  { code: 'EUR', countryCode: 'EU', countryName: 'European Union', locale: 'en-IE' },
  { code: 'CAD', countryCode: 'CA', countryName: 'Canada', locale: 'en-CA' },
  { code: 'AUD', countryCode: 'AU', countryName: 'Australia', locale: 'en-AU' },
  { code: 'NZD', countryCode: 'NZ', countryName: 'New Zealand', locale: 'en-NZ' },
  { code: 'NGN', countryCode: 'NG', countryName: 'Nigeria', locale: 'en-NG' },
  { code: 'GHS', countryCode: 'GH', countryName: 'Ghana', locale: 'en-GH' },
  { code: 'ZAR', countryCode: 'ZA', countryName: 'South Africa', locale: 'en-ZA' },
  { code: 'KES', countryCode: 'KE', countryName: 'Kenya', locale: 'en-KE' },
  { code: 'UGX', countryCode: 'UG', countryName: 'Uganda', locale: 'en-UG' },
  { code: 'TZS', countryCode: 'TZ', countryName: 'Tanzania', locale: 'en-TZ' },
  { code: 'EGP', countryCode: 'EG', countryName: 'Egypt', locale: 'en-EG' },
  { code: 'MAD', countryCode: 'MA', countryName: 'Morocco', locale: 'fr-MA' },
  { code: 'INR', countryCode: 'IN', countryName: 'India', locale: 'en-IN' },
  { code: 'PKR', countryCode: 'PK', countryName: 'Pakistan', locale: 'en-PK' },
  { code: 'BDT', countryCode: 'BD', countryName: 'Bangladesh', locale: 'en-BD' },
  { code: 'PHP', countryCode: 'PH', countryName: 'Philippines', locale: 'en-PH' },
  { code: 'SGD', countryCode: 'SG', countryName: 'Singapore', locale: 'en-SG' },
  { code: 'MYR', countryCode: 'MY', countryName: 'Malaysia', locale: 'en-MY' },
  { code: 'IDR', countryCode: 'ID', countryName: 'Indonesia', locale: 'id-ID' },
  { code: 'THB', countryCode: 'TH', countryName: 'Thailand', locale: 'th-TH' },
  { code: 'VND', countryCode: 'VN', countryName: 'Vietnam', locale: 'vi-VN' },
  { code: 'JPY', countryCode: 'JP', countryName: 'Japan', locale: 'ja-JP' },
  { code: 'KRW', countryCode: 'KR', countryName: 'South Korea', locale: 'ko-KR' },
  { code: 'CNY', countryCode: 'CN', countryName: 'China', locale: 'zh-CN' },
  { code: 'HKD', countryCode: 'HK', countryName: 'Hong Kong', locale: 'en-HK' },
  { code: 'AED', countryCode: 'AE', countryName: 'United Arab Emirates', locale: 'en-AE' },
  { code: 'SAR', countryCode: 'SA', countryName: 'Saudi Arabia', locale: 'en-SA' },
  { code: 'QAR', countryCode: 'QA', countryName: 'Qatar', locale: 'en-QA' },
  { code: 'BRL', countryCode: 'BR', countryName: 'Brazil', locale: 'pt-BR' },
  { code: 'MXN', countryCode: 'MX', countryName: 'Mexico', locale: 'es-MX' },
  { code: 'COP', countryCode: 'CO', countryName: 'Colombia', locale: 'es-CO' },
  { code: 'ARS', countryCode: 'AR', countryName: 'Argentina', locale: 'es-AR' },
  { code: 'CLP', countryCode: 'CL', countryName: 'Chile', locale: 'es-CL' },
  { code: 'JMD', countryCode: 'JM', countryName: 'Jamaica', locale: 'en-JM' },
  { code: 'TTD', countryCode: 'TT', countryName: 'Trinidad & Tobago', locale: 'en-TT' },
  { code: 'BBD', countryCode: 'BB', countryName: 'Barbados', locale: 'en-BB' },
  { code: 'CHF', countryCode: 'CH', countryName: 'Switzerland', locale: 'de-CH' },
  { code: 'SEK', countryCode: 'SE', countryName: 'Sweden', locale: 'sv-SE' },
  { code: 'NOK', countryCode: 'NO', countryName: 'Norway', locale: 'nb-NO' },
  { code: 'DKK', countryCode: 'DK', countryName: 'Denmark', locale: 'da-DK' },
  { code: 'PLN', countryCode: 'PL', countryName: 'Poland', locale: 'pl-PL' },
  { code: 'TRY', countryCode: 'TR', countryName: 'Turkey', locale: 'tr-TR' },
];

const COUNTRY_TO_CURRENCY: Record<string, string> = {
  US: 'USD', PR: 'USD', GU: 'USD', VI: 'USD',
  GB: 'GBP', UK: 'GBP', IM: 'GBP', JE: 'GBP', GG: 'GBP',
  CA: 'CAD', AU: 'AUD', NZ: 'NZD',
  NG: 'NGN', GH: 'GHS', ZA: 'ZAR', KE: 'KES', UG: 'UGX', TZ: 'TZS', EG: 'EGP', MA: 'MAD',
  IN: 'INR', PK: 'PKR', BD: 'BDT', PH: 'PHP', SG: 'SGD', MY: 'MYR', ID: 'IDR', TH: 'THB', VN: 'VND',
  JP: 'JPY', KR: 'KRW', CN: 'CNY', HK: 'HKD',
  AE: 'AED', SA: 'SAR', QA: 'QAR',
  BR: 'BRL', MX: 'MXN', CO: 'COP', AR: 'ARS', CL: 'CLP',
  JM: 'JMD', TT: 'TTD', BB: 'BBD',
  CH: 'CHF', LI: 'CHF',
  SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', TR: 'TRY',
  // Eurozone countries
  AT: 'EUR', BE: 'EUR', CY: 'EUR', DE: 'EUR', EE: 'EUR', ES: 'EUR', FI: 'EUR',
  FR: 'EUR', GR: 'EUR', HR: 'EUR', IE: 'EUR', IT: 'EUR', LT: 'EUR', LU: 'EUR',
  LV: 'EUR', MT: 'EUR', NL: 'EUR', PT: 'EUR', SI: 'EUR', SK: 'EUR', EU: 'EUR',
};

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Europe/London': 'GB', 'Europe/Belfast': 'GB',
  'Europe/Dublin': 'IE', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'Europe/Brussels': 'BE', 'Europe/Lisbon': 'PT',
  'Europe/Vienna': 'AT', 'Europe/Athens': 'GR', 'Europe/Helsinki': 'FI', 'Europe/Warsaw': 'PL',
  'Europe/Stockholm': 'SE', 'Europe/Oslo': 'NO', 'Europe/Copenhagen': 'DK', 'Europe/Zurich': 'CH',
  'Europe/Istanbul': 'TR',
  'Africa/Lagos': 'NG', 'Africa/Accra': 'GH', 'Africa/Johannesburg': 'ZA', 'Africa/Nairobi': 'KE',
  'Africa/Kampala': 'UG', 'Africa/Dar_es_Salaam': 'TZ', 'Africa/Cairo': 'EG', 'Africa/Casablanca': 'MA',
  'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA',
  'America/Halifax': 'CA', 'America/Montreal': 'CA',
  'America/Mexico_City': 'MX', 'America/Sao_Paulo': 'BR', 'America/Bogota': 'CO',
  'America/Argentina/Buenos_Aires': 'AR', 'America/Santiago': 'CL',
  'America/Jamaica': 'JM', 'America/Port_of_Spain': 'TT', 'America/Barbados': 'BB',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US',
  'America/Phoenix': 'US', 'America/Anchorage': 'US', 'Pacific/Honolulu': 'US',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK', 'Asia/Dhaka': 'BD',
  'Asia/Manila': 'PH', 'Asia/Singapore': 'SG', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Jakarta': 'ID',
  'Asia/Bangkok': 'TH', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR',
  'Asia/Shanghai': 'CN', 'Asia/Hong_Kong': 'HK', 'Asia/Dubai': 'AE', 'Asia/Riyadh': 'SA', 'Asia/Qatar': 'QA',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU', 'Australia/Adelaide': 'AU', 'Pacific/Auckland': 'NZ',
};

function resolveCurrencySymbol(locale: string, code: string): string {
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    const sym = parts.find((p) => p.type === 'currency')?.value;
    if (sym) return sym;
  } catch {}
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value || code;
  } catch {
    return code;
  }
}

export function buildCurrencyInfo(code: string, fallbackLocale?: string): CurrencyInfo {
  const normalized = code.toUpperCase();
  const preset = SUPPORTED_CURRENCIES.find((c) => c.code === normalized);
  const locale = fallbackLocale || preset?.locale || 'en-US';
  return {
    code: normalized,
    symbol: resolveCurrencySymbol(locale, normalized),
    locale,
    countryCode: preset?.countryCode || 'US',
    countryName: preset?.countryName || normalized,
  };
}

export function getSavedCurrencyOverride(): string | null {
  try {
    const raw = localStorage.getItem(CURRENCY_STORAGE_KEY);
    return raw && /^[A-Z]{3}$/.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveCurrencyOverride(code: string | null) {
  try {
    if (code) {
      localStorage.setItem(CURRENCY_STORAGE_KEY, code.toUpperCase());
    } else {
      localStorage.removeItem(CURRENCY_STORAGE_KEY);
    }
  } catch {}
}

export function detectUserCurrency(): CurrencyInfo {
  const saved = getSavedCurrencyOverride();
  if (saved) return buildCurrencyInfo(saved);

  // 1. Prefer timezone country first when available and non-US (prevents generic en-US browser default masking UK/NG/GH/CA/etc.)
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tzCountry = tz ? TIMEZONE_TO_COUNTRY[tz] : undefined;
    if (tzCountry && COUNTRY_TO_CURRENCY[tzCountry]) {
      const code = COUNTRY_TO_CURRENCY[tzCountry];
      return buildCurrencyInfo(code);
    }
  } catch {}

  // 2. Fall back to browser locale region tag (e.g. en-GB -> GB -> GBP)
  try {
    const langs =
      typeof navigator !== 'undefined'
        ? [...(navigator.languages || []), navigator.language].filter(Boolean)
        : [];
    for (const lang of langs) {
      const parts = String(lang).split(/[-_]/);
      const region = parts[1]?.toUpperCase();
      if (region && COUNTRY_TO_CURRENCY[region]) {
        return buildCurrencyInfo(COUNTRY_TO_CURRENCY[region], lang);
      }
    }
  } catch {}

  return buildCurrencyInfo('USD', 'en-US');
}

export function formatMoney(amount: number, currency: CurrencyInfo): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const zeroDecimal = ['JPY', 'KRW', 'VND', 'CLP', 'UGX'].includes(currency.code);
  const showDecimals = !zeroDecimal && safe % 1 !== 0;
  try {
    return new Intl.NumberFormat(currency.locale, {
      style: 'currency',
      currency: currency.code,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: zeroDecimal ? 0 : 2,
    }).format(safe);
  } catch {
    return `${currency.symbol}${safe.toLocaleString(undefined, {
      maximumFractionDigits: zeroDecimal ? 0 : 2,
    })}`;
  }
}

export function formatServiceRate(
  rateAmount: number,
  rateUnit: string,
  rateDisplay: string,
  currency: CurrencyInfo
): string {
  if (rateAmount > 0) {
    return `${formatMoney(rateAmount, currency)}${rateUnit || ''}`;
  }
  if (/^quote$/i.test((rateDisplay || '').trim()) || !rateDisplay) {
    return 'Quote';
  }
  return rateDisplay;
}
