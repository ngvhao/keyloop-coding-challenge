import { ApiProperty } from '@nestjs/swagger';
import type {
  AppointmentSegmentView,
  AppointmentView,
} from '../services/appointment.view';

export class AppointmentSegmentResponse implements AppointmentSegmentView {
  @ApiProperty() sequence: number;
  @ApiProperty({ format: 'uuid' }) serviceTypeId: string;
  @ApiProperty({ format: 'uuid' }) bayId: string;
  @ApiProperty({ format: 'uuid' }) technicianId: string;
  @ApiProperty() startAt: string;
  @ApiProperty() endAt: string;
  @ApiProperty() durationMinutes: number;
}

export class AppointmentResponse implements AppointmentView {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: ['CONFIRMED', 'CANCELLED'] })
  status: 'CONFIRMED' | 'CANCELLED';
  @ApiProperty({ format: 'uuid' }) dealershipId: string;
  @ApiProperty({ format: 'uuid' }) customerId: string;
  @ApiProperty({ format: 'uuid' }) vehicleId: string;
  @ApiProperty() arrivalAt: string;
  @ApiProperty() estimatedCompletionAt: string;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ type: String, nullable: true }) cancelledAt: string | null;
  @ApiProperty({ type: [AppointmentSegmentResponse] })
  services: AppointmentSegmentResponse[];
}
