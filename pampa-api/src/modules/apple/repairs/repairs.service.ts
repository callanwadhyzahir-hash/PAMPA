import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { partRequestSelect } from '../../inventory/purchase-orders/purchase-orders.service';
import { randomBytes } from 'node:crypto';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { RepairNoticeService } from '../../agents/whatsapp/repair-notice.service';
import { SalesService } from '../../commercial/sales/sales.service';
import {
  StockRepository,
  type TransactionClient,
} from '../../inventory/stock/repositories/stock.repository';
import { ensureInternalProduct } from '../shared/internal-products';
import { normalizeLock } from '../shared/repair-lock';
import {
  TRACKING_FAILED_NOTE,
  TRACKING_SENT_NOTE,
  trackingNotice,
} from '../shared/tracking-notice';
import {
  AddRepairNoteDto,
  AddRepairPartDto,
  ChangeRepairStatusDto,
  ChargeRepairDepositDto,
  ChargeRepairDto,
  CreateRepairDto,
  RepairApprovalDto,
  type RepairStatus,
  UpdateRepairDto,
} from './dto/repair.dto';

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  RECEIVED: 'Recibido',
  DIAGNOSING: 'En diagnóstico',
  WAITING_APPROVAL: 'Esperando aprobación del presupuesto',
  WAITING_PARTS: 'Esperando repuestos',
  IN_REPAIR: 'En reparación',
  READY: 'Listo para retirar',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
};

/** The counter never waits longer than this for WhatsApp to answer. */
const NOTICE_WAIT_MS = 4000;

const CLOSED: RepairStatus[] = ['DELIVERED', 'CANCELLED'];
/** Moving here while a quote is pending means the customer approved it by other means. */
const APPROVED_BY_PROGRESS: RepairStatus[] = ['WAITING_PARTS', 'IN_REPAIR'];

/** "Samsung" + "Galaxy A54" → "Samsung Galaxy A54" (no duplicated brand). */
export function deviceLabel(brand: string | null, model: string): string {
  if (!brand || model.toLowerCase().startsWith(brand.toLowerCase())) {
    return model;
  }
  return `${brand} ${model}`;
}

