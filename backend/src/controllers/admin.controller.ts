import { Request, Response, NextFunction } from 'express';
import type { Prisma } from '@prisma/client';
import argon2 from 'argon2';
import { prisma } from '../config/prisma.js';
import { analyzeLeadImportFile, type LeadImportColumnMapping } from '../services/leadImport.service.js';
import { STATUS_ENUM_TO_LABEL, STATUS_LABEL_TO_ENUM } from '../validators/user.validator.js';

function getColumnMapping(body: Record<string, unknown>): LeadImportColumnMapping | undefined {
  if (body.manualColumns !== true) return undefined;
  return {
    name: Number(body.nameColumn ?? 0),
    phone: Number(body.phoneColumn ?? 0),
    email: Number(body.emailColumn ?? 0),
    city: Number(body.cityColumn ?? 0),
    state: Number(body.stateColumn ?? 0),
    address: Number(body.addressColumn ?? 0),
    pinCode: Number(body.pinCodeColumn ?? 0),
    firstRowIsHeader: body.firstRowIsHeader === true,
  };
}

export async function getAdminDashboard(_req: Request, res: Response, next: NextFunction) {
  try {
    const [totalUsers, activeUsers, groups, usersByMainGroup] = await Promise.all([
      prisma.user.count({ where: { role: 'USER' } }),
      prisma.user.count({ where: { role: 'USER', isActive: true } }),
      prisma.productGroup.findMany({
        orderBy: [{ mainGroup: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { leads: { where: { isDeleted: false } } } } },
      }),
      prisma.user.groupBy({
        by: ['mainGroup'],
        where: { role: 'USER' },
        _count: { _all: true },
      }),
    ]);

    const productGroups = await Promise.all(groups.map(async (group) => {
      const availableLeads = await prisma.lead.count({
        where: { productGroupId: group.id, isDeleted: false, assignment: null },
      });
      return {
        id: group.id,
        name: group.name,
        mainGroup: group.mainGroup,
        totalLeads: group._count.leads,
        availableLeads,
      };
    }));

    const sections = (['B2B', 'B2C'] as const).map((mainGroup) => ({
      mainGroup,
      usersCount: usersByMainGroup.find((entry) => entry.mainGroup === mainGroup)?._count._all ?? 0,
      productGroups: productGroups.filter((group) => group.mainGroup === mainGroup),
    }));

    const totalLeads = productGroups.reduce((sum, group) => sum + group.totalLeads, 0);
    const availableLeads = productGroups.reduce((sum, group) => sum + group.availableLeads, 0);

    res.json({
      ok: true,
      dashboard: {
        totalUsers,
        activeUsers,
        totalLeads,
        availableLeads,
        assignedLeads: totalLeads - availableLeads,
        sections,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listUsers(_req: Request, res: Response, next: NextFunction) {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, email: true, role: true, mainGroup: true, isActive: true, createdAt: true },
    });
    res.json({ ok: true, users });
  } catch (err) {
    next(err);
  }
}

export async function getMisReport(req: Request, res: Response, next: NextFunction) {
  try {
    const from = String(req.query.from ?? '');
    const to = String(req.query.to ?? '');
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    const isRealDate = (value: string) => {
      if (!datePattern.test(value)) return false;
      const parsed = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!isRealDate(from) || !isRealDate(to)) {
      res.status(400).json({ ok: false, message: 'Choose a valid start and end date.' });
      return;
    }

    // Reports use India business dates (UTC+05:30), independent of the server timezone.
    const startAt = new Date(`${from}T00:00:00+05:30`);
    const endAt = new Date(`${to}T00:00:00+05:30`);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || startAt > endAt) {
      res.status(400).json({ ok: false, message: 'The start date must be on or before the end date.' });
      return;
    }
    endAt.setUTCDate(endAt.getUTCDate() + 1);

    const [users, fetchedRows, workedRows] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'USER' },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, email: true, mainGroup: true, isActive: true },
      }),
      prisma.leadAssignment.groupBy({
        by: ['userId'],
        where: { assignedAt: { gte: startAt, lt: endAt } },
        _count: { _all: true },
      }),
      prisma.$queryRaw<Array<{ userId: string; worked: bigint }>>`
        SELECT COALESCE("details"->>'actedAsUserId', "actorId") AS "userId",
               COUNT(DISTINCT "entityId") AS "worked"
        FROM "AuditLog"
        WHERE "action" = 'LEAD_STATUS_UPDATED'
          AND "entityType" = 'LeadAssignment'
          AND "createdAt" >= ${startAt}
          AND "createdAt" < ${endAt}
          AND COALESCE("details"->>'actedAsUserId', "actorId") IS NOT NULL
        GROUP BY 1
      `,
    ]);

    const fetchedByUser = new Map(fetchedRows.map((row) => [row.userId, row._count._all]));
    const workedByUser = new Map(workedRows.map((row) => [row.userId, Number(row.worked)]));
    const report = users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      mainGroup: user.mainGroup,
      isActive: user.isActive,
      fetchedLeads: fetchedByUser.get(user.id) ?? 0,
      workedLeads: workedByUser.get(user.id) ?? 0,
    }));

    res.json({
      ok: true,
      from,
      to,
      totals: {
        users: report.length,
        fetchedLeads: report.reduce((sum, row) => sum + row.fetchedLeads, 0),
        workedLeads: report.reduce((sum, row) => sum + row.workedLeads, 0),
      },
      report,
    });
  } catch (err) {
    next(err);
  }
}

