import { ApiProperty } from '@nestjs/swagger';
import type {
  AppointmentSegmentView,
  AppointmentStatus,
  AppointmentView,
} from '../../../shared/types/appointment.types';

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
  status: AppointmentStatus;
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

class SuccessEnvelope {
  @ApiProperty({ example: true }) success: boolean;
  @ApiProperty() statusCode: number;
  @ApiProperty() message: string;
  @ApiProperty() timestamp: string;
}

export class AppointmentEnvelope extends SuccessEnvelope {
  @ApiProperty({ type: AppointmentResponse }) data: AppointmentResponse;
}

export class AppointmentListEnvelope extends SuccessEnvelope {
  @ApiProperty({ type: [AppointmentResponse] }) data: AppointmentResponse[];
}

export class ErrorEnvelope {
  @ApiProperty({ example: false }) success: boolean;
  @ApiProperty() statusCode: number;
  @ApiProperty({ example: 'NO_CAPACITY' }) code: string;
  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    description: 'Array of field messages for VALIDATION_ERROR',
  })
  message: string | string[];
  @ApiProperty() path: string;
  @ApiProperty() timestamp: string;
}
