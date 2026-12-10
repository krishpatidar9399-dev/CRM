import { z } from 'zod';
import { LeadStatus } from '@prisma/client';

export const STATUS_LABEL_TO_ENUM: Record<string, LeadStatus> = {
  Pending: 'PENDING',
  'Call Not Received': 'CALL_NOT_RECEIVED',
  'Switch Off': 'SWITCH_OFF',
  Busy: 'BUSY',
  Interested: 'INTERESTED',
  'Not Interested': 'NOT_INTERESTED',
  'Wrong Number': 'WRONG_NUMBER',
  PENDING: 'PENDING',
  CALL_NOT_RECEIVED: 'CALL_NOT_RECEIVED',
  SWITCH_OFF: 'SWITCH_OFF',
  BUSY: 'BUSY',
  INTERESTED: 'INTERESTED',
  NOT_INTERESTED: 'NOT_INTERESTED',
  WRONG_NUMBER: 'WRONG_NUMBER',
};

export const STATUS_ENUM_TO_LABEL: Record<LeadStatus, string> = {
  PENDING: 'Pending',
  CALL_NOT_RECEIVED: 'Call Not Received',
  SWITCH_OFF: 'Switch Off',
  BUSY: 'Busy',
  INTERESTED: 'Interested',
  NOT_INTERESTED: 'Not Interested',
  WRONG_NUMBER: 'Wrong Number',
};

export const updateLeadStatusSchema = z.object({
  status: z.string().refine((val) => val in STATUS_LABEL_TO_ENUM, {
    message: 'Invalid lead status',
  }),
});
