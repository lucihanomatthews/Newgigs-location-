export interface UserCurrencyInfo {
  countryCode: string;
  code: string;
  symbol: string;
}

const STORAGE_KEY = 'newgigs_detected_country';

const COUNTRY_TO_CURRENCY: Record<string, string> = {
  ZA: 'ZAR',
  NA: 'NAD',
  BW: 'BWP',
  LS: 'LSL',
  SZ: 'SZL',
  NG: 'NGN',
  KE: 'KES',
  GH: 'GHS',
  TZ: 'TZS',
  UG: 'UGX',
  ZM: 'ZMW',
  MW: 'MWK',
  MZ: 'MZN',
  RW: 'RWF',
  ET: 'ETB',
  EG: 'EGP',
  MA: 'MAD',
  TN: 'TND',
  DZ: 'DZD',
  AO: 'AOA',
  ZW: 'USD',
  US: 'USD',
  PR: 'USD',
  GB: 'GBP',
  IE: 'EUR',
  DE: 'EUR',
  FR: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  PT: 'EUR',
  AT: 'EUR',
  FI: 'EUR',
  GR: 'EUR',
  LU: 'EUR',
  SK: 'EUR',
  SI: 'EUR',
  EE: 'EUR',
  LV: 'EUR',
  LT: 'EUR',
  CY: 'EUR',
  MT: 'EUR',
  HR: 'EUR',
  CH: 'CHF',
  SE: 'SEK',
  NO: 'NOK',
  DK: 'DKK',
  PL: 'PLN',
  CZ: 'CZK',
  HU: 'HUF',
  RO: 'RON',
  BG: 'BGN',
  TR: 'TRY',
  UA: 'UAH',
  RU: 'RUB',
  CA: 'CAD',
  MX: 'MXN',
  BR: 'BRL',
  AR: 'ARS',
  CO: 'COP',
  CL: 'CLP',
  PE: 'PEN',
  AU: 'AUD',
  NZ: 'NZD',
  IN: 'INR',
  PK: 'PKR',
  BD: 'BDT',
  LK: 'LKR',
  PH: 'PHP',
  SG: 'SGD',
  MY: 'MYR',
  ID: 'IDR',
  TH: 'THB',
  VN: 'VND',
  JP: 'JPY',
  KR: 'KRW',
  CN: 'CNY',
  HK: 'HKD',
  TW: 'TWD',
  AE: 'AED',
  SA: 'SAR',
  QA: 'QAR',
  KW: 'KWD',
  IL: 'ILS',
};

const CLEAN_SYMBOLS: Record<string, string> = {
  ZAR: 'R',
  USD: '$',
  GBP: '£',
  EUR: '€',
  NGN: '₦',
  KES: 'KSh',
  GHS: '₵',
  BWP: 'P',
  NAD: 'N$',
  LSL: 'L',
  SZL: 'E',
  ZMW: 'ZK',
  TZS: 'TSh',
  UGX: 'USh',
  EGP: 'E£',
  INR: '₹',
  PKR: 'Rs',
  CAD: 'CA$',
  AUD: 'A$',
  NZD: 'NZ$',
  BRL: 'R$',
  MXN: 'MX$',
  JPY: '¥',
  CNY: '¥',
  KRW: '₩',
  CHF: 'CHF ',
  SEK: 'kr ',
  NOK: 'kr ',
  DKK: 'kr ',
  PLN: 'zł',
  TRY: '₺',
  SGD: 'S$',
  HKD: 'HK$',
  MYR: 'RM',
  PHP: '₱',
  THB: '฿',
  VND: '₫',
  IDR: 'Rp',
  AED: 'AED ',
  SAR: 'SAR ',
  ILS: '₪',
  RUB: '₽',
  UAH: '₴',
};

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Africa/Johannesburg': 'ZA',
  'Africa/Windhoek': 'NA',
  'Africa/Gaborone': 'BW',
  'Africa/Maseru': 'LS',
  'Africa/Mbabane': 'SZ',
  'Africa/Lagos': 'NG',
  'Africa/Nairobi': 'KE',
  'Africa/Accra': 'GH',
  'Africa/Dar_es_Salaam': 'TZ',
  'Africa/Kampala': 'UG',
  'Africa/Lusaka': 'ZM',
  'Africa/Blantyre': 'MW',
  'Africa/Maputo': 'MZ',
  'Africa/Kigali': 'RW',
  'Africa/Addis_Ababa': 'ET',
  'Africa/Cairo': 'EG',
  'Africa/Casablanca': 'MA',
  'Africa/Tunis': 'TN',
  'Africa/Algiers': 'DZ',
  'Africa/Luanda': 'AO',
  'Africa/Harare': 'ZW',
  'Europe/London': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Lisbon': 'PT',
  'Europe/Vienna': 'AT',
  'Europe/Zurich': 'CH',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ',
  'Europe/Budapest': 'HU',
  'Europe/Bucharest': 'RO',
  'Europe/Athens': 'GR',
  'Europe/Istanbul': 'TR',
  'Europe/Kyiv': 'UA',
  'Europe/Moscow': 'RU',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'America/Mexico_City': 'MX',
  'America/Sao_Paulo': 'BR',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Bogota': 'CO',
  'America/Santiago': 'CL',
  'America/Lima': 'PE',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Australia/Adelaide': 'AU',
  'Pacific/Auckland': 'NZ',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Karachi': 'PK',
  'Asia/Dhaka': 'BD',
  'Asia/Colombo': 'LK',
  'Asia/Manila': 'PH',
  'Asia/Singapore': 'SG',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Jakarta': 'ID',
  'Asia/Bangkok': 'TH',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR',
  'Asia/Shanghai': 'CN',
  'Asia/Hong_Kong': 'HK',
  'Asia/Taipei': 'TW',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',
  'Asia/Jerusalem': 'IL',
};

