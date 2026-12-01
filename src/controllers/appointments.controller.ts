import {
  applyDecorators,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  AppointmentEnvelope,
  AppointmentListEnvelope,
  ErrorEnvelope,
} from '../dto/appointment.response';
import { BookAppointmentDto } from '../dto/book-appointment.dto';
import { ListAppointmentsQuery } from '../dto/list-appointments.query';
import { AppointmentsService } from '../services/appointments.service';

const error = (status: number, description: string) =>
  ApiResponse({ status, description, type: ErrorEnvelope });
const idParam = ApiParam({ name: 'id', format: 'uuid' });

@ApiTags('appointments')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly service: AppointmentsService) {}

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Repeat the same key to replay the original booking (200)',
  })
  @ApiCreatedResponse({ type: AppointmentEnvelope, description: 'Booked' })
  @ApiOkResponse({
    type: AppointmentEnvelope,
    description: 'Idempotent replay of an existing booking',
  })
  @applyDecorators(
    error(400, 'VALIDATION_ERROR'),
    error(404, 'NOT_FOUND (dealership, customer, vehicle or service type)'),
    error(409, 'NO_CAPACITY, VEHICLE_ALREADY_BOOKED or CONCURRENT_CONFLICT'),
    error(
      422,
      'ARRIVAL_IN_PAST, VEHICLE_NOT_OWNED, DEALERSHIP_CLOSED or SERVICE_NOT_OFFERED',
    ),
  )
  async book(
    @Body() dto: BookAppointmentDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { appointment, created } = await this.service.book({
      ...dto,
      idempotencyKey,
    });
    res.status(created ? 201 : 200);
    return appointment;
  }

  @Get()
  @ApiOkResponse({ type: AppointmentListEnvelope })
  @error(400, 'VALIDATION_ERROR')
  list(@Query() q: ListAppointmentsQuery) {
    return this.service.listForDay(q.dealershipId, q.date);
  }

  @Get(':id')
  @idParam
  @ApiOkResponse({ type: AppointmentEnvelope })
  @error(400, 'VALIDATION_ERROR (malformed id)')
  @error(404, 'NOT_FOUND')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getById(id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @idParam
  @ApiOkResponse({ type: AppointmentEnvelope })
  @error(400, 'VALIDATION_ERROR (malformed id)')
  @error(404, 'NOT_FOUND')
  @error(422, 'APPOINTMENT_STARTED')
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(id);
  }
}
