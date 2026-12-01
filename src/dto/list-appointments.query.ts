import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, Matches } from 'class-validator';

export class ListAppointmentsQuery {
  @ApiProperty({ format: 'uuid' }) @IsUUID() dealershipId: string;
  @ApiProperty({ example: '2026-12-07', description: 'Local day YYYY-MM-DD' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date: string;
}
