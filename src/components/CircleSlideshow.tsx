import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';

export interface CircleSlideItem {
  id: string;
  name: string;
  subtitle?: string;
  imageUrl?: string;
  initials: string;
  accentClass?: string;
  isPrivate?: boolean;
  onSelect: () => void;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

interface CircleSlideshowProps {
  ariaLabel: string;
  items: CircleSlideItem[];
  intervalMs?: number;
  columns?: number;
}

export function CircleSlideshow({
  ariaLabel,
  items,
  intervalMs = 2800,
  columns,
}: CircleSlideshowProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, true>>({});

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    return undefined;
  }, []);

  useEffect(() => {
    setActiveIndex((prev) => (items.length === 0 ? 0 : prev >= items.length ? 0 : prev));
  }, [items.length]);

  useEffect(() => {
    const track = trackRef.current;
    const activeEl = itemRefs.current[activeIndex];
    if (!track || !activeEl) return;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const desiredLeft = activeEl.offsetLeft - (track.clientWidth - activeEl.offsetWidth) / 2;
    const targetLeft = Math.max(0, Math.min(maxScroll, desiredLeft));
    track.scrollTo({
      left: targetLeft,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [activeIndex, items.length, reducedMotion]);

  if (items.length === 0) return null;

  if (columns === 4) {
    return (
      <div
        role="region"
        aria-label={ariaLabel}
        className="grid grid-cols-4 gap-x-1.5 gap-y-5 py-3 sm:gap-x-4 sm:gap-y-6"
      >
        {items.map((item) => {
          const imgKey = `${item.id}_${item.imageUrl || ''}`;
          const showImg = Boolean(item.imageUrl && !failedImages[imgKey]);
          return (
            <div
              key={item.id}
              className="flex min-w-0 flex-col items-center text-center"
            >
              <button
                type="button"
                onClick={item.onSelect}
                aria-label={`View ${item.name}`}
                className="group flex w-full flex-col items-center rounded-2xl p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-black sm:p-1"
              >
                <div
                  className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-[3px] border-white text-sm font-bold text-white ring-1 ring-slate-200/80 shadow-[0_12px_26px_-8px_rgba(15,23,42,0.24)] transition-transform duration-300 group-hover:scale-105 group-hover:ring-slate-400 sm:h-24 sm:w-24 sm:border-4 sm:text-lg md:h-28 md:w-28 ${
                    item.accentClass || 'bg-slate-900'
                  }`}
                >
                  {showImg ? (
                    <img
                      src={item.imageUrl}
                      alt={`${item.name} circle`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) =>
                          prev[imgKey] ? prev : { ...prev, [imgKey]: true }
                        )
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{item.initials}</span>
                  )}
                </div>

                <span className="mt-2 line-clamp-2 w-full px-0.5 font-display text-[11px] font-semibold leading-tight text-slate-900 sm:mt-3 sm:px-1 sm:text-sm sm:leading-snug">
                  {item.name}
                </span>

                {item.subtitle && (
                  <span className="mt-0.5 line-clamp-1 w-full px-0.5 text-[10px] font-medium text-slate-600 sm:px-1 sm:text-[11px]">
                    {item.subtitle}
                  </span>
                )}

                {item.isPrivate && (
                  <span className="mt-0.5 flex items-center justify-center gap-0.5 text-[10px] text-slate-500 sm:gap-1 sm:text-[11px]">
                    <Lock className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" />
                    <span className="truncate">Private</span>
                  </span>
                )}
              </button>

              {(item.onAction && item.actionLabel) ||
              (item.onSecondaryAction && item.secondaryActionLabel) ? (
                <div className="mt-1.5 flex w-full flex-col items-center gap-1 sm:mt-2 sm:flex-row sm:justify-center sm:gap-1.5">
                  {item.onAction && item.actionLabel && (
                    <button
                      type="button"
                      onClick={() => item.onAction?.()}
                      className="inline-flex h-7 max-w-full items-center justify-center rounded-lg bg-black px-2 text-[10px] font-semibold whitespace-nowrap text-white shadow-sm transition hover:bg-slate-800 sm:h-8 sm:rounded-xl sm:px-3 sm:text-[11px]"
                    >
                      <span className="truncate">{item.actionLabel}</span>
                    </button>
                  )}
                  {item.onSecondaryAction && item.secondaryActionLabel && (
                    <button
                      type="button"
                      onClick={() => item.onSecondaryAction?.()}
                      className="inline-flex h-7 max-w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-[10px] font-semibold whitespace-nowrap text-slate-900 shadow-xs transition hover:bg-slate-50 sm:h-8 sm:rounded-xl sm:px-3 sm:text-[11px]"
                    >
                      <span className="truncate">{item.secondaryActionLabel}</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  }

  const canSlide = items.length > 1;
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % items.length);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      onTouchCancel={() => setPaused(false)}
      className="relative py-2"
    >
      {canSlide && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label={`Previous in ${ariaLabel}`}
            className="absolute top-[78px] left-1 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 text-slate-900 shadow-md backdrop-blur-sm transition hover:bg-white sm:left-2"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label={`Next in ${ariaLabel}`}
            className="absolute top-[78px] right-1 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 text-slate-900 shadow-md backdrop-blur-sm transition hover:bg-white sm:right-2"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </>
      )}

      <div
        ref={trackRef}
        className={`flex items-start gap-5 overflow-x-auto scroll-smooth px-9 py-6 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          items.length <= 2 ? 'justify-center' : 'justify-start'
        }`}
      >
        {items.map((item, idx) => {
          const isActive = idx === activeIndex;
          const imgKey = `${item.id}_${item.imageUrl || ''}`;
          const showImg = Boolean(item.imageUrl && !failedImages[imgKey]);
          const floatClass =
            !paused && !reducedMotion ? `circle-float-${idx % 4}` : '';
          return (
            <div
              key={item.id}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              className="flex w-[140px] shrink-0 snap-center flex-col items-center text-center sm:w-[156px]"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  item.onSelect();
                }}
                aria-label={`View ${item.name}`}
                className="group flex w-full flex-col items-center rounded-2xl p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-black"
              >
                <div
                  className={`relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white text-lg font-bold text-white transition-all duration-500 sm:h-28 sm:w-28 ${
                    item.accentClass || 'bg-slate-900'
                  } ${
                    isActive
                      ? 'scale-105 ring-2 ring-emerald-600 shadow-[0_18px_36px_-10px_rgba(15,23,42,0.38)]'
                      : 'opacity-95 ring-1 ring-slate-200/80 shadow-[0_12px_26px_-8px_rgba(15,23,42,0.24)] group-hover:scale-105 group-hover:opacity-100 group-hover:ring-slate-400'
                  }`}
                >
                  {showImg ? (
                    <img
                      src={item.imageUrl}
                      alt={`${item.name} circle`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => (prev[imgKey] ? prev : { ...prev, [imgKey]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{item.initials}</span>
                  )}
                </div>

                <span
                  className={`mt-3 line-clamp-2 w-full px-1 font-display text-xs leading-snug sm:text-sm ${
                    isActive ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'
                  }`}
                >
                  {item.name}
                </span>

                {item.isPrivate ? (
                  <span className="mt-0.5 flex items-center justify-center gap-1 text-[11px] text-slate-600">
                    <Lock className="h-3 w-3 shrink-0" />
                    <span>Private profile</span>
                  </span>
                ) : (
                  item.subtitle && (
                    <span className="mt-0.5 line-clamp-1 w-full px-1 text-[11px] text-slate-600">
                      {item.subtitle}
                    </span>
                  )
                )}
              </button>

              {(item.onAction && item.actionLabel) ||
              (item.onSecondaryAction && item.secondaryActionLabel) ? (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                  {item.onAction && item.actionLabel && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveIndex(idx);
                        item.onAction?.();
                      }}
                      className="inline-flex h-9 items-center justify-center rounded-xl bg-black px-3.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-md transition hover:bg-slate-800"
                    >
                      {item.actionLabel}
                    </button>
                  )}
                  {item.onSecondaryAction && item.secondaryActionLabel && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveIndex(idx);
                        item.onSecondaryAction?.();
                      }}
                      className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-300 bg-white px-3.5 text-[11px] font-semibold whitespace-nowrap text-slate-900 shadow-xs transition hover:bg-slate-50"
                    >
                      {item.secondaryActionLabel}
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {canSlide && (
        <div className="mt-1 flex items-center justify-center gap-1.5" aria-label="Slide indicators">
          {items.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show ${item.name}`}
                aria-current={isActive ? 'true' : undefined}
                className={`h-2 rounded-full transition-all duration-300 ${
                  isActive ? 'w-6 bg-black' : 'w-2 bg-slate-400/70 hover:bg-slate-500'
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
