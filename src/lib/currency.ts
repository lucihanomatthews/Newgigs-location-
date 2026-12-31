export interface CountryCurrencyInfo {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencyName: string;
  symbol: string;
  ratePerUsd: number;
  sampleGigPay: string;
  sampleHourlyRate: string;
  sampleSalary: string;
  sampleDailyRate: string;
}

interface CurrencySpec {
  currencyCode: string;
  currencyName: string;
  symbol: string;
  ratePerUsd: number;
}

const CURRENCY_SPECS: Record<string, CurrencySpec> = {
  ZAR: { currencyCode: 'ZAR', currencyName: 'South African Rand', symbol: 'R', ratePerUsd: 18.2 },
  USD: { currencyCode: 'USD', currencyName: 'US Dollar', symbol: '$', ratePerUsd: 1 },
  GBP: { currencyCode: 'GBP', currencyName: 'British Pound', symbol: '£', ratePerUsd: 0.79 },
  EUR: { currencyCode: 'EUR', currencyName: 'Euro', symbol: '€', ratePerUsd: 0.92 },
  CAD: { currencyCode: 'CAD', currencyName: 'Canadian Dollar', symbol: 'CA$', ratePerUsd: 1.38 },
  AUD: { currencyCode: 'AUD', currencyName: 'Australian Dollar', symbol: 'A$', ratePerUsd: 1.53 },
  NZD: { currencyCode: 'NZD', currencyName: 'New Zealand Dollar', symbol: 'NZ$', ratePerUsd: 1.67 },
  BWP: { currencyCode: 'BWP', currencyName: 'Botswana Pula', symbol: 'P', ratePerUsd: 13.6 },
  NAD: { currencyCode: 'NAD', currencyName: 'Namibian Dollar', symbol: 'N$', ratePerUsd: 18.2 },
  LSL: { currencyCode: 'LSL', currencyName: 'Lesotho Loti', symbol: 'L', ratePerUsd: 18.2 },
  SZL: { currencyCode: 'SZL', currencyName: 'Swazi Lilangeni', symbol: 'E', ratePerUsd: 18.2 },
  MZN: { currencyCode: 'MZN', currencyName: 'Mozambican Metical', symbol: 'MT', ratePerUsd: 63.9 },
  ZMW: { currencyCode: 'ZMW', currencyName: 'Zambian Kwacha', symbol: 'ZK', ratePerUsd: 26.5 },
  KES: { currencyCode: 'KES', currencyName: 'Kenyan Shilling', symbol: 'KSh', ratePerUsd: 129 },
  NGN: { currencyCode: 'NGN', currencyName: 'Nigerian Naira', symbol: '₦', ratePerUsd: 1580 },
  GHS: { currencyCode: 'GHS', currencyName: 'Ghanaian Cedi', symbol: 'GH₵', ratePerUsd: 15.6 },
  TZS: { currencyCode: 'TZS', currencyName: 'Tanzanian Shilling', symbol: 'TSh', ratePerUsd: 2680 },
  UGX: { currencyCode: 'UGX', currencyName: 'Ugandan Shilling', symbol: 'USh', ratePerUsd: 3700 },
  EGP: { currencyCode: 'EGP', currencyName: 'Egyptian Pound', symbol: 'E£', ratePerUsd: 49 },
  MAD: { currencyCode: 'MAD', currencyName: 'Moroccan Dirham', symbol: 'MAD', ratePerUsd: 9.85 },
  INR: { currencyCode: 'INR', currencyName: 'Indian Rupee', symbol: '₹', ratePerUsd: 84 },
  AED: { currencyCode: 'AED', currencyName: 'UAE Dirham', symbol: 'AED', ratePerUsd: 3.67 },
  SAR: { currencyCode: 'SAR', currencyName: 'Saudi Riyal', symbol: 'SAR', ratePerUsd: 3.75 },
  SGD: { currencyCode: 'SGD', currencyName: 'Singapore Dollar', symbol: 'S$', ratePerUsd: 1.33 },
  HKD: { currencyCode: 'HKD', currencyName: 'Hong Kong Dollar', symbol: 'HK$', ratePerUsd: 7.78 },
  JPY: { currencyCode: 'JPY', currencyName: 'Japanese Yen', symbol: '¥', ratePerUsd: 152 },
  CNY: { currencyCode: 'CNY', currencyName: 'Chinese Yuan', symbol: '¥', ratePerUsd: 7.18 },
  BRL: { currencyCode: 'BRL', currencyName: 'Brazilian Real', symbol: 'R$', ratePerUsd: 5.7 },
  MXN: { currencyCode: 'MXN', currencyName: 'Mexican Peso', symbol: 'MX$', ratePerUsd: 19.8 },
  CHF: { currencyCode: 'CHF', currencyName: 'Swiss Franc', symbol: 'CHF', ratePerUsd: 0.88 },
  SEK: { currencyCode: 'SEK', currencyName: 'Swedish Krona', symbol: 'kr', ratePerUsd: 10.6 },
  NOK: { currencyCode: 'NOK', currencyName: 'Norwegian Krone', symbol: 'kr', ratePerUsd: 10.9 },
  DKK: { currencyCode: 'DKK', currencyName: 'Danish Krone', symbol: 'kr', ratePerUsd: 6.88 },
  PLN: { currencyCode: 'PLN', currencyName: 'Polish Zloty', symbol: 'zł', ratePerUsd: 4.02 },
  TRY: { currencyCode: 'TRY', currencyName: 'Turkish Lira', symbol: '₺', ratePerUsd: 34.4 },
  PKR: { currencyCode: 'PKR', currencyName: 'Pakistani Rupee', symbol: 'Rs', ratePerUsd: 278 },
  PHP: { currencyCode: 'PHP', currencyName: 'Philippine Peso', symbol: '₱', ratePerUsd: 58 },
  MYR: { currencyCode: 'MYR', currencyName: 'Malaysian Ringgit', symbol: 'RM', ratePerUsd: 4.38 },
  THB: { currencyCode: 'THB', currencyName: 'Thai Baht', symbol: '฿', ratePerUsd: 34 },
  IDR: { currencyCode: 'IDR', currencyName: 'Indonesian Rupiah', symbol: 'Rp', ratePerUsd: 15700 },
  KRW: { currencyCode: 'KRW', currencyName: 'South Korean Won', symbol: '₩', ratePerUsd: 1380 },
  MUR: { currencyCode: 'MUR', currencyName: 'Mauritian Rupee', symbol: 'Rs', ratePerUsd: 46 },
  RWF: { currencyCode: 'RWF', currencyName: 'Rwandan Franc', symbol: 'FRw', ratePerUsd: 1360 },
  ETB: { currencyCode: 'ETB', currencyName: 'Ethiopian Birr', symbol: 'Br', ratePerUsd: 122 },
  AOA: { currencyCode: 'AOA', currencyName: 'Angolan Kwanza', symbol: 'Kz', ratePerUsd: 912 },
};

