import {
  Bind,
  Body,
  Controller,
  Delete,
  Dependencies,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { validationPipe } from '../common/validation.pipe';
import { CreateLoanDto } from './dto/create-loan.dto';
import { UpdateLoanDto } from './dto/update-loan.dto';
import { LoansService } from './loans.service';

@Controller('loans')
@UseGuards(JwtAuthGuard)
@Dependencies(LoansService)
export class LoansController {
  constructor(loansService) {
    this.loansService = loansService;
  }

  @Get()
  @Bind(Req())
  findAll(request) {
    return this.loansService.findAllByUser(request.user.sub);
  }

  @Get(':id')
  @Bind(Req(), Param('id'))
  findOne(request, id) {
    return this.loansService.findOne(id, request.user.sub);
  }

  @Post()
  @Bind(Req(), Body(validationPipe(CreateLoanDto)))
  create(request, body) {
    return this.loansService.create(body, request.user.sub);
  }

  // Dipakai ReactJS: POST /api/loans/:id dengan _method=PATCH
  @Post(':id')
  @HttpCode(HttpStatus.OK)
  @Bind(Req(), Param('id'), Body(validationPipe(UpdateLoanDto)))
  updateFromForm(request, id, body) {
    return this.loansService.update(id, body, request.user.sub);
  }

  @Patch(':id')
  @Bind(Req(), Param('id'), Body(validationPipe(UpdateLoanDto)))
  update(request, id, body) {
    return this.loansService.update(id, body, request.user.sub);
  }

  @Put(':id')
  @Bind(Req(), Param('id'), Body(validationPipe(UpdateLoanDto)))
  updatePut(request, id, body) {
    return this.loansService.update(id, body, request.user.sub);
  }

  @Delete(':id')
  @Bind(Req(), Param('id'))
  remove(request, id) {
    return this.loansService.remove(id, request.user.sub);
  }
}
