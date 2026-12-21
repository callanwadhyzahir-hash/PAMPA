"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CircleHelp, LoaderCircle, LogOut, Menu, ShieldCheck, ShoppingCart, Sparkles } from "lucide-react";

import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { PampaAiPanel } from "@/components/pampa-ui";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { useAuthSession } from "@/hooks/use-auth-session";
import { useUsdRate } from "@/hooks/use-usd-rate";
import { authService } from "@/services/auth.service";
import type { AuthUser } from "@/types/auth";
import type { NavigationItem } from "@/components/layout/sidebar";
import { OnboardingProvider, useOnboarding } from "@/components/onboarding/onboarding-provider";
import { audiencesFor } from "@/lib/permissions";
import { OnboardingEngine } from "@/components/onboarding/onboarding-engine";
import { HelpCenter } from "@/components/onboarding/help-center";

interface AuthenticatedShellProps {
  children: ReactNode;
  navigation: NavigationItem[];
}

function CompanyBranchContext({ user }: { user: AuthUser }) {
  return (
    <div className="hidden items-center gap-4 border-r border-border pr-4 sm:flex">
      <div className="leading-tight">
        <p className="text-caption uppercase tracking-wide text-muted-foreground">
          Empresa
        </p>
        <p className="text-body-sm font-medium text-foreground">
          {user.company.name}
        </p>
      </div>
      <div className="leading-tight">
        <p className="text-caption uppercase tracking-wide text-muted-foreground">
          Sucursal
        </p>
        <p className="text-body-sm font-medium text-foreground">
          {user.branchId ? "Asignada" : "Todas"}
        </p>
      </div>
    </div>
  );
}

/** Blue-dollar chip with a gradient ring, for shops that price in USD. */
function UsdChip({ user }: { user: AuthUser }) {
  const usd = useUsdRate(user.permissions.includes("apple.devices.read"));
  if (!usd?.blue) return null;
  const className =
    "ring-gradient flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 transition hover:scale-[1.03] sm:gap-2 sm:px-3";
  const content = (
    <>
      <span className="size-1.5 animate-pulse rounded-full bg-[#16a34a]" aria-hidden />
      <span className="hidden font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:inline">
        Blue
      </span>
      <span className="font-mono text-[13px] font-bold tabular-nums text-foreground">
        {new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(usd.blue)}
      </span>
    </>
  );
  // The rate settings page is only in the Apple menu for now.
  return user.company.businessVertical === "APPLE" ? (
    <Link href="/dashboard/apple/exchange-rate" className={className} title="Cotización del dólar blue (venta)">
      {content}
    </Link>
  ) : (
    <span className={className} title="Cotización del dólar blue (venta)">
      {content}
    </span>
  );
}

/** Bridges the mobile nav Sheet's local state to the onboarding engine, so a step targeting
 * the sidebar can open it on mobile without the engine owning shell layout state. */
function MobileNavBridge({ setMobileNavOpen }: { setMobileNavOpen: (open: boolean) => void }) {
  const { registerMobileNavOpener } = useOnboarding();
  useEffect(() => {
    registerMobileNavOpener(setMobileNavOpen);
    return () => registerMobileNavOpener(null);
  }, [registerMobileNavOpener, setMobileNavOpen]);
  return null;
}

const NEW_SALE_HREF = "/dashboard/sales/new";

/** Always-visible "Vender" shortcut (and F2) for anyone allowed to sell. */
function QuickSellButton({ user }: { user: AuthUser }) {
  const router = useRouter();
  const canSell = user.permissions.includes("sales.create");
  useEffect(() => {
    if (!canSell) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "F2") return;
      event.preventDefault();
      router.push(NEW_SALE_HREF);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canSell, router]);
  if (!canSell) return null;
  return (
    <Link
      href={NEW_SALE_HREF}
      title="Nueva venta (F2)"
      aria-label="Nueva venta"
      className={`${buttonVariants({ size: "sm" })} max-sm:size-8 max-sm:px-0`}
    >
      <ShoppingCart className="size-4" aria-hidden />
      <span className="hidden sm:inline">Vender</span>
    </Link>
  );
}