export async function createUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, email, password, mainGroup } = req.body as {
      name: string;
      email: string;
      password: string;
      mainGroup: 'B2B' | 'B2C';
    };
    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const [existingEmail, existingName] = await Promise.all([
      prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
      prisma.user.findFirst({
        where: { name: { equals: normalizedName, mode: 'insensitive' } },
        select: { id: true },
      }),
    ]);
    if (existingEmail) {
      res.status(409).json({ ok: false, message: 'A user with this email already exists.' });
      return;
    }
    if (existingName) {
      res.status(409).json({ ok: false, message: 'A user with this name already exists. Names must be unique for name-based login.' });
      return;
    }

    const user = await prisma.user.create({
      data: {
        name: normalizedName,
        email: normalizedEmail,
        passwordHash: await argon2.hash(password),
        role: 'USER',
        mainGroup,
        isActive: true,
      },
      select: { id: true, name: true, email: true, role: true, mainGroup: true, isActive: true, createdAt: true },
    });
    res.status(201).json({ ok: true, user });
  } catch (err) {
    next(err);
  }
}

export async function updateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const { name, email, mainGroup, isActive } = req.body as {
      name?: string;
      email?: string;
      mainGroup?: 'B2B' | 'B2C';
      isActive?: boolean;
    };
    if (email) {
      const existing = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true } });
      if (existing && existing.id !== id) {
        res.status(409).json({ ok: false, message: 'A user with this email already exists.' });
        return;
      }
    }
    if (name) {
      const existing = await prisma.user.findFirst({
        where: { name: { equals: name.trim(), mode: 'insensitive' }, id: { not: id } },
        select: { id: true },
      });
      if (existing) {
        res.status(409).json({ ok: false, message: 'A user with this name already exists.' });
        return;
      }
    }
    const user = await prisma.user.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(email !== undefined ? { email: email.trim().toLowerCase() } : {}),
        ...(mainGroup !== undefined ? { mainGroup } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      select: { id: true, name: true, email: true, role: true, mainGroup: true, isActive: true, createdAt: true },
    });
    res.json({ ok: true, user });
  } catch (err) {
    next(err);
  }
}