const money = (value: Prisma.Decimal) =>
  `$${Number(value).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

const repairListSelect = {
  id: true,
  order_number: true,
  status: true,
  customer_name: true,
  customer_phone: true,
  device_model: true,
  device_brand: true,
  imei: true,
  reported_issue: true,
  technician_name: true,
  priority: true,
  approval_status: true,
  deposit_amount: true,
  estimate_amount: true,
  final_amount: true,
  is_warranty: true,
  promised_at: true,
  received_at: true,
  ready_at: true,
  delivered_at: true,
  tracking_token: true,
  sale_id: true,
  // Lets the bench and front desk tell when every missing part arrived.
  repair_part_request: {
    where: { status: { in: ['PENDING', 'ORDERED', 'ARRIVED'] } },
    select: { status: true },
  },
} satisfies Prisma.repair_orderSelect;

@Injectable()
export class RepairsService {
  private readonly logger = new Logger(RepairsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockRepository,
    private readonly sales: SalesService,
    private readonly notices: RepairNoticeService,
  ) {}

  async findAll(
    context: SecurityContext,
    filters: { status?: string; search?: string },
  ) {
    const search = filters.search?.trim();
    const number = search && /^\d+$/.test(search) ? BigInt(search) : undefined;
    const where: Prisma.repair_orderWhereInput = {
      company_id: context.companyId,
      ...(filters.status === 'OPEN'
        ? { status: { notIn: CLOSED } }
        : filters.status
          ? { status: filters.status }
          : {}),
      ...(search
        ? {
            OR: [
              {
                customer_name: {
                  contains: search,
                  mode: 'insensitive' as const,
                },
              },
              {
                device_model: {
                  contains: search,
                  mode: 'insensitive' as const,
                },
              },
              {
                device_brand: {
                  contains: search,
                  mode: 'insensitive' as const,
                },
              },
              { customer_phone: { contains: search } },
              { imei: { contains: search.replace(/\D/g, '') || search } },
              ...(number !== undefined ? [{ order_number: number }] : []),
            ],
          }
        : {}),
    };
    const [orders, counts] = await Promise.all([
      this.prisma.repair_order.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take: 300,
        select: repairListSelect,
      }),
      this.prisma.repair_order.groupBy({
        by: ['status'],
        where: { company_id: context.companyId },
        _count: { _all: true },
      }),
    ]);
    return {
      orders,
      counts: Object.fromEntries(
        counts.map((row) => [row.status, row._count._all]),
      ),
    };
  }

  async findOne(context: SecurityContext, id: string) {
    const order = await this.prisma.repair_order.findFirst({
      where: { id, company_id: context.companyId },
      select: {
        ...repairListSelect,
        customer_email: true,
        device_color: true,
        accessories: true,
        diagnosis: true,
        intake_checklist: true,
        warranty_days: true,
        lock_type: true,
        lock_code: true,
        approval_decided_at: true,
        created_at: true,
        updated_at: true,
        branch: { select: { id: true, name: true } },
        warehouse: { select: { id: true, name: true } },
        client: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            business_name: true,
            phone: true,
          },
        },
        device: { select: { id: true, model: true, imei: true, status: true } },
        sale: {
          select: { id: true, sale_number: true, status: true, total: true },
        },
        deposit_sale: {
          select: { id: true, sale_number: true, status: true, total: true },
        },
        repair_order_event: {
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            status: true,
            note: true,
            visible_to_customer: true,
            created_at: true,
          },
        },
        repair_part_request: {
          where: { status: { not: 'CANCELLED' } },
          orderBy: { created_at: 'asc' },
          select: partRequestSelect,
        },
        repair_order_part: {
          orderBy: { created_at: 'asc' },
          select: {
            id: true,
            product_id: true,
            product_name: true,
            quantity: true,
            unit_cost: true,
            created_at: true,
            warehouse: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Orden de servicio no encontrada.');
    const partsCost = order.repair_order_part.reduce(
      (sum, part) => sum.plus(part.unit_cost.mul(part.quantity)),
      new Prisma.Decimal(0),
    );
    const charged = order.final_amount ?? order.estimate_amount;
    const deposit = this.activeDeposit(order);
    return {
      ...order,
      tracking_notice: trackingNotice(order.repair_order_event),
      parts_cost: partsCost.toDecimalPlaces(2),
      profit: charged ? charged.minus(partsCost).toDecimalPlaces(2) : null,
      /** What is still owed after the deposit (null without a price). */
      balance: charged ? charged.minus(deposit).toDecimalPlaces(2) : null,
    };
  }

  async create(context: SecurityContext, input: CreateRepairDto) {
    const order = await this.createOrder(context, input);
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([
      this.sendTrackingLink(context, order),
      new Promise((resolve) => {
        timer = setTimeout(resolve, NOTICE_WAIT_MS);
      }),
    ]);
    clearTimeout(timer);
    return { id: order.id, order_number: order.order_number };
  }

  /** Best effort: the order is already saved, WhatsApp can't undo it. */
  private async sendTrackingLink(
    context: SecurityContext,
    order: Awaited<ReturnType<RepairsService['createOrder']>>,
  ) {
    try {
      const company = await this.prisma.company.findUnique({
        where: { id: context.companyId },
        select: { name: true },
      });
      const sent = await this.notices.sendIntake({
        orderId: order.id,
        companyId: context.companyId,
        shopName: company?.name ?? 'el local',
        customerName: order.customer_name,
        customerPhone: order.customer_phone,
        device: deviceLabel(order.device_brand, order.device_model),
        orderNumber: `OS-${this.number(order.order_number)}`,
        trackingToken: order.tracking_token,
      });
      if (sent === null) return;
      await this.prisma.repair_order_event.create({
        data: {
          company_id: context.companyId,
          repair_order_id: order.id,
          note: sent ? TRACKING_SENT_NOTE : TRACKING_FAILED_NOTE,
          visible_to_customer: false,
          created_by: context.userId,
        },
      });
    } catch {
      this.logger.warn('Could not record the repair tracking notice.');
    }
  }

  private createOrder(context: SecurityContext, input: CreateRepairDto) {
    return this.prisma.$transaction(async (tx) => {
      const client = input.clientId
        ? await tx.client.findFirst({
            where: { id: input.clientId, company_id: context.companyId },
            select: {
              id: true,
              first_name: true,
              last_name: true,
              business_name: true,
              phone: true,
              email: true,
            },
          })
        : null;
      if (input.clientId && !client) {
        throw new NotFoundException('Cliente no encontrado.');
      }
      const customerName =
        input.customerName ??
        (client
          ? client.business_name ||
            [client.first_name, client.last_name].filter(Boolean).join(' ')
          : undefined);
      if (!customerName) {
        throw new BadRequestException('Indicá el nombre del cliente.');
      }
      await this.assertLocation(tx, context, input.branchId, input.warehouseId);
      const lock = normalizeLock(input.lockType, input.lockCode);
      if (input.deviceId) {
        const device = await tx.device.findFirst({
          where: { id: input.deviceId, company_id: context.companyId },
          select: { id: true },
        });
        if (!device) throw new NotFoundException('Equipo no encontrado.');
        await tx.device.update({
          where: { id: input.deviceId },
          data: { status: 'IN_REPAIR', updated_at: new Date() },
        });
      }
      const order = await tx.repair_order.create({
        data: {
          company_id: context.companyId,
          branch_id: input.branchId,
          warehouse_id: input.warehouseId,
          client_id: client?.id,
          customer_name: customerName,
          customer_phone: input.customerPhone ?? client?.phone ?? undefined,
          customer_email: input.customerEmail ?? client?.email ?? undefined,
          device_id: input.deviceId,
          device_model: input.deviceModel,
          device_brand: input.deviceBrand,
          imei: input.imei,
          device_color: input.deviceColor,
          accessories: input.accessories,
          reported_issue: input.reportedIssue,
          diagnosis: input.diagnosis,
          intake_checklist: input.intakeChecklist,
          ...lock,
          priority: input.priority,
          technician_name: input.technicianName,
          estimate_amount: input.estimateAmount,
          final_amount: input.finalAmount,
          is_warranty: input.isWarranty ?? false,
          warranty_days: input.warrantyDays ?? 30,
          promised_at: input.promisedAt
            ? new Date(input.promisedAt)
            : undefined,
          tracking_token: randomBytes(18).toString('base64url'),
          created_by: context.userId,
        },
        select: {
          id: true,
          order_number: true,
          customer_name: true,
          customer_phone: true,
          device_brand: true,
          device_model: true,
          tracking_token: true,
        },
      });
      await tx.repair_order_event.create({
        data: {
          company_id: context.companyId,
          repair_order_id: order.id,
          status: 'RECEIVED',
          note: 'Recibimos tu equipo.',
          created_by: context.userId,
        },
      });
      if (input.deviceId) {
        await tx.device_event.create({
          data: {
            company_id: context.companyId,
            device_id: input.deviceId,
            event_type: 'REPAIR',
            description: `Ingresó a servicio técnico (OS-${this.number(order.order_number)}).`,
            created_by: context.userId,
          },
        });
      }
      return order;
    });
  }

  async update(context: SecurityContext, id: string, input: UpdateRepairDto) {
    await this.load(this.prisma, context, id);
    await this.assertLocation(
      this.prisma,
      context,
      input.branchId,
      input.warehouseId,
    );
    const lock = normalizeLock(input.lockType, input.lockCode);
    await this.prisma.repair_order.update({
      where: { id },
      data: {
        branch_id: input.branchId,
        warehouse_id: input.warehouseId,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        customer_email: input.customerEmail,
        device_model: input.deviceModel,
        device_brand: input.deviceBrand,
        ...lock,
        priority: input.priority,
        imei: input.imei,
        device_color: input.deviceColor,
        accessories: input.accessories,
        reported_issue: input.reportedIssue,
        diagnosis: input.diagnosis,
        intake_checklist: input.intakeChecklist,
        technician_name: input.technicianName,
        estimate_amount: input.estimateAmount,
        final_amount: input.finalAmount,
        is_warranty: input.isWarranty,
        warranty_days: input.warrantyDays,
        promised_at: input.promisedAt ? new Date(input.promisedAt) : undefined,
        updated_at: new Date(),
      },
    });
    return this.findOne(context, id);
  }

  async changeStatus(
    context: SecurityContext,
    id: string,
    input: ChangeRepairStatusDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const order = await this.load(tx, context, id);
      if (CLOSED.includes(order.status as RepairStatus)) {
        throw new ConflictException(
          'La orden ya está cerrada (entregada o cancelada).',
        );
      }
      if (order.status === input.status) return;
      const now = new Date();
      const approval =
        input.status === 'WAITING_APPROVAL'
          ? { approval_status: 'PENDING', approval_decided_at: null }
          : order.approval_status === 'PENDING' &&
              APPROVED_BY_PROGRESS.includes(input.status)
            ? { approval_status: 'APPROVED', approval_decided_at: now }
            : {};
      await tx.repair_order.update({
        where: { id },
        data: {
          status: input.status,
          ...approval,
          ...(input.status === 'READY' ? { ready_at: now } : {}),
          ...(input.status === 'DELIVERED' ? { delivered_at: now } : {}),
          updated_at: now,
        },
      });
      await tx.repair_order_event.create({
        data: {
          company_id: context.companyId,
          repair_order_id: id,
          status: input.status,
          note: input.note,
          visible_to_customer: input.visibleToCustomer ?? true,
          created_by: context.userId,
        },
      });
      if (order.device_id && CLOSED.includes(input.status)) {
        const released = await tx.device.updateMany({
          where: { id: order.device_id, status: 'IN_REPAIR' },
          data: { status: 'IN_STOCK', updated_at: now },
        });
        if (released.count) {
          await tx.device_event.create({
            data: {
              company_id: context.companyId,
              device_id: order.device_id,
              event_type: 'REPAIR',
              description: `Salió de servicio técnico (OS-${this.number(order.order_number)}): vuelve al stock.`,
              created_by: context.userId,
            },
          });
        }
      }
    });
    return this.findOne(context, id);
  }

  async addNote(context: SecurityContext, id: string, input: AddRepairNoteDto) {
    await this.load(this.prisma, context, id);
    await this.prisma.repair_order_event.create({
      data: {
        company_id: context.companyId,
        repair_order_id: id,
        note: input.note,
        visible_to_customer: input.visibleToCustomer ?? false,
        created_by: context.userId,
      },
    });
    return this.findOne(context, id);
  }

  /** Uses a spare part from stock (screen, battery...) on this order. */
  async addPart(context: SecurityContext, id: string, input: AddRepairPartDto) {
    await this.stock.transaction(async (tx) => {
      const order = await this.load(tx, context, id);
      if (CLOSED.includes(order.status as RepairStatus)) {
        throw new ConflictException('La orden ya está cerrada.');
      }
      const warehouseId = input.warehouseId ?? order.warehouse_id;
      if (!warehouseId) {
        throw new BadRequestException(
          'Elegí el depósito del que sale el repuesto.',
        );
      }
      await this.assertLocation(tx, context, undefined, warehouseId);
      const product = await tx.product.findFirst({
        where: {
          id: input.productId,
          company_id: context.companyId,
          is_active: true,
        },
        select: {
          id: true,
          name: true,
          cost: true,
          tracks_stock: true,
          product_variant: {
            where: { is_active: true },
            select: { id: true, label: true },
          },
        },
      });
      if (!product) throw new NotFoundException('Repuesto no encontrado.');
      const variant = input.variantId
        ? product.product_variant.find((item) => item.id === input.variantId)
        : undefined;
      if (input.variantId && !variant) {
        throw new NotFoundException('La variante elegida ya no existe.');
      }
      const quantity = new Prisma.Decimal(input.quantity);
      const name = variant
        ? `${product.name} (${variant.label})`
        : product.name;
      if (product.tracks_stock) {
        await this.moveStock(tx, context, {
          warehouseId,
          productId: product.id,
          variantId: variant?.id,
          quantity: quantity.negated(),
          orderId: id,
          observations: `Repuesto usado en OS-${this.number(order.order_number)}`,
          productName: name,
        });
      }
      await tx.repair_order_part.create({
        data: {
          company_id: context.companyId,
          repair_order_id: id,
          product_id: product.id,
          variant_id: variant?.id,
          warehouse_id: warehouseId,
          product_name: name,
          quantity,
          unit_cost: product.cost,
          created_by: context.userId,
        },
      });
      await tx.repair_order_event.create({
        data: {
          company_id: context.companyId,
          repair_order_id: id,
          note: `Repuesto: ${name} × ${quantity.toString()}`,
          visible_to_customer: false,
          created_by: context.userId,
        },
      });
    });
    return this.findOne(context, id);
  }

  async removePart(context: SecurityContext, id: string, partId: string) {
    await this.stock.transaction(async (tx) => {
      const order = await this.load(tx, context, id);
      if (CLOSED.includes(order.status as RepairStatus)) {
        throw new ConflictException('La orden ya está cerrada.');
      }
      const part = await tx.repair_order_part.findFirst({
        where: {
          id: partId,
          repair_order_id: id,
          company_id: context.companyId,
        },
        select: {
          id: true,
          product_id: true,
          variant_id: true,
          warehouse_id: true,
          quantity: true,
          product_name: true,
          product: { select: { tracks_stock: true } },
        },
      });
      if (!part) throw new NotFoundException('Repuesto no encontrado.');
      if (part.product.tracks_stock) {
        await this.moveStock(tx, context, {
          warehouseId: part.warehouse_id,
          productId: part.product_id,
          variantId: part.variant_id ?? undefined,
          quantity: part.quantity,
          orderId: id,
          observations: `Repuesto devuelto de OS-${this.number(order.order_number)}`,
          productName: part.product_name,
        });
      }
      await tx.repair_order_part.delete({ where: { id: part.id } });
    });
    return this.findOne(context, id);
  }

  /** Creates a draft sale for the repair so it is paid like any other sale. */
  async charge(context: SecurityContext, id: string, input: ChargeRepairDto) {
    return this.stock.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "repair_order" WHERE id = ${id}::uuid FOR UPDATE`;
      const order = await this.load(tx, context, id);
      if (order.status === 'CANCELLED') {
        throw new ConflictException('La orden está cancelada.');
      }
      if (order.sale_id) {
        const existing = await tx.sale.findFirst({
          where: { id: order.sale_id },
          select: { id: true, status: true },
        });
        if (existing && existing.status !== 'CANCELLED') {
          throw new ConflictException(
            'Esta orden ya tiene una venta asociada.',
          );
        }
      }
      const total = order.final_amount ?? order.estimate_amount;
      if (!total || total.lessThanOrEqualTo(0)) {
        throw new ConflictException(
          'Cargá el precio final de la reparación antes de cobrarla.',
        );
      }
      const deposit = this.activeDeposit(order);
      const amount = total.minus(deposit);
      if (amount.lessThanOrEqualTo(0)) {
        throw new ConflictException(
          'La seña ya cubre el total de la reparación: no queda saldo por cobrar.',
        );
      }
      const productId = await ensureInternalProduct(
        tx,
        context.companyId,
        'REPAIR',
      );
      const number = this.number(order.order_number);
      const sale = await this.sales.createTx(tx, context, {
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        clientId: order.client_id ?? undefined,
        notes: `Servicio técnico OS-${number} · ${order.customer_name}${
          deposit.greaterThan(0)
            ? ` · Total ${money(total)}, seña ${money(deposit)} ya cobrada`
            : ''
        }`,
        items: [
          {
            productId,
            quantity: 1,
            unitPriceOverride: amount,
            nameOverride:
              `${deposit.greaterThan(0) ? 'Saldo r' : 'R'}eparación OS-${number} · ${deviceLabel(order.device_brand, order.device_model)} · ${order.reported_issue}`.slice(
                0,
                200,
              ),
            codeOverride: `OS-${number}`,
          },
        ],
      });
      await tx.repair_order.update({
        where: { id },
        data: { sale_id: sale.id, updated_at: new Date() },
      });
      return sale;
    });
  }

  /** Charges a deposit (seña) through its own sale; the final charge deducts it. */
  async chargeDeposit(
    context: SecurityContext,
    id: string,
    input: ChargeRepairDepositDto,
  ) {
    return this.stock.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "repair_order" WHERE id = ${id}::uuid FOR UPDATE`;
      const order = await this.load(tx, context, id);
      if (CLOSED.includes(order.status as RepairStatus)) {
        throw new ConflictException('La orden ya está cerrada.');
      }
      if (order.sale_id && order.sale?.status !== 'CANCELLED') {
        throw new ConflictException(
          'La reparación ya se cobró: no se puede sumar una seña.',
        );
      }
      if (this.activeDeposit(order).greaterThan(0)) {
        throw new ConflictException('Esta orden ya tiene una seña cobrada.');
      }
      const amount = new Prisma.Decimal(input.amount);
      const total = order.final_amount ?? order.estimate_amount;
      if (total && amount.greaterThan(total)) {
        throw new BadRequestException(
          'La seña no puede superar el presupuesto.',
        );
      }
      const productId = await ensureInternalProduct(
        tx,
        context.companyId,
        'REPAIR',
      );
      const number = this.number(order.order_number);
      const sale = await this.sales.createTx(tx, context, {
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        clientId: order.client_id ?? undefined,
        notes: `Seña servicio técnico OS-${number} · ${order.customer_name}`,
        items: [
          {
            productId,
            quantity: 1,
            unitPriceOverride: amount,
            nameOverride:
              `Seña reparación OS-${number} · ${deviceLabel(order.device_brand, order.device_model)}`.slice(
                0,
                200,
              ),
            codeOverride: `OS-${number}-S`,
          },
        ],
      });
      await tx.repair_order.update({
        where: { id },
        data: {
          deposit_amount: amount,
          deposit_sale_id: sale.id,
          updated_at: new Date(),
        },
      });
      await tx.repair_order_event.create({
        data: {
          company_id: context.companyId,
          repair_order_id: id,
          note: `Registramos tu seña de ${money(amount)}.`,
          visible_to_customer: true,
          created_by: context.userId,
        },
      });
      return sale;
    });
  }

  /** The customer approves or rejects the quote from the tracking link. */
  async decideApproval(token: string, input: RepairApprovalDto) {
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.repair_order.findUnique({
        where: { tracking_token: token },
        select: {
          id: true,
          company_id: true,
          status: true,
          approval_status: true,
          estimate_amount: true,
          final_amount: true,
        },
      });
      if (!order) throw new NotFoundException('Orden no encontrada.');
      if (
        order.status !== 'WAITING_APPROVAL' ||
        order.approval_status !== 'PENDING'
      ) {
        throw new ConflictException(
          'Este presupuesto ya fue respondido. Consultá con el local.',
        );
      }
      const now = new Date();
      const approved = input.decision === 'APPROVED';
      const amount = order.final_amount ?? order.estimate_amount;
      const updated = await tx.repair_order.updateMany({
        where: { id: order.id, approval_status: 'PENDING' },
        data: {
          approval_status: input.decision,
          approval_decided_at: now,
          ...(approved ? { status: 'IN_REPAIR' } : {}),
          updated_at: now,
        },
      });
      if (!updated.count) {
        throw new ConflictException('Este presupuesto ya fue respondido.');
      }
      await tx.repair_order_event.create({
        data: {
          company_id: order.company_id,
          repair_order_id: order.id,
          status: approved ? 'IN_REPAIR' : null,
          note: approved
            ? `Aprobaste el presupuesto${amount ? ` de ${money(amount)}` : ''} desde el link de seguimiento. ¡Manos a la obra!`
            : 'Rechazaste el presupuesto desde el link de seguimiento. Te avisamos cuando puedas retirar el equipo.',
          visible_to_customer: true,
        },
      });
    });
    return this.track(token);
  }

  /** Public status page for the customer (link shared by WhatsApp). */
  async track(token: string) {
    const order = await this.prisma.repair_order.findUnique({
      where: { tracking_token: token },
      select: {
        order_number: true,
        status: true,
        customer_name: true,
        device_model: true,
        device_brand: true,
        reported_issue: true,
        diagnosis: true,
        estimate_amount: true,
        final_amount: true,
        deposit_amount: true,
        approval_status: true,
        is_warranty: true,
        promised_at: true,
        received_at: true,
        ready_at: true,
        delivered_at: true,
        company: { select: { name: true, phone: true } },
        branch: { select: { name: true } },
        repair_order_event: {
          where: { visible_to_customer: true },
          orderBy: { created_at: 'asc' },
          select: { status: true, note: true, created_at: true },
        },
      },
    });
    if (!order) throw new NotFoundException('Orden no encontrada.');
    return {
      orderNumber: this.number(order.order_number),
      status: order.status,
      statusLabel: REPAIR_STATUS_LABELS[order.status as RepairStatus],
      customerFirstName: order.customer_name.split(' ')[0],
      deviceModel: deviceLabel(order.device_brand, order.device_model),
      reportedIssue: order.reported_issue,
      amount: order.final_amount ?? order.estimate_amount,
      depositAmount: order.deposit_amount,
      approvalStatus: order.approval_status,
      /** The quote can be answered from the link right now. */
      canDecide:
        order.status === 'WAITING_APPROVAL' &&
        order.approval_status === 'PENDING',
      /** Shown only while the customer has to decide on the quote. */
      diagnosis: order.status === 'WAITING_APPROVAL' ? order.diagnosis : null,
      isWarranty: order.is_warranty,
      promisedAt: order.promised_at,
      receivedAt: order.received_at,
      readyAt: order.ready_at,
      deliveredAt: order.delivered_at,
      shop: {
        name: order.company.name,
        phone: order.company.phone,
        branch: order.branch?.name ?? null,
      },
      events: order.repair_order_event.map((event) => ({
        status: event.status,
        statusLabel: event.status
          ? REPAIR_STATUS_LABELS[event.status as RepairStatus]
          : null,
        note: event.note,
        createdAt: event.created_at,
      })),
    };
  }

  private async load(
    client: TransactionClient | PrismaService,
    context: SecurityContext,
    id: string,
  ) {
    const order = await client.repair_order.findFirst({
      where: { id, company_id: context.companyId },
      select: {
        id: true,
        order_number: true,
        status: true,
        device_id: true,
        warehouse_id: true,
        client_id: true,
        customer_name: true,
        device_model: true,
        device_brand: true,
        reported_issue: true,
        estimate_amount: true,
        final_amount: true,
        approval_status: true,
        sale_id: true,
        sale: { select: { status: true } },
        deposit_amount: true,
        deposit_sale: { select: { status: true } },
      },
    });
    if (!order) throw new NotFoundException('Orden de servicio no encontrada.');
    return order;
  }

  /** The deposit counts only while its sale is not cancelled. */
  private activeDeposit(order: {
    deposit_amount: Prisma.Decimal | null;
    deposit_sale: { status: string } | null;
  }): Prisma.Decimal {
    return order.deposit_amount &&
      order.deposit_sale &&
      order.deposit_sale.status !== 'CANCELLED'
      ? order.deposit_amount
      : new Prisma.Decimal(0);
  }

  private async assertLocation(
    client: TransactionClient | PrismaService,
    context: SecurityContext,
    branchId?: string,
    warehouseId?: string,
  ) {
    if (branchId) {
      const branch = await client.branch.findFirst({
        where: { id: branchId, company_id: context.companyId },
        select: { id: true },
      });
      if (!branch) throw new NotFoundException('Sucursal no encontrada.');
    }
    if (warehouseId) {
      const warehouse = await client.warehouse.findFirst({
        where: { id: warehouseId, company_id: context.companyId },
        select: { id: true },
      });
      if (!warehouse) throw new NotFoundException('Depósito no encontrado.');
    }
  }

  /** Negative quantity takes stock out, positive puts it back. */
  private async moveStock(
    tx: TransactionClient,
    context: SecurityContext,
    move: {
      warehouseId: string;
      productId: string;
      variantId?: string;
      quantity: Prisma.Decimal;
      orderId: string;
      observations: string;
      productName: string;
    },
  ) {
    const stockVariantId = await this.stock.resolveStockVariantId(
      tx,
      context.companyId,
      move.warehouseId,
      move.productId,
      move.variantId,
    );
    await this.stock.lockStock(
      tx,
      context.companyId,
      move.warehouseId,
      move.productId,
      stockVariantId,
    );
    const row = await this.stock.upsertStock(
      tx,
      context.companyId,
      move.warehouseId,
      move.productId,
      stockVariantId,
    );
    const next = row.quantity.plus(move.quantity);
    if (next.isNegative()) {
      throw new ConflictException(
        `Stock insuficiente de ${move.productName} en el depósito elegido.`,
      );
    }
    await this.stock.updateQuantity(tx, row.id, next);
    const out = move.quantity.isNegative();
    await this.stock.createMovement(tx, {
      companyId: context.companyId,
      productId: move.productId,
      variantId: move.variantId,
      warehouseId: move.warehouseId,
      movementType: out ? 'ADJUSTMENT_OUT' : 'ADJUSTMENT_IN',
      quantity: move.quantity.abs(),
      referenceCode: `REPAIR-${move.orderId}`,
      origin: out ? 'REPAIR' : 'REPAIR_CANCEL',
      observations: move.observations,
      actorUserId: context.userId,
    });
  }

  private number(value: bigint) {
    return value.toString().padStart(6, '0');
  }
}
