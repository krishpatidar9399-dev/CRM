import path from 'path';
import ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';
import { MainGroup } from '@prisma/client';
import { prisma } from '../config/prisma.js';

export interface ParsedLeadRow {
  rowNumber: number;
  name: string | null;
  phone: string | null;
  email: string | null;
  state: string | null;
  source: string | null;
  customFields: Record<string, string>;
  isDuplicate: boolean;
  duplicateReason?: string;
}

export interface InvalidRowInfo {
  rowNumber: number;
  reason: string;
  raw: Record<string, string>;
}

export interface ImportAnalysisResult {
  fileName: string;
  headers: string[];
  totalRows: number;
  validRowsCount: number;
  invalidRowsCount: number;
  duplicateRowsCount: number;
  sampleRows: ParsedLeadRow[];
  invalidRowDetails: InvalidRowInfo[];
  duplicateWarnings: Array<{ rowNumber: number; reason: string; phone: string | null; email: string | null }>;
  validRows: ParsedLeadRow[];
}

export interface LeadImportColumnMapping {
  name: number;
  phone: number;
  email: number;
  city: number;
  state: number;
  address: number;
  pinCode: number;
  firstRowIsHeader: boolean;
}

const NAME_KEYS = new Set([
  'name',
  'full name',
  'fullname',
  'customer name',
  'lead name',
  'company',
  'company name',
  'business name',
]);
const PHONE_KEYS = new Set([
  'phone',
  'mobile',
  'phone number',
  'mobile number',
  'contact',
  'contact number',
  'whatsapp',
]);
const EMAIL_KEYS = new Set(['email', 'email address', 'e-mail', 'mail']);
const STATE_KEYS = new Set(['state', 'region', 'province']);
const SOURCE_KEYS = new Set(['source', 'lead source', 'campaign', 'channel']);

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('text' in obj && typeof obj.text === 'string') return obj.text.trim();
    if ('result' in obj && obj.result !== undefined) return cellToString(obj.result);
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText.map((part) => String((part as { text?: string }).text ?? '')).join('').trim();
    }
  }
  return String(value).trim();
}

function normalizePhone(phone: string | null): string {
  if (!phone) return '';
  return phone.replace(/\D/g, '');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function extractRawRows(
  buffer: Buffer,
  originalName: string,
  mapping?: LeadImportColumnMapping
): Promise<{ headers: string[]; rows: Array<{ rowNumber: number; data: Record<string, string> }> }> {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.csv') {
    if (mapping) {
      const records = parseCsv(buffer, {
        skip_empty_lines: true,
        trim: true,
        bom: true,
        relax_column_count: true,
      }) as unknown[][];
      const first = mapping.firstRowIsHeader ? (records.shift() ?? []) : [];
      const columnCount = Math.max(first.length, ...records.map((record) => record.length), 0);
      const headers = Array.from({ length: columnCount }, (_, index) =>
        mapping.firstRowIsHeader && first[index]
          ? cellToString(first[index])
          : `Column_${index + 1}`
      );
      const rows = records.map((record, index) => {
        const data: Record<string, string> = {};
        headers.forEach((header, column) => {
          data[header] = cellToString(record[column]);
        });
        return { rowNumber: index + (mapping.firstRowIsHeader ? 2 : 1), data };
      });
      return { headers, rows };
    }

    const records = parseCsv(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
      relax_column_count: true,
    }) as Array<Record<string, unknown>>;

    const headers = records.length > 0 ? Object.keys(records[0]) : [];
    const rows = records.map((rec, idx) => {
      const data: Record<string, string> = {};
      for (const h of headers) {
        data[h] = cellToString(rec[h]);
      }
      return { rowNumber: idx + 2, data };
    });

    return { headers, rows };
  }

  if (ext === '.xlsx') {
    const workbook = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await workbook.xlsx.load(buffer as any);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      return { headers: [], rows: [] };
    }

    if (mapping) {
      const firstRow = worksheet.getRow(1);
      const columnCount = Math.max(worksheet.columnCount, 0);
      const headers = Array.from({ length: columnCount }, (_, index) => {
        const supplied = mapping.firstRowIsHeader ? cellToString(firstRow.getCell(index + 1).value) : '';
        return supplied || `Column_${index + 1}`;
      });
      const rows: Array<{ rowNumber: number; data: Record<string, string> }> = [];
      worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (mapping.firstRowIsHeader && rowNumber === 1) return;
        const data: Record<string, string> = {};
        let hasAnyValue = false;
        headers.forEach((header, index) => {
          const value = cellToString(row.getCell(index + 1).value);
          if (value) hasAnyValue = true;
          data[header] = value;
        });
        if (hasAnyValue) rows.push({ rowNumber, data });
      });
      return { headers, rows };
    }

    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      headers[colNumber - 1] = cellToString(cell.value) || `Column_${colNumber}`;
    });

    const cleanHeaders = headers.filter(Boolean);
    const rows: Array<{ rowNumber: number; data: Record<string, string> }> = [];

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const data: Record<string, string> = {};
      let hasAnyValue = false;

      headers.forEach((header, index) => {
        if (!header) return;
        const val = cellToString(row.getCell(index + 1).value);
        if (val) hasAnyValue = true;
        data[header] = val;
      });

      if (hasAnyValue) {
        rows.push({ rowNumber, data });
      }
    });

    return { headers: cleanHeaders, rows };
  }

  throw new Error('Unsupported file format. Please upload .xlsx or .csv');
}

