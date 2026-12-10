import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient, MainGroup, LeadStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await argon2.hash('Admin@123');
  const userPasswordHash = await argon2.hash('User@123');

  const admin = await prisma.user.upsert({
    where: { email: 'admin@crm.local' },
    update: {
      role: 'ADMIN',
      mainGroup: null,
      isActive: true,
    },
    create: {
      name: 'System Admin',
      email: 'admin@crm.local',
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      mainGroup: null,
      isActive: true,
    },
  });

  const b2bUser = await prisma.user.upsert({
    where: { email: 'b2b@crm.local' },
    update: {},
    create: {
      name: 'Aarav Sharma',
      email: 'b2b@crm.local',
      passwordHash: userPasswordHash,
      role: 'USER',
      mainGroup: 'B2B',
      isActive: true,
    },
  });

  const b2cUser = await prisma.user.upsert({
    where: { email: 'b2c@crm.local' },
    update: {},
    create: {
      name: 'Rohan Verma',
      email: 'b2c@crm.local',
      passwordHash: userPasswordHash,
      role: 'USER',
      mainGroup: 'B2C',
      isActive: true,
    },
  });

  const productConfigs: Array<{ mainGroup: MainGroup; name: string }> = [
    { mainGroup: 'B2B', name: 'Liver' },
    { mainGroup: 'B2B', name: 'KS' },
    { mainGroup: 'B2B', name: 'Churn' },
    { mainGroup: 'B2C', name: 'Liver' },
    { mainGroup: 'B2C', name: 'RTO' },
    { mainGroup: 'B2C', name: 'KS' },
  ];

  const productGroups: Record<string, { id: string; mainGroup: MainGroup; name: string }> = {};

  for (const cfg of productConfigs) {
    const pg = await prisma.productGroup.upsert({
      where: {
        mainGroup_name: {
          mainGroup: cfg.mainGroup,
          name: cfg.name,
        },
      },
      update: {},
      create: {
        mainGroup: cfg.mainGroup,
        name: cfg.name,
        isActive: true,
        batchSize: 10,
        dailyLimit: 100,
      },
    });
    productGroups[`${cfg.mainGroup}:${cfg.name}`] = pg;
  }

  const existingLeadCount = await prisma.lead.count();
  if (existingLeadCount === 0) {
    const b2bLiver = productGroups['B2B:Liver'];
    const b2bKs = productGroups['B2B:KS'];
    const b2bChurn = productGroups['B2B:Churn'];
    const b2cLiver = productGroups['B2C:Liver'];

    const sampleLeads = [
      {
        mainGroup: 'B2B' as MainGroup,
        productGroupId: b2bLiver.id,
        name: 'Apex Wellness Clinic',
        phone: '09876543210',
        email: 'contact@apexclinic.in',
        state: 'Maharashtra',
        source: 'IndiaMART',
        customFields: { City: 'Mumbai', Category: 'Clinic' },
        assignTo: b2bUser.id,
        status: 'PENDING' as LeadStatus,
        isRead: false,
      },
      {
        mainGroup: 'B2B' as MainGroup,
        productGroupId: b2bLiver.id,
        name: 'MedCare Distributors',
        phone: '09811223344',
        email: 'orders@medcare.co.in',
        state: 'Delhi',
        source: 'TradeShow',
        customFields: { City: 'New Delhi', GST: 'Verified' },
        assignTo: b2bUser.id,
        status: 'INTERESTED' as LeadStatus,
        isRead: true,
      },
      {
        mainGroup: 'B2B' as MainGroup,
        productGroupId: b2bLiver.id,
        name: 'CarePlus Pharmacy',
        phone: '09711223355',
        email: 'buy@careplus.in',
        state: 'Karnataka',
        source: 'Website',
        customFields: { City: 'Bengaluru' },
        assignTo: b2bUser.id,
        status: 'PENDING' as LeadStatus,
        isRead: false,
      },
      {
        mainGroup: 'B2B' as MainGroup,
        productGroupId: b2bKs.id,
        name: 'Sunrise Pharmacy',
        phone: '09765432109',
        email: 'buyer@sunrisepharma.com',
        state: 'Maharashtra',
        source: 'IndiaMART',
        customFields: { City: 'Pune' },
        assignTo: b2bUser.id,
        status: 'PENDING' as LeadStatus,
        isRead: false,
      },
      {
        mainGroup: 'B2B' as MainGroup,
        productGroupId: b2bKs.id,
        name: 'HealthFirst Medicos',
        phone: '09654321098',
        email: 'sales@healthfirst.in',
        state: 'Gujarat',
        source: 'Referral',
        customFields: { City: 'Ahmedabad' },
        assignTo: b2bUser.id,
        status: 'CALL_NOT_RECEIVED' as LeadStatus,
        isRead: true,
      },
      {
        mainGroup: 'B2B' as MainGroup,
        productGroupId: b2bChurn.id,
        name: 'Metro Herbals',
        phone: '09543210987',
        email: 'info@metroherbals.com',
        state: 'Delhi',
        source: 'Meta Ads',
        customFields: { City: 'Delhi' },
        assignTo: b2bUser.id,
        status: 'PENDING' as LeadStatus,
        isRead: false,
      },
      {
        mainGroup: 'B2B' as MainGroup,
        productGroupId: b2bLiver.id,
        name: 'Unassigned Clinic Lead',
        phone: '09444555666',
        email: 'unassigned@clinic.in',
        state: 'Rajasthan',
        source: 'Website',
        customFields: { City: 'Jaipur' },
        assignTo: null,
        status: 'PENDING' as LeadStatus,
        isRead: false,
      },
      {
        mainGroup: 'B2C' as MainGroup,
        productGroupId: b2cLiver.id,
        name: 'Karan Malhotra',
        phone: '09988776655',
        email: 'karan.m@example.com',
        state: 'Karnataka',
        source: 'Meta Ads',
        customFields: { City: 'Bengaluru' },
        assignTo: b2cUser.id,
        status: 'PENDING' as LeadStatus,
        isRead: false,
      },
    ];

    const batchCache: Record<string, string> = {};

    for (const item of sampleLeads) {
      const lead = await prisma.lead.create({
        data: {
          mainGroup: item.mainGroup,
          productGroupId: item.productGroupId,
          name: item.name,
          phone: item.phone,
          email: item.email,
          state: item.state,
          source: item.source,
          customFields: item.customFields,
        },
      });

      if (item.assignTo) {
        const batchKey = `${item.assignTo}:${item.productGroupId}`;
        if (!batchCache[batchKey]) {
          const batch = await prisma.fetchBatch.create({
            data: {
              userId: item.assignTo,
              productGroupId: item.productGroupId,
              batchSize: 10,
            },
          });
          batchCache[batchKey] = batch.id;
        }

        await prisma.leadAssignment.create({
          data: {
            leadId: lead.id,
            userId: item.assignTo,
            fetchBatchId: batchCache[batchKey],
            status: item.status,
            isRead: item.isRead,
            readAt: item.isRead ? new Date() : null,
          },
        });
      }
    }
  }

  console.log('Seed completed:', {
    admin: admin.email,
    b2bUser: b2bUser.email,
    b2cUser: b2cUser.email,
  });
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
