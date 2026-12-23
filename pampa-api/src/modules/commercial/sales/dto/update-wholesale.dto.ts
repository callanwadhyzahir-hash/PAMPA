import { PickType } from '@nestjs/swagger';

import { CreateSaleDto } from './create-sale.dto';

/** Client and warehouse stay as they were: only lines and notes change. */
export class UpdateWholesaleDto extends PickType(CreateSaleDto, [
  'items',
  'notes',
] as const) {}
