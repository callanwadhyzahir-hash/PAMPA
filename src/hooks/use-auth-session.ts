"use client";

import { useEffect, useState } from "react";

import { ApiError } from "@/services/api";
import { authService } from "@/services/auth.service";
import type { AuthUser } from "@/types/auth";

const RETRY_MS = [2_000, 5_000, 15_000];

let pending: Promise<AuthUser> | null = null;

/** The shell and the page ask at the same time: share one request. */
function loadCurrentUser() {
  pending ??= authService.getCurrentUser().finally(() => {
    pending = null;
  });
  return pending;
}

function isSignedOut(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export function useAuthSession() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    function load(attempt: number) {
      loadCurrentUser()
        .then((currentUser) => {
          if (!active) return;
          setUser(currentUser);
          setLoading(false);
        })
        .catch((error: unknown) => {
          if (!active) return;
          if (isSignedOut(error)) {
            setUser(null);
            setLoading(false);
            return;
          }
          // Offline or the server is restarting: keep the session and retry.
          timer = window.setTimeout(
            () => load(attempt + 1),
            RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)],
          );
        });
    }
    load(0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  return { user, loading };
}
