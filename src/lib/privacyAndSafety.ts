import {
  addDoc,
  collection,
  db,
} from './supabaseData';

export type SafetyCategory = 'explicit' | 'scam' | 'privacy';

export interface ContentSafetyResult {
  safe: boolean;
  category: SafetyCategory | null;
  reason: string | null;
}

const EXPLICIT_CONTENT_PATTERNS: RegExp[] = [
  /\b(porn|porno|pornography|xxx|nsfw|nude|nudes|nudity|erotic|erotica|fetish|bdsm|bondage|hentai)\b/i,
  /\b(escort|escorts|prostitute|prostitution|brothel|stripper|stripping|camgirl|camboy|onlyfans|fansly|chaturbate|sexting|cybersex|hooker)\b/i,
  /\b(fuck|fucking|fucker|bitch|whore|slut|cunt|cock|pussy|dickpic|dick\s+pic|blowjob|handjob|cumshot|orgasm|masturbat\w*|dildo|vibrator)\b/i,
  /\b(sexual\s+(?:favor|favors|service|services|massage)|happy\s+ending\s+massage|adult\s+(?:entertainment|film|video|videos|service|services)|explicit\s+content)\b/i,
  /\b(cocaine|heroin|methamphetamine|crystal\s+meth|fentanyl|ecstasy|mdma|crack\s+cocaine|illegal\s+drugs|sell\s+weed|buy\s+weed)\b/i,
  /\b(hitman|hire\s+a\s+killer|child\s+porn|cp\s+links|underage\s+(?:sex|nudes)|revenge\s+porn|rape|molest\w*)\b/i,
  /\b(buy\s+(?:illegal\s+)?(?:guns|firearms|explosives)|silencer\s+for\s+sale)\b/i,
];

const SCAM_PATTERNS: RegExp[] = [
  /\b(registration\s+fee|application\s+fee|upfront\s+fee|upfront\s+deposit|processing\s+fee|activation\s+fee|clearance\s+fee|uniform\s+fee|training\s+fee|starter\s+kit\s+fee|admin\s+fee\s+required)\b/i,
  /\b(pay\s+(?:first|before\s+(?:starting|work|interview|applying))|send\s+(?:money|cash|fee|deposit)\s+first|pay\s+to\s+(?:apply|start|unlock|activate|verify))\b/i,
  /\b(double\s+your\s+money|money\s+flip|cashapp\s+flip|venmo\s+flip|zelle\s+flip|paypal\s+flip|guaranteed\s+(?:profit|returns|income)|get\s+rich\s+quick|easy\s+money\s+no\s+work)\b/i,
  /\b(ponzi|pyramid\s+scheme|crypto\s+(?:doubl\w*|signal|signals|airdrop\s+claim)|binary\s+options|guaranteed\s+forex|forex\s+investment\s+profit)\b/i,
  /\b(western\s+union|moneygram|itunes\s+card|steam\s+card|gift\s+card\s+payment|pay\s+with\s+gift\s*card|crypto\s+wallet\s+deposit)\b/i,
  /\b(sugar\s+(?:daddy|mommy|mummy|baby)|allowance\s+for\s+companionship)\b/i,
  /\b(send\s+(?:your\s+)?(?:otp|one[\s-]?time\s+pin|verification\s+code|bank\s+login|banking\s+pin|atm\s+pin|cvv|card\s+details|mother'?s\s+maiden\s+name))\b/i,
  /\b(whatsapp\s+only\s+to\s+pay|click\s+(?:this\s+)?link\s+to\s+claim\s+prize|claim\s+your\s+lottery|inheritance\s+funds|nigerian\s+prince)\b/i,
  /\b(fake\s+(?:id|passport|bank\s+note|notes|currency|transcript|degree)|buy\s+stolen\s+(?:cards|accounts)|carding|fullz|cvv\s+shop)\b/i,
];

const PRIVATE_CREDENTIAL_PATTERNS: RegExp[] = [
  /\b(?:id\s*(?:number|no|#)|national\s+id|ssn|social\s+security|passport\s*(?:number|no|#)|bank\s*account\s*(?:number|no|#)|routing\s*(?:number|no|#)|pin\s*code|cvv|cvc|password)\s*[:=#-]\s*[a-z0-9-]{3,}/i,
  /\b(?:\d[ -]?){13,19}\b/,
];

const SUSPICIOUS_SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'is.gd',
  'rb.gy',
  'shorturl.at',
  'tiny.cc',
  'ow.ly',
  't.me',
]);

const REPORTED_IDS_KEY_PREFIX = 'casually_reported_safety_ids_';

export function checkWebsiteSafety(rawUrl: string | undefined | null): ContentSafetyResult {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) return { safe: true, category: null, reason: null };

  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return {
      safe: false,
      category: 'scam',
      reason: 'Unsafe website links are not allowed on Casually.',
    };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        safe: false,
        category: 'scam',
        reason: 'Only standard website links (http/https) are allowed.',
      };
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host === 'localhost') {
      return {
        safe: false,
        category: 'scam',
        reason: 'Direct IP or local links are blocked for user safety.',
      };
    }
    if (SUSPICIOUS_SHORTENER_HOSTS.has(host)) {
      return {
        safe: false,
        category: 'scam',
        reason: 'Shortened or unverified redirect links are blocked to prevent scams. Please enter your direct website domain.',
      };
    }
  } catch {
    // Non-URL text like "none" handled cleanly elsewhere
  }

  return { safe: true, category: null, reason: null };
}