const COUNTRY_TO_CURRENCY: Record<string, { name: string; currency: string }> = {
  ZA: { name: 'South Africa', currency: 'ZAR' },
  BW: { name: 'Botswana', currency: 'BWP' },
  NA: { name: 'Namibia', currency: 'NAD' },
  ZW: { name: 'Zimbabwe', currency: 'USD' },
  LS: { name: 'Lesotho', currency: 'LSL' },
  SZ: { name: 'Eswatini', currency: 'SZL' },
  MZ: { name: 'Mozambique', currency: 'MZN' },
  ZM: { name: 'Zambia', currency: 'ZMW' },
  KE: { name: 'Kenya', currency: 'KES' },
  NG: { name: 'Nigeria', currency: 'NGN' },
  GH: { name: 'Ghana', currency: 'GHS' },
  TZ: { name: 'Tanzania', currency: 'TZS' },
  UG: { name: 'Uganda', currency: 'UGX' },
  EG: { name: 'Egypt', currency: 'EGP' },
  MA: { name: 'Morocco', currency: 'MAD' },
  MU: { name: 'Mauritius', currency: 'MUR' },
  RW: { name: 'Rwanda', currency: 'RWF' },
  ET: { name: 'Ethiopia', currency: 'ETB' },
  AO: { name: 'Angola', currency: 'AOA' },
  GB: { name: 'United Kingdom', currency: 'GBP' },
  UK: { name: 'United Kingdom', currency: 'GBP' },
  US: { name: 'United States', currency: 'USD' },
  CA: { name: 'Canada', currency: 'CAD' },
  AU: { name: 'Australia', currency: 'AUD' },
  NZ: { name: 'New Zealand', currency: 'NZD' },
  IE: { name: 'Ireland', currency: 'EUR' },
  DE: { name: 'Germany', currency: 'EUR' },
  FR: { name: 'France', currency: 'EUR' },
  ES: { name: 'Spain', currency: 'EUR' },
  IT: { name: 'Italy', currency: 'EUR' },
  PT: { name: 'Portugal', currency: 'EUR' },
  NL: { name: 'Netherlands', currency: 'EUR' },
  BE: { name: 'Belgium', currency: 'EUR' },
  AT: { name: 'Austria', currency: 'EUR' },
  FI: { name: 'Finland', currency: 'EUR' },
  GR: { name: 'Greece', currency: 'EUR' },
  LU: { name: 'Luxembourg', currency: 'EUR' },
  SK: { name: 'Slovakia', currency: 'EUR' },
  SI: { name: 'Slovenia', currency: 'EUR' },
  EE: { name: 'Estonia', currency: 'EUR' },
  LV: { name: 'Latvia', currency: 'EUR' },
  LT: { name: 'Lithuania', currency: 'EUR' },
  MT: { name: 'Malta', currency: 'EUR' },
  CY: { name: 'Cyprus', currency: 'EUR' },
  HR: { name: 'Croatia', currency: 'EUR' },
  CH: { name: 'Switzerland', currency: 'CHF' },
  SE: { name: 'Sweden', currency: 'SEK' },
  NO: { name: 'Norway', currency: 'NOK' },
  DK: { name: 'Denmark', currency: 'DKK' },
  PL: { name: 'Poland', currency: 'PLN' },
  TR: { name: 'Turkey', currency: 'TRY' },
  IN: { name: 'India', currency: 'INR' },
  AE: { name: 'United Arab Emirates', currency: 'AED' },
  SA: { name: 'Saudi Arabia', currency: 'SAR' },
  SG: { name: 'Singapore', currency: 'SGD' },
  HK: { name: 'Hong Kong', currency: 'HKD' },
  JP: { name: 'Japan', currency: 'JPY' },
  CN: { name: 'China', currency: 'CNY' },
  BR: { name: 'Brazil', currency: 'BRL' },
  MX: { name: 'Mexico', currency: 'MXN' },
  PK: { name: 'Pakistan', currency: 'PKR' },
  PH: { name: 'Philippines', currency: 'PHP' },
  MY: { name: 'Malaysia', currency: 'MYR' },
  TH: { name: 'Thailand', currency: 'THB' },
  ID: { name: 'Indonesia', currency: 'IDR' },
  KR: { name: 'South Korea', currency: 'KRW' },
};

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Africa/Johannesburg': 'ZA',
  'Africa/Gaborone': 'BW',
  'Africa/Windhoek': 'NA',
  'Africa/Harare': 'ZW',
  'Africa/Maseru': 'LS',
  'Africa/Mbabane': 'SZ',
  'Africa/Maputo': 'MZ',
  'Africa/Lusaka': 'ZM',
  'Africa/Nairobi': 'KE',
  'Africa/Lagos': 'NG',
  'Africa/Accra': 'GH',
  'Africa/Dar_es_Salaam': 'TZ',
  'Africa/Kampala': 'UG',
  'Africa/Cairo': 'EG',
  'Africa/Casablanca': 'MA',
  'Indian/Mauritius': 'MU',
  'Africa/Kigali': 'RW',
  'Africa/Addis_Ababa': 'ET',
  'Africa/Luanda': 'AO',
  'Europe/London': 'GB',
  'Europe/Belfast': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Lisbon': 'PT',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Vienna': 'AT',
  'Europe/Helsinki': 'FI',
  'Europe/Athens': 'GR',
  'Europe/Zurich': 'CH',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Warsaw': 'PL',
  'Europe/Istanbul': 'TR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'America/Detroit': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Australia/Adelaide': 'AU',
  'Pacific/Auckland': 'NZ',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Singapore': 'SG',
  'Asia/Hong_Kong': 'HK',
  'Asia/Tokyo': 'JP',
  'Asia/Shanghai': 'CN',
  'Asia/Karachi': 'PK',
  'Asia/Manila': 'PH',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Bangkok': 'TH',
  'Asia/Jakarta': 'ID',
  'Asia/Seoul': 'KR',
};