export async function deleteUser(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    if (id === req.user!.id) {
      res.status(400).json({ ok: false, message: 'You cannot delete the Admin account you are signed in with.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { id: true, name: true, email: true, role: true },
      });
      if (!target) return { notFound: true as const };
      if (target.role !== 'USER') return { protectedAccount: true as const };

      const [assignmentCount, fetchBatchCount, importBatchCount, auditLogCount] = await Promise.all([
        tx.leadAssignment.count({ where: { userId: id } }),
        tx.fetchBatch.count({ where: { userId: id } }),
        tx.leadImportBatch.count({ where: { uploadedById: id } }),
        tx.auditLog.count({
          where: { OR: [{ actorId: id }, { entityType: 'User', entityId: id }] },
        }),
      ]);

      if (assignmentCount || fetchBatchCount || importBatchCount || auditLogCount) {
        return {
          hasHistory: true as const,
          assignmentCount,
          fetchBatchCount,
          importBatchCount,
          auditLogCount,
        };
      }

      await tx.user.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'USER_DELETED',
          entityType: 'User',
          entityId: id,
          details: { userName: target.name, userEmail: target.email },
        },
      });
      return { deleted: true as const, name: target.name };
    });

    if ('notFound' in result) {
      res.status(404).json({ ok: false, message: 'User not found.' });
      return;
    }
    if ('protectedAccount' in result) {
      res.status(400).json({ ok: false, message: 'Admin accounts cannot be deleted from HR.' });
      return;
    }
    if ('hasHistory' in result) {
      res.status(409).json({
        ok: false,
        message: `This account has ${result.assignmentCount} assigned lead(s), ${result.fetchBatchCount} fetch batch(es), ${result.importBatchCount} import batch(es), and ${result.auditLogCount} audit record(s). Deactivate it to preserve its history.`,
      });
      return;
    }

    res.json({ ok: true, message: `Deleted user account for ${result.name}.` });
  } catch (err) {
    next(err);
  }
}

export async function resetUserPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const { password } = req.body as { password: string };
    const target = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!target) {
      res.status(404).json({ ok: false, message: 'User not found.' });
      return;
    }
    const passwordHash = await argon2.hash(password);
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { passwordHash } }),
      prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'USER_PASSWORD_RESET',
          entityType: 'User',
          entityId: id,
          details: { userName: target.name },
        },
      }),
    ]);
    res.json({ ok: true, message: `Password reset for ${target.name}.` });
  } catch (err) {
    next(err);
  }
}

export async function openAsUser(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true, mainGroup: true, isActive: true },
    });
    if (!target || target.role !== 'USER') {
      res.status(404).json({ ok: false, message: 'Normal user account not found.' });
      return;
    }
    if (!target.isActive) {
      res.status(400).json({ ok: false, message: 'Inactive users cannot be opened. Activate the account first.' });
      return;
    }

    const admin = req.user!;
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'ADMIN_OPENED_USER_ACCOUNT',
        entityType: 'User',
        entityId: target.id,
        details: { adminName: admin.name, userName: target.name },
      },
    });

    req.session.impersonatorUserId = admin.id;
    req.session.userId = target.id;
    req.session.save((err) => {
      if (err) {
        next(err);
        return;
      }
      res.json({
        ok: true,
        user: target,
        impersonation: { adminId: admin.id, adminName: admin.name },
      });
    });
  } catch (err) {
    next(err);
  }
}

export async function listProductGroups(_req: Request, res: Response, next: NextFunction) {
  try {
    const groups = await prisma.productGroup.findMany({
      orderBy: [{ mainGroup: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            leads: { where: { isDeleted: false } },
          },
        },
      },
    });

    const formatted = await Promise.all(
      groups.map(async (pg) => {
        const availableLeads = await prisma.lead.count({
          where: { productGroupId: pg.id, isDeleted: false, assignment: null },
        });
        return {
          id: pg.id,
          name: pg.name,
          mainGroup: pg.mainGroup,
          isActive: pg.isActive,
          batchSize: pg.batchSize,
          dailyLimit: pg.dailyLimit,
          totalFetchLimit: pg.totalFetchLimit,
          totalLeads: pg._count.leads,
          availableLeads,
        };
      })
    );

    res.json({ ok: true, productGroups: formatted });
  } catch (err) {
    next(err);
  }
}

