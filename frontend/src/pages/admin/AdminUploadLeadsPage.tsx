import { useState, useEffect, ChangeEvent } from 'react';
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { MainGroup, ProductGroupRecord } from '@/types/crm';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface PreviewData {
  fileName: string;
  mainGroup: MainGroup;
  productGroupId: string;
  productGroupName: string;
  headers: string[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  sampleRows: Array<{
    rowNumber: number;
    name: string | null;
    phone: string | null;
    email: string | null;
    state: string | null;
    source: string | null;
    customFields: Record<string, string>;
    isDuplicate: boolean;
    duplicateReason?: string;
  }>;
  invalidRowDetails: Array<{
    rowNumber: number;
    reason: string;
  }>;
  duplicateWarnings: Array<{
    rowNumber: number;
    reason: string;
    phone: string | null;
    email: string | null;
  }>;
}

type ColumnKey = 'nameColumn' | 'phoneColumn' | 'emailColumn' | 'cityColumn' | 'stateColumn' | 'addressColumn' | 'pinCodeColumn';
type ColumnMapping = Record<ColumnKey, string>;

const columnFields: Array<{ key: ColumnKey; label: string }> = [
  { key: 'phoneColumn', label: 'Mobile / Phone' },
  { key: 'nameColumn', label: 'Name' },
  { key: 'emailColumn', label: 'Email' },
  { key: 'cityColumn', label: 'City' },
  { key: 'stateColumn', label: 'State' },
  { key: 'addressColumn', label: 'Address' },
  { key: 'pinCodeColumn', label: 'Pin Code' },
];

export function AdminUploadLeadsPage() {
  const [productGroups, setProductGroups] = useState<ProductGroupRecord[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);

  const [mainGroup, setMainGroup] = useState<MainGroup>('B2B');
  const [productGroupId, setProductGroupId] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [manualColumns, setManualColumns] = useState(false);
  const [firstRowIsHeader, setFirstRowIsHeader] = useState(false);
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({
    nameColumn: '0', phoneColumn: '0', emailColumn: '0', cityColumn: '0',
    stateColumn: '0', addressColumn: '0', pinCodeColumn: '0',
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/admin/product-groups`, { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (data.ok && Array.isArray(data.productGroups)) {
          const activeGroups = (data.productGroups as ProductGroupRecord[]).filter(
            (pg) => pg.isActive
          );
          setProductGroups(activeGroups);
          const firstB2B = activeGroups.find((pg) => pg.mainGroup === 'B2B');
          setProductGroupId(firstB2B?.id ?? '');
        }
      })
      .finally(() => setLoadingGroups(false));
  }, []);

  const filteredGroups = productGroups.filter((pg) => pg.mainGroup === mainGroup);
  const selectedProductGroup = filteredGroups.find((pg) => pg.id === productGroupId);

  async function runPreview(file: File, group: MainGroup, pgId: string) {
    if (!file || !pgId) return;
    setPreviewLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mainGroup', group);
      formData.append('productGroupId', pgId);
      appendColumnSettings(formData);

      const res = await fetch(`${API_URL}/admin/leads/import/preview`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setPreview(null);
        setErrorMsg(data?.message || 'Failed to parse uploaded file.');
        return;
      }
      setPreview(data.preview);
      setIncludeDuplicates(false);
    } catch {
      setPreview(null);
      setErrorMsg('Could not reach backend server for preview.');
    } finally {
      setPreviewLoading(false);
    }
  }

  function appendColumnSettings(formData: FormData) {
    formData.append('manualColumns', String(manualColumns));
    if (manualColumns) {
      formData.append('firstRowIsHeader', String(firstRowIsHeader));
      for (const [key, value] of Object.entries(columnMapping)) {
        formData.append(key, value || '0');
      }
    }
  }

  function handleMainGroupChange(nextGroup: MainGroup) {
    setMainGroup(nextGroup);
    const firstMatching = productGroups.find((pg) => pg.mainGroup === nextGroup);
    const nextPgId = firstMatching?.id ?? '';
    setProductGroupId(nextPgId);
    setSuccessMsg(null);
    if (selectedFile && nextPgId) {
      runPreview(selectedFile, nextGroup, nextPgId);
    } else {
      setPreview(null);
    }
  }

  function handleProductGroupChange(nextPgId: string) {
    setProductGroupId(nextPgId);
    setSuccessMsg(null);
    if (selectedFile && nextPgId) {
      runPreview(selectedFile, mainGroup, nextPgId);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setSuccessMsg(null);
    if (file && productGroupId) {
      runPreview(file, mainGroup, productGroupId);
    } else {
      setPreview(null);
    }
  }

  async function handleConfirmImport() {
    if (!selectedFile || !productGroupId) return;
    setConfirmLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('mainGroup', mainGroup);
      formData.append('productGroupId', productGroupId);
      formData.append('includeDuplicates', String(includeDuplicates));
      appendColumnSettings(formData);

      const res = await fetch(`${API_URL}/admin/leads/import/confirm`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.message || 'Failed to import leads.');
        return;
      }

      setSuccessMsg(data.message);
      setSelectedFile(null);
      setPreview(null);
    } catch {
      setErrorMsg('Could not reach backend server to confirm import.');
    } finally {
      setConfirmLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Upload Leads</h1>
        <p className="text-sm text-slate-500">
          Import Excel (.xlsx) or CSV (.csv) lead files into PostgreSQL for a specific Main Group and Product Group.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle>Import Settings</CardTitle>
            <CardDescription>
              Step 1–3: Choose destination group and upload file.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="upload-main-group">1. Main Group</Label>
              <Select
                id="upload-main-group"
                value={mainGroup}
                onChange={(e) => handleMainGroupChange(e.target.value as MainGroup)}
              >
                <option value="B2B">B2B</option>
                <option value="B2C">B2C</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="upload-product-group">2. Product Group</Label>
              <Select
                id="upload-product-group"
                value={productGroupId}
                onChange={(e) => handleProductGroupChange(e.target.value)}
                disabled={loadingGroups || filteredGroups.length === 0}
              >
                {loadingGroups ? (
                  <option value="">Loading products...</option>
                ) : filteredGroups.length === 0 ? (
                  <option value="">No active products in {mainGroup}</option>
                ) : (
                  filteredGroups.map((pg) => (
                    <option key={pg.id} value={pg.id}>
                      {pg.name}
                    </option>
                  ))
                )}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-file">3. Excel or CSV File</Label>
              <label
                htmlFor="lead-file"
                className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-slate-400 transition-colors"
              >
                <FileSpreadsheet className="mb-2 h-8 w-8 text-slate-400" />
                <span className="text-sm font-medium text-slate-700">
                  {selectedFile ? selectedFile.name : 'Click to choose .xlsx or .csv'}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Max 10 MB · Extra columns are preserved automatically
                </span>
                <input
                  id="lead-file"
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 p-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={manualColumns}
                  onChange={(e) => {
                    setManualColumns(e.target.checked);
                    setPreview(null);
                  }}
                />
                Manual column mapping
              </label>
              {manualColumns && (
                <>
                  <p className="text-xs text-slate-500">
                    Enter the column number: A = 1, B = 2, and so on. Enter 0 to ignore a field.
                  </p>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={firstRowIsHeader}
                      onChange={(e) => {
                        setFirstRowIsHeader(e.target.checked);
                        setPreview(null);
                      }}
                    />
                    First row contains column headings
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {columnFields.map(({ key, label }) => (
                      <div className="space-y-1" key={key}>
                        <Label htmlFor={`column-${key}`} className="text-xs">{label} column number</Label>
                        <Input
                          id={`column-${key}`}
                          type="number"
                          min={0}
                          step={1}
                          value={columnMapping[key]}
                          onChange={(e) => {
                            setColumnMapping((prev) => ({ ...prev, [key]: e.target.value }));
                            setPreview(null);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={!selectedFile || !productGroupId || previewLoading}
                    onClick={() => selectedFile && runPreview(selectedFile, mainGroup, productGroupId)}
                  >
                    Preview with Column Mapping
                  </Button>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Import Preview</CardTitle>
            <CardDescription>
              Real server-side validation, duplicate detection, and sample rows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{successMsg}</span>
              </div>
            )}

            {previewLoading ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-slate-100 bg-slate-50 py-14 text-center">
                <p className="text-sm font-medium text-slate-600">Parsing file on server...</p>
              </div>
            ) : !preview ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-slate-100 bg-slate-50 py-14 text-center">
                <Upload className="mb-2 h-8 w-8 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">No file selected yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Select an Excel or CSV file on the left to inspect real rows here.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">Total Rows</p>
                    <p className="text-lg font-bold text-slate-900">{preview.totalRows}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                    <p className="text-xs text-emerald-700">Valid Rows</p>
                    <p className="text-lg font-bold text-emerald-800">{preview.validRows}</p>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50/50 p-3">
                    <p className="text-xs text-red-700">Invalid Rows</p>
                    <p className="text-lg font-bold text-red-800">{preview.invalidRows}</p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                    <p className="text-xs text-amber-700">Potential Duplicates</p>
                    <p className="text-lg font-bold text-amber-800">{preview.duplicateRows}</p>
                  </div>
                </div>

                {preview.headers.length > 0 && (
                  <div className="text-xs text-slate-600">
                    <span className="font-medium text-slate-700">Detected Columns: </span>
                    {preview.headers.join(', ')}
                  </div>
                )}

                {preview.duplicateRows > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        Found <strong>{preview.duplicateRows}</strong> potential duplicate row(s) in{' '}
                        <strong>
                          {preview.mainGroup} → {preview.productGroupName}
                        </strong>
                        .
                      </span>
                    </div>
                    <label className="flex items-center gap-2 pl-6 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={includeDuplicates}
                        onChange={(e) => setIncludeDuplicates(e.target.checked)}
                      />
                      Include potential duplicates anyway (unchecked = skip duplicates)
                    </label>
                  </div>
                )}

                {preview.invalidRowDetails.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1">
                    <p className="font-semibold">Invalid Rows (skipped):</p>
                    {preview.invalidRowDetails.slice(0, 5).map((inv) => (
                      <div key={inv.rowNumber}>
                        Row {inv.rowNumber}: {inv.reason}
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Row</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Extra Columns</TableHead>
                        <TableHead>Check</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.sampleRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="py-6 text-center text-slate-500">
                            No valid rows found to preview.
                          </TableCell>
                        </TableRow>
                      ) : (
                        preview.sampleRows.map((row) => (
                          <TableRow key={row.rowNumber}>
                            <TableCell className="text-xs text-slate-500">{row.rowNumber}</TableCell>
                            <TableCell className="font-medium">{row.name || '—'}</TableCell>
                            <TableCell className="font-mono text-xs">{row.phone || '—'}</TableCell>
                            <TableCell className="text-xs">{row.email || '—'}</TableCell>
                            <TableCell className="text-xs text-slate-500">
                              {Object.entries(row.customFields)
                                .map(([k, v]) => `${k}: ${v}`)
                                .join(' · ') || '—'}
                            </TableCell>
                            <TableCell>
                              {row.isDuplicate ? (
                                <Badge variant="warning">Duplicate</Badge>
                              ) : (
                                <Badge variant="success">Valid</Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex justify-end">
                  <Button
                    onClick={handleConfirmImport}
                    disabled={confirmLoading || !selectedProductGroup || preview.validRows === 0}
                  >
                    {confirmLoading
                      ? 'Importing...'
                      : `Confirm Import to ${mainGroup} → ${selectedProductGroup?.name ?? '—'}`}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