function formatAmountNumber(amount: number, ratePerUsd: number): string {
  if (!Number.isFinite(amount)) return '0';
  if (ratePerUsd >= 50) {
    const rounded = amount >= 1000 ? Math.round(amount / 10) * 10 : Math.round(amount);
    return rounded.toLocaleString('en-US');
  }
  if (amount >= 10) {
    return Math.round(amount).toLocaleString('en-US');
  }
  const roundedTwo = Math.round(amount * 100) / 100;
  return Number.isInteger(roundedTwo)
    ? roundedTwo.toLocaleString('en-US')
    : roundedTwo.toFixed(2);
}

export function attachSymbol(symbol: string, formattedAmount: string): string {
  const needsSpace =
    symbol.length > 2 ||
    /^[A-Za-z]+$/.test(symbol) && symbol !== 'R' && symbol !== 'P' && symbol !== 'L' && symbol !== 'E';
  return needsSpace ? `${symbol} ${formattedAmount}` : `${symbol}${formattedAmount}`;
}

export function getCurrencyForCountryCode(rawCountryCode?: string | null): CountryCurrencyInfo {
  const code = (rawCountryCode || '').trim().toUpperCase();
  const mapped = COUNTRY_TO_CURRENCY[code];
  const spec =
    (mapped && CURRENCY_SPECS[mapped.currency]) || CURRENCY_SPECS.USD;
  const countryName =
    mapped?.name ||
    (code && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
      ? (() => {
          try {
            return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code;
          } catch {
            return code;
          }
        })()
      : 'United States');

  const gigAmt = formatAmountNumber(33 * spec.ratePerUsd, spec.ratePerUsd);
  const hourlyAmt = formatAmountNumber(19 * spec.ratePerUsd, spec.ratePerUsd);
  const salaryAmt = formatAmountNumber(990 * spec.ratePerUsd, spec.ratePerUsd);

  return {
    countryCode: code || 'US',
    countryName,
    currencyCode: spec.currencyCode,
    currencyName: spec.currencyName,
    symbol: spec.symbol,
    ratePerUsd: spec.ratePerUsd,
    sampleGigPay: `${attachSymbol(spec.symbol, gigAmt)} / day`,
    sampleHourlyRate: `${attachSymbol(spec.symbol, hourlyAmt)} / hr`,
    sampleSalary: `${attachSymbol(spec.symbol, salaryAmt)} / month`,
    sampleDailyRate: `${attachSymbol(spec.symbol, hourlyAmt)} / day or Negotiable`,
  };
}

