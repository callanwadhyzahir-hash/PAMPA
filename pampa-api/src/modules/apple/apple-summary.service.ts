import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import type { SecurityContext } from '../auth/types/security-context';

const DAY = 24 * 60 * 60 * 1000;
const AGED_DAYS = 60;
const LOW_BATTERY = 80;

@Injectable()
export class AppleSummaryService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(context: SecurityContext) {
    const companyId = context.companyId;
    const now = Date.now();
    const since = new Date(now - 30 * DAY);
    const [onHand, sold, repairs, deliveredRepairs, rate] = await Promise.all([
      this.prisma.device.findMany({
        where: {
          company_id: companyId,
          status: { in: ['IN_STOCK', 'RESERVED', 'IN_REPAIR'] },
        },
        select: {
          status: true,
          model: true,
          condition: true,
          battery_health: true,
          cost_usd: true,
          price_usd: true,
          created_at: true,
        },
      }),
      this.prisma.device.findMany({
        where: {
          company_id: companyId,
          status: 'SOLD',
          sold_at: { gte: since },
        },
        select: { cost_usd: true, sold_price_usd: true, model: true },
      }),
      this.prisma.repair_order.findMany({
        where: {
          company_id: companyId,
          status: { notIn: ['DELIVERED', 'CANCELLED'] },
        },
        select: { status: true, promised_at: true },
      }),
      this.prisma.repair_order.findMany({
        where: {
          company_id: companyId,
          status: 'DELIVERED',
          delivered_at: { gte: since },
        },
        select: {
          final_amount: true,
          estimate_amount: true,
          repair_order_part: { select: { quantity: true, unit_cost: true } },
        },
      }),
      this.prisma.exchange_rate.findFirst({
        where: { company_id: companyId, currency: 'USD' },
        orderBy: { created_at: 'desc' },
        select: { rate: true, source: true, created_at: true },
      }),
    ]);

    const sum = (values: Prisma.Decimal[]) =>
      values.reduce((total, value) => total.plus(value), new Prisma.Decimal(0));
    const inStock = onHand.filter((device) => device.status !== 'IN_REPAIR');
    const byModel = new Map<string, number>();
    for (const device of sold) {
      byModel.set(device.model, (byModel.get(device.model) ?? 0) + 1);
    }
    const repairRevenue = sum(
      deliveredRepairs.map(
        (order) =>
          order.final_amount ?? order.estimate_amount ?? new Prisma.Decimal(0),
      ),
    );
    const repairParts = sum(
      deliveredRepairs.flatMap((order) =>
        order.repair_order_part.map((part) =>
          part.unit_cost.mul(part.quantity),
        ),
      ),
    );
    const soldRevenue = sum(
      sold.map((device) => device.sold_price_usd ?? new Prisma.Decimal(0)),
    );
    const soldCost = sum(sold.map((device) => device.cost_usd));
    const [activeWarranties, expiringWarranties] = await Promise.all([
      this.prisma.device_warranty.count({
        where: {
          company_id: companyId,
          status: 'ACTIVE',
          ends_at: { gte: new Date(now) },
        },
      }),
      this.prisma.device_warranty.count({
        where: {
          company_id: companyId,
          status: 'ACTIVE',
          ends_at: { gte: new Date(now), lte: new Date(now + 30 * DAY) },
        },
      }),
    ]);

    return {
      rate,
      devices: {
        onHand: onHand.length,
        inStock: inStock.length,
        inRepair: onHand.length - inStock.length,
        stockCostUsd: sum(inStock.map((device) => device.cost_usd)),
        stockValueUsd: sum(inStock.map((device) => device.price_usd)),
        lowBattery: inStock.filter(
          (device) =>
            device.battery_health !== null &&
            device.battery_health < LOW_BATTERY,
        ).length,
        aged: inStock.filter(
          (device) => now - device.created_at.getTime() > AGED_DAYS * DAY,
        ).length,
        withoutPrice: inStock.filter((device) => device.price_usd.isZero())
          .length,
        byCondition: inStock.reduce<Record<string, number>>((acc, device) => {
          acc[device.condition] = (acc[device.condition] ?? 0) + 1;
          return acc;
        }, {}),
      },
      sales30d: {
        units: sold.length,
        revenueUsd: soldRevenue,
        profitUsd: soldRevenue.minus(soldCost),
        topModels: [...byModel.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([model, units]) => ({ model, units })),
      },
      repairs: {
        open: repairs.length,
        byStatus: repairs.reduce<Record<string, number>>((acc, order) => {
          acc[order.status] = (acc[order.status] ?? 0) + 1;
          return acc;
        }, {}),
        overdue: repairs.filter(
          (order) =>
            order.status !== 'READY' &&
            order.promised_at !== null &&
            order.promised_at.getTime() < now,
        ).length,
        delivered30d: deliveredRepairs.length,
        revenue30d: repairRevenue,
        profit30d: repairRevenue.minus(repairParts),
      },
      warranties: {
        active: activeWarranties,
        expiring30d: expiringWarranties,
      },
    };
  }
}
