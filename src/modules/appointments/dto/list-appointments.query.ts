import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, Matches, ValidateBy } from 'class-validator';
import { DateTime } from 'luxon';
import { config } from '../../../common/config';

const IsCalendarDate = () =>
  ValidateBy({
    name: 'isCalendarDate',
    validator: {
      validate: (v: unknown) =>
        typeof v === 'string' &&
        DateTime.fromISO(v, { zone: config.appTimezone }).isValid,
      defaultMessage: () => 'date must be a valid calendar date',
    },
  });

export class ListAppointmentsQuery {
  @ApiProperty({ format: 'uuid' }) @IsUUID() dealershipId: string;
  @ApiProperty({ example: '2026-12-07', description: 'Local day YYYY-MM-DD' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsCalendarDate()
  date: string;
}
