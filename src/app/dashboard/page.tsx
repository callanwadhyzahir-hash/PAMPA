"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  ShoppingCart,
  Users,
  ArrowRight,
} from "lucide-react";

import { HeroMetrics, SalesHero } from "@/components/dashboard/sales-hero";
import { SectionTitle } from "@/components/dashboard/section-title";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState, LoadingState, ProductImage } from "@/components/pampa-ui";
import { SetupChecklist } from "@/components/onboarding/setup-checklist";
import { AppleOverview } from "@/components/apple/apple-overview";
import { RepairsOverview } from "@/components/repairs/repairs-overview";
import { StaffHome } from "@/components/home/staff-home";
import { canSeeCosts } from "@/lib/permissions";
import { useAuthSession } from "@/hooks/use-auth-session";
import { useUsdRate } from "@/hooks/use-usd-rate";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  analyticsService,
  type DashboardMetrics,
} from "@/services/analytics.service";
import { branchesService } from "@/services/administration/branches.service";
import type { BranchDetail } from "@/services/administration/types";
import { saleStatusLabel } from "@/lib/sales-presentation";
import { movementTypeLabel } from "@/lib/labels";

export default function DashboardPage() {
  const { user } = useAuthSession();
  const isApple = user?.company.businessVertical === "APPLE";
  const isAndroid = user?.company.businessVertical === "ANDROID";
  // Business-wide metrics are owner-only (costs.read); staff get their role home.
  const canSeeSales = canSeeCosts(user);
  const canSeeDevices = user?.permissions.includes("apple.devices.read") ?? false;
  const [range, setRange] = useState("month");
  const [branchId, setBranchId] = useState("");
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const usd = useUsdRate(canSeeSales && canSeeDevices);
  const monthName = new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date());

  const load = useCallback(async () => {
    if (!canSeeSales) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setMetrics(
        await analyticsService.dashboard(range, branchId || undefined),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo cargar el dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, [branchId, canSeeSales, range]);

  useEffect(() => {
    branchesService
      .list()
      .then(setBranches)
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    // The async loader owns loading and error transitions for each filter change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!user) return <LoadingState label="Cargando" />;
  if (!canSeeSales) return <StaffHome user={user} />;

  return (
    <PageContainer className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <SectionTitle
          size="page"
          eyebrow={user.company.name}
          title="Dashboard"
          description={`Cómo viene ${monthName}`}
        />
        <div className="flex flex-wrap gap-2">
          <select
            className="h-10 rounded-full border border-black/10 bg-card px-4 text-[13px] font-semibold text-foreground shadow-[0_1px_2px_rgb(23_25_35/5%)] dark:border-border"
            value={range}
            onChange={(event) => setRange(event.target.value)}
            aria-label="Período"
          >
            <option value="today">Hoy</option>
            <option value="7d">Últimos 7 días</option>
            <option value="month">Este mes</option>
          </select>
          <select
            className="h-10 rounded-full border border-black/10 bg-card px-4 text-[13px] font-semibold text-foreground shadow-[0_1px_2px_rgb(23_25_35/5%)] dark:border-border"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            aria-label="Sucursal"
          >
            <option value="">Todas las sucursales</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {metrics && !loading ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <SalesHero
            salesMonth={Number(metrics.salesMonth)}
            collected={Number(metrics.collected)}
            salesCount={metrics.salesCount}
            usd={usd}
          />
          <HeroMetrics
            rows={[
              {
                label: "Ventas del período",
                hint: `${metrics.salesCount} ${metrics.salesCount === 1 ? "venta" : "ventas"} · hoy ${currency(metrics.salesToday)}`,
                value: currency(metrics.salesPeriod),
                tone: "info",
              },
              { label: "Cobrado", hint: "Pagos registrados en el período", value: currency(metrics.collected), tone: "success" },
              {
                label: "Pendiente de cobro",
                hint: "Saldo de ventas confirmadas",
                value: currency(metrics.pending),
                tone: Number(metrics.pending) > 0 ? "warning" : "default",
              },
            ]}
          />
        </div>
      ) : null}

      {isApple && canSeeDevices ? (
        <AppleOverview
          offersRepairs={user?.company.businessProfile?.activity === "SALES_AND_REPAIR"}
        />
      ) : null}
      {isAndroid && canSeeDevices ? <RepairsOverview /> : null}

      {loading ? <LoadingState label="Actualizando indicadores" /> : null}
      {error ? (
        <ErrorState
          title="No se pudo cargar el dashboard"
          description={error}
        />
      ) : null}

      {metrics && !loading ? (
        <>
          <section className="rounded-sm border border-border bg-card">
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <SectionTitle eyebrow="Herramientas" title="Acciones rápidas" />
                <p className="mt-1 text-body-sm text-muted-foreground">
                  Empezá por una tarea frecuente. Los indicadores de abajo se actualizan con cada operación confirmada.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="default" render={<Link href="/dashboard/products" />}>
                  Nuevo producto
                </Button>
                <Button variant="default" render={<Link href="/dashboard/clients" />}>
                  Nuevo cliente
                </Button>
                <Button variant="outline" render={<Link href="/dashboard/products" />}>
                  Revisar inventario
                  {metrics.lowStock > 0 ? (
                    <span className="text-warning">({metrics.lowStock})</span>
                  ) : null}
                </Button>
                <Button variant="lime" render={<Link href="/dashboard/sales/new" />}>
                  Registrar venta <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          </section>

          <SetupChecklist />

          <section className="space-y-4" data-tour="dashboard-summary">
            <SectionTitle eyebrow="Indicadores" title="Estado operativo del período" />
            <div className="rise-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Ventas de hoy"
                value={currency(metrics.salesToday)}
                detail={`${metrics.salesTodayCount} ${metrics.salesTodayCount === 1 ? 'venta' : 'ventas'} hoy`}
                icon={<ShoppingCart />}
                accent="blue"
              />
              <StatCard
                label="Clientes activos"
                value={metrics.activeClients.toString()}
                detail={`${metrics.activeBranches} sucursales activas`}
                icon={<Users />}
                accent="violet"
              />
              <StatCard
                label="Stock bajo"
                value={metrics.lowStock.toString()}
                detail="En mínimo o por debajo"
                icon={<Boxes />}
                accent="teal"
                tone={metrics.lowStock > 0 ? "warning" : "neutral"}
              />
              <StatCard
                label="Sin stock"
                value={metrics.outOfStock.toString()}
                detail="Productos activos sin existencias"
                icon={<Boxes />}
                accent="green"
                tone={metrics.outOfStock > 0 ? "destructive" : "neutral"}
              />
            </div>
          </section>

          <section className="space-y-4">
            <SectionTitle eyebrow="Actividad" title="Actividad reciente" />
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Ventas recientes</CardTitle>
                </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Venta</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {metrics.recentSales.map((sale) => (
                      <TableRow key={sale.id}>
                        <TableCell>
                          <Link
                            className="font-medium hover:underline"
                            href={`/dashboard/sales/${sale.id}`}
                          >
                            VTA-{sale.sale_number.toString().padStart(8, "0")}
                          </Link>
                        </TableCell>
                        <TableCell>{clientName(sale.client)}</TableCell>
                        <TableCell>
                          <Badge variant="info">
                            {saleStatusLabel(sale.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {currency(sale.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {metrics.recentSales.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="py-8 text-center text-muted-foreground"
                        >
                          Todavía no hay ventas.
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Movimientos recientes</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead>Depósito</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead className="text-right">Cantidad</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {metrics.recentMovements.map((movement) => (
                      <TableRow key={movement.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <ProductImage
                              src={movement.product.image_url}
                              alt={movement.product.name}
                              size="xs"
                            />
                            {movement.product.name}
                          </div>
                        </TableCell>
                        <TableCell>{movement.warehouse.name}</TableCell>
                        <TableCell>
                          {movementTypeLabel(movement.movement_type)}
                        </TableCell>
                        <TableCell className="text-right">
                          {movement.quantity}
                        </TableCell>
                      </TableRow>
                    ))}
                    {metrics.recentMovements.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="py-8 text-center text-muted-foreground"
                        >
                          Todavía no hay movimientos.
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            </div>
          </section>
        </>
      ) : null}
    </PageContainer>
  );
}

function currency(value: string) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format(Number(value));
}

function clientName(client: DashboardMetrics["recentSales"][number]["client"]) {
  if (!client) return "Consumidor final";
  return (
    client.business_name ||
    [client.first_name, client.last_name].filter(Boolean).join(" ") ||
    "Consumidor final"
  );
}
