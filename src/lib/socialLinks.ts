import {
  checkContentSafety,
  checkWebsiteSafety,
  normalizeSafeWebsiteHref,
} from './privacyAndSafety';

export interface SocialLinksMap {
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  tiktok?: string;
  x?: string;
}

export type SocialPlatformKey = keyof SocialLinksMap;

export interface SocialPlatformMeta {
  key: SocialPlatformKey;
  label: string;
  shortLabel: string;
  placeholder: string;
  baseUrl: string;
  allowAtHandle?: boolean;
}

export const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  {
    key: 'facebook',
    label: 'Facebook',
    shortLabel: 'FB',
    placeholder: 'facebook.com/yourpage',
    baseUrl: 'https://facebook.com/',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    shortLabel: 'IG',
    placeholder: 'instagram.com/handle or @handle',
    baseUrl: 'https://instagram.com/',
    allowAtHandle: true,
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    shortLabel: 'IN',
    placeholder: 'linkedin.com/in/yourprofile',
    baseUrl: 'https://linkedin.com/in/',
  },
  {
    key: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TT',
    placeholder: 'tiktok.com/@handle or @handle',
    baseUrl: 'https://tiktok.com/@',
    allowAtHandle: true,
  },
  {
    key: 'x',
    label: 'X / Twitter',
    shortLabel: 'X',
    placeholder: 'x.com/handle or @handle',
    baseUrl: 'https://x.com/',
    allowAtHandle: true,
  },
];

export const EMPTY_SOCIAL_LINKS: SocialLinksMap = {
  facebook: '',
  instagram: '',
  linkedin: '',
  tiktok: '',
  x: '',
};

export function extractSocialLinks(raw: unknown): SocialLinksMap {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: SocialLinksMap = {};
  for (const { key } of SOCIAL_PLATFORMS) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      out[key] = val.trim();
    }
  }
  return out;
}

export function cleanSocialLinksPayload(links: SocialLinksMap): SocialLinksMap {
  const out: SocialLinksMap = {};
  for (const { key } of SOCIAL_PLATFORMS) {
    const val = typeof links[key] === 'string' ? links[key]!.trim() : '';
    if (val) {
      out[key] = val;
    }
  }
  return out;
}

export function normalizeSocialHref(
  platform: SocialPlatformKey,
  raw: string | undefined | null
): string | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return null;

  const meta = SOCIAL_PLATFORMS.find((p) => p.key === platform);
  if (meta?.allowAtHandle && /^@[a-zA-Z0-9._-]{1,60}$/.test(trimmed)) {
    const handle = trimmed.slice(1);
    return normalizeSafeWebsiteHref(`${meta.baseUrl}${handle}`);
  }

  return normalizeSafeWebsiteHref(trimmed);
}

export function validateSocialLinks(links: SocialLinksMap): {
  safe: boolean;
  reason?: string;
} {
  for (const { key, label, allowAtHandle } of SOCIAL_PLATFORMS) {
    const raw = typeof links[key] === 'string' ? links[key]!.trim() : '';
    if (!raw) continue;

    const contentCheck = checkContentSafety(raw);
    if (!contentCheck.safe) {
      return {
        safe: false,
        reason: contentCheck.reason || `${label} link is not allowed.`,
      };
    }

    if (allowAtHandle && /^@[a-zA-Z0-9._-]{1,60}$/.test(raw)) {
      continue;
    }

    const webCheck = checkWebsiteSafety(raw);
    if (!webCheck.safe) {
      return {
        safe: false,
        reason: webCheck.reason || `${label} link is not allowed.`,
      };
    }
  }
  return { safe: true };
}
