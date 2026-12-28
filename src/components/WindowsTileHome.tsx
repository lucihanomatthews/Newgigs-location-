import React, { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  ListPlus,
  MapPin,
  MessageSquare,
  Plus,
  Settings,
  Zap,
} from 'lucide-react';
import wallpaperImg from '../assets/images/windows_blur_wallpaper_1798459556311.jpg';

interface WindowsTileHomeProps {
  userName: string;
  userPhotoURL?: string;
  profileType: 'seeker' | 'business';
  selectedTrade: string;
  radiusMiles: number;
  nearbyGigCount: number;
  contactCount: number;
  unreadAlertCount: number;
  candidateCount: number;
  onOpenGigsMap: () => void;
  onOpenNearbyList: () => void;
  onOpenCandidates: () => void;
  onOpenChat: () => void;
  onOpenAlerts: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenExplore: () => void;
  onOpenCreateGig: () => void;
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function WindowsTileHome({
  userName,
  userPhotoURL,
  profileType,
  selectedTrade,
  radiusMiles,
  nearbyGigCount,
  contactCount,
  unreadAlertCount,
  candidateCount,
  onOpenGigsMap,
  onOpenNearbyList,
  onOpenCandidates,
  onOpenChat,
  onOpenAlerts,
  onOpenProfile,
  onOpenSettings,
  onOpenExplore,
  onOpenCreateGig,
}: WindowsTileHomeProps) {
  const [now, setNow] = useState(() => new Date());
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [userPhotoURL]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const firstName = (userName || 'there').trim().split(/\s+/)[0] || 'there';
  const tileBase =
    'group relative flex flex-col justify-between overflow-hidden rounded-xl border border-white/22 p-4 text-left text-white shadow-lg backdrop-blur-md transition duration-150 ease-out hover:-translate-y-0.5 hover:border-white/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90 sm:p-5';

  return (
    <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-white">
      {/* Blurred wallpaper backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src={wallpaperImg}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full scale-110 object-cover blur-2xl"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-950/30 to-slate-950/55" />
      </div>

      {/* Foreground tile workspace */}
      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-10">
        {/* Top greeting & live clock */}
        <header className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white drop-shadow-sm sm:text-3xl">
              Casually
            </h1>
            <p className="mt-1 text-sm font-medium text-white/85">
              {getGreeting(now)}, {firstName}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-2xl leading-none font-semibold text-white tabular-nums drop-shadow-sm sm:text-3xl">
              {formatClock(now)}
            </p>
            <p className="mt-1 text-xs font-medium text-white/80 tabular-nums">
              {formatDate(now)}
            </p>
          </div>
        </header>

        {/* Windows-style tile blocks */}
        <section
          aria-label="App features"
          className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4"
        >
          {/* Featured wide tile: GiGs Map */}
          <button
            type="button"
            onClick={onOpenGigsMap}
            aria-label="Open GiGs map"
            className={`${tileBase} col-span-2 min-h-[136px] bg-emerald-700/58 hover:bg-emerald-600/68 sm:min-h-[156px]`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/18 text-white">
                <Zap className="h-6 w-6" />
              </div>
              <span className="text-xs font-semibold text-white/90 tabular-nums">
                {radiusMiles} mi radius
              </span>
            </div>
            <div className="mt-5">
              <p className="font-display text-xl leading-tight font-bold tracking-tight text-white">
                GiGs
              </p>
              <p className="mt-1 text-xs font-medium text-white/90 tabular-nums">
                {nearbyGigCount} {nearbyGigCount === 1 ? 'gig' : 'gigs'} nearby · Live map
              </p>
            </div>
          </button>

          {/* Chat */}
          <button
            type="button"
            onClick={onOpenChat}
            aria-label="Open Chat"
            className={`${tileBase} col-span-1 min-h-[124px] bg-sky-700/55 hover:bg-sky-600/65 sm:min-h-[156px]`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/18 text-white">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div className="mt-4">
              <p className="font-display text-base leading-tight font-bold text-white">Chat</p>
              <p className="mt-0.5 text-xs font-medium text-white/85 tabular-nums">
                {contactCount} {contactCount === 1 ? 'contact' : 'contacts'}
              </p>
            </div>
          </button>

          {/* Alerts */}
          <button
            type="button"
            onClick={onOpenAlerts}
            aria-label="Open Alerts"
            className={`${tileBase} col-span-1 min-h-[124px] bg-amber-600/55 hover:bg-amber-500/65 sm:min-h-[156px]`}
          >
            <div className="flex w-full items-start justify-between gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/18 text-white">
                <Bell className="h-5 w-5" />
              </div>
              {unreadAlertCount > 0 && (
                <span className="font-display text-xl leading-none font-bold text-white tabular-nums">
                  {unreadAlertCount}
                </span>
              )}
            </div>
            <div className="mt-4">
              <p className="font-display text-base leading-tight font-bold text-white">Alerts</p>
              <p className="mt-0.5 text-xs font-medium text-white/85 tabular-nums">
                {unreadAlertCount > 0 ? `${unreadAlertCount} unread` : 'No new alerts'}
              </p>
            </div>
          </button>

          {/* Wide Profile block */}
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open Profile"
            className={`${tileBase} col-span-2 min-h-[124px] bg-white/15 hover:bg-white/22 sm:min-h-[138px]`}
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/30 bg-slate-900/70 text-sm font-bold text-white">
                {userPhotoURL && !avatarFailed ? (
                  <img
                    src={userPhotoURL}
                    alt={userName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(userName)
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-lg leading-tight font-bold text-white">
                  {userName || 'Your Profile'}
                </p>
                <p className="mt-0.5 text-xs font-medium text-white/85">
                  {profileType === 'business' ? 'Business profile' : 'Personal profile'}
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs font-semibold text-white/90">View &amp; edit profile</p>
          </button>

          {/* Explore */}
          <button
            type="button"
            onClick={onOpenExplore}
            aria-label="Choose gig trade and location"
            className={`${tileBase} col-span-1 min-h-[124px] bg-indigo-700/55 hover:bg-indigo-600/65 sm:min-h-[138px]`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/18 text-white">
              <Briefcase className="h-5 w-5" />
            </div>
            <div className="mt-4">
              <p className="font-display text-base leading-tight font-bold text-white">Explore</p>
              <p className="mt-0.5 truncate text-xs font-medium text-white/85">
                {selectedTrade || 'Pick trade'}
              </p>
            </div>
          </button>

          {/* Post Gig */}
          <button
            type="button"
            onClick={onOpenCreateGig}
            aria-label="Create a gig post"
            className={`${tileBase} col-span-1 min-h-[124px] bg-slate-900/55 hover:bg-slate-800/65 sm:min-h-[138px]`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/18 text-white">
              <Plus className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div className="mt-4">
              <p className="font-display text-base leading-tight font-bold text-white">Post Gig</p>
              <p className="mt-0.5 text-xs font-medium text-white/85">Create new listing</p>
            </div>
          </button>

          {/* Business Candidates OR Seeker Nearby Gigs List */}
          {profileType === 'business' ? (
            <button
              type="button"
              onClick={onOpenCandidates}
              aria-label="Open Candidate List"
              className={`${tileBase} col-span-1 min-h-[116px] bg-teal-700/55 hover:bg-teal-600/65 md:col-span-2 sm:min-h-[128px]`}
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/18 text-white">
                  <ListPlus className="h-5 w-5" />
                </div>
                {candidateCount > 0 && (
                  <span className="font-display text-xl leading-none font-bold text-white tabular-nums">
                    {candidateCount}
                  </span>
                )}
              </div>
              <div className="mt-4">
                <p className="font-display text-base leading-tight font-bold text-white">
                  Candidates
                </p>
                <p className="mt-0.5 text-xs font-medium text-white/85 tabular-nums">
                  {candidateCount} {candidateCount === 1 ? 'request' : 'requests'}
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNearbyList}
              aria-label="Open Nearby Gigs list"
              className={`${tileBase} col-span-1 min-h-[116px] bg-teal-700/55 hover:bg-teal-600/65 md:col-span-2 sm:min-h-[128px]`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/18 text-white">
                <MapPin className="h-5 w-5" />
              </div>
              <div className="mt-4">
                <p className="font-display text-base leading-tight font-bold text-white">
                  Nearby List
                </p>
                <p className="mt-0.5 text-xs font-medium text-white/85 tabular-nums">
                  {nearbyGigCount} within {radiusMiles} mi
                </p>
              </div>
            </button>
          )}

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className={`${tileBase} col-span-1 min-h-[116px] bg-white/14 hover:bg-white/22 md:col-span-2 sm:min-h-[128px]`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/18 text-white">
              <Settings className="h-5 w-5" />
            </div>
            <div className="mt-4">
              <p className="font-display text-base leading-tight font-bold text-white">Settings</p>
              <p className="mt-0.5 text-xs font-medium text-white/85">
                Sound, referrals &amp; account
              </p>
            </div>
          </button>
        </section>
      </div>
    </main>
  );
}
