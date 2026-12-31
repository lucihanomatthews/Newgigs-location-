import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  ClipboardList,
  Info,
  Settings,
  Users,
  Wrench,
  X,
} from 'lucide-react';

export type FeatureInfoId =
  | 'seekers'
  | 'vacancies'
  | 'gigs'
  | 'services'
  | 'business'
  | 'settings';

interface FeatureInfoEntry {
  title: string;
  description: string;
  points: string[];
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const FEATURE_INFO: Record<FeatureInfoId, FeatureInfoEntry> = {
  seekers: {
    title: 'Seekers',
    description:
      'Browse people actively looking for casual gigs, permanent employment, or both.',
    points: [
      'A green dot on a profile photo means the seeker is online right now.',
      'Use the trade and location filters to narrow down workers near you.',
      'Tap the + button in the search bar to post your own seeker profile.',
    ],
    icon: Users,
  },
  vacancies: {
    title: 'Vacancies',
    description:
      'Permanent job vacancies posted by employers and businesses ready for applicants.',
    points: [
      'Shows permanent roles only so you can view details and apply directly.',
      'Track your application status and receive live approval or rejection updates.',
      'Tap the + button in the search bar to post a permanent job vacancy.',
    ],
    icon: ClipboardList,
  },
  gigs: {
    title: 'GiGs',
    description:
      'Short-term and everyday casual gigs you can apply to or post for quick help.',
    points: [
      'Expand any card to read full details, pay, hours, contact info, or tap Navigate.',
      'Tap Map on any card or View GiGs on map to see GiG pins, road distance, travel time, and start turn-by-turn navigation to any GiG post on the map.',
      'Apply in one tap and receive real-time notifications when reviewed.',
      'Tap the + button in the search bar to post a new GiG.',
    ],
    icon: Wrench,
  },
  services: {
    title: 'Hire Services',
    description:
      'Skilled local service providers and small businesses ready to be hired directly.',
    points: [
      'A green dot shows when a service provider is currently online.',
      'Filter by work trade, country, province, location, or area.',
      'Tap the + button in the search bar to list your own service.',
    ],
    icon: Briefcase,
  },
  business: {
    title: 'Business',
    description:
      'Local companies and registered businesses showcasing their services, hours, and contact details.',
    points: [
      'Tap Expand on any business listing to read full details and contact info.',
      'Businesses can set their contact information to Private so other users cannot view phone, email, hours, or website.',
      'Filter by work trade, country, province, location, or area, or tap + to list your business.',
    ],
    icon: Building2,
  },
  settings: {
    title: 'Settings',
    description:
      'Manage your account details, sound preferences, privacy & safety policies, social share link, Help & About guide, and sign-out controls.',
    points: [
      'Turn the click sound and notification bell ring sound on or off.',
      'Currency automatically matches your country and cannot be changed.',
      'Review Casually Terms & Conditions and Privacy Policy protecting profile photos and personal information.',
      'Share Casually with an exact join link across WhatsApp, Facebook, X, LinkedIn, Telegram, Instagram, TikTok, SMS, and Email.',
      'Open Help & About Casually for a complete guide explaining every feature in the app.',
      'Use Log out to safely sign out and mark your profile offline.',
    ],
    icon: Settings,
  },
};

interface FeatureInfoButtonProps {
  featureId: FeatureInfoId;
  className?: string;
}

export function FeatureInfoButton({ featureId, className = '' }: FeatureInfoButtonProps) {
  const [open, setOpen] = useState(false);
  const info = FEATURE_INFO[featureId];
  const Icon = info.icon;

  useEffect(() => {
    setOpen(false);
  }, [featureId]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`About ${info.title}`}
        title={`About ${info.title}`}
        className={`inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-600 shadow-sm backdrop-blur-md transition hover:border-emerald-300 hover:text-emerald-700 active:scale-95 ${className}`}
      >
        <Info className="h-3.5 w-3.5" strokeWidth={2.2} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`feature-info-title-${featureId}`}
          onClick={() => setOpen(false)}
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Icon className="h-4 w-4" strokeWidth={2.2} />
                </div>
                <h2
                  id={`feature-info-title-${featureId}`}
                  className="font-display text-sm font-bold text-slate-900"
                >
                  About {info.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close information"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4 text-left">
              <p className="text-xs leading-relaxed text-slate-700">
                {info.description}
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-600">
                {info.points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                    />
                    <span className="min-w-0 break-words">{point}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="mt-2 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
