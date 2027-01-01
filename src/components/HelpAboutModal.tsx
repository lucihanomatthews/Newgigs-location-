import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Coins,
  HelpCircle,
  Info,
  MapPin,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { LegalTab } from './LegalTermsModal';

export type HelpAboutTab = 'help' | 'about';

interface HelpAboutModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  countryName?: string;
  currencyLabel?: string;
}

interface HelpTopic {
  id: string;
  title: string;
  summary: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  details: string[];
}

const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'gigs',
    title: 'GiGs (Short-Term Casual Work)',
    summary: 'Post quick everyday gigs, apply in one tap, and manage active jobs.',
    icon: Wrench,
    details: [
      'After the welcome slideshow finishes, Casually opens on GiGs so you can browse available local work right away.',
      'Tap Expand on any GiG card to view full job details, pay, duration, requirements, contact info, or start Navigate directly.',
      'Tap Map on any GiG card or View GiGs on map to inspect GiG posts on the map, adjust the destination pin anywhere on the map, and follow live turn-by-turn road directions from your exact location.',
      'Tap + in the top search bar to publish a new GiG, or tap Apply on any open GiG listing. You can also re-apply to a GiG listing if needed.',
      'Once a GiG is finished, the GiG owner decides when to complete it, which removes the listing from the app and navigation map.',
    ],
  },
  {
    id: 'seekers',
    title: 'Seekers & Direct Inbox',
    summary: 'Find available workers or showcase your own profile for gigs & permanent jobs.',
    icon: Users,
    details: [
      'Seekers list whether they are looking for casual gigs, permanent jobs, or both, along with their trade and area.',
      'A green dot on a profile photo shows the seeker is currently online.',
      'Services can inbox Seekers directly about job opportunities using the Inbox button on a Seeker card.',
      'Seekers can enable "Keep profile face / photo private" when posting so other users cannot view their face photo.',
      'Seekers have a live Total Profit Balance card to view and track all accumulated earnings and completed jobs from using the app.',
    ],
  },
  {
    id: 'vacancies',
    title: 'Vacancies (Permanent Jobs)',
    summary: 'Browse long-term employment roles posted by employers and businesses.',
    icon: ClipboardList,
    details: [
      'Vacancies displays permanent job openings separate from short-term casual GiGs.',
      'Open any vacancy to review the full role description, pay, work hours, and requirements before applying.',
      'Applicants receive live status updates when an employer approves or responds to an application.',
      'Employers and businesses can tap + in the Vacancies tab to publish new permanent roles.',
    ],
  },
  {
    id: 'services',
    title: 'Hire Services',
    summary: 'Connect with local skilled tradespeople and independent service providers.',
    icon: Briefcase,
    details: [
      'Browse local service providers by trade, skill, search keyword, or country/province/location/area.',
      'Online providers display a live green dot and community star ratings from completed jobs.',
      'Service providers can message Seekers directly to offer job opportunities.',
      'Tap + while on Hire Services to list your own service skills and availability.',
      'Service providers can view their Total Profit Balance and track completed service earnings and payouts directly.',
    ],
  },
  {
    id: 'business',
    title: 'Business Listings & Contact Privacy',
    summary: 'Discover registered local businesses with expandable cards and privacy controls.',
    icon: Building2,
    details: [
      'The Business tab showcases companies and registered local businesses with full, untruncated descriptions.',
      'Tap Expand on any business listing to view its full details, operating hours, website, and contact information.',
      'Business owners can turn on Contact Private so phone numbers, email addresses, hours, and websites stay hidden from other users.',
      'Tap + on the Business tab to create or update your business listing.',
    ],
  },
  {
    id: 'navigation',
    title: 'Live GiG Map, Cancel Reason & Ratings',
    summary: 'Real-time map navigation after approval with mutual cancellation reasons.',
    icon: MapPin,
    details: [
      'When posting a GiG, businesses and services can set an address, capture GPS, or drop a map pin for the exact GiG destination.',
      'When a user or other service applies and gets approved, Casually automatically starts exact turn-by-turn road navigation from their exact GPS location to the GiG destination.',
      'Either side can cancel GiG navigation, but must enter a clear reason that is sent directly to the other person.',
      'After work is completed, both parties can leave star ratings and feedback that appear on profiles.',
    ],
  },
  {
    id: 'notifications',
    title: 'Notification Bell & Welcome Back Alerts',
    summary: 'Stay on top of inbox messages, job updates, and what you missed.',
    icon: Bell,
    details: [
      'Tap the bell icon inside the top search bar to see alerts for direct inbox messages, GiG requests, new vacancies, seekers, and businesses.',
      'Tap any notification to jump directly to that inbox chat or tab. You can clear selected notifications or clear all at once.',
      'When returning to Casually, seekers and services receive a Welcome Back summary with a 3D bell alert showing recent vacancies and high-pay GiGs you may have missed, while business accounts are welcomed back and asked if they want to create a Vacancy or GiG post.',
    ],
  },
  {
    id: 'search_filters',
    title: 'Search, Filters & Bottom Menu',
    summary: 'Find exact matches quickly with search and multi-level location filters.',
    icon: Search,
    details: [
      'The floating top search bar filters listings live in whichever tab you have open.',
      'Use the Trade dropdown and Location filter (Country, Province, Location, Area) right below the search bar to narrow results.',
      'Use the bottom menu bar to switch between Seekers, Vacancies, GiGs, Hire Services, and Business. Your active tab cannot be tapped again to avoid accidental reloads.',
    ],
  },
  {
    id: 'settings_currency',
    title: 'Settings, Share Link, Sounds & Currency',
    summary: 'Control sounds, share your exact join link, and view your automatic local currency.',
    icon: Coins,
    details: [
      'Open the Settings icon next to the info button to turn click sounds and notification bell sounds on or off.',
      'Use Share Casually in Settings to copy or share the exact join link across all social media platforms—friends opening the link are directed straight to join.',
      'Casually automatically detects your country and displays currency throughout the app in your local currency. Currency is locked and cannot be changed manually.',
      'Use Log out inside Settings to safely end your session and mark your account offline.',
    ],
  },
  {
    id: 'privacy_safety',
    title: 'Privacy, Photo Protection & Safety',
    summary: 'Built-in safeguards against scams, explicit content, and photo misuse.',
    icon: ShieldCheck,
    details: [
      'Every user, service, and business must agree to the Casually Terms & Conditions and Privacy Policy before using the platform.',
      'Uploaded profile photos and logos automatically have EXIF/GPS metadata stripped and are protected against right-click or drag saving.',
      'Physical street addresses are removed from contact sections across all features to protect personal privacy.',
      'Automated safety filters block explicit content, scams, suspicious links, and sensitive personal/banking info. Use Report on any listing to hide and flag it immediately.',
    ],
  },
];

