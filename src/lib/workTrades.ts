import {
  Briefcase,
  Building2,
  Car,
  Cpu,
  Droplets,
  Flame,
  Hammer,
  HardHat,
  KeyRound,
  Layers,
  Leaf,
  Paintbrush,
  Sparkles,
  Truck,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export interface WorkTradeDef {
  id: string;
  label: string;
  icon: LucideIcon;
  keywords: string[];
  accentBg: string;
  accentText: string;
}

export const WORK_TRADES: WorkTradeDef[] = [
  {
    id: 'Plumbing',
    label: 'Plumbing',
    icon: Droplets,
    keywords: ['plumb', 'plumber', 'pipe', 'drain', 'leak', 'faucet', 'toilet', 'water heater', 'sewer', 'boiler'],
    accentBg: 'from-[#e0f2fe] to-[#bae6fd]',
    accentText: 'text-[#0369a1]',
  },
  {
    id: 'Electrical',
    label: 'Electrical',
    icon: Zap,
    keywords: ['electric', 'electrician', 'wiring', 'wire', 'outlet', 'breaker', 'panel', 'lighting', 'solar', 'ev charger'],
    accentBg: 'from-[#fef9c3] to-[#fde68a]',
    accentText: 'text-[#a16207]',
  },
  {
    id: 'Carpentry',
    label: 'Carpentry',
    icon: Hammer,
    keywords: ['carpenter', 'carpentry', 'wood', 'cabinet', 'deck', 'framing', 'trim', 'door', 'shelving', 'furniture'],
    accentBg: 'from-[#ffedd5] to-[#fed7aa]',
    accentText: 'text-[#9a3412]',
  },
  {
    id: 'Painting',
    label: 'Painting',
    icon: Paintbrush,
    keywords: ['paint', 'painter', 'painting', 'interior', 'exterior', 'drywall', 'plaster', 'stain', 'wallpaper'],
    accentBg: 'from-[#fce7f3] to-[#fbcfe8]',
    accentText: 'text-[#9d174d]',
  },
  {
    id: 'HVAC & Cooling',
    label: 'HVAC & Cooling',
    icon: Flame,
    keywords: ['hvac', 'air conditioning', 'ac', 'cooling', 'heating', 'furnace', 'heat pump', 'duct', 'ventilation'],
    accentBg: 'from-[#e0e7ff] to-[#c7d2fe]',
    accentText: 'text-[#3730a3]',
  },
  {
    id: 'Roofing',
    label: 'Roofing',
    icon: HardHat,
    keywords: ['roof', 'roofer', 'roofing', 'shingle', 'gutter', 'flashing', 'siding', 'skylight'],
    accentBg: 'from-[#e5e7eb] to-[#d1d5db]',
    accentText: 'text-[#374151]',
  },
  {
    id: 'Landscaping',
    label: 'Landscaping',
    icon: Leaf,
    keywords: ['landscape', 'landscaping', 'lawn', 'garden', 'gardener', 'tree', 'yard', 'irrigation', 'mowing', 'hedge'],
    accentBg: 'from-[#dcfce7] to-[#bbf7d0]',
    accentText: 'text-[#166534]',
  },
  {
    id: 'Cleaning',
    label: 'Cleaning',
    icon: Sparkles,
    keywords: ['clean', 'cleaner', 'cleaning', 'janitor', 'maid', 'housekeeping', 'pressure wash', 'carpet', 'window wash'],
    accentBg: 'from-[#cffafe] to-[#a5f3fc]',
    accentText: 'text-[#155e75]',
  },
  {
    id: 'Auto Repair',
    label: 'Auto Repair',
    icon: Car,
    keywords: ['auto', 'mechanic', 'car', 'vehicle', 'brake', 'oil', 'tire', 'detailing', 'engine', 'diagnostic'],
    accentBg: 'from-[#fee2e2] to-[#fecaca]',
    accentText: 'text-[#991b1b]',
  },
  {
    id: 'Masonry & Concrete',
    label: 'Masonry & Concrete',
    icon: Layers,
    keywords: ['masonry', 'mason', 'concrete', 'brick', 'stone', 'patio', 'foundation', 'cement', 'driveway', 'stucco'],
    accentBg: 'from-[#f3f4f6] to-[#d1d5db]',
    accentText: 'text-[#374151]',
  },
  {
    id: 'Moving & Hauling',
    label: 'Moving & Hauling',
    icon: Truck,
    keywords: ['move', 'mover', 'moving', 'hauling', 'haul', 'junk', 'delivery', 'relocation', 'freight', 'packing'],
    accentBg: 'from-[#e7f3ff] to-[#cfe5ff]',
    accentText: 'text-[#1877f2]',
  },
  {
    id: 'Welding & Metal',
    label: 'Welding & Metal',
    icon: Wrench,
    keywords: ['weld', 'welder', 'welding', 'metal', 'steel', 'iron', 'fabricat', 'gate', 'fence', 'railing'],
    accentBg: 'from-[#e2e8f0] to-[#cbd5e1]',
    accentText: 'text-[#334155]',
  },
  {
    id: 'General Handyman',
    label: 'General Handyman',
    icon: Wrench,
    keywords: ['handyman', 'repair', 'maintenance', 'install', 'assembly', 'fixture', 'odd job', 'home repair'],
    accentBg: 'from-[#ede9fe] to-[#ddd6fe]',
    accentText: 'text-[#5b21b6]',
  },
  {
    id: 'Flooring & Tiling',
    label: 'Flooring & Tiling',
    icon: Building2,
    keywords: ['floor', 'flooring', 'tile', 'tiling', 'hardwood', 'laminate', 'vinyl', 'grout', 'ceramic'],
    accentBg: 'from-[#fef3c7] to-[#fde68a]',
    accentText: 'text-[#92400e]',
  },
  {
    id: 'Locksmith & Security',
    label: 'Locksmith & Security',
    icon: KeyRound,
    keywords: ['locksmith', 'lock', 'key', 'security', 'camera', 'cctv', 'alarm', 'access control', 'safe'],
    accentBg: 'from-[#f1f5f9] to-[#cbd5e1]',
    accentText: 'text-[#1e293b]',
  },
  {
    id: 'IT & Tech Repair',
    label: 'IT & Tech Repair',
    icon: Cpu,
    keywords: ['it', 'tech', 'computer', 'laptop', 'network', 'wifi', 'phone repair', 'printer', 'software', 'support'],
    accentBg: 'from-[#e7f3ff] to-[#dbeafe]',
    accentText: 'text-[#1d4ed8]',
  },
];

export interface CompanyService {
  id: string;
  source: 'services' | 'marketListings';
  userId?: string;
  companyName: string;
  title: string;
  trade: string;
  rateAmount: number;
  rateUnit: string;
  rateDisplay: string;
  location: string;
  serviceArea?: string;
  description: string;
  images: string[];
  contact?: string;
  phone?: string;
  email?: string;
  available: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface HireRequestItem {
  id: string;
  serviceId: string;
  serviceTitle: string;
  companyName?: string;
  trade?: string;
  serviceImage?: string;
  serviceProviderId: string;
  clientId: string;
  clientName: string;
  clientEmail?: string;
  message?: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt?: string;
}

export function getWorkTradeDef(trade?: string): WorkTradeDef | undefined {
  if (!trade) return undefined;
  const lower = trade.trim().toLowerCase();
  const exact = WORK_TRADES.find(
    (t) => t.id.toLowerCase() === lower || t.label.toLowerCase() === lower
  );
  if (exact) return exact;
  return WORK_TRADES.find((t) =>
    t.keywords.some((kw) => lower.includes(kw) || kw.includes(lower))
  );
}

export function getWorkTradeIcon(trade?: string): LucideIcon {
  return getWorkTradeDef(trade)?.icon ?? Briefcase;
}

export function getWorkTradeGradient(trade?: string): { bg: string; text: string } {
  const def = getWorkTradeDef(trade);
  return {
    bg: def?.accentBg ?? 'from-[#e7f3ff] to-[#e4e6eb]',
    text: def?.accentText ?? 'text-[#1877f2]',
  };
}

export function matchesWorkTradeQuery(service: CompanyService, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const haystacks = [
    service.trade,
    service.title,
    service.companyName,
    service.description,
    service.location,
    service.serviceArea || '',
  ]
    .join(' ')
    .toLowerCase();

  if (haystacks.includes(q)) return true;

  // Match synonyms/keywords across the trade dictionary so e.g. "pipe" finds Plumbing
  const matchedTrades = WORK_TRADES.filter(
    (t) =>
      t.label.toLowerCase().includes(q) ||
      q.includes(t.label.toLowerCase()) ||
      t.keywords.some((kw) => kw.includes(q) || q.includes(kw))
  );

  if (matchedTrades.length > 0) {
    return matchedTrades.some((t) => {
      const sTrade = service.trade.toLowerCase();
      return (
        sTrade.includes(t.id.toLowerCase()) ||
        t.id.toLowerCase().includes(sTrade) ||
        t.keywords.some((kw) => haystacks.includes(kw))
      );
    });
  }

  return false;
}

export function parseRateAmount(raw: any): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function collectImages(raw: Record<string, any>): string[] {
  const out: string[] = [];
  const push = (val: any) => {
    if (typeof val === 'string' && val.trim() && !out.includes(val.trim())) {
      out.push(val.trim());
    }
  };
  if (Array.isArray(raw.images)) raw.images.forEach(push);
  if (Array.isArray(raw.photos)) raw.photos.forEach(push);
  if (Array.isArray(raw.gallery)) raw.gallery.forEach(push);
  push(raw.image);
  push(raw.imageUrl);
  push(raw.thumbnail);
  push(raw.thumbnailUrl);
  push(raw.coverImage);
  push(raw.photoURL);
  push(raw.logoUrl);
  return out;
}

export function normalizeServiceRecord(
  id: string,
  raw: Record<string, any>,
  source: 'services' | 'marketListings'
): CompanyService | null {
  const title = String(raw.title || raw.serviceTitle || raw.name || raw.companyName || raw.businessName || '').trim();
  if (!title) return null;

  const companyName = String(
    raw.companyName || raw.businessName || raw.providerName || raw.ownerName || raw.contactName || title
  ).trim();

  const rawTrade = String(
    raw.trade || raw.workTrade || raw.profession || raw.skill || raw.serviceCategory || (source === 'marketListings' ? raw.subCategory || '' : raw.category || '')
  ).trim();
  const trade = rawTrade || (getWorkTradeDef(`${title} ${raw.description || ''}`)?.id ?? 'General Services');

  const rawRate = raw.rate ?? raw.hourlyRate ?? raw.price ?? raw.priceOrReward ?? raw.startingPrice ?? 0;
  const rateAmount = parseRateAmount(rawRate);
  const rawUnit = String(raw.rateUnit || raw.priceUnit || '').trim();
  const rateUnit = rawUnit || (raw.hourlyRate ? '/hr' : '');

  let rateDisplay = 'Quote';
  if (typeof raw.rateDisplay === 'string' && raw.rateDisplay.trim()) {
    rateDisplay = raw.rateDisplay.trim();
  } else if (typeof raw.priceOrReward === 'string' && raw.priceOrReward.trim() && !/^free$/i.test(raw.priceOrReward.trim())) {
    const trimmed = raw.priceOrReward.trim();
    rateDisplay = /[^0-9.,\s]/.test(trimmed) ? trimmed : `$${rateAmount.toLocaleString()}${rateUnit}`;
  } else if (rateAmount > 0) {
    rateDisplay = `$${rateAmount.toLocaleString()}${rateUnit}`;
  }

  const location = String(raw.location || raw.city || raw.area || raw.serviceArea || 'Local service area').trim();
  const statusStr = String(raw.status || 'available').toLowerCase();
  const available = raw.available !== false && statusStr !== 'unavailable' && statusStr !== 'sold' && statusStr !== 'closed';

  return {
    id,
    source,
    userId: raw.userId || raw.user_id || raw.providerId || raw.ownerId || undefined,
    companyName,
    title,
    trade,
    rateAmount,
    rateUnit,
    rateDisplay,
    location,
    serviceArea: raw.serviceArea || undefined,
    description: String(raw.description || raw.details || raw.bio || '').trim(),
    images: collectImages(raw),
    contact: raw.contact || undefined,
    phone: raw.phone || raw.phoneNumber || undefined,
    email: raw.email || undefined,
    available,
    createdAt: raw.createdAt || raw.created_at || undefined,
    updatedAt: raw.updatedAt || raw.updated_at || undefined,
  };
}
