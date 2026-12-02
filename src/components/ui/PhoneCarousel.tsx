"use client";

import {
  type KeyboardEvent,
  type PointerEvent,
  type TransitionEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { workData } from "@/data/work";
import PhoneFrame from "./PhoneFrame";

interface PhoneCarouselProps {
  projectName: string;
  screens: string[];
  screenAlts?: string[];
  className?: string;
}

export default function PhoneCarousel({
  projectName,
  screens,
  screenAlts,
  className = "",
}: PhoneCarouselProps) {
  const count = screens.length;
  const isLoop = count > 1;
  const [trackIndex, setTrackIndex] = useState(isLoop ? 1 : 0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const trackIndexRef = useRef(isLoop ? 1 : 0);
  const frameRef = useRef(0);
  const wrapTimerRef = useRef<number | null>(null);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startTime: 0,
    rawDx: 0,
    offsetPx: 0,
    axis: null as "x" | "y" | null,
  });

  const realIndex = isLoop
    ? (((trackIndex - 1) % count) + count) % count
    : 0;

  const clearWrapTimer = useCallback(() => {
    if (wrapTimerRef.current !== null) {
      window.clearTimeout(wrapTimerRef.current);
      wrapTimerRef.current = null;
    }
  }, []);

  const snapToTrackIndex = useCallback(
    (nextIndex: number) => {
      clearWrapTimer();
      trackIndexRef.current = nextIndex;
      const track = trackRef.current;
      if (track) {
        track.dataset.instant = "true";
        track.style.transform = `translate3d(${-nextIndex * 100}%, 0, 0)`;
        void track.offsetWidth;
        delete track.dataset.instant;
      }
      setTrackIndex(nextIndex);
    },
    [clearWrapTimer]
  );

  const normalizeCloneIfNeeded = useCallback((): number => {
    const current = trackIndexRef.current;
    if (!isLoop) return 0;
    if (current === 0) {
      snapToTrackIndex(count);
      return count;
    }
    if (current === count + 1) {
      snapToTrackIndex(1);
      return 1;
    }
    return current;
  }, [count, isLoop, snapToTrackIndex]);

  const animateToTrackIndex = useCallback(
    (nextIndex: number) => {
      clearWrapTimer();

      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (isLoop && reducedMotion) {
        const wrapped =
          nextIndex === 0 ? count : nextIndex === count + 1 ? 1 : nextIndex;
        snapToTrackIndex(wrapped);
        return;
      }

      trackIndexRef.current = nextIndex;
      const track = trackRef.current;
      if (track) {
        delete track.dataset.instant;
        track.style.transform = `translate3d(${-nextIndex * 100}%, 0, 0)`;
      }
      setTrackIndex(nextIndex);

      if (isLoop && (nextIndex === 0 || nextIndex === count + 1)) {
        wrapTimerRef.current = window.setTimeout(() => {
          wrapTimerRef.current = null;
          if (trackIndexRef.current === 0) {
            snapToTrackIndex(count);
          } else if (trackIndexRef.current === count + 1) {
            snapToTrackIndex(1);
          }
        }, 480);
      }
    },
    [clearWrapTimer, count, isLoop, snapToTrackIndex]
  );

  useEffect(() => {
    return () => {
      cancelAnimationFrame(frameRef.current);
      clearWrapTimer();
    };
  }, [clearWrapTimer]);

  const step = useCallback(
    (delta: number) => {
      if (!isLoop) return;
      const base = normalizeCloneIfNeeded();
      const target = Math.max(0, Math.min(count + 1, base + delta));
      animateToTrackIndex(target);
    },
    [animateToTrackIndex, count, isLoop, normalizeCloneIfNeeded]
  );

  const goToReal = useCallback(
    (targetRealIndex: number) => {
      if (!isLoop) return;
      normalizeCloneIfNeeded();
      const clamped = Math.max(0, Math.min(count - 1, targetRealIndex));
      animateToTrackIndex(clamped + 1);
    },
    [animateToTrackIndex, count, isLoop, normalizeCloneIfNeeded]
  );

  const handleTransitionEnd = (e: TransitionEvent<HTMLDivElement>) => {
    if (!isLoop || e.target !== trackRef.current || e.propertyName !== "transform") {
      return;
    }
    if (trackIndexRef.current === 0) {
      snapToTrackIndex(count);
    } else if (trackIndexRef.current === count + 1) {
      snapToTrackIndex(1);
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!isLoop) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    normalizeCloneIfNeeded();

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      rawDx: 0,
      offsetPx: 0,
      axis: null,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (drag.axis === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dx) >= Math.abs(dy)) {
        drag.axis = "x";
        viewportRef.current?.setPointerCapture(e.pointerId);
        if (trackRef.current) {
          trackRef.current.dataset.dragging = "true";
        }
      } else {
        drag.axis = "y";
        drag.active = false;
        return;
      }
    }

    if (drag.axis !== "x") return;

    const maxDrag = viewportRef.current?.clientWidth || 320;
    drag.rawDx = dx;
    drag.offsetPx = Math.max(-maxDrag, Math.min(maxDrag, dx));

    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const track = trackRef.current;
      if (!track || !dragRef.current.active) return;
      const baseIndex = trackIndexRef.current;
      track.style.transform = `translate3d(calc(${-baseIndex * 100}% + ${dragRef.current.offsetPx.toFixed(1)}px), 0, 0)`;
    });
  };

  const finishDrag = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;

    const wasHorizontal = drag.axis === "x";
    const dx = drag.rawDx;
    const elapsed = Math.max(1, performance.now() - drag.startTime);

    drag.active = false;
    drag.axis = null;
    drag.rawDx = 0;
    drag.offsetPx = 0;

    if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
      viewportRef.current.releasePointerCapture(e.pointerId);
    }

    const track = trackRef.current;
    if (track) {
      delete track.dataset.dragging;
    }

    if (!wasHorizontal) return;

    const width = viewportRef.current?.clientWidth || 300;
    const distanceThreshold = Math.min(width * 0.18, 60);
    const isQuickFlick = elapsed < 300 && Math.abs(dx) > 22;

    if (!cancelled && (Math.abs(dx) > distanceThreshold || isQuickFlick)) {
      if (dx < 0) {
        step(1);
        return;
      }
      if (dx > 0) {
        step(-1);
        return;
      }
    }

    animateToTrackIndex(trackIndexRef.current);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isLoop) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    }
  };

  const altFor = (idx: number) =>
    screenAlts?.[idx] ?? `${projectName} ${workData.screenLabel} ${idx + 1}`;

  const renderedSlides = isLoop
    ? [
        { key: `clone-last-${screens[count - 1]}`, src: screens[count - 1], alt: altFor(count - 1), index: 0 },
        ...screens.map((src, idx) => ({
          key: src,
          src,
          alt: altFor(idx),
          index: idx + 1,
        })),
        { key: `clone-first-${screens[0]}`, src: screens[0], alt: altFor(0), index: count + 1 },
      ]
    : screens.map((src, idx) => ({
        key: src,
        src,
        alt: altFor(idx),
        index: idx,
      }));

  return (
    <div
      className={`phone-carousel ${className}`.trim()}
      role="region"
      aria-label={`${projectName} ${workData.screensLabel}`}
      onKeyDown={handleKeyDown}
    >
      <div className="relative z-[1]">
        {isLoop && (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={workData.prevScreenAriaLabel}
              className="absolute left-0 top-1/2 z-10 inline-flex h-[38px] w-[38px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-bg/75 text-ink backdrop-blur-sm transition-colors hover:border-signal hover:text-signal"
            >
              <svg
                viewBox="0 0 16 16"
                aria-hidden="true"
                className="h-[15px] w-[15px] fill-none stroke-current"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10 3.5L5.5 8L10 12.5" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => step(1)}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={workData.nextScreenAriaLabel}
              className="absolute right-0 top-1/2 z-10 inline-flex h-[38px] w-[38px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-bg/75 text-ink backdrop-blur-sm transition-colors hover:border-signal hover:text-signal"
            >
              <svg
                viewBox="0 0 16 16"
                aria-hidden="true"
                className="h-[15px] w-[15px] fill-none stroke-current"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 3.5L10.5 8L6 12.5" />
              </svg>
            </button>
          </>
        )}

        <div
          ref={viewportRef}
          tabIndex={isLoop ? 0 : undefined}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          className={`phone-carousel-viewport overflow-hidden select-none ${
            isLoop ? "cursor-grab active:cursor-grabbing" : ""
          }`}
        >
          <div
            ref={trackRef}
            data-loop={isLoop ? "true" : undefined}
            onTransitionEnd={handleTransitionEnd}
            className="phone-carousel-track flex"
          >
            {count === 0 ? (
              <div className="flex w-full flex-none justify-center px-[44px] py-[18px]">
                <PhoneFrame
                  alt={`${projectName} — ${workData.emptyScreensText}`}
                  emptyText={workData.emptyScreensText}
                  sizes="(max-width: 860px) 190px, 232px"
                />
              </div>
            ) : (
              renderedSlides.map((slide) => (
                <div
                  key={slide.key}
                  aria-hidden={slide.index !== trackIndex}
                  className="flex w-full flex-none justify-center px-[44px] py-[18px]"
                >
                  <PhoneFrame
                    src={slide.src}
                    alt={slide.alt}
                    emptyText={workData.emptyScreensText}
                    eager
                    sizes="(max-width: 480px) 180px, (max-width: 860px) 210px, 240px"
                  />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {isLoop && (
        <div
          aria-label={workData.screenPaginationAriaLabel}
          className="relative z-[1] mt-[6px] flex items-center justify-center gap-[4px]"
        >
          {screens.map((src, idx) => {
            const isActive = idx === realIndex;
            return (
              <button
                key={src}
                type="button"
                onClick={() => goToReal(idx)}
                aria-label={`${workData.goToScreenLabel} ${idx + 1}`}
                aria-current={isActive ? "true" : undefined}
                className="inline-flex h-[28px] cursor-pointer items-center justify-center border-0 bg-transparent px-[5px]"
              >
                <span
                  aria-hidden="true"
                  className={`block h-[7px] rounded-full transition-all duration-300 ${
                    isActive
                      ? "w-[22px] bg-signal"
                      : "w-[7px] bg-white/25 hover:bg-white/45"
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
