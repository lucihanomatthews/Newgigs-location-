import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import slideTradesman from '../assets/images/slide_local_tradesman_1798709673884.jpg';
import slideBusinessHiring from '../assets/images/slide_business_hiring_1798709674276.jpg';
import slideJobSeeker from '../assets/images/slide_job_seeker_search_1798709676258.jpg';
import slideWorkersTeam from '../assets/images/slide_workers_team_gig_1798709675610.jpg';

interface SlideItem {
  src: string;
  alt: string;
  title: string;
  caption: string;
}

const SLIDES: SlideItem[] = [
  {
    src: slideTradesman,
    alt: 'Local tradesman checking casual gig requests on his phone in a workshop',
    title: 'Workers Finding Casual GiGs',
    caption: 'Pick up everyday local gigs and connect straight with people who need help.',
  },
  {
    src: slideBusinessHiring,
    alt: 'Small business owner reviewing job applications on a tablet with staff',
    title: 'Businesses Hiring Permanent Staff',
    caption: 'Post permanent vacancies, review applications, and build your team.',
  },
  {
    src: slideJobSeeker,
    alt: 'Job seeker searching for employment opportunities on a laptop and phone',
    title: 'Seekers Searching for Work',
    caption: 'Discover casual gigs and permanent roles by trade, city, and area.',
  },
  {
    src: slideWorkersTeam,
    alt: 'Two local service technicians reviewing a job schedule together outside',
    title: 'Trusted Local Services Ready to Hire',
    caption: 'Showcase your skills, go online, and get hired faster.',
  },
];

interface WelcomeSlideshowProps {
  onStartClose?: () => void;
  onClose: () => void;
}

export function WelcomeSlideshow({ onStartClose, onClose }: WelcomeSlideshowProps) {
  const [phase, setPhase] = useState<'splash' | 'slideshow'>('splash');
  const [closing, setClosing] = useState(false);
  const [index, setIndex] = useState(0);
  const closeTimerRef = useRef<number | null>(null);
  const hasTriggeredCloseRef = useRef(false);

  const handleClose = useCallback(() => {
    if (hasTriggeredCloseRef.current) return;
    hasTriggeredCloseRef.current = true;
    setClosing(true);
    onStartClose?.();
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 650);
  }, [onClose, onStartClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // Display the app name alone for 5 seconds, then smoothly fade into the slideshow
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPhase('slideshow');
    }, 5000);
    return () => window.clearTimeout(timer);
  }, []);

  // Auto-advance slides smoothly while slideshow is visible
  useEffect(() => {
    if (phase !== 'slideshow' || closing) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % SLIDES.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [phase, closing, index]);

  // Allow closing slideshow with Escape or navigating with arrow keys
  useEffect(() => {
    if (phase !== 'slideshow' || closing) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
      if (e.key === 'ArrowRight') setIndex((prev) => (prev + 1) % SLIDES.length);
      if (e.key === 'ArrowLeft') setIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [phase, closing, handleClose]);

  return (
    <div
      role={phase === 'splash' ? 'status' : 'dialog'}
      aria-modal={phase === 'slideshow' ? true : undefined}
      aria-live={phase === 'splash' ? 'polite' : undefined}
      aria-label={phase === 'splash' ? 'Casually' : 'Casually slideshow'}
      className={`fixed inset-0 z-50 overflow-hidden bg-white transition-all duration-700 ease-out ${
        closing ? 'pointer-events-none scale-[1.03] opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      {/* Phase 1: Pure app name splash screen (dissolves smoothly straight into the slideshow) */}
      <div
        aria-hidden={phase !== 'splash'}
        className={`absolute inset-0 z-30 flex items-center justify-center bg-white transition-opacity duration-[1100ms] ease-out ${
          phase === 'splash' ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <span
          className={`font-display text-5xl font-extrabold tracking-tight text-black transition-all duration-[1000ms] ease-out sm:text-6xl ${
            phase === 'splash'
              ? 'scale-100 opacity-100 blur-0'
              : 'scale-125 opacity-0 blur-[6px]'
          }`}
        >
          Casually
        </span>
      </div>

      {/* Phase 2: Sliding images (mounted underneath and gently settle in as the app name dissolves) */}
      <div
        className={`relative h-full w-full overflow-hidden bg-slate-950 transition-all duration-[1100ms] ease-out ${
          phase === 'slideshow'
            ? 'scale-100 opacity-100'
            : 'pointer-events-none scale-[1.06] opacity-100'
        }`}
      >
        {/* Top close bar */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] transition-opacity delay-300 duration-700 ease-out sm:px-6 ${
            phase === 'slideshow' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span className="font-display text-lg font-extrabold tracking-tight text-white drop-shadow">
            Casually
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close slideshow"
            title="Close slideshow"
            className="pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-black/55 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/75 active:scale-95"
          >
            <span>Close</span>
            <X className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </div>

        {/* Sliding track */}
        <div
          className="flex h-full w-full transition-transform duration-700 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {SLIDES.map((slide) => (
            <div key={slide.src} className="relative h-full w-full shrink-0">
              <img
                src={slide.src}
                alt={slide.alt}
                className="h-full w-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/35"
              />
              <div className="absolute inset-x-0 bottom-24 px-5 sm:bottom-28 sm:px-8">
                <div className="mx-auto max-w-2xl">
                  <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow sm:text-4xl">
                    {slide.title}
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">
                    {slide.caption}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Prev / Next arrows */}
        <button
          type="button"
          onClick={() => setIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
          aria-label="Previous slide"
          className="absolute top-1/2 left-3 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/70 active:scale-95 sm:left-5"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setIndex((prev) => (prev + 1) % SLIDES.length)}
          aria-label="Next slide"
          className="absolute top-1/2 right-3 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/70 active:scale-95 sm:right-5"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        {/* Bottom dots + Continue */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:px-8">
          <div className="flex items-center gap-2" role="tablist" aria-label="Slide selector">
            {SLIDES.map((slide, i) => {
              const active = i === index;
              return (
                <button
                  key={slide.title}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Show slide ${i + 1}: ${slide.title}`}
                  onClick={() => setIndex(i)}
                  className={`h-2.5 rounded-full transition-all ${
                    active ? 'w-7 bg-emerald-400' : 'w-2.5 bg-white/55 hover:bg-white/80'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-emerald-600 px-5 text-xs font-semibold text-white shadow-lg transition hover:bg-emerald-700 active:scale-95"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
