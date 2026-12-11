import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../../database/prisma.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto';

const supplierSelect = {
  id: true,
  name: true,
  phone: true,
  notes: true,
  is_active: true,
  created_at: true,
  updated_at: true,
} as const;

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(
    context: SecurityContext,
    filters: { search?: string; includeInactive?: boolean } = {},
  ) {
    const search = filters.search?.trim();
    return this.prisma.supplier.findMany({
      where: {
        company_id: context.companyId,
        ...(filters.includeInactive ? {} : { is_active: true }),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
              ],
            }
          : {}),
      },
      select: supplierSelect,
      orderBy: { name: 'asc' },
      take: 500,
    });
  }

  async create(context: SecurityContext, input: CreateSupplierDto) {
    await this.assertNameAvailable(context.companyId, input.name);
    return this.prisma.supplier.create({
      data: {
        company_id: context.companyId,
        name: input.name,
        phone: input.phone ?? null,
        notes: input.notes ?? null,
      },
      select: supplierSelect,
    });
  }

  async update(context: SecurityContext, id: string, input: UpdateSupplierDto) {
    const existing = await this.prisma.supplier.findFirst({
      where: { id, company_id: context.companyId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Proveedor no encontrado.');
    if (input.name !== undefined) {
      await this.assertNameAvailable(context.companyId, input.name, id);
    }
    return this.prisma.supplier.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.isActive !== undefined ? { is_active: input.isActive } : {}),
        updated_at: new Date(),
      },
      select: supplierSelect,
    });
  }

  private async assertNameAvailable(
    companyId: string,
    name: string,
    exceptId?: string,
  ) {
    const duplicate = await this.prisma.supplier.findFirst({
      where: {
        company_id: companyId,
        is_active: true,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('Ya tenés un proveedor con ese nombre.');
    }
  }
}
