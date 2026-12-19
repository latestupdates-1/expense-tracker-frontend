"use client";

import { useEffect, useState } from "react";

/**
 * Timestamp-based countdown. Remaining time is always derived from the
 * deadline (never by decrementing a counter), so throttled background tabs
 * catch up as soon as they tick or become visible again.
 */
export interface Countdown {
  deadline: number;
  startedAt: number;
  initialSeconds: number;
}

export function createCountdown(seconds: number): Countdown | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const initialSeconds = Math.max(1, Math.ceil(seconds));
  const startedAt = Date.now();
  return {
    deadline: startedAt + initialSeconds * 1000,
    startedAt,
    initialSeconds,
  };
}

/** Remaining whole seconds (rounded up) until `countdown` expires; 0 when elapsed. */
export function useRemainingSeconds(countdown: Countdown | null): number {
  const [now, setNow] = useState(0);
  const active = countdown !== null;

  useEffect(() => {
    if (!active) return;
    const update = () => setNow(Date.now());
    const initial = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 250);
    const onVisibility = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", update);
    };
  }, [active]);

  if (!countdown) return 0;
  const current = Math.max(now, countdown.startedAt);
  const remaining = Math.ceil((countdown.deadline - current) / 1000);
  return Math.max(0, Math.min(countdown.initialSeconds, remaining));
}

/** Formats seconds as `m:ss` (for example `0:42`, `1:05`). */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Wait wording used in rate-limit messages: `m:ss` only when under two minutes,
 * otherwise "about {n} minutes".
 */
export function formatWaitVisible(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  if (safe >= 120) {
    const minutes = Math.ceil(safe / 60);
    return `about ${minutes} minutes`;
  }
  return formatClock(safe);
}

/** Spoken version of the initial wait, used once so ticking never re-announces. */
export function formatWaitSpoken(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  if (safe >= 120) {
    const minutes = Math.ceil(safe / 60);
    return `about ${minutes} minutes`;
  }
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  if (minutes === 0) {
    return `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
  }
  if (seconds === 0) {
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  }
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ${seconds} ${
    seconds === 1 ? "second" : "seconds"
  }`;
}