export function normalizeSafeWebsiteHref(raw: string | undefined | null): string | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return null;
  if (!checkWebsiteSafety(trimmed).safe) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function checkContentSafety(
  ...fields: Array<string | undefined | null>
): ContentSafetyResult {
  const joined = fields
    .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    .join(' \n ');

  if (!joined) {
    return { safe: true, category: null, reason: null };
  }

  for (const pattern of EXPLICIT_CONTENT_PATTERNS) {
    if (pattern.test(joined)) {
      return {
        safe: false,
        category: 'explicit',
        reason:
          'Explicit, adult, violent, or harmful content is not allowed on Casually.',
      };
    }
  }

  for (const pattern of SCAM_PATTERNS) {
    if (pattern.test(joined)) {
      return {
        safe: false,
        category: 'scam',
        reason:
          'Potential scam or upfront payment demand detected. Upfront job fees, gift cards, and phishing requests are prohibited.',
      };
    }
  }

  // Flag inline shortener URLs inside descriptions or messages
  const urlMatches = joined.match(/https?:\/\/[^\s]+/gi) || [];
  for (const urlStr of urlMatches) {
    const res = checkWebsiteSafety(urlStr);
    if (!res.safe) return res;
  }

  for (const pattern of PRIVATE_CREDENTIAL_PATTERNS) {
    if (pattern.test(joined)) {
      return {
        safe: false,
        category: 'privacy',
        reason:
          'Please do not include private ID numbers, banking credentials, card numbers, PINs, or passwords in public listings or messages.',
      };
    }
  }

  return { safe: true, category: null, reason: null };
}

export function maskSensitivePrivateText(text: string | undefined | null): string {
  if (typeof text !== 'string' || !text) return '';
  let masked = text;
  masked = masked.replace(
    /\b((?:id\s*(?:number|no|#)|national\s+id|ssn|social\s+security|passport\s*(?:number|no|#)|bank\s*account\s*(?:number|no|#)|routing\s*(?:number|no|#)|pin\s*code|cvv|cvc|password)\s*[:=#-]\s*)([^\s,;]+)/gi,
    '$1[private]'
  );
  masked = masked.replace(/\b(?:\d[ -]?){13,19}\b/g, '[redacted]');
  return masked;
}

export function isRecordSafe(raw: Record<string, any> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return false;
  if (raw.safetyHidden === true || raw.explicitRemoved === true || raw.scamRemoved === true) {
    return false;
  }

  const textResult = checkContentSafety(
    raw.title,
    raw.description,
    raw.businessName,
    raw.companyName,
    raw.posterName,
    raw.fullName,
    raw.name,
    raw.category,
    raw.pay,
    raw.rate,
    raw.salary,
    raw.expectedRate,
    raw.hours,
    raw.subject,
    raw.body,
    raw.message,
    raw.gigTitle,
    raw.applicantName,
    raw.cancelReason,
    raw.ratingComment
  );

  if (!textResult.safe) return false;

  if (typeof raw.website === 'string' && raw.website.trim()) {
    const webResult = checkWebsiteSafety(raw.website);
    if (!webResult.safe) return false;
  }

  if (raw.socialLinks && typeof raw.socialLinks === 'object') {
    for (const val of Object.values(raw.socialLinks as Record<string, unknown>)) {
      if (typeof val === 'string' && val.trim()) {
        if (!checkContentSafety(val).safe) return false;
        if (!val.trim().startsWith('@') && !checkWebsiteSafety(val).safe) return false;
      }
    }
  }

  return true;
}

function getStorageKey(uid?: string | null): string {
  return `${REPORTED_IDS_KEY_PREFIX}${uid || 'anon'}`;
}

export function getReportedListingIds(uid?: string | null): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

export async function reportAndHideListing(params: {
  reporterId?: string | null;
  listingId: string;
  listingType: 'gig' | 'vacancy' | 'service' | 'business' | 'seeker';
  listingTitle: string;
  reason: string;
}): Promise<void> {
  const { reporterId, listingId, listingType, listingTitle, reason } = params;
  if (typeof window !== 'undefined' && listingId) {
    try {
      const existing = getReportedListingIds(reporterId);
      existing.add(listingId);
      window.localStorage.setItem(
        getStorageKey(reporterId),
        JSON.stringify(Array.from(existing).slice(-300))
      );
      window.dispatchEvent(
        new CustomEvent('casually:safety-hidden-updated', { detail: { listingId } })
      );
    } catch {
      // Ignore storage error
    }
  }

  if (reporterId && listingId) {
    try {
      await addDoc(collection(db, 'marketRequests'), {
        type: 'safety_report',
        reporterId,
        listingId,
        listingType,
        listingTitle,
        reason,
        createdAt: new Date().toISOString(),
      });
    } catch {
      // Local hide still protects the user immediately
    }
  }
}
