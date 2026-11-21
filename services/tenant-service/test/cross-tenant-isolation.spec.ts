import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PERMISSIONS } from '@medistock/contracts';
import { AppModule } from '../src/app.module';
import { configureTenantApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Cross-Tenant & Branch Isolation (API + PostgreSQL RLS)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const userA = randomUUID();
  const userB = randomUUID();

  let tokenOwnerA: string;
  let tokenOwnerB: string;
  let branchA1Id: string;
  let branchA2Id: string;
  let branchB1Id: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_in_prod_32_chars_min';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureTenantApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    jwtService = new JwtService({ secret: process.env.JWT_ACCESS_SECRET });

    tokenOwnerA = await jwtService.signAsync({
      sub: userA,
      email: 'owner@pharmacy-a.et',
      tenantId: tenantA,
      role: 'ORG_OWNER',
      permissions: Object.values(PERMISSIONS),
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: null,
    });

    tokenOwnerB = await jwtService.signAsync({
      sub: userB,
      email: 'owner@pharmacy-b.et',
      tenantId: tenantB,
      role: 'ORG_OWNER',
      permissions: Object.values(PERMISSIONS),
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: null,
    });

    // Bootstrap Pharmacy A and Pharmacy B
    const resA = await request(app.getHttpServer())
      .post('/api/v1/tenants/organizations/bootstrap')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Pharmacy A PLC', mainBranchName: 'Pharmacy A Main' })
      .expect(201);
    branchA1Id = resA.body.mainBranch.id;

    const resA2 = await request(app.getHttpServer())
      .post('/api/v1/tenants/branches')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ code: 'A-BOLE-02', name: 'Pharmacy A Bole' })
      .expect(201);
    branchA2Id = resA2.body.id;

    const resB = await request(app.getHttpServer())
      .post('/api/v1/tenants/organizations/bootstrap')
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .send({ name: 'Pharmacy B PLC', mainBranchName: 'Pharmacy B Main' })
      .expect(201);
    branchB1Id = resB.body.mainBranch.id;
  });

  afterAll(async () => {
    // Clean up test organizations under RLS context
    await prisma.withTenantRls(tenantA, (tx) =>
      tx.organization.deleteMany({ where: { id: tenantA } }),
    );
    await prisma.withTenantRls(tenantB, (tx) =>
      tx.organization.deleteMany({ where: { id: tenantB } }),
    );
    await app.close();
  });

  it('Pharmacy A only sees its own branches and never Pharmacy B branches', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants/branches')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);

    const ids = res.body.map((b: { id: string }) => b.id);
    expect(ids).toContain(branchA1Id);
    expect(ids).toContain(branchA2Id);
    expect(ids).not.toContain(branchB1Id);
  });

  it('Pharmacy A cannot read or guess Pharmacy B branch by UUID', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/tenants/branches/${branchB1Id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(404);
  });

  it('Pharmacy A cannot update Pharmacy B branch', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/tenants/branches/${branchB1Id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Hacked Branch Name' })
      .expect(404);
  });

  it('Rejects spoofed tenantId in request body', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants/branches')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ tenantId: tenantB, code: 'SPOOF-01', name: 'Spoofed' })
      .expect(400);
  });

  it('Enforces branch-level authorization within the same pharmacy', async () => {
    const restrictedPharmacistToken = await jwtService.signAsync({
      sub: randomUUID(),
      email: 'pharmacist@pharmacy-a.et',
      tenantId: tenantA,
      role: 'PHARMACIST',
      permissions: [PERMISSIONS.BRANCH_READ],
      hasAllBranchAccess: false,
      allowedBranchIds: [branchA1Id],
      activeBranchId: branchA1Id,
    });

    // Allowed on branchA1
    await request(app.getHttpServer())
      .get(`/api/v1/tenants/branches/${branchA1Id}`)
      .set('Authorization', `Bearer ${restrictedPharmacistToken}`)
      .expect(200);

    // Blocked on branchA2
    await request(app.getHttpServer())
      .get(`/api/v1/tenants/branches/${branchA2Id}`)
      .set('Authorization', `Bearer ${restrictedPharmacistToken}`)
      .expect(403);
  });

  it('PostgreSQL RLS blocks cross-tenant queries even without WHERE clause', async () => {
    const rowsVisibleToTenantA = await prisma.withTenantRls(tenantA, async (tx) => {
      return tx.$queryRaw<Array<{ id: string; tenant_id: string }>>`
        SELECT id, tenant_id FROM branches
      `;
    });

    expect(rowsVisibleToTenantA.every((r) => r.tenant_id === tenantA)).toBe(true);
    expect(rowsVisibleToTenantA.some((r) => r.id === branchB1Id)).toBe(false);
  });
});