export function detectBrowserCountryCode(): string {
  if (typeof window === 'undefined') return 'US';

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_TO_COUNTRY[tz]) {
      return TIMEZONE_TO_COUNTRY[tz];
    }
  } catch {
    // Ignore Intl errors
  }

  try {
    const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
    for (const lang of langs) {
      if (typeof lang !== 'string') continue;
      const parts = lang.split(/[-_]/);
      if (parts.length >= 2) {
        const region = parts[parts.length - 1].toUpperCase();
        if (/^[A-Z]{2}$/.test(region) && COUNTRY_TO_CURRENCY[region]) {
          return region;
        }
      }
    }
  } catch {
    // Ignore navigator errors
  }

  return 'US';
}

const MULTI_PREFIX_ALT =
  'US\\$|CA\\$|AU\\$|A\\$|NZ\\$|HK\\$|S\\$|N\\$|R\\$|MX\\$|GH₵|KSh|ksh|TSh|tsh|USh|ush|E£|FRw|ZAR|zar|USD|usd|GBP|gbp|EUR|eur|CAD|cad|AUD|NZD|BWP|NAD|NGN|KES|GHS|AED|SAR|INR|JPY|CNY|CHF|PLN|RM|Rp|Rs|MT|ZK|Kz|Br|kr|zł';