export function HelpAboutModal({
  open,
  onClose,
  onOpenLegal,
  countryName,
  currencyLabel,
}: HelpAboutModalProps) {
  const [activeTab, setActiveTab] = useState<HelpAboutTab>('help');
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    gigs: true,
  });

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HELP_TOPICS;
    return HELP_TOPICS.filter(
      (topic) =>
        topic.title.toLowerCase().includes(q) ||
        topic.summary.toLowerCase().includes(q) ||
        topic.details.some((d) => d.toLowerCase().includes(q))
    );
  }, [query]);

  const allExpanded =
    filteredTopics.length > 0 && filteredTopics.every((t) => Boolean(expandedIds[t.id]));

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const topic of filteredTopics) {
      next[topic.id] = true;
    }
    setExpandedIds(next);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-about-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
      >
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <HelpCircle className="h-5 w-5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-emerald-300/90 uppercase">
                  Casually · Complete App Guide
                </p>
                <h2
                  id="help-about-modal-title"
                  className="font-display mt-0.5 text-base font-bold leading-snug text-white"
                >
                  Help &amp; About Casually
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Everything you need to know about how Casually works.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close help and about"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('help')}
              className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                activeTab === 'help'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Help &amp; Features</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('about')}
              className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                activeTab === 'about'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Info className="h-3.5 w-3.5" />
              <span>About Casually</span>
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 text-xs leading-relaxed text-slate-700">
          {activeTab === 'help' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search help topics (e.g. inbox, currency, privacy)..."
                    aria-label="Search help topics"
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white pr-8 pl-8 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear help search"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={toggleAll}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-700"
                >
                  {allExpanded ? 'Collapse all' : 'Expand all'}
                </button>
              </div>

              {filteredTopics.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                  No help topics match &ldquo;{query}&rdquo;. Try searching another keyword.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredTopics.map((topic) => {
                    const TopicIcon = topic.icon;
                    const isExpanded = Boolean(expandedIds[topic.id]) || Boolean(query.trim());
                    return (
                      <div
                        key={topic.id}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({
                              ...prev,
                              [topic.id]: !prev[topic.id],
                            }))
                          }
                          aria-expanded={isExpanded}
                          className="flex w-full items-start justify-between gap-2.5 px-3.5 py-3 text-left transition hover:bg-slate-50/80"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                              <TopicIcon className="h-3.5 w-3.5" strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">{topic.title}</p>
                              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                                {topic.summary}
                              </p>
                            </div>
                          </div>
                          <span className="mt-1 shrink-0 text-slate-400">
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </span>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-slate-100 bg-slate-50/50 px-3.5 py-3">
                            <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-700">
                              {topic.details.map((detail) => (
                                <li key={detail} className="flex items-start gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                                  />
                                  <span className="min-w-0 break-words">{detail}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                    <Sparkles className="h-4 w-4" strokeWidth={2.2} />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Casually
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Local GiGs, Seekers, Permanent Vacancies, Services &amp; Businesses
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-700">
                  Casually brings local job seekers, casual gig posters, permanent employers,
                  skilled service providers, and businesses together in one fast, safe,
                  location-aware platform. Whether you need extra hands today, a full-time team
                  member, or a trusted local company, everything is organized in real time.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  How Casually Works Together
                </p>
                <div className="mt-2.5 grid gap-2 text-[11px] text-slate-700">
                  <div className="flex items-start gap-2">
                    <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Direct Connection:</strong> Services can inbox Seekers for
                      opportunities, while GiG &amp; Vacancy applicants receive live approval alerts.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Live Map Coordination:</strong> Approved GiGs include live map
                      navigation, required cancellation reasons, and owner-controlled completion.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Local Currency:</strong> Automatically matches your country
                      {countryName && currencyLabel ? ` (${countryName} · ${currencyLabel})` : ''}{' '}
                      and stays locked for consistency.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Privacy &amp; Safety First:</strong> Face photo controls, private
                      business contact switches, EXIF metadata removal, scam/explicit filtering, and
                      instant user reporting.
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  Legal &amp; App Info
                </p>
                <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                  <p>
                    <strong className="text-slate-800">Policy Version:</strong> 2026-01
                  </p>
                  <p>
                    <strong className="text-slate-800">Supported Accounts:</strong> Users / Seekers,
                    Service Providers, and Businesses
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-semibold text-slate-800 transition hover:border-emerald-300 hover:text-emerald-700"
                  >
                    Read Terms &amp; Conditions
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-semibold text-slate-800 transition hover:border-emerald-300 hover:text-emerald-700"
                  >
                    Read Privacy Policy
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-[11px] text-emerald-900">
                <span className="flex items-center gap-2 font-medium">
                  <Settings className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  <span>Need quick tips on any screen? Tap the</span>
                </span>
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-emerald-300 bg-white text-emerald-700">
                  <Info className="h-3 w-3" />
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
