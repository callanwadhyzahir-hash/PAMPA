"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { onboardingRegistry, type Tour, type TourStep } from "./onboarding-registry";
import { useOnboardingStorage } from "./onboarding-storage";
import "./tours/getting-started";
import "./tours/public-catalog";
import "./tours/branch-city";
import "./tours/product-variants";
import "./tours/role-homes";
import type { Audience } from "@/lib/permissions";

interface OnboardingContextValue {
  tours: Tour[];
  activeTour: Tour | null;
  currentStep: TourStep | null;
  stepIndex: number;
  stepCount: number;
  statusFor: (tourId: string) => "not_started" | "in_progress" | "completed" | "skipped";
  startTour: (tourId: string) => void;
  next: () => void;
  prev: () => void;
  skip: () => void;
  /** Lets the sidebar's Sheet be opened programmatically when a step's target lives inside it. */
  registerMobileNavOpener: (fn: ((open: boolean) => void) | null) => void;
  openMobileNav: (open: boolean) => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

function inAudience(required: Audience[] | undefined, audiences: Audience[]): boolean {
  return !required || required.every((audience) => audiences.includes(audience));
}

function visibleSteps(tour: Tour, permissions: string[], audiences: Audience[]): TourStep[] {
  return tour.steps.filter(
    (step) => (!step.permission || permissions.includes(step.permission)) && inAudience(step.audience, audiences),
  );
}

export function OnboardingProvider({
  userId,
  permissions,
  audiences: audienceList,
  children,
}: {
  userId: string | null;
  permissions: string[];
  /** See audiencesFor(): decides which welcome tour and which steps apply. */
  audiences: Audience[];
  children: ReactNode;
}) {
  const { progressByTour, loaded, updateProgress } = useOnboardingStorage(userId);
  // The shell rebuilds the array on every render; key it by content so memos stay stable.
  const audienceKey = audienceList.join(",");
  const audiences = useMemo(() => (audienceKey ? (audienceKey.split(",") as Audience[]) : []), [audienceKey]);
  const [activeTourId, setActiveTourId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const mobileNavOpener = useRef<((open: boolean) => void) | null>(null);
  const pathname = usePathname();

  // Only tours this user is actually allowed to see — a tour gated behind a permission the
  // user lacks never appears in the Help Center and never auto-starts for them.
  const tours = useMemo(
    () =>
      Object.values(onboardingRegistry).filter(
        (tour) =>
          (!tour.permission || permissions.includes(tour.permission)) &&
          inAudience(tour.audience, audiences) &&
          visibleSteps(tour, permissions, audiences).length > 0,
      ),
    [audiences, permissions],
  );

  const statusFor = useCallback(
    (tourId: string) => progressByTour[tourId]?.status ?? "not_started",
    [progressByTour],
  );

  const startTour = useCallback(
    (tourId: string) => {
      const tour = onboardingRegistry[tourId];
      if (!tour) return;
      if (tour.permission && !permissions.includes(tour.permission)) return;
      if (!inAudience(tour.audience, audiences)) return;
      setActiveTourId(tourId);
      setStepIndex(0);
      updateProgress(tourId, "in_progress", 0);
    },
    [updateProgress, permissions, audiences],
  );

  const activeTour = activeTourId ? (onboardingRegistry[activeTourId] ?? null) : null;
  const steps = activeTour ? visibleSteps(activeTour, permissions, audiences) : [];
  const currentStep = steps[stepIndex] ?? null;

  const endTour = useCallback(
    (status: "completed" | "skipped") => {
      if (activeTourId) updateProgress(activeTourId, status, stepIndex);
      setActiveTourId(null);
      setStepIndex(0);
    },
    [activeTourId, stepIndex, updateProgress],
  );

  const next = useCallback(() => {
    if (!activeTourId) return;
    if (stepIndex + 1 >= steps.length) {
      endTour("completed");
      return;
    }
    const nextIndex = stepIndex + 1;
    setStepIndex(nextIndex);
    updateProgress(activeTourId, "in_progress", nextIndex);
  }, [activeTourId, steps.length, stepIndex, updateProgress, endTour]);

  const prev = useCallback(() => {
    setStepIndex((index) => Math.max(0, index - 1));
  }, []);

  const skip = useCallback(() => endTour("skipped"), [endTour]);

  const registerMobileNavOpener = useCallback((fn: ((open: boolean) => void) | null) => {
    mobileNavOpener.current = fn;
  }, []);

  const openMobileNav = useCallback((open: boolean) => {
    mobileNavOpener.current?.(open);
  }, []);

  useEffect(() => {
    if (!loaded || activeTourId) return;
    // Welcome tours (one per role home) start once each: a missing record means this user
    // never saw it. Once completed or skipped it is never forced again. Someone with two
    // roles gets the next one after finishing the first.
    const welcome = tours.find((tour) => tour.welcome && !progressByTour[tour.id]);
    if (welcome) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      startTour(welcome.id);
      return;
    }
    // Feature tours opt into a route: the first time a user (who never saw that tour) lands
    // on it, it starts on its own — same "never force it again once resolved" rule as above.
    const contextual = tours.find((tour) => tour.autoStartRoute === pathname && !progressByTour[tour.id]);
    if (contextual) startTour(contextual.id);
  }, [loaded, progressByTour, startTour, tours, pathname, activeTourId]);

  const value: OnboardingContextValue = {
    tours,
    activeTour,
    currentStep,
    stepIndex,
    stepCount: steps.length,
    statusFor,
    startTour,
    next,
    prev,
    skip,
    registerMobileNavOpener,
    openMobileNav,
  };

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (!context) throw new Error("useOnboarding must be used within OnboardingProvider");
  return context;
}
