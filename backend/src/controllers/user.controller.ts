import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { STATUS_ENUM_TO_LABEL, STATUS_LABEL_TO_ENUM } from '../validators/user.validator.js';

function startOfToday(): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

export async function getUserDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const today = startOfToday();

    const [leadsFetchedToday, totalAssigned, unreadCount, pendingCount, latestBatch] =
      await Promise.all([
        prisma.leadAssignment.count({
          where: {
            userId: user.id,
            assignedAt: { gte: today },
            lead: { isDeleted: false },
          },
        }),
        prisma.leadAssignment.count({
          where: { userId: user.id, lead: { isDeleted: false } },
        }),
        prisma.leadAssignment.count({
          where: { userId: user.id, isRead: false, lead: { isDeleted: false } },
        }),
        prisma.leadAssignment.count({
          where: { userId: user.id, status: 'PENDING', lead: { isDeleted: false } },
        }),
        prisma.fetchBatch.findFirst({
          where: { userId: user.id },
          orderBy: { createdAt: 'desc' },
          include: {
            productGroup: { select: { id: true, name: true, dailyLimit: true } },
            assignments: {
              where: { lead: { isDeleted: false } },
              select: { status: true },
            },
          },
        }),
      ]);

    const batchTotal = latestBatch?.assignments.length ?? 0;
    const batchPending =
      latestBatch?.assignments.filter((a) => a.status === 'PENDING').length ?? 0;

    res.json({
      ok: true,
      dashboard: {
        userName: user.name,
        mainGroup: user.mainGroup,
        leadsFetchedToday,
        dailyLimit: latestBatch?.productGroup.dailyLimit ?? 100,
        totalAssigned,
        unreadCount,
        pendingCount,
        currentBatch: latestBatch
          ? {
              id: latestBatch.id,
              productGroupName: latestBatch.productGroup.name,
              total: batchTotal,
              completed: batchTotal - batchPending,
              pending: batchPending,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listUserProductGroups(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const mainGroup = user.mainGroup!;
    const today = startOfToday();

    const groups = await prisma.productGroup.findMany({
      where: { mainGroup, isActive: true },
      orderBy: { name: 'asc' },
    });

    const enriched = await Promise.all(
      groups.map(async (pg) => {
        const [assignedCount, unreadCount, availableLeads, fetchedToday, pendingInBatch] =
          await Promise.all([
            prisma.leadAssignment.count({
              where: {
                userId: user.id,
                lead: { productGroupId: pg.id, isDeleted: false },
              },
            }),
            prisma.leadAssignment.count({
              where: {
                userId: user.id,
                isRead: false,
                lead: { productGroupId: pg.id, isDeleted: false },
              },
            }),
            prisma.lead.count({
              where: {
                productGroupId: pg.id,
                isDeleted: false,
                assignment: null,
              },
            }),
            prisma.leadAssignment.count({
              where: {
                userId: user.id,
                assignedAt: { gte: today },
                lead: { productGroupId: pg.id, isDeleted: false },
              },
            }),
            prisma.leadAssignment.count({
              where: {
                userId: user.id,
                status: 'PENDING',
                lead: { productGroupId: pg.id, isDeleted: false },
              },
            }),
          ]);

        return {
          id: pg.id,
          name: pg.name,
          mainGroup: pg.mainGroup,
          batchSize: pg.batchSize,
          dailyLimit: pg.dailyLimit,
          totalFetchLimit: pg.totalFetchLimit,
          assignedCount,
          unreadCount,
          availableLeads,
          fetchedToday,
          pendingInBatch,
        };
      })
    );

    res.json({ ok: true, productGroups: enriched });
  } catch (err) {
    next(err);
  }
}

export async function listUserLeads(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const mainGroup = user.mainGroup!;

    const markedAs = String(req.query.markedAs || 'unread').toLowerCase();
    const productGroupId = req.query.productGroupId ? String(req.query.productGroupId) : undefined;
    const statusParam = req.query.status ? String(req.query.status) : undefined;
    const stateParam = req.query.state ? String(req.query.state) : undefined;
    const sourceParam = req.query.source ? String(req.query.source) : undefined;
    const dateParam = req.query.date ? String(req.query.date).toLowerCase() : undefined;
    const assignedParam = req.query.assigned ? String(req.query.assigned).toLowerCase() : undefined;
    const search = req.query.search ? String(req.query.search).trim() : undefined;

    const where: Prisma.LeadAssignmentWhereInput = {
      userId: user.id,
      lead: {
        mainGroup,
        isDeleted: false,
      },
    };

    const leadFilter: Prisma.LeadWhereInput = {
      mainGroup,
      isDeleted: false,
    };

    if (productGroupId && productGroupId !== 'ALL') {
      leadFilter.productGroupId = productGroupId;
    }

    if (stateParam && stateParam !== 'ALL') {
      leadFilter.state = stateParam;
    }

    if (sourceParam && sourceParam !== 'ALL') {
      leadFilter.source = sourceParam;
    }

    if (search) {
      leadFilter.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    where.lead = leadFilter;

    if (markedAs === 'unread') {
      where.isRead = false;
    } else if (markedAs === 'read') {
      where.isRead = true;
    }

    if (statusParam && statusParam !== 'ALL' && statusParam in STATUS_LABEL_TO_ENUM) {
      where.status = STATUS_LABEL_TO_ENUM[statusParam];
    }

    if (dateParam && dateParam !== 'all') {
      const now = new Date();
      if (dateParam === 'today') {
        where.assignedAt = { gte: startOfToday() };
      } else if (dateParam === 'last7') {
        const d = new Date(now);
        d.setDate(d.getDate() - 7);
        where.assignedAt = { gte: d };
      } else if (dateParam === 'last30') {
        const d = new Date(now);
        d.setDate(d.getDate() - 30);
        where.assignedAt = { gte: d };
      }
    }

    if (assignedParam === 'latest_batch') {
      const latestBatch = await prisma.fetchBatch.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (latestBatch) {
        where.fetchBatchId = latestBatch.id;
      }
    }

    const [assignments, allUserAssignmentsForMeta] = await Promise.all([
      prisma.leadAssignment.findMany({
        where,
        orderBy: [{ isRead: 'asc' }, { assignedAt: 'desc' }],
        include: {
          lead: {
            include: {
              productGroup: { select: { id: true, name: true, mainGroup: true } },
            },
          },
        },
      }),
      prisma.leadAssignment.findMany({
        where: {
          userId: user.id,
          lead: {
            mainGroup,
            isDeleted: false,
            ...(productGroupId && productGroupId !== 'ALL' ? { productGroupId } : {}),
          },
        },
        select: {
          isRead: true,
          lead: { select: { state: true, source: true } },
        },
      }),
    ]);

    const statesSet = new Set<string>();
    const sourcesSet = new Set<string>();
    let unreadTotal = 0;
    let readTotal = 0;

    for (const row of allUserAssignmentsForMeta) {
      if (row.isRead) readTotal += 1;
      else unreadTotal += 1;
      if (row.lead.state) statesSet.add(row.lead.state);
      if (row.lead.source) sourcesSet.add(row.lead.source);
    }

    const formattedLeads = assignments.map((a) => ({
      assignmentId: a.id,
      leadId: a.lead.id,
      mainGroup: a.lead.mainGroup,
      productGroupId: a.lead.productGroup.id,
      productGroupName: a.lead.productGroup.name,
      name: a.lead.name ?? 'Unnamed Lead',
      phone: a.lead.phone ?? '',
      email: a.lead.email ?? '',
      state: a.lead.state ?? '',
      source: a.lead.source ?? '',
      customFields: (a.lead.customFields as Record<string, string>) ?? {},
      status: STATUS_ENUM_TO_LABEL[a.status],
      isRead: a.isRead,
      readAt: a.readAt,
      assignedAt: a.assignedAt,
    }));

    res.json({
      ok: true,
      leads: formattedLeads,
      counts: {
        all: unreadTotal + readTotal,
        unread: unreadTotal,
        read: readTotal,
      },
      filterOptions: {
        states: Array.from(statesSet).sort(),
        sources: Array.from(sourcesSet).sort(),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function markLeadAsRead(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const assignmentId = String(req.params.assignmentId);

    const existing = await prisma.leadAssignment.findFirst({
      where: { id: assignmentId, userId: user.id },
    });

    if (!existing) {
      res.status(404).json({ ok: false, message: 'Assigned lead not found.' });
      return;
    }

    if (existing.isRead) {
      res.json({
        ok: true,
        assignment: {
          assignmentId: existing.id,
          isRead: existing.isRead,
          readAt: existing.readAt,
        },
      });
      return;
    }

    const updated = await prisma.leadAssignment.update({
      where: { id: existing.id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    if (req.impersonatorAdmin) {
      await prisma.auditLog.create({
        data: {
          actorId: req.impersonatorAdmin.id,
          action: 'ADMIN_MARKED_USER_LEAD_READ',
          entityType: 'LeadAssignment',
          entityId: updated.id,
          details: { actedAsUserId: user.id },
        },
      });
    }

    res.json({
      ok: true,
      assignment: {
        assignmentId: updated.id,
        isRead: updated.isRead,
        readAt: updated.readAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAssignedLeadStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const assignmentId = String(req.params.assignmentId);
    const { status } = req.body as { status: string };
    const enumStatus = STATUS_LABEL_TO_ENUM[status];

    const existing = await prisma.leadAssignment.findFirst({
      where: { id: assignmentId, userId: user.id },
    });

    if (!existing) {
      res.status(404).json({ ok: false, message: 'Assigned lead not found.' });
      return;
    }

    const updated = await prisma.leadAssignment.update({
      where: { id: existing.id },
      data: {
        status: enumStatus,
        isRead: true,
        readAt: existing.readAt ?? new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: req.impersonatorAdmin?.id ?? user.id,
        action: 'LEAD_STATUS_UPDATED',
        entityType: 'LeadAssignment',
        entityId: updated.id,
        details: {
          previousStatus: existing.status,
          newStatus: updated.status,
          actedAsUserId: user.id,
          impersonatedByAdminId: req.impersonatorAdmin?.id ?? null,
        },
      },
    });

    res.json({
      ok: true,
      assignment: {
        assignmentId: updated.id,
        status: STATUS_ENUM_TO_LABEL[updated.status],
        isRead: updated.isRead,
        readAt: updated.readAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function fetchLeadBatch(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const productGroupId = String(req.params.id);
    const today = startOfToday();

    const productGroup = await prisma.productGroup.findFirst({
      where: {
        id: productGroupId,
        mainGroup: user.mainGroup!,
        isActive: true,
      },
    });

    if (!productGroup) {
      res.status(404).json({ ok: false, message: 'Product group not found for your main group.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      // Lock user's row to serialize concurrent fetch requests from the same user
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;

      const [pendingCount, unreadCount] = await Promise.all([
        tx.leadAssignment.count({
        where: {
          userId: user.id,
          status: 'PENDING',
          lead: { productGroupId: productGroup.id, isDeleted: false },
        },
        }),
        tx.leadAssignment.count({
          where: {
            userId: user.id,
            isRead: false,
            lead: { productGroupId: productGroup.id, isDeleted: false },
          },
        }),
      ]);

      if (pendingCount > 0) {
        return { error: `You still have ${pendingCount} Pending lead(s) in this product group.` };
      }

      if (unreadCount > 0) {
        return { error: `Open all ${unreadCount} unread lead(s) in this product group before fetching more.` };
      }

      const fetchedToday = await tx.leadAssignment.count({
        where: {
          userId: user.id,
          assignedAt: { gte: today },
          lead: { productGroupId: productGroup.id, isDeleted: false },
        },
      });

      const totalFetched = await tx.leadAssignment.count({
        where: {
          userId: user.id,
          lead: { productGroupId: productGroup.id, isDeleted: false },
        },
      });

      const remainingQuota = productGroup.dailyLimit - fetchedToday;
      if (remainingQuota <= 0) {
        return { error: `Daily limit of ${productGroup.dailyLimit} leads reached for today.` };
      }

      const remainingTotal = productGroup.totalFetchLimit > 0
        ? productGroup.totalFetchLimit - totalFetched
        : Number.POSITIVE_INFINITY;
      if (remainingTotal <= 0) {
        return { error: `Total fetch limit of ${productGroup.totalFetchLimit} leads reached for this product group.` };
      }

      const takeCount = Math.min(productGroup.batchSize, remainingQuota, remainingTotal);

      const availableLeads = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT l.id
        FROM "Lead" l
        LEFT JOIN "LeadAssignment" la ON la."leadId" = l.id
        WHERE l."productGroupId" = ${productGroup.id}
          AND l."mainGroup"::text = ${user.mainGroup!}
          AND l."isDeleted" = false
          AND la.id IS NULL
        ORDER BY l."createdAt" ASC
        LIMIT ${takeCount}
        FOR UPDATE OF l SKIP LOCKED
      `;

      if (availableLeads.length === 0) {
        return { error: 'No unassigned leads are currently available in this product group.' };
      }

      const batch = await tx.fetchBatch.create({
        data: {
          userId: user.id,
          productGroupId: productGroup.id,
          batchSize: availableLeads.length,
        },
      });

      await tx.leadAssignment.createMany({
        data: availableLeads.map((l) => ({
          leadId: l.id,
          userId: user.id,
          fetchBatchId: batch.id,
          status: 'PENDING',
          isRead: false,
        })),
      });

      await tx.auditLog.create({
        data: {
          actorId: req.impersonatorAdmin?.id ?? user.id,
          action: 'USER_LEADS_FETCHED',
          entityType: 'FetchBatch',
          entityId: batch.id,
          details: {
            userId: user.id,
            productGroupId: productGroup.id,
            fetchedCount: availableLeads.length,
            impersonatedByAdminId: req.impersonatorAdmin?.id ?? null,
          },
        },
      });

      return { batchId: batch.id, count: availableLeads.length };
    });

    if ('error' in result) {
      res.status(400).json({ ok: false, message: result.error });
      return;
    }

    res.status(201).json({
      ok: true,
      message: `Assigned ${result.count} lead(s) to your account.`,
      batch: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getCurrentBatch(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const batch = await prisma.fetchBatch.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        productGroup: { select: { id: true, name: true } },
        assignments: {
          where: { lead: { isDeleted: false } },
          select: { id: true, status: true, isRead: true },
        },
      },
    });

    res.json({ ok: true, batch });
  } catch (err) {
    next(err);
  }
}