export async function createProductGroup(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, mainGroup } = req.body as { name: string; mainGroup: 'B2B' | 'B2C' };

    const existing = await prisma.productGroup.findUnique({
      where: {
        mainGroup_name: { mainGroup, name: name.trim() },
      },
    });

    if (existing) {
      res.status(409).json({
        ok: false,
        message: `Product group "${name.trim()}" already exists under ${mainGroup}.`,
      });
      return;
    }

    const created = await prisma.productGroup.create({
      data: {
        name: name.trim(),
        mainGroup,
        isActive: true,
      },
    });

    res.status(201).json({
      ok: true,
      productGroup: {
        ...created,
        totalFetchLimit: created.totalFetchLimit,
        totalLeads: 0,
        availableLeads: 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteProductGroup(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const result = await prisma.$transaction(async (tx) => {
      const group = await tx.productGroup.findUnique({ where: { id }, select: { id: true, name: true } });
      if (!group) return { notFound: true as const };

      const [leadCount, importBatchCount, fetchBatchCount] = await Promise.all([
        tx.lead.count({ where: { productGroupId: id } }),
        tx.leadImportBatch.count({ where: { productGroupId: id } }),
        tx.fetchBatch.count({ where: { productGroupId: id } }),
      ]);
      if (leadCount || importBatchCount || fetchBatchCount) {
        return {
          inUse: true as const,
          leadCount,
          importBatchCount,
          fetchBatchCount,
        };
      }

      await tx.productGroup.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'PRODUCT_GROUP_DELETED',
          entityType: 'ProductGroup',
          entityId: id,
          details: { name: group.name },
        },
      });
      return { deleted: true as const, name: group.name };
    });

    if ('notFound' in result) {
      res.status(404).json({ ok: false, message: 'Product group not found.' });
      return;
    }
    if ('inUse' in result) {
      res.status(409).json({
        ok: false,
        message: `Cannot delete this product group because it has ${result.leadCount} lead(s), ${result.importBatchCount} import batch(es), and ${result.fetchBatchCount} fetch batch(es). Deactivate it to keep its history.`,
      });
      return;
    }

    res.json({ ok: true, message: `Deleted product group "${result.name}".` });
  } catch (err) {
    next(err);
  }
}

