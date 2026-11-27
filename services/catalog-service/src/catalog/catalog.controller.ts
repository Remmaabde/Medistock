import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { CatalogRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { CatalogService } from './catalog.service';
import {
  CreateCategoryDto,
  CreateMedicineDto,
  QueryMedicinesDto,
  UpdateMedicineDto,
} from './dto/catalog.dto';

@ApiTags('Medicine Catalog')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('categories')
  @RequirePermissions(PERMISSIONS.CATALOG_READ)
  listCategories(@Req() req: CatalogRequest) {
    return this.catalogService.listCategories(req.user.tenantId);
  }

  @Post('categories')
  @RequirePermissions(PERMISSIONS.CATALOG_WRITE)
  createCategory(@Body() dto: CreateCategoryDto, @Req() req: CatalogRequest) {
    return this.catalogService.createCategory(req.user.tenantId, dto);
  }

  @Get('medicines')
  @RequirePermissions(PERMISSIONS.CATALOG_READ)
  listMedicines(@Query() query: QueryMedicinesDto, @Req() req: CatalogRequest) {
    return this.catalogService.listMedicines(req.user.tenantId, query);
  }

  @Get('medicines/barcode/:barcode')
  @RequirePermissions(PERMISSIONS.CATALOG_READ)
  findByBarcode(@Param('barcode') barcode: string, @Req() req: CatalogRequest) {
    return this.catalogService.findByBarcode(req.user.tenantId, barcode);
  }

  @Get('medicines/:id/alternatives')
  @RequirePermissions(PERMISSIONS.CATALOG_READ)
  findAlternatives(@Param('id', ParseUUIDPipe) id: string, @Req() req: CatalogRequest) {
    return this.catalogService.findAlternatives(req.user.tenantId, id);
  }

  @Post('interactions/check')
  @RequirePermissions(PERMISSIONS.CATALOG_READ)
  checkInteractions(@Body() body: { ingredients?: string[] }) {
    return this.catalogService.checkInteractions(body.ingredients ?? []);
  }

  @Get('medicines/:id')
  @RequirePermissions(PERMISSIONS.CATALOG_READ)
  getMedicine(@Param('id', ParseUUIDPipe) id: string, @Req() req: CatalogRequest) {
    return this.catalogService.getMedicine(req.user.tenantId, id);
  }

  @Post('medicines')
  @RequirePermissions(PERMISSIONS.CATALOG_WRITE)
  createMedicine(@Body() dto: CreateMedicineDto, @Req() req: CatalogRequest) {
    return this.catalogService.createMedicine(
      req.user.tenantId,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Patch('medicines/:id')
  @RequirePermissions(PERMISSIONS.CATALOG_WRITE)
  updateMedicine(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMedicineDto,
    @Req() req: CatalogRequest,
  ) {
    return this.catalogService.updateMedicine(req.user.tenantId, id, dto);
  }
}
