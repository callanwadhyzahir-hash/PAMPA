import { IsIn, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class UpdateFulfillmentDto {
  @IsIn(['PENDING', 'READY', 'SHIPPED', 'DELIVERED'])
  status!: 'PENDING' | 'READY' | 'SHIPPED' | 'DELIVERED';

  @IsOptional()
  @IsString()
  @MaxLength(60)
  carrier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  trackingNumber?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(500)
  trackingUrl?: string;
}

export class UpdatePaymentStatusDto {
  @IsIn(['PENDING', 'APPROVED', 'REFUNDED'])
  status!: 'PENDING' | 'APPROVED' | 'REFUNDED';
}