export async function analyzeLeadImportFile(params: {
  buffer: Buffer;
  originalName: string;
  mainGroup: MainGroup;
  productGroupId: string;
  columnMapping?: LeadImportColumnMapping;
}): Promise<ImportAnalysisResult> {
  const { headers, rows } = await extractRawRows(params.buffer, params.originalName, params.columnMapping);

  // Load existing phones & emails ONLY for this mainGroup + productGroupId
  const existingLeads = await prisma.lead.findMany({
    where: {
      mainGroup: params.mainGroup,
      productGroupId: params.productGroupId,
      isDeleted: false,
    },
    select: { phone: true, email: true },
  });

  const existingPhones = new Set<string>();
  const existingEmails = new Set<string>();

  for (const lead of existingLeads) {
    const p = normalizePhone(lead.phone);
    if (p) existingPhones.add(p);
    if (lead.email) existingEmails.add(lead.email.toLowerCase());
  }

  const seenPhonesInFile = new Set<string>();
  const seenEmailsInFile = new Set<string>();

  const validRows: ParsedLeadRow[] = [];
  const invalidRowDetails: InvalidRowInfo[] = [];
  const duplicateWarnings: ImportAnalysisResult['duplicateWarnings'] = [];

  for (const row of rows) {
    let name: string | null = null;
    let phone: string | null = null;
    let email: string | null = null;
    let state: string | null = null;
    let source: string | null = null;
    const customFields: Record<string, string> = {};

    if (params.columnMapping) {
      const mapping = params.columnMapping;
      const headerAt = (column: number) => (column > 0 ? headers[column - 1] : undefined);
      const valueAt = (column: number) => {
        const header = headerAt(column);
        return header ? row.data[header]?.trim() ?? '' : '';
      };
      const nameValue = valueAt(mapping.name);
      const phoneValue = valueAt(mapping.phone);
      const emailValue = valueAt(mapping.email);
      const stateValue = valueAt(mapping.state);
      if (nameValue) name = nameValue;
      if (phoneValue) phone = phoneValue;
      if (emailValue) email = emailValue.toLowerCase();
      if (stateValue) state = stateValue;

      const mappedColumns = new Set(
        [mapping.name, mapping.phone, mapping.email, mapping.city, mapping.state, mapping.address, mapping.pinCode]
          .filter((column) => column > 0)
      );
      const customMappings: Array<[string, number]> = [
        ['City', mapping.city],
        ['Address', mapping.address],
        ['Pin Code', mapping.pinCode],
      ];
      for (const [label, column] of customMappings) {
        const value = valueAt(column);
        if (value) customFields[label] = value;
      }
      headers.forEach((header, index) => {
        const column = index + 1;
        const value = row.data[header]?.trim();
        if (value && !mappedColumns.has(column)) customFields[header] = value;
      });
    } else for (const [rawKey, rawVal] of Object.entries(row.data)) {
      const keyLower = rawKey.trim().toLowerCase();
      const val = rawVal.trim();
      if (!val) continue;

      if (NAME_KEYS.has(keyLower) && !name) {
        name = val;
      } else if (PHONE_KEYS.has(keyLower) && !phone) {
        phone = val;
      } else if (EMAIL_KEYS.has(keyLower) && !email) {
        email = val.toLowerCase();
      } else if (STATE_KEYS.has(keyLower) && !state) {
        state = val;
      } else if (SOURCE_KEYS.has(keyLower) && !source) {
        source = val;
      } else {
        customFields[rawKey] = val;
      }
    }

    const phoneDigits = normalizePhone(phone);
    if (!phoneDigits && !email) {
      invalidRowDetails.push({
        rowNumber: row.rowNumber,
        reason: 'Missing both phone number and email address.',
        raw: row.data,
      });
      continue;
    }

    if (phoneDigits && phoneDigits.length < 6) {
      invalidRowDetails.push({
        rowNumber: row.rowNumber,
        reason: `Invalid phone number "${phone}".`,
        raw: row.data,
      });
      continue;
    }

    if (email && !isValidEmail(email)) {
      invalidRowDetails.push({
        rowNumber: row.rowNumber,
        reason: `Invalid email address "${email}".`,
        raw: row.data,
      });
      continue;
    }

    let isDuplicate = false;
    let duplicateReason: string | undefined;

    if (phoneDigits && existingPhones.has(phoneDigits)) {
      isDuplicate = true;
      duplicateReason = 'Phone already exists in this product group.';
    } else if (email && existingEmails.has(email)) {
      isDuplicate = true;
      duplicateReason = 'Email already exists in this product group.';
    } else if (phoneDigits && seenPhonesInFile.has(phoneDigits)) {
      isDuplicate = true;
      duplicateReason = 'Duplicate phone within uploaded file.';
    } else if (email && seenEmailsInFile.has(email)) {
      isDuplicate = true;
      duplicateReason = 'Duplicate email within uploaded file.';
    }

    if (phoneDigits) seenPhonesInFile.add(phoneDigits);
    if (email) seenEmailsInFile.add(email);

    if (isDuplicate && duplicateReason) {
      duplicateWarnings.push({
        rowNumber: row.rowNumber,
        reason: duplicateReason,
        phone,
        email,
      });
    }

    validRows.push({
      rowNumber: row.rowNumber,
      name,
      phone,
      email,
      state,
      source,
      customFields,
      isDuplicate,
      duplicateReason,
    });
  }

  return {
    fileName: params.originalName,
    headers,
    totalRows: rows.length,
    validRowsCount: validRows.length,
    invalidRowsCount: invalidRowDetails.length,
    duplicateRowsCount: duplicateWarnings.length,
    sampleRows: validRows.slice(0, 10),
    invalidRowDetails: invalidRowDetails.slice(0, 20),
    duplicateWarnings: duplicateWarnings.slice(0, 20),
    validRows,
  };
}
