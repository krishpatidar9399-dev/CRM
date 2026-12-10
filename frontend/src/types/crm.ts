export type UserRole = 'ADMIN' | 'USER';

export type MainGroup = 'B2B' | 'B2C';

export type LeadStatus =
  | 'Pending'
  | 'Call Not Received'
  | 'Switch Off'
  | 'Busy'
  | 'Interested'
  | 'Not Interested'
  | 'Wrong Number';

export const LEAD_STATUSES: LeadStatus[] = [
  'Pending',
  'Call Not Received',
  'Switch Off',
  'Busy',
  'Interested',
  'Not Interested',
  'Wrong Number',
];

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  mainGroup: MainGroup | null;
  isActive: boolean;
  createdAt: string;
}

export interface ProductGroupRecord {
  id: string;
  name: string;
  mainGroup: MainGroup;
  isActive: boolean;
  batchSize: number;
  dailyLimit: number;
  totalFetchLimit: number;
  totalLeads: number;
  availableLeads: number;
}

export interface LeadRecord {
  id: string;
  mainGroup: MainGroup;
  productGroupId: string;
  productGroupName: string;
  name: string;
  phone: string;
  email: string;
  customFields: Record<string, string>;
  importBatchName: string;
  isAssigned: boolean;
  assignedToName?: string;
  status?: LeadStatus;
  fetchedAt?: string;
}
