import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { requireUsdRate } from '../../apple/shared/exchange-rate';
import {
  IMEI_CHECK_EVENT,
  assertImeiCheckAllowsIntake,
  describeImeiCheck,
} from '../../apple/shared/imei-check';

import type { SecurityContext } from '../../auth/types/security-context';
import { StockRepository } from '../../inventory/stock/repositories/stock.repository';
import {
  CancelPaymentDto,
  CreatePaymentDto,
  PaymentItemDto,
} from './dto/create-payment.dto';
import { PaymentRepository } from './repositories/payment.repository';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly repository: PaymentRepository,
    private readonly stockRepository: StockRepository,
  ) {}

  findAll(
    context: SecurityContext,
    filters?: { status?: string; method?: string },
  ) {
    return this.repository.findAll(context.companyId, filters);
  }

  async findOne(context: SecurityContext, id: string) {
    const payment = await this.repository.findById(context.companyId, id);
    if (!payment) throw new NotFoundException('Pago no encontrado.');
    return payment;
  }

  create(context: SecurityContext, saleId: string, input: CreatePaymentDto) {
    return this.stockRepository.transaction(async (tx) => {
      await this.repository.lockSale(tx, context.companyId, saleId);
      const sale = await this.repository.findSale(
        tx,
        context.companyId,
        saleId,
      );
      if (!sale) throw new NotFoundException('Venta no encontrada.');
      if (!['CONFIRMED', 'PARTIALLY_PAID'].includes(sale.status)) {
        throw new ConflictException('La venta no admite nuevos pagos.');
      }
      const items = input.items.map((item) => ({
        method: item.method,
        amount: this.money(new Prisma.Decimal(item.amount)),
        reference: this.optional(item.reference),
      }));
      const total = items.reduce(
        (sum, item) => sum.plus(item.amount),
        new Prisma.Decimal(0),
      );
      const alreadyPaid = sale.payment.reduce(
        (sum, payment) => sum.plus(payment.total),
        new Prisma.Decimal(0),
      );
      const balance = sale.total.minus(alreadyPaid);
      if (total.greaterThan(balance)) {
        throw new ConflictException('El pago supera el saldo de la venta.');
      }
      const payment = await this.repository.create(tx, {
        companyId: context.companyId,
        saleId,
        userId: context.userId,
        total,
        notes: this.optional(input.notes),
        items,
      });
      await this.registerTradeIns(tx, context, sale, payment.id, input.items);
      const newPaid = alreadyPaid.plus(total);
      await this.repository.updateSaleStatus(
        tx,
        saleId,
        newPaid.equals(sale.total) ? 'PAID' : 'PARTIALLY_PAID',
      );
      await this.repository.recalculateClientBalance(
        tx,
        context.companyId,
        sale.client_id,
      );
      return payment;
    });
  }

  reverse(
    context: SecurityContext,
    id: string,
    input: CancelPaymentDto,
    status: 'CANCELLED' | 'REFUNDED',
  ) {
    return this.stockRepository.transaction(async (tx) => {
      const current = await this.repository.findByIdTx(
        tx,
        context.companyId,
        id,
      );
      if (!current) throw new NotFoundException('Pago no encontrado.');
      await this.repository.lockSale(tx, context.companyId, current.sale_id);
      const sale = await this.repository.findSale(
        tx,
        context.companyId,
        current.sale_id,
      );
      if (!sale) throw new NotFoundException('Venta no encontrada.');
      const payment = sale.payment.find((entry) => entry.id === id);
      if (!payment) {
        throw new ConflictException('El pago ya fue revertido.');
      }
      await this.releaseTradeIns(tx, context, id, status);
      const reversed = await this.repository.cancel(
        tx,
        id,
        status,
        this.required(input.reason),
      );
      const paidAfter = sale.payment
        .filter((entry) => entry.id !== id)
        .reduce((sum, entry) => sum.plus(entry.total), new Prisma.Decimal(0));
      await this.repository.updateSaleStatus(
        tx,
        sale.id,
        paidAfter.isZero()
          ? 'CONFIRMED'
          : paidAfter.equals(sale.total)
            ? 'PAID'
            : 'PARTIALLY_PAID',
      );
      await this.repository.recalculateClientBalance(
        tx,
        context.companyId,
        sale.client_id,
      );
      return reversed;
    });
  }

  /**
   * "Plan canje": each TRADE_IN item adds the received unit to the device
   * stock, valued at the amount credited (converted to USD).
   */
  private async registerTradeIns(
    tx: Parameters<PaymentRepository['create']>[0],
    context: SecurityContext,
    sale: { id: string; warehouse_id: string; sale_number: bigint },
    paymentId: string,
    items: PaymentItemDto[],
  ) {
    const tradeIns = items.filter(
      (item) => item.method === 'TRADE_IN' && item.tradeIn,
    );
    if (!tradeIns.length) return;
    const rate = await requireUsdRate(tx, context.companyId);
    const saleNumber = sale.sale_number.toString().padStart(8, '0');
    for (const item of tradeIns) {
      const data = item.tradeIn!;
      if (!data.imei && !this.optional(data.serialNumber)) {
        throw new ConflictException(
          'Indicá el IMEI o el número de serie del equipo recibido en canje.',
        );
      }
      assertImeiCheckAllowsIntake(data.imeiCheck);
      const amount = this.money(new Prisma.Decimal(item.amount));
      try {
        const device = await tx.device.create({
          data: {
            company_id: context.companyId,
            warehouse_id: sale.warehouse_id,
            imei: data.imei,
            serial_number: this.optional(data.serialNumber),
            model: this.required(data.model),
            capacity: this.optional(data.capacity),
            color: this.optional(data.color),
            condition: data.condition ?? 'USED',
            grade: data.grade,
            battery_health: data.batteryHealth,
            cost_usd: this.money(amount.div(rate)),
            price_usd: data.priceUsd ?? 0,
            origin: 'TRADE_IN',
            status: data.needsRepair ? 'IN_REPAIR' : 'IN_STOCK',
            notes: this.optional(data.notes),
            trade_in_payment_id: paymentId,
            created_by: context.userId,
          },
          select: { id: true },
        });
        await tx.device_event.create({
          data: {
            company_id: context.companyId,
            device_id: device.id,
            event_type: 'TRADE_IN',
            description: `Recibido en canje en VTA-${saleNumber} por $ ${amount.toFixed(2)} (cotización ${rate.toFixed(2)}).`,
            created_by: context.userId,
          },
        });
        if (data.imeiCheck) {
          await tx.device_event.create({
            data: {
              company_id: context.companyId,
              device_id: device.id,
              event_type: IMEI_CHECK_EVENT,
              description: describeImeiCheck(data.imeiCheck),
              created_by: context.userId,
            },
          });
        }
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new ConflictException(
            'Ya hay un equipo en stock con ese IMEI.',
          );
        }
        throw error;
      }
    }
  }

  /** Reverting a trade-in payment hands the unit back to the customer. */
  private async releaseTradeIns(
    tx: Parameters<PaymentRepository['create']>[0],
    context: SecurityContext,
    paymentId: string,
    status: 'CANCELLED' | 'REFUNDED',
  ) {
    const devices = await tx.device.findMany({
      where: { company_id: context.companyId, trade_in_payment_id: paymentId },
      select: { id: true, status: true },
    });
    if (devices.some((device) => device.status === 'SOLD')) {
      throw new ConflictException(
        'El equipo recibido en canje ya fue vendido: no se puede revertir este pago.',
      );
    }
    for (const device of devices) {
      if (device.status === 'RETURNED') continue;
      await tx.device.update({
        where: { id: device.id },
        data: { status: 'RETURNED', updated_at: new Date() },
      });
      await tx.device_event.create({
        data: {
          company_id: context.companyId,
          device_id: device.id,
          event_type: 'TRADE_IN_REVERSED',
          description: `Pago ${status === 'REFUNDED' ? 'reembolsado' : 'anulado'}: el equipo se devuelve al cliente.`,
          created_by: context.userId,
        },
      });
    }
  }

  private money(value: Prisma.Decimal) {
    return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  }

  private optional(value?: string) {
    const normalized = value?.trim().replace(/\s+/g, ' ');
    return normalized || undefined;
  }

  private required(value: string) {
    return value.trim().replace(/\s+/g, ' ');
  }
}
