import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { JwtAuthGuard, ReportingRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { AiAssistantService, AskAiDto } from './ai-assistant.service';

@ApiTags('AI Pharmacy Copilot')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/reports/ai-assistant')
export class AiAssistantController {
  constructor(private readonly aiService: AiAssistantService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  ask(@Body() dto: AskAiDto, @Req() req: ReportingRequest) {
    return this.aiService.ask(
      req.user,
      dto,
      req.headers.authorization || '',
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }
}
