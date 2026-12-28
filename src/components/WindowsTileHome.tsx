import React from 'react';
import {
  Bell,
  Briefcase,
  ListPlus,
  MapPin,
  MessageSquare,
  Plus,
  Settings,
  User,
  Zap,
} from 'lucide-react';
import wallpaperImg from '../assets/images/windows_blur_wallpaper_1798459556311.jpg';

interface WindowsTileHomeProps {
  profileType: 'seeker' | 'business';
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

export function WindowsTileHome({
  profileType,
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
  const tileBase =
    'flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-xl border border-white/22 p-4 text-white shadow-lg backdrop-blur-md transition duration-150 ease-out hover:-translate-y-0.5 hover:border-white/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90 sm:min-h-[128px] sm:p-5';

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
        <div className="absolute inset-0 bg-slate-950/35" />
      </div>

      {/* App name at top + rearranged Windows-style icon blocks */}
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="mb-6 font-display text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:mb-8 sm:text-4xl">
          Casually
        </h1>

        <section
          aria-label="App features"
          className="grid w-full grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4"
        >
          {/* Row 1: GiGs (wide) + Post Gig + Explore */}
          <button
            type="button"
            onClick={onOpenGigsMap}
            aria-label="GiGs"
            className={`${tileBase} col-span-2 bg-emerald-700/58 hover:bg-emerald-600/68`}
          >
            <Zap className="h-8 w-8" />
            <span className="font-display text-sm font-semibold tracking-tight">GiGs</span>
          </button>

          <button
            type="button"
            onClick={onOpenCreateGig}
            aria-label="Post Gig"
            className={`${tileBase} col-span-1 bg-slate-900/55 hover:bg-slate-800/65`}
          >
            <Plus className="h-8 w-8 stroke-[2.25]" />
            <span className="font-display text-sm font-semibold tracking-tight">Post Gig</span>
          </button>

          <button
            type="button"
            onClick={onOpenExplore}
            aria-label="Explore"
            className={`${tileBase} col-span-1 bg-indigo-700/55 hover:bg-indigo-600/65`}
          >
            <Briefcase className="h-8 w-8" />
            <span className="font-display text-sm font-semibold tracking-tight">Explore</span>
          </button>

          {/* Row 2: Chat + Alerts + Candidates/Nearby List (wide) */}
          <button
            type="button"
            onClick={onOpenChat}
            aria-label="Chat"
            className={`${tileBase} col-span-1 bg-sky-700/55 hover:bg-sky-600/65`}
          >
            <MessageSquare className="h-8 w-8" />
            <span className="font-display text-sm font-semibold tracking-tight">Chat</span>
          </button>

          <button
            type="button"
            onClick={onOpenAlerts}
            aria-label="Alerts"
            className={`${tileBase} col-span-1 bg-amber-600/55 hover:bg-amber-500/65`}
          >
            <Bell className="h-8 w-8" />
            <span className="font-display text-sm font-semibold tracking-tight">Alerts</span>
          </button>

          {profileType === 'business' ? (
            <button
              type="button"
              onClick={onOpenCandidates}
              aria-label="Candidates"
              className={`${tileBase} col-span-2 bg-teal-700/55 hover:bg-teal-600/65`}
            >
              <ListPlus className="h-8 w-8" />
              <span className="font-display text-sm font-semibold tracking-tight">Candidates</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNearbyList}
              aria-label="Nearby List"
              className={`${tileBase} col-span-2 bg-teal-700/55 hover:bg-teal-600/65`}
            >
              <MapPin className="h-8 w-8" />
              <span className="font-display text-sm font-semibold tracking-tight">Nearby List</span>
            </button>
          )}

          {/* Row 3: Profile + Settings */}
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Profile"
            className={`${tileBase} col-span-1 bg-white/16 hover:bg-white/24 md:col-span-2`}
          >
            <User className="h-8 w-8" />
            <span className="font-display text-sm font-semibold tracking-tight">Profile</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className={`${tileBase} col-span-1 bg-white/14 hover:bg-white/22 md:col-span-2`}
          >
            <Settings className="h-8 w-8" />
            <span className="font-display text-sm font-semibold tracking-tight">Settings</span>
          </button>
        </section>
      </div>
    </main>
  );
}
