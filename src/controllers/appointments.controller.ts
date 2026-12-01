import {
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
import { ApiHeader, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AppointmentResponse } from '../dto/appointment.response';
import { BookAppointmentDto } from '../dto/book-appointment.dto';
import { ListAppointmentsQuery } from '../dto/list-appointments.query';
import { AppointmentsService } from '../services/appointments.service';

@ApiTags('appointments')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly service: AppointmentsService) {}

  @Post()
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOkResponse({
    type: AppointmentResponse,
    description: '201 new, 200 replay',
  })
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
  @ApiOkResponse({ type: [AppointmentResponse] })
  list(@Query() q: ListAppointmentsQuery) {
    return this.service.listForDay(q.dealershipId, q.date);
  }

  @Get(':id')
  @ApiOkResponse({ type: AppointmentResponse })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getById(id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOkResponse({ type: AppointmentResponse })
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(id);
  }
}
