"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Banknote,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  Contact,
  GitBranch,
  LayoutDashboard,
  MessageCircle,
  Package,
  PackageSearch,
  Plug,
  DollarSign,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Cable,
  Wrench,
  Sparkles,
  Store,
  Tags,
  Users,
  PackagePlus,
  ShoppingBasket,
  ClipboardList,
  Truck,
  Warehouse,
} from "lucide-react";

import { AuthenticatedShell } from "@/components/auth/authenticated-shell";
import type { NavigationItem } from "@/components/layout/sidebar";
import { agentsInboxService } from "@/services/agents/agents-inbox.service";
import { catalogOrdersService } from "@/services/commercial/catalog-orders.service";

const navigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    section: "General",
  },
  {
    label: "Nueva venta",
    href: "/dashboard/sales/new",
    icon: ShoppingCart,
    permission: "sales.create",
    section: "General",
  },
  {
    label: "Órdenes de servicio",
    href: "/dashboard/repairs",
    icon: Wrench,
    permission: "apple.repairs.read",
    section: "Servicio técnico",
    vertical: ["APPLE", "ANDROID"],
    requiresRepairs: true,
  },
  {
    label: "Vender equipo",
    href: "/dashboard/apple/sell",
    icon: ShoppingCart,
    permission: "sales.create",
    section: "Apple",
    vertical: "APPLE",
  },
  {
    label: "Equipos",
    href: "/dashboard/apple/devices",
    icon: Smartphone,
    permission: "apple.devices.read",
    section: "Apple",
    vertical: "APPLE",
  },
  {
    label: "Accesorios Apple",
    href: "/dashboard/apple/accessories",
    icon: Cable,
    permission: "products.create",
    section: "Apple",
    vertical: "APPLE",
  },
  {
    label: "Garantías",
    href: "/dashboard/apple/warranties",
    icon: ShieldCheck,
    permission: "apple.devices.read",
    section: "Apple",
    vertical: "APPLE",
  },
  {
    label: "Consulta IMEI",
    href: "/dashboard/apple/lookup",
    icon: ScanSearch,
    permission: "apple.devices.read",
    section: "Apple",
    vertical: "APPLE",
  },
  {
    label: "Verificar IMEI robado",
    href: "/dashboard/apple/imei-check",
    icon: ShieldAlert,
    permission: "apple.devices.read",
    section: "Apple",
    vertical: ["APPLE", "ANDROID"],
  },
  {
    label: "Cotización dólar",
    href: "/dashboard/apple/exchange-rate",
    icon: DollarSign,
    permission: "apple.devices.read",
    section: "Apple",
    vertical: "APPLE",
  },
  {
    label: "Mi empresa",
    href: "/dashboard/companies",
    icon: Building2,
    permission: "companies.read",
    section: "Organización",
  },
  {
    label: "Sucursales",
    href: "/dashboard/branches",
    icon: GitBranch,
    permission: "branches.read",
    section: "Organización",
  },
  {
    label: "Usuarios",
    href: "/dashboard/users",
    icon: Users,
    permission: "users.read",
    section: "Organización",
  },
  {
    label: "Roles",
    href: "/dashboard/roles",
    icon: ShieldCheck,
    permission: "roles.read",
    section: "Organización",
  },
  {
    label: "Categorías",
    href: "/dashboard/product-categories",
    icon: Tags,
    permission: "product_categories.read",
    section: "Catálogo",
  },
  {
    label: "Productos",
    href: "/dashboard/products",
    icon: Package,
    permission: "products.read",
    section: "Catálogo",
  },
  {
    label: "Catálogo público",
    href: "/dashboard/catalog",
    icon: Store,
    permission: "catalog.read",
    section: "Catálogo",
  },
  {
    label: "Depósitos",
    href: "/dashboard/warehouses",
    icon: Warehouse,
    permission: "warehouses.read",
    section: "Inventario",
  },
  {
    label: "Ingresos",
    href: "/dashboard/stock/receipts",
    icon: PackagePlus,
    permission: ["stock.receive", "stock.adjust", "stock_movements.read"],
    section: "Inventario",
  },
  {
    label: "Para pedir",
    href: "/dashboard/stock/reorder",
    icon: ShoppingBasket,
    permission: ["stock.receive", "stock.adjust"],
    section: "Inventario",
  },
  {
    label: "Pedidos",
    href: "/dashboard/stock/orders",
    icon: ClipboardList,
    permission: ["stock.receive", "stock.adjust"],
    section: "Inventario",
  },
  {
    label: "Proveedores",
    href: "/dashboard/suppliers",
    icon: Truck,
    permission: ["stock.receive", "stock.adjust"],
    section: "Inventario",
  },
  {
    label: "Carga inteligente",
    href: "/dashboard/inventory/smart-import",
    icon: Sparkles,
    permission: "products.create",
    section: "Inventario",
  },
  {
    label: "Movimientos",
    href: "/dashboard/stock/movements",
    icon: ArrowLeftRight,
    permission: "stock_movements.read",
    section: "Inventario",
  },
  {
    label: "Clientes",
    href: "/dashboard/clients",
    icon: Contact,
    permission: "clients.read",
    section: "Comercial",
  },
  {
    label: "Ventas",
    href: "/dashboard/sales",
    icon: ShoppingCart,
    permission: "sales.read",
    section: "Comercial",
  },
  {
    label: "Venta mayorista",
    href: "/dashboard/wholesale",
    icon: Boxes,
    permission: "sales.read",
    section: "Comercial",
  },
  {
    label: "Pagos",
    href: "/dashboard/payments",
    icon: Banknote,
    permission: "payments.read",
    section: "Comercial",
  },
  {
    label: "Pedidos del catálogo",
    href: "/dashboard/catalog-orders",
    icon: PackageSearch,
    permission: "catalog_orders.read",
    section: "Comercial",
  },
  {
    label: "Asistente virtual",
    href: "/dashboard/whatsapp",
    icon: MessageCircle,
    permission: "agents.inbox",
    section: "Comercial",
  },
  {
    label: "Reportes",
    href: "/dashboard/reports",
    icon: ChartNoAxesCombined,
    permission: "costs.read",
    section: "Análisis",
  },
  {
    label: "Mercado Libre",
    href: "/dashboard/integrations/mercadolibre",
    icon: Plug,
    permission: "integrations.mercadolibre.read",
    section: "Integraciones",
  },
];

