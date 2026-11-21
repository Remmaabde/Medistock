import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { JwtAuthGuard, SalesRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { InitiatePaymentDto } from './payments.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Ethiopian Payment Gateways (Chapa & Telebirr)')
@Controller('api/v1/sales/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.POS_SELL)
  @Post('initiate')
  initiate(@Body() dto: InitiatePaymentDto, @Req() req: SalesRequest) {
    return this.paymentsService.initiatePayment(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.POS_SELL)
  @Get(':txRef/verify')
  verify(
    @Param('txRef') txRef: string,
    @Query('sandboxApprove') sandboxApprove: string | undefined,
    @Req() req: SalesRequest,
  ) {
    return this.paymentsService.verifyPayment(req.user, txRef, sandboxApprove === 'true');
  }

  @Post('webhooks/chapa')
  chapaWebhook(
    @Body() body: Record<string, unknown>,
    @Headers('chapa-signature') chapaSig?: string,
    @Headers('x-chapa-signature') xChapaSig?: string,
  ) {
    return this.paymentsService.handleChapaWebhook(
      JSON.stringify(body),
      chapaSig || xChapaSig,
      body,
    );
  }

  @Post('webhooks/telebirr')
  telebirrWebhook(@Body() body: Record<string, unknown>) {
    return this.paymentsService.handleTelebirrWebhook(body);
  }
}
