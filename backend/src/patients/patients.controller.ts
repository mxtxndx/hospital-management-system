import { Req } from '@nestjs/common'
import * as D from '../inputs'
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PatientsService } from './patients.service';

@Controller('patients')

export class PatientsController {
  constructor(private patientsService: PatientsService) {}

  @Post()
  async create(@Body() data: D.CreatePatients) {
    return this.patientsService.create(data);
  }

  @Get()
  async findAll(@Req() req:any,
    @Query('search') search?: string, @Query('skip') skip?: string,
    @Query('take') take?: string,
  ) {
    return this.patientsService.findAll(req.user.role==='DOCTOR'?req.user.id:undefined,
      parseInt(skip || '0'),
      Math.min(100,parseInt(take || '10')), search,
    );
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.patientsService.findById(id);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() data: D.UpdatePatients) {
    return this.patientsService.update(id, data);
  }

  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.patientsService.delete(id);
  }
}