const SYMBOL_CHAR_ALT = '[$£€₦₹¥₱฿₩₺₵]|\\b[RPLE](?=\\s*\\d)';

const EXPLICIT_CURRENCY_REGEX = new RegExp(
  `(?:(?:\\b(?:${MULTI_PREFIX_ALT}))|(?:${SYMBOL_CHAR_ALT}))\\s*\\d`
);

const MONEY_TOKEN_REGEX = new RegExp(
  `(?:(\\b(?:${MULTI_PREFIX_ALT})|(?:[$£€₦₹¥₱฿₩₺₵])|(?:\\b[RPLE]))\\s*)?(\\d{1,3}(?:[ ,]\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)`,
  'g'
);

function prefixToCurrencyCode(prefix: string, fallbackCode?: string): string | null {
  const clean = prefix.trim();
  if (!clean) return null;
  const upper = clean.toUpperCase();

  if (upper === 'US$' || upper === 'USD') return 'USD';
  if (upper === 'CA$' || upper === 'CAD') return 'CAD';
  if (upper === 'AU$' || upper === 'A$' || upper === 'AUD') return 'AUD';
  if (upper === 'NZ$' || upper === 'NZD') return 'NZD';
  if (upper === 'HK$' || upper === 'HKD') return 'HKD';
  if (upper === 'S$' || upper === 'SGD') return 'SGD';
  if (upper === 'N$' || upper === 'NAD') return 'NAD';
  if (upper === 'R$' || upper === 'BRL') return 'BRL';
  if (upper === 'MX$' || upper === 'MXN') return 'MXN';
  if (upper === 'GH₵' || upper === '₵' || upper === 'GHS') return 'GHS';
  if (upper === 'KSH' || upper === 'KES') return 'KES';
  if (upper === 'TSH' || upper === 'TZS') return 'TZS';
  if (upper === 'USH' || upper === 'UGX') return 'UGX';
  if (upper === 'E£' || upper === 'EGP') return 'EGP';
  if (upper === 'FRW' || upper === 'RWF') return 'RWF';
  if (upper === 'MT' || upper === 'MZN') return 'MZN';
  if (upper === 'ZK' || upper === 'ZMW') return 'ZMW';
  if (upper === 'ZAR' || upper === 'R') return 'ZAR';
  if (upper === 'P' || upper === 'BWP') return 'BWP';
  if (upper === 'L') return 'LSL';
  if (upper === 'E') return 'SZL';
  if (upper === '£' || upper === 'GBP') return 'GBP';
  if (upper === '€' || upper === 'EUR') return 'EUR';
  if (upper === '₦' || upper === 'NGN') return 'NGN';
  if (upper === '₹' || upper === 'INR') return 'INR';
  if (upper === '¥') return fallbackCode === 'CNY' ? 'CNY' : 'JPY';
  if (upper === 'AED') return 'AED';
  if (upper === 'SAR') return 'SAR';
  if (upper === 'CHF') return 'CHF';
  if (upper === 'PLN' || upper === 'ZŁ') return 'PLN';
  if (upper === '₱') return 'PHP';
  if (upper === 'RM') return 'MYR';
  if (upper === '฿') return 'THB';
  if (upper === 'RP') return 'IDR';
  if (upper === '₩') return 'KRW';
  if (upper === '₺') return 'TRY';
  if (upper === 'RS') return fallbackCode === 'PKR' ? 'PKR' : 'INR';
  if (upper === 'KZ') return 'AOA';
  if (upper === 'BR') return 'ETB';
  if (upper === 'KR') {
    return fallbackCode === 'NOK' || fallbackCode === 'DKK' ? fallbackCode : 'SEK';
  }
  if (upper === '$') {
    if (
      fallbackCode &&
      ['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'NAD', 'MXN'].includes(fallbackCode)
    ) {
      return fallbackCode;
    }
    return 'USD';
  }
  return null;
}

function parseFormattedNumber(rawNum: string): number {
  const normalized = rawNum.replace(/[\s,]/g, '');
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

export function detectSourceCurrencyCode(
  rawText: string,
  fallbackCode?: string
): string | null {
  if (!rawText) return fallbackCode || null;
  MONEY_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MONEY_TOKEN_REGEX.exec(rawText)) !== null) {
    const prefix = match[1];
    if (prefix) {
      const code = prefixToCurrencyCode(prefix, fallbackCode);
      if (code) return code;
    }
  }
  return fallbackCode || null;
}

