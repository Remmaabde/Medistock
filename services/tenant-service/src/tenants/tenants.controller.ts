import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { JwtAuthGuard, TenantRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import {
  BootstrapOrganizationDto,
  CreateBranchDto,
  CreateTaxConfigDto,
  UpdateBranchDto,
  UpdateOrganizationDto,
} from './dto/tenant.dto';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants & Branches')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Post('organizations/bootstrap')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  bootstrap(@Body() dto: BootstrapOrganizationDto, @Req() req: TenantRequest) {
    return this.tenantsService.bootstrapOrganization(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Get('organizations/current')
  @RequirePermissions(PERMISSIONS.BRANCH_READ)
  getCurrent(@Req() req: TenantRequest) {
    return this.tenantsService.getCurrentOrganization(req.user.tenantId);
  }

  @Patch('organizations/current')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  updateCurrent(@Body() dto: UpdateOrganizationDto, @Req() req: TenantRequest) {
    return this.tenantsService.updateCurrentOrganization(req.user.tenantId, dto);
  }

  @Get('branches')
  @RequirePermissions(PERMISSIONS.BRANCH_READ)
  listBranches(@Req() req: TenantRequest) {
    return this.tenantsService.listBranches(req.user);
  }

  @Get('branches/:id')
  @RequirePermissions(PERMISSIONS.BRANCH_READ)
  getBranch(@Param('id', ParseUUIDPipe) id: string, @Req() req: TenantRequest) {
    return this.tenantsService.getBranch(req.user, id);
  }

  @Post('branches')
  @RequirePermissions(PERMISSIONS.BRANCH_MANAGE)
  createBranch(@Body() dto: CreateBranchDto, @Req() req: TenantRequest) {
    return this.tenantsService.createBranch(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Patch('branches/:id')
  @RequirePermissions(PERMISSIONS.BRANCH_MANAGE)
  updateBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
    @Req() req: TenantRequest,
  ) {
    return this.tenantsService.updateBranch(req.user, id, dto);
  }

  @Get('tax-configs')
  @RequirePermissions(PERMISSIONS.BRANCH_READ)
  listTaxConfigs(@Req() req: TenantRequest) {
    return this.tenantsService.listTaxConfigs(req.user.tenantId);
  }

  @Post('tax-configs')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  createTaxConfig(@Body() dto: CreateTaxConfigDto, @Req() req: TenantRequest) {
    return this.tenantsService.createTaxConfig(req.user.tenantId, dto);
  }
}
