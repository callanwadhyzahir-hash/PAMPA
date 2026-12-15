import { apiFetch } from "@/services/api";

interface ApiEnvelope<T> {
  data: T;
}

export interface ImeiAdminQuota {
  monthlyIncluded: number;
  usedPeriod: number;
  monthlyRemaining: number;
  extraBalance: number;
  available: number;
  periodEnd: string;
}

export interface ImeiAdminCompany extends ImeiAdminQuota {
  packs: { id: string; quantity: number; note: string | null; created_at: string }[];
}

export interface ImeiAdminOverview {
  configured: boolean;
  monthStart: string;
  paidChecks: number;
  estimatedCostUsd: number;
  providerBalanceUsd: number | null;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const imeiAdminService = {
  async overview() {
    return (await apiFetch<ApiEnvelope<ImeiAdminOverview>>("/platform-admin/imei/overview")).data;
  },
  async company(id: string) {
    return (await apiFetch<ApiEnvelope<ImeiAdminCompany>>(`/platform-admin/imei/companies/${id}`)).data;
  },
  async setMonthlyIncluded(id: string, monthlyIncluded: number) {
    return (await apiFetch<ApiEnvelope<ImeiAdminQuota>>(`/platform-admin/imei/companies/${id}`, json("PATCH", { monthlyIncluded }))).data;
  },
  async addPack(id: string, quantity: number, note: string) {
    return (await apiFetch<ApiEnvelope<ImeiAdminQuota>>(`/platform-admin/imei/companies/${id}/packs`, json("POST", { quantity, note }))).data;
  },
};