export function AuthenticatedShell({ children, navigation }: AuthenticatedShellProps) {
  const router = useRouter();
  const { user, loading } = useAuthSession();
  useDocumentTitle(navigation);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [helpCenterOpen, setHelpCenterOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      // Keep the page the user was opening (e.g. a repair label QR) so login
      // can send them back there.
      const next = `${window.location.pathname}${window.location.search}`;
      router.replace(next.startsWith("/dashboard/") ? `/login?next=${encodeURIComponent(next)}` : "/login");
    }
  }, [loading, router, user]);

  async function handleLogout() {
    try {
      await authService.logout();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  if (loading || !user) {
    return (
      <main className="grid min-h-screen place-items-center bg-background" aria-live="polite">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          Verificando sesión
        </div>
      </main>
    );
  }

  const offersRepairs =
    user.company.businessProfile?.activity === "SALES_AND_REPAIR";
  const allowedNavigation = navigation.filter(
    (item) =>
      (!item.permission ||
        (Array.isArray(item.permission) ? item.permission : [item.permission]).some((code) => user.permissions.includes(code))) &&
      (!item.vertical ||
        ([] as string[]).concat(item.vertical).includes(user.company.businessVertical)) &&
      (!item.requiresRepairs || offersRepairs),
  );

  return (
    <OnboardingProvider userId={user.id} permissions={user.permissions} audiences={audiencesFor(user)}>
      <MobileNavBridge setMobileNavOpen={setMobileNavOpen} />
      <div className="app-canvas flex min-h-screen bg-background">
      <Sidebar companyName={user.company.name} items={allowedNavigation} className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen" />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          left={
            <>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Abrir navegación"
              >
                <Menu className="size-5" aria-hidden />
              </Button>
              <UsdChip user={user} />
            </>
          }
          right={
            <>
              <QuickSellButton user={user} />
              <CompanyBranchContext user={user} />
              <div className="hidden text-right sm:block" data-tour="topbar-user">
                <p className="text-body-sm font-medium text-foreground">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-caption text-muted-foreground">{user.email}</p>
              </div>
              {user.isPlatformAdmin ? (
                <Link
                  href="/admin"
                  aria-label="Administrar PAMPA"
                  title="Administrar PAMPA"
                  className={buttonVariants({ variant: "ghost", size: "icon" })}
                >
                  <ShieldCheck className="size-4" aria-hidden />
                </Link>
              ) : null}
              {user.permissions.includes("ai.use") ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setAiPanelOpen(true)}
                  aria-label="Abrir PAMPA IA"
                  className="gap-1.5"
                >
                  <Sparkles className="size-4 text-primary" aria-hidden />
                  <span className="hidden sm:inline">PAMPA IA</span>
                </Button>
              ) : null}
              <ThemeToggle />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setHelpCenterOpen(true)}
                aria-label="Ver tutorial"
                data-tour="help-center-trigger"
              >
                <CircleHelp className="size-4" aria-hidden />
              </Button>
              <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Cerrar sesión">
                <LogOut className="size-4" aria-hidden />
              </Button>
            </>
          }
        />
        <div className="flex-1">{children}</div>
      </div>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-72 border-sidebar-border bg-sidebar p-0 sm:max-w-xs">
          <SheetHeader className="sr-only">
            <SheetTitle>Navegación</SheetTitle>
          </SheetHeader>
          <Sidebar companyName={user.company.name}
            items={allowedNavigation}
            className="h-full w-full border-r-0"
            onNavigate={() => setMobileNavOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <PampaAiPanel open={aiPanelOpen} onOpenChange={setAiPanelOpen} />
      <OnboardingEngine />
      <HelpCenter open={helpCenterOpen} onOpenChange={setHelpCenterOpen} />
      </div>
    </OnboardingProvider>
  );
}