function resolveSymbol(code: string): string {
  if (CLEAN_SYMBOLS[code]) return CLEAN_SYMBOLS[code];
  try {
    const parts = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    const sym = parts.find((p) => p.type === 'currency')?.value;
    if (sym) return sym;
  } catch {}
  return `${code} `;
}

export function currencyFromCountryCode(rawCountryCode?: string, persist = false): UserCurrencyInfo {
  const cc = (rawCountryCode || 'US').trim().toUpperCase();
  const code = COUNTRY_TO_CURRENCY[cc] || 'USD';
  const symbol = resolveSymbol(code);
  if (persist && COUNTRY_TO_CURRENCY[cc]) {
    try {
      localStorage.setItem(STORAGE_KEY, cc);
    } catch {}
  }
  return { countryCode: cc, code, symbol };
}

function getCountryFromLocale(): string | null {
  try {
    const langs =
      typeof navigator !== 'undefined'
        ? [...(navigator.languages || []), navigator.language].filter(Boolean)
        : [];
    for (const lang of langs) {
      const match = String(lang).match(/[-_]([A-Za-z]{2})\b/);
      if (match) {
        const region = match[1].toUpperCase();
        if (COUNTRY_TO_CURRENCY[region]) return region;
      }
    }
  } catch {}
  return null;
}

function getCountryFromTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_TO_COUNTRY[tz]) {
      return TIMEZONE_TO_COUNTRY[tz];
    }
    if (tz && tz.startsWith('America/')) {
      return 'US';
    }
  } catch {}
  return null;
}

export function detectUserCurrency(): UserCurrencyInfo {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && COUNTRY_TO_CURRENCY[stored.toUpperCase()]) {
      return currencyFromCountryCode(stored, false);
    }
  } catch {}

  const tzCountry = getCountryFromTimezone();
  if (tzCountry) {
    return currencyFromCountryCode(tzCountry, false);
  }

  const localeCountry = getCountryFromLocale();
  if (localeCountry) {
    return currencyFromCountryCode(localeCountry, false);
  }

  return currencyFromCountryCode('US', false);
}

export function formatGigPrice(raw: unknown, currency: UserCurrencyInfo): string {
  if (raw === undefined || raw === null) return '';
  const str = String(raw).trim();
  if (!str) return '';

  // Keep suffix such as "/hr", "/day", "per hour"
  const suffixMatch = str.match(/(\s*(?:\/|per\s+)(?:hr|hour|day|week|month|job|visit)\b.*)/i);
  const suffix = suffixMatch ? suffixMatch[1] : '';
  const head = suffix ? str.slice(0, str.length - suffix.length).trim() : str;

  // Strip any existing currency code or symbol so everything renders in the user's local currency
  const cleaned = head
    .replace(/^(?:USD|ZAR|GBP|EUR|NGN|KES|GHS|BWP|NAD|CAD|AUD|NZD|INR|PKR|BRL|MXN|AED|SAR|CHF|JPY|CNY|SGD|PHP|MYR|IDR|THB|VND|KSh|TSh|USh|CA\$|A\$|NZ\$|R\$|MX\$|N\$|E£|HK\$|S\$|RM|ZK|Rs|kr|zł|CHF|R|\$|£|€|₦|₹|₵|¥|₩|₱|฿|₫|₺|₪|₽|₴)\s*/i, '')
    .trim();

  if (!cleaned) return '';
  const hasDigit = /\d/.test(cleaned);
  if (!hasDigit) return str;

  return `${currency.symbol}${cleaned}${suffix}`;
}
