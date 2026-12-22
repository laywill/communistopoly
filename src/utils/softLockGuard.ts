// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

/**
 * Marker on every warning a soft-lock safety net logs. The safety nets keep the
 * game playable, but each time one fires there is a real bug upstream: the
 * play-test harness (`npm run playtest`) fails any game whose console shows it.
 */
export const SOFT_LOCK_GUARD_TAG = '[soft-lock guard]'

/** Logs that a soft-lock safety net had to step in, so the bug behind it stays visible. */
export function warnSoftLockGuard (detail: string): void {
  console.warn(`${SOFT_LOCK_GUARD_TAG} ${detail}`)
}
