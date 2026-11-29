// src/components/SessionExpiryGuard.tsx
//
// Signs the user out after 5 minutes of inactivity (AFK), and warns them first.
//
//   0:00 - 4:00 idle   nothing happens
//   4:00 idle          a warning appears with a 60 second countdown and two buttons:
//                      "Stay signed in" (restarts the 5 minutes) and "Sign out now".
//                      The browser tab title also changes to "Session expiring (0:45) - Aura",
//                      so someone working in another tab or window sees it.
//   5:00 idle          the user is signed out and sent to /signin?reason=expired
//
// "Activity" = moving the mouse, clicking, typing, scrolling or touching the screen.
// While the warning is open only its buttons count, so a bumped mouse does not hide it.
//
// The idle time is measured with timestamps, not a countdown that runs in the page, so it
// stays correct when the tab is in the background or the computer sleeps. The last-activity
// time lives in sessionStorage, which means refreshing the page does not give extra time and
// closing the tab still ends the session (lib/auth.ts keeps the access token there too).
//
// Mount it ONCE in the root layout (it renders nothing while signed out).

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clearSession } from '@/lib/auth';

// Change these two numbers to change the timing.
const IDLE_LIMIT_MS = 5 * 60 * 1000; // sign out after 5 minutes without activity
const WARNING_MS = 60 * 1000; // show the warning for the last 60 seconds

// Same key lib/auth.ts uses for the access token.
const ACCESS_TOKEN_KEY = 'aura_access_token';
const LAST_ACTIVITY_KEY = 'aura_last_activity';

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'wheel'] as const;

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;

function readStorage(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null; // storage blocked: nothing to guard
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function removeStorage(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export default function SessionExpiryGuard() {
  const router = useRouter();
  // Seconds left while the warning is showing; null = no warning.
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const warningOpen = useRef(false);
  const tokenRef = useRef<string | null>(null);
  const lastWriteRef = useRef(0);
  const originalTitle = useRef<string | null>(null);
  const stayButtonRef = useRef<HTMLButtonElement>(null);

  const restoreTitle = useCallback(() => {
    if (originalTitle.current !== null) {
      document.title = originalTitle.current;
      originalTitle.current = null;
    }
  }, []);

  const closeWarning = useCallback(() => {
    warningOpen.current = false;
    setSecondsLeft(null);
    restoreTitle();
  }, [restoreTitle]);

  const markActive = useCallback(() => {
    const now = Date.now();
    lastWriteRef.current = now;
    writeStorage(LAST_ACTIVITY_KEY, String(now));
  }, []);

  const endSession = useCallback(() => {
    closeWarning();
    removeStorage(LAST_ACTIVITY_KEY);
    tokenRef.current = null;
    clearSession();
    router.replace('/signin?reason=expired');
  }, [closeWarning, router]);

  const staySignedIn = useCallback(() => {
    markActive();
    closeWarning();
  }, [markActive, closeWarning]);

  useEffect(() => {
    // Runs every second, and again when the tab becomes visible or focused.
    const tick = () => {
      const token = readStorage(ACCESS_TOKEN_KEY);

      // Signed out: nothing to guard.
      if (!token) {
        tokenRef.current = null;
        if (warningOpen.current) closeWarning();
        return;
      }

      // First time we see a token (just signed in, or page just loaded): that counts as
      // activity, so an old timestamp from an earlier session can't sign the user out.
      if (tokenRef.current === null) markActive();
      tokenRef.current = token;

      let last = Number(readStorage(LAST_ACTIVITY_KEY));
      if (!last) {
        markActive();
        last = lastWriteRef.current;
      }

      const left = last + IDLE_LIMIT_MS - Date.now();

      if (left <= 0) {
        endSession();
        return;
      }

      if (left <= WARNING_MS) {
        const seconds = Math.ceil(left / 1000);
        if (!warningOpen.current) {
          warningOpen.current = true;
          originalTitle.current = document.title;
        }
        setSecondsLeft(seconds);
        // Visible on the browser tab even when the user is on another tab.
        document.title = `Session expiring (${formatTime(seconds)}) - Aura`;
      } else if (warningOpen.current) {
        closeWarning();
      }
    };

    const onActivity = () => {
      if (warningOpen.current) return; // during the warning only its buttons count
      if (!tokenRef.current) return; // signed out
      if (Date.now() - lastWriteRef.current < 1000) return; // write at most once a second
      markActive();
    };

    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    ACTIVITY_EVENTS.forEach((name) =>
      window.addEventListener(name, onActivity, { passive: true, capture: true })
    );

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
      ACTIVITY_EVENTS.forEach((name) =>
        window.removeEventListener(name, onActivity, { capture: true })
      );
      restoreTitle();
    };
  }, [closeWarning, endSession, markActive, restoreTitle]);

  // Put keyboard focus on "Stay signed in" when the warning opens.
  const warningVisible = secondsLeft !== null;
  useEffect(() => {
    if (warningVisible) stayButtonRef.current?.focus();
  }, [warningVisible]);

  if (secondsLeft === null) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 px-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="session-expiry-title"
        aria-describedby="session-expiry-text"
        className="w-full max-w-[400px] rounded-2xl bg-white p-6 text-center shadow-xl"
      >
        <h2 id="session-expiry-title" className="text-[20px] font-bold text-[#111827]">
          Your session is about to expire
        </h2>
        <p id="session-expiry-text" className="mt-2 text-[14px] leading-[1.45] text-[#4b5563]">
          You have been inactive for a while. For your security you will be signed out automatically
          when the timer reaches 0:00.
        </p>
        <p className="mt-3 text-[32px] font-extrabold tabular-nums text-[#7c3aed]">
          {formatTime(secondsLeft)}
        </p>
        <div className="mt-5 flex w-full gap-3">
          <button
            type="button"
            onClick={endSession}
            className="flex-1 rounded-full border border-[#e5e7eb] bg-white px-4 py-[10px] text-[14px] font-semibold text-[#4b5563] hover:bg-[#f9fafb]"
          >
            Sign out now
          </button>
          <button
            ref={stayButtonRef}
            type="button"
            onClick={staySignedIn}
            className="flex-1 rounded-full bg-[linear-gradient(90deg,#7c3aed_0%,#a78bfa_60%,#06b6d4_100%)] px-4 py-[10px] text-[14px] font-bold text-white shadow-[0_8px_12px_rgba(124,58,237,0.2)] hover:brightness-105 active:brightness-95"
          >
            Stay signed in
          </button>
        </div>
      </div>
    </div>
  );
}