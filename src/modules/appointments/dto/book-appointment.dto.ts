import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsIsoWithOffset } from './is-iso-with-offset.validator';

export class BookAppointmentDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() dealershipId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() customerId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() vehicleId: string;

  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  serviceTypeIds: string[];

  @ApiProperty({ example: '2026-12-07T08:00:00+07:00' })
  @IsIsoWithOffset()
  arrivalAt: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