export async function updateProductGroup(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const { name, isActive } = req.body as { name?: string; isActive?: boolean };

    const updated = await prisma.productGroup.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
    });

    res.json({ ok: true, productGroup: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateProductGroupLimits(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const { batchSize, dailyLimit, totalFetchLimit } = req.body as {
      batchSize: number;
      dailyLimit: number;
      totalFetchLimit: number;
    };

    const updated = await prisma.productGroup.update({
      where: { id },
      data: { batchSize, dailyLimit, totalFetchLimit },
    });

    res.json({ ok: true, productGroup: updated });
  } catch (err) {
    next(err);
  }
}

export async function listLeads(req: Request, res: Response, next: NextFunction) {
  try {
    const productGroupId = req.query.productGroupId ? String(req.query.productGroupId) : undefined;
    const status = req.query.status ? String(req.query.status) : 'ALL';
    const availability = req.query.availability ? String(req.query.availability) : 'ALL';
    const search = req.query.search ? String(req.query.search).trim() : '';

    const groups = await prisma.productGroup.findMany({
      orderBy: [{ mainGroup: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { leads: { where: { isDeleted: false } } } } },
    });
    const productGroups = await Promise.all(groups.map(async (group) => {
      const [availableLeads, groupedStatuses] = await Promise.all([
        prisma.lead.count({ where: { productGroupId: group.id, isDeleted: false, assignment: null } }),
        prisma.leadAssignment.groupBy({
          by: ['status'],
          where: { lead: { productGroupId: group.id, isDeleted: false } },
          _count: { _all: true },
        }),
      ]);
      return {
        id: group.id,
        name: group.name,
        mainGroup: group.mainGroup,
        totalLeads: group._count.leads,
        availableLeads,
        statusCounts: groupedStatuses.map((entry) => ({
          status: STATUS_ENUM_TO_LABEL[entry.status],
          count: entry._count._all,
        })),
      };
    }));

    const leadWhere: Prisma.LeadWhereInput = { isDeleted: false };
    if (productGroupId) leadWhere.productGroupId = productGroupId;
    if (status === 'UNASSIGNED') leadWhere.assignment = null;
    else if (status !== 'ALL' && STATUS_LABEL_TO_ENUM[status]) {
      leadWhere.assignment = { is: { status: STATUS_LABEL_TO_ENUM[status] } };
    }
    if (availability === 'AVAILABLE') leadWhere.assignment = null;
    if (availability === 'ASSIGNED' && leadWhere.assignment === undefined) {
      leadWhere.assignment = { isNot: null };
    }
    if (search) {
      leadWhere.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.lead.findMany({
      where: leadWhere,
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        productGroup: { select: { id: true, name: true, mainGroup: true } },
        importBatch: { select: { fileName: true } },
        assignment: { include: { user: { select: { name: true } } } },
      },
    });

    res.json({
      ok: true,
      productGroups,
      leads: rows.map((lead) => ({
        id: lead.id,
        name: lead.name ?? 'Unnamed Lead',
        phone: lead.phone ?? '',
        email: lead.email ?? '',
        mainGroup: lead.mainGroup,
        productGroupId: lead.productGroup.id,
        productGroupName: lead.productGroup.name,
        importBatchName: lead.importBatch?.fileName ?? 'Manual/unknown',
        isAssigned: Boolean(lead.assignment),
        assignedToName: lead.assignment?.user.name,
        status: lead.assignment ? STATUS_ENUM_TO_LABEL[lead.assignment.status] : null,
        isRead: lead.assignment?.isRead ?? false,
      })),
      resultLimit: 500,
    });
  } catch (err) {
    next(err);
  }
}

export async function previewLeadImport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Please upload an .xlsx or .csv file.' });
      return;
    }

    const { mainGroup, productGroupId } = req.body as {
      mainGroup: 'B2B' | 'B2C';
      productGroupId: string;
    };

    const productGroup = await prisma.productGroup.findFirst({
      where: { id: productGroupId, mainGroup },
    });

    if (!productGroup) {
      res.status(404).json({
        ok: false,
        message: `Selected product group was not found under ${mainGroup}.`,
      });
      return;
    }

    const analysis = await analyzeLeadImportFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mainGroup,
      productGroupId: productGroup.id,
      columnMapping: getColumnMapping(req.body as Record<string, unknown>),
    });

    res.json({
      ok: true,
      preview: {
        fileName: analysis.fileName,
        mainGroup: productGroup.mainGroup,
        productGroupId: productGroup.id,
        productGroupName: productGroup.name,
        headers: analysis.headers,
        totalRows: analysis.totalRows,
        validRows: analysis.validRowsCount,
        invalidRows: analysis.invalidRowsCount,
        duplicateRows: analysis.duplicateRowsCount,
        sampleRows: analysis.sampleRows,
        invalidRowDetails: analysis.invalidRowDetails,
        duplicateWarnings: analysis.duplicateWarnings,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function confirmLeadImport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Please upload an .xlsx or .csv file.' });
      return;
    }

    const { mainGroup, productGroupId, includeDuplicates } = req.body as {
      mainGroup: 'B2B' | 'B2C';
      productGroupId: string;
      includeDuplicates?: string | boolean;
    };

    const allowDuplicates = String(includeDuplicates) === 'true';

    const productGroup = await prisma.productGroup.findFirst({
      where: { id: productGroupId, mainGroup },
    });

    if (!productGroup) {
      res.status(404).json({
        ok: false,
        message: `Selected product group was not found under ${mainGroup}.`,
      });
      return;
    }

    const analysis = await analyzeLeadImportFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mainGroup,
      productGroupId: productGroup.id,
      columnMapping: getColumnMapping(req.body as Record<string, unknown>),
    });

    const rowsToInsert = allowDuplicates
      ? analysis.validRows
      : analysis.validRows.filter((row) => !row.isDuplicate);

    if (rowsToInsert.length === 0) {
      res.status(400).json({
        ok: false,
        message:
          'No leads to import. All rows were either invalid or skipped as potential duplicates.',
      });
      return;
    }

    const actorId = req.user!.id;

    const result = await prisma.$transaction(async (tx) => {
      const importBatch = await tx.leadImportBatch.create({
        data: {
          fileName: analysis.fileName,
          mainGroup: productGroup.mainGroup,
          productGroupId: productGroup.id,
          uploadedById: actorId,
          totalRows: analysis.totalRows,
          validRows: rowsToInsert.length,
          invalidRows: analysis.invalidRowsCount,
          duplicateRows: analysis.duplicateRowsCount,
        },
      });

      const created = await tx.lead.createMany({
        data: rowsToInsert.map((row) => ({
          mainGroup: productGroup.mainGroup,
          productGroupId: productGroup.id,
          importBatchId: importBatch.id,
          name: row.name,
          phone: row.phone,
          email: row.email,
          state: row.state,
          source: row.source,
          customFields: row.customFields,
        })),
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'LEADS_IMPORTED',
          entityType: 'LeadImportBatch',
          entityId: importBatch.id,
          details: {
            fileName: analysis.fileName,
            mainGroup: productGroup.mainGroup,
            productGroupName: productGroup.name,
            insertedCount: created.count,
            skippedDuplicates: allowDuplicates ? 0 : analysis.duplicateRowsCount,
            invalidRows: analysis.invalidRowsCount,
          },
        },
      });

      return {
        importBatchId: importBatch.id,
        insertedCount: created.count,
      };
    });

    res.status(201).json({
      ok: true,
      message: `Successfully imported ${result.insertedCount} lead(s) into ${productGroup.mainGroup} → ${productGroup.name}.`,
      importBatchId: result.importBatchId,
      insertedCount: result.insertedCount,
      skippedDuplicates: allowDuplicates ? 0 : analysis.duplicateRowsCount,
      invalidRows: analysis.invalidRowsCount,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteLeadsByFilter(req: Request, res: Response, next: NextFunction) {
  try {
    const { productGroupId, status } = req.body as { productGroupId: string; status: string };
    const assignment = status === 'UNASSIGNED'
      ? null
      : { is: { status: STATUS_LABEL_TO_ENUM[status] } };
    const result = await prisma.$transaction(async (tx) => {
      const deleted = await tx.lead.updateMany({
        where: { productGroupId, isDeleted: false, assignment },
        data: { isDeleted: true, deletedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'LEADS_BULK_SOFT_DELETED',
          entityType: 'Lead',
          details: { productGroupId, status, deletedCount: deleted.count },
        },
      });
      return deleted.count;
    });
    res.json({ ok: true, deletedCount: result, message: `Moved ${result} lead(s) to deleted.` });
  } catch (err) {
    next(err);
  }
}

export async function softDeleteLead(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const lead = await prisma.lead.findUnique({ where: { id }, select: { id: true } });
    if (!lead) {
      res.status(404).json({ ok: false, message: 'Lead not found.' });
      return;
    }
    await prisma.lead.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date() } });
    res.json({ ok: true, message: 'Lead moved to deleted.' });
  } catch (err) {
    next(err);
  }
}