export function toNormalizedUsdValue(
  rawText: string,
  fallbackCurrencyCode?: string
): number {
  if (!rawText) return 0;
  const sourceCode = detectSourceCurrencyCode(rawText, fallbackCurrencyCode) || 'USD';
  const sourceRate = CURRENCY_SPECS[sourceCode]?.ratePerUsd || 1;
  MONEY_TOKEN_REGEX.lastIndex = 0;
  let maxVal = 0;
  let match: RegExpExecArray | null;
  while ((match = MONEY_TOKEN_REGEX.exec(rawText)) !== null) {
    const amt = parseFormattedNumber(match[2]);
    if (amt > maxVal) maxVal = amt;
  }
  return maxVal > 0 ? maxVal / sourceRate : 0;
}

export function formatCurrencyText(
  rawText: string | undefined,
  targetCurrency: CountryCurrencyInfo,
  sourceCurrencyCode?: string
): string {
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  if (!trimmed) return '';

  const detectedSourceCode = detectSourceCurrencyCode(trimmed, sourceCurrencyCode);
  const sourceSpec = detectedSourceCode ? CURRENCY_SPECS[detectedSourceCode] : null;
  const hasAnyExplicitSymbol = EXPLICIT_CURRENCY_REGEX.test(trimmed);

  // If no numeric value exists at all (e.g. "Free quote", "Negotiable"), leave unchanged
  if (!/\d/.test(trimmed)) {
    return trimmed;
  }

  let matchIndex = 0;
  return trimmed.replace(
    MONEY_TOKEN_REGEX,
    (fullMatch, rawPrefix: string | undefined, rawAmount: string) => {
      const numeric = parseFormattedNumber(rawAmount);
      if (numeric <= 0) return fullMatch;

      const idx = matchIndex++;
      const shouldAttachSymbol =
        Boolean(rawPrefix) ||
        (idx === 0 && !hasAnyExplicitSymbol);

      if (!shouldAttachSymbol) {
        return fullMatch;
      }

      const tokenSourceCode = rawPrefix
        ? prefixToCurrencyCode(rawPrefix, sourceCurrencyCode)
        : detectedSourceCode;
      const tokenSourceSpec = tokenSourceCode ? CURRENCY_SPECS[tokenSourceCode] : sourceSpec;

      if (!tokenSourceSpec || tokenSourceSpec.currencyCode === targetCurrency.currencyCode) {
        return attachSymbol(targetCurrency.symbol, rawAmount.trim());
      }

      const converted = (numeric / tokenSourceSpec.ratePerUsd) * targetCurrency.ratePerUsd;
      const formatted = formatAmountNumber(converted, targetCurrency.ratePerUsd);
      return attachSymbol(targetCurrency.symbol, formatted);
    }
  );
}

export function formatUserInputWithCurrency(
  rawInput: string,
  userCurrency: CountryCurrencyInfo
): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (/^\d/.test(trimmed)) {
    return attachSymbol(userCurrency.symbol, trimmed);
  }
  return trimmed;
}