const BADGE_REFRESH_MS = 2 * 60_000;

/** Refreshes on an interval, but only while the tab is on screen. */
function pollWhileVisible(refresh: () => void) {
  let last = Date.now();
  refresh();
  const tick = () => {
    if (document.hidden || Date.now() - last < BADGE_REFRESH_MS) return;
    last = Date.now();
    refresh();
  };
  const timer = window.setInterval(tick, BADGE_REFRESH_MS / 4);
  document.addEventListener("visibilitychange", tick);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}

function usePendingCatalogOrders() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      catalogOrdersService
        .list("PENDING")
        .then((orders) => active && setCount(orders.length))
        // Roles without catalog_orders.read simply get no badge.
        .catch(() => active && setCount(0));
    const stop = pollWhileVisible(() => void refresh());
    return () => {
      active = false;
      stop();
    };
  }, []);
  return count;
}

function useWhatsappNeedsHuman() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      agentsInboxService
        .overview()
        .then(
          (result) =>
            active &&
            setCount(result.conversations.filter((item) => item.needsHuman).length),
        )
        // Roles without agents.inbox simply get no badge.
        .catch(() => active && setCount(0));
    const stop = pollWhileVisible(() => void refresh());
    return () => {
      active = false;
      stop();
    };
  }, []);
  return count;
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pendingOrders = usePendingCatalogOrders();
  const whatsappPending = useWhatsappNeedsHuman();
  const items = useMemo(
    () =>
      navigation.map((item) =>
        item.href === "/dashboard/catalog-orders"
          ? { ...item, badge: pendingOrders }
          : item.href === "/dashboard/whatsapp"
            ? { ...item, badge: whatsappPending }
            : item,
      ),
    [pendingOrders, whatsappPending],
  );
  return <AuthenticatedShell navigation={items}>{children}</AuthenticatedShell>;
}
