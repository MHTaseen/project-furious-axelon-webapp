import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, Plus, ShieldCheck, UserPlus, Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchProductsForShop, fetchShopCatalogMeta } from '@/features/products/api';
import {
  addRepairJobPartRpc,
  createRepairJobRpc,
  createWarrantyClaimRpc,
  fetchRepairJobs,
  fetchWarrantyClaims,
  updateRepairJobRpc,
  updateWarrantyClaimRpc,
  type RepairJobWithParts,
} from '@/features/repairs/api';
import { buildPosProductOptions, fetchCustomersWithDues } from '@/features/sell/api';
import { QuickCustomerDialog } from '@/features/sell/components/QuickCustomerDialog';
import { useShop } from '@/features/shops/ShopProvider';
import type { CustomerRow, RepairJobStatus, WarrantyClaimStatus } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import {
  formatBDPhoneDisplay,
  formatBDT,
  formatDhakaDateTime,
  formatQty,
  getDhakaISODate,
} from '@/lib/format';

const REPAIR_STATUSES: RepairJobStatus[] = ['received', 'in_progress', 'ready', 'delivered'];
const WARRANTY_STATUSES: WarrantyClaimStatus[] = [
  'received',
  'sent_to_supplier',
  'replaced',
  'repaired',
  'rejected',
  'returned_to_customer',
];

async function exportRepairBillPdf(shopName: string, job: RepairJobWithParts) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(16);
  doc.text(shopName, 14, 18);
  doc.setFontSize(11);
  doc.text(`Service / Repair Bill — ${job.job_number}`, 14, 25);
  doc.setFontSize(9);
  doc.text(`Date: ${formatDhakaDateTime(job.created_at)}`, 14, 31);
  doc.text(
    `Customer: ${job.customer_name}${job.customer_phone ? ` (${job.customer_phone})` : ''}`,
    14,
    36,
  );
  doc.text(
    `Bike: ${job.bike_model || '-'}  |  Reg: ${job.registration_no || '-'}  |  Mechanic: ${job.mechanic_name || '-'}`,
    14,
    41,
  );
  doc.text(`Problem: ${job.problem}`, 14, 46);

  const rows: string[][] = job.parts.map((part) => [
    part.item_name,
    formatQty(Number(part.quantity)),
    formatBDT(Number(part.unit_price)),
    formatBDT(Number(part.line_total)),
  ]);
  rows.push([
    'Labor / Service Charge',
    '1',
    formatBDT(Number(job.labor_charge)),
    formatBDT(Number(job.labor_charge)),
  ]);

  autoTable(doc, {
    startY: 52,
    head: [['Item / Service', 'Qty', 'Rate', 'Total']],
    body: rows,
    foot: [['', '', 'Grand Total', formatBDT(Number(job.total_amount))]],
    styles: { fontSize: 9 },
  });

  doc.save(`repair-${job.job_number}-${getDhakaISODate()}.pdf`);
}

export function RepairsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { profile } = useAuth();
  const { activeShop } = useShop();
  const queryClient = useQueryClient();

  const shopId = activeShop?.id ?? null;
  const canManage = profile?.role === 'owner' || profile?.role === 'manager';

  const [activeTab, setActiveTab] = React.useState<'repairs' | 'warranty'>('repairs');

  // New Repair Job state
  const [newJobOpen, setNewJobOpen] = React.useState(false);
  const [jobCustomerId, setJobCustomerId] = React.useState<string>('');
  const [jobCustomerSearch, setJobCustomerSearch] = React.useState('');
  const [jobCustomerName, setJobCustomerName] = React.useState('');
  const [jobCustomerPhone, setJobCustomerPhone] = React.useState('');
  const [jobBikeModel, setJobBikeModel] = React.useState('');
  const [jobRegNo, setJobRegNo] = React.useState('');
  const [jobProblem, setJobProblem] = React.useState('');
  const [jobMechanic, setJobMechanic] = React.useState('');
  const [jobLabor, setJobLabor] = React.useState('0');
  const [savingJob, setSavingJob] = React.useState(false);
  const [quickCustTarget, setQuickCustTarget] = React.useState<'job' | 'claim' | null>(null);

  // Add Part state
  const [partJobId, setPartJobId] = React.useState<string | null>(null);
  const [partVariantId, setPartVariantId] = React.useState('');
  const [partQty, setPartQty] = React.useState('1');
  const [addingPart, setAddingPart] = React.useState(false);

  // New Warranty Claim state
  const [newClaimOpen, setNewClaimOpen] = React.useState(false);
  const [claimVariantId, setClaimVariantId] = React.useState('');
  const [claimCustomerId, setClaimCustomerId] = React.useState<string>('');
  const [claimCustomerName, setClaimCustomerName] = React.useState('');
  const [claimCustomerPhone, setClaimCustomerPhone] = React.useState('');
  const [claimSerial, setClaimSerial] = React.useState('');
  const [claimIssue, setClaimIssue] = React.useState('');
  const [savingClaim, setSavingClaim] = React.useState(false);

  const customersQuery = useQuery({
    queryKey: ['shop-customers', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchCustomersWithDues(shopId as string),
  });

  const customers = React.useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const filteredCustomers = React.useMemo(() => {
    const q = jobCustomerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.phone ?? '').toLowerCase().includes(q),
    );
  }, [customers, jobCustomerSearch]);

  const metaQuery = useQuery({
    queryKey: ['shop-catalog-meta', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchShopCatalogMeta(shopId as string),
  });

  const productsQuery = useQuery({
    queryKey: ['shop-products', shopId, canManage],
    enabled: shopId !== null && metaQuery.data !== undefined,
    queryFn: () =>
      metaQuery.data ? fetchProductsForShop(shopId as string, canManage, metaQuery.data) : [],
  });

  const jobsQuery = useQuery({
    queryKey: ['shop-repair-jobs', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchRepairJobs(shopId as string),
  });

  const claimsQuery = useQuery({
    queryKey: ['shop-warranty-claims', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchWarrantyClaims(shopId as string),
  });

  const variantOptions = React.useMemo(
    () => buildPosProductOptions(productsQuery.data ?? []),
    [productsQuery.data],
  );

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shop-repair-jobs', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-warranty-claims', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-products', shopId] }),
    ]);
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !jobProblem.trim()) return;
    setSavingJob(true);
    try {
      const res = await createRepairJobRpc({
        shopId,
        customerId: jobCustomerId || null,
        customerName: jobCustomerName.trim() || t('sell.walkInCustomer'),
        customerPhone: jobCustomerPhone.trim(),
        bikeModel: jobBikeModel.trim(),
        registrationNo: jobRegNo.trim(),
        problem: jobProblem.trim(),
        mechanicName: jobMechanic.trim(),
        laborCharge: Math.max(0, Number(jobLabor) || 0),
      });
      showToast({ title: t('repairs.jobCreated', { number: res.job_number }), variant: 'success' });
      setNewJobOpen(false);
      setJobCustomerId('');
      setJobCustomerSearch('');
      setJobCustomerName('');
      setJobCustomerPhone('');
      setJobBikeModel('');
      setJobRegNo('');
      setJobProblem('');
      setJobMechanic('');
      setJobLabor('0');
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setSavingJob(false);
    }
  };

  const handleAddPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !partJobId || !partVariantId) return;
    const qty = Number(partQty);
    if (!Number.isFinite(qty) || qty <= 0) return;
    setAddingPart(true);
    try {
      await addRepairJobPartRpc({
        shopId,
        jobId: partJobId,
        variantId: partVariantId,
        quantity: qty,
      });
      showToast({ title: t('repairs.partAdded'), variant: 'success' });
      setPartJobId(null);
      setPartVariantId('');
      setPartQty('1');
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setAddingPart(false);
    }
  };

  const handleStatusChange = async (job: RepairJobWithParts, status: RepairJobStatus) => {
    try {
      await updateRepairJobRpc({ jobId: job.id, status });
      showToast({ title: t('common.saved'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !claimVariantId || !claimIssue.trim()) return;
    setSavingClaim(true);
    try {
      const res = await createWarrantyClaimRpc({
        shopId,
        variantId: claimVariantId,
        customerId: claimCustomerId || null,
        customerName: claimCustomerName.trim() || t('sell.walkInCustomer'),
        customerPhone: claimCustomerPhone.trim(),
        serialNumber: claimSerial.trim(),
        issue: claimIssue.trim(),
      });
      showToast({
        title: t('repairs.claimCreated', { number: res.claim_number }),
        variant: 'success',
      });
      setNewClaimOpen(false);
      setClaimVariantId('');
      setClaimCustomerId('');
      setClaimCustomerName('');
      setClaimCustomerPhone('');
      setClaimSerial('');
      setClaimIssue('');
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setSavingClaim(false);
    }
  };

  const handleClaimStatusChange = async (
    claimId: string,
    status: WarrantyClaimStatus,
    note: string,
  ) => {
    try {
      await updateWarrantyClaimRpc({ claimId, status, resolutionNote: note });
      showToast({ title: t('common.saved'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  if (!activeShop) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">{t('home.noShopAssigned')}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('repairs.title')}</h1>
          <p className="text-muted-foreground text-sm">{activeShop.name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'repairs' ? 'default' : 'outline'}
            onClick={() => setActiveTab('repairs')}
          >
            <Wrench className="size-4" aria-hidden="true" />
            <span>{t('repairs.tabRepairs')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'warranty' ? 'default' : 'outline'}
            onClick={() => setActiveTab('warranty')}
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            <span>{t('repairs.tabWarranty')}</span>
          </Button>
        </div>
      </div>

      {activeTab === 'repairs' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button type="button" onClick={() => setNewJobOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              <span>{t('repairs.newJob')}</span>
            </Button>
          </div>

          {(jobsQuery.data ?? []).length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground text-sm">{t('repairs.noJobs')}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {(jobsQuery.data ?? []).map((job) => (
                <Card key={job.id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">
                          {job.job_number} · {job.customer_name}
                          {job.bike_model ? ` — ${job.bike_model}` : ''}
                        </CardTitle>
                        <p className="text-muted-foreground text-xs">
                          {formatDhakaDateTime(job.created_at)}
                          {job.registration_no ? ` · ${job.registration_no}` : ''}
                          {job.mechanic_name ? ` · ${job.mechanic_name}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={job.status === 'delivered' ? 'success' : 'secondary'}>
                          {t(`repairs.status_${job.status}`)}
                        </Badge>
                        <span className="text-base font-bold">
                          {formatBDT(Number(job.total_amount))}
                        </span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm">{job.problem}</p>

                    {job.parts.length > 0 ? (
                      <div className="bg-muted/40 space-y-1 rounded-lg p-3 text-xs">
                        {job.parts.map((part) => (
                          <div key={part.id} className="flex justify-between gap-2">
                            <span>
                              {part.item_name} × {formatQty(Number(part.quantity))}
                            </span>
                            <span className="font-medium">
                              {formatBDT(Number(part.line_total))}
                            </span>
                          </div>
                        ))}
                        <div className="border-border flex justify-between border-t pt-1 font-medium">
                          <span>{t('repairs.laborCharge')}</span>
                          <span>{formatBDT(Number(job.labor_charge))}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-muted-foreground text-xs">
                        {t('repairs.laborCharge')}: {formatBDT(Number(job.labor_charge))}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-1.5">
                        {REPAIR_STATUSES.map((st) => (
                          <Button
                            key={st}
                            type="button"
                            size="sm"
                            variant={job.status === st ? 'default' : 'outline'}
                            onClick={() => void handleStatusChange(job, st)}
                          >
                            {t(`repairs.status_${st}`)}
                          </Button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {job.status !== 'delivered' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setPartJobId(job.id)}
                          >
                            <Plus className="size-4" aria-hidden="true" />
                            <span>{t('repairs.addPart')}</span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void exportRepairBillPdf(activeShop.name, job)}
                        >
                          <FileDown className="size-4" aria-hidden="true" />
                          <span>{t('repairs.printBill')}</span>
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button type="button" onClick={() => setNewClaimOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              <span>{t('repairs.newClaim')}</span>
            </Button>
          </div>

          {(claimsQuery.data ?? []).length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground text-sm">{t('repairs.noClaims')}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {(claimsQuery.data ?? []).map((claim) => (
                <Card key={claim.id}>
                  <CardContent className="space-y-3 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {claim.claim_number} · {claim.item_name}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {claim.customer_name}
                          {claim.serial_number ? ` · SN: ${claim.serial_number}` : ''} ·{' '}
                          {formatDhakaDateTime(claim.created_at)}
                        </p>
                        <p className="mt-1 text-sm">{claim.issue}</p>
                      </div>
                      <Badge variant="secondary">{t(`repairs.warranty_${claim.status}`)}</Badge>
                    </div>

                    {canManage ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {WARRANTY_STATUSES.map((st) => (
                          <Button
                            key={st}
                            type="button"
                            size="sm"
                            variant={claim.status === st ? 'default' : 'outline'}
                            onClick={() =>
                              void handleClaimStatusChange(claim.id, st, claim.resolution_note)
                            }
                          >
                            {t(`repairs.warranty_${st}`)}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* New Repair Job Dialog */}
      <Dialog open={newJobOpen} onOpenChange={setNewJobOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repairs.newJob')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateJob(e)} className="space-y-3">
            <div className="space-y-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>{t('repairs.selectCustomer')}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setQuickCustTarget('job')}
                >
                  <UserPlus className="size-3.5" aria-hidden="true" />
                  <span>{t('sell.quickAddCustomer')}</span>
                </Button>
              </div>
              <Input
                value={jobCustomerSearch}
                onChange={(e) => setJobCustomerSearch(e.target.value)}
                placeholder={t('customers.searchPlaceholder')}
              />
              <select
                value={jobCustomerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setJobCustomerId(id);
                  const found = customers.find((c) => c.id === id);
                  if (found) {
                    setJobCustomerName(found.name);
                    setJobCustomerPhone(found.phone ?? '');
                  }
                }}
                className="border-input bg-background flex h-11 w-full rounded-lg border px-3 text-sm"
              >
                <option value="">{t('sell.walkInCustomer')}</option>
                {filteredCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.phone ? ` (${formatBDPhoneDisplay(c.phone)})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('customers.name')}</Label>
                <Input
                  value={jobCustomerName}
                  onChange={(e) => {
                    setJobCustomerName(e.target.value);
                    if (jobCustomerId) setJobCustomerId('');
                  }}
                  placeholder={t('sell.walkInCustomer')}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('customers.phone')}</Label>
                <Input
                  value={jobCustomerPhone}
                  onChange={(e) => setJobCustomerPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('repairs.bikeModel')}</Label>
                <Input
                  value={jobBikeModel}
                  onChange={(e) => setJobBikeModel(e.target.value)}
                  placeholder="e.g. Yamaha R15 / Suzuki Gixxer"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('repairs.registrationNo')}</Label>
                <Input
                  value={jobRegNo}
                  onChange={(e) => setJobRegNo(e.target.value)}
                  placeholder="Dhaka Metro-LA-..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('repairs.mechanicName')}</Label>
                <Input value={jobMechanic} onChange={(e) => setJobMechanic(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('repairs.laborCharge')}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={jobLabor}
                  onChange={(e) => setJobLabor(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('repairs.problem')}</Label>
              <Input
                required
                value={jobProblem}
                onChange={(e) => setJobProblem(e.target.value)}
                placeholder={t('repairs.problemPlaceholder')}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewJobOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={savingJob}>
                {savingJob ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Part from Stock Dialog */}
      <Dialog open={partJobId !== null} onOpenChange={(o) => !o && setPartJobId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repairs.addPart')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleAddPart(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('products.product')}</Label>
              <select
                required
                value={partVariantId}
                onChange={(e) => setPartVariantId(e.target.value)}
                className="border-input bg-background flex h-11 w-full rounded-lg border px-3 text-sm"
              >
                <option value="">{t('common.selectOption')}</option>
                {variantOptions.map((opt) => (
                  <option key={opt.variantId} value={opt.variantId}>
                    {opt.label} — {formatBDT(opt.retailPrice)} ({formatQty(opt.stockQty)}{' '}
                    {opt.unitShort})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('products.quantity')}</Label>
              <Input
                type="number"
                min={0.001}
                step="any"
                required
                value={partQty}
                onChange={(e) => setPartQty(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPartJobId(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={addingPart}>
                {addingPart ? t('common.saving') : t('repairs.addPart')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Warranty Claim Dialog */}
      <Dialog open={newClaimOpen} onOpenChange={setNewClaimOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repairs.newClaim')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateClaim(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('products.product')}</Label>
              <select
                required
                value={claimVariantId}
                onChange={(e) => setClaimVariantId(e.target.value)}
                className="border-input bg-background flex h-11 w-full rounded-lg border px-3 text-sm"
              >
                <option value="">{t('common.selectOption')}</option>
                {variantOptions.map((opt) => (
                  <option key={opt.variantId} value={opt.variantId}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>{t('repairs.selectCustomer')}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setQuickCustTarget('claim')}
                >
                  <UserPlus className="size-3.5" aria-hidden="true" />
                  <span>{t('sell.quickAddCustomer')}</span>
                </Button>
              </div>
              <select
                value={claimCustomerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setClaimCustomerId(id);
                  const found = customers.find((c) => c.id === id);
                  if (found) {
                    setClaimCustomerName(found.name);
                    setClaimCustomerPhone(found.phone ?? '');
                  }
                }}
                className="border-input bg-background flex h-11 w-full rounded-lg border px-3 text-sm"
              >
                <option value="">{t('sell.walkInCustomer')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.phone ? ` (${formatBDPhoneDisplay(c.phone)})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('customers.name')}</Label>
                <Input
                  value={claimCustomerName}
                  onChange={(e) => {
                    setClaimCustomerName(e.target.value);
                    if (claimCustomerId) setClaimCustomerId('');
                  }}
                  placeholder={t('sell.walkInCustomer')}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('customers.phone')}</Label>
                <Input
                  value={claimCustomerPhone}
                  onChange={(e) => setClaimCustomerPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('products.serialNumbers')}</Label>
              <Input value={claimSerial} onChange={(e) => setClaimSerial(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('repairs.issue')}</Label>
              <Input required value={claimIssue} onChange={(e) => setClaimIssue(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewClaimOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={savingClaim}>
                {savingClaim ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <QuickCustomerDialog
        open={quickCustTarget !== null}
        onOpenChange={(o) => !o && setQuickCustTarget(null)}
        onCreated={async (created: CustomerRow) => {
          await queryClient.invalidateQueries({ queryKey: ['shop-customers', shopId] });
          if (quickCustTarget === 'job') {
            setJobCustomerId(created.id);
            setJobCustomerName(created.name);
            setJobCustomerPhone(created.phone ?? '');
          } else if (quickCustTarget === 'claim') {
            setClaimCustomerId(created.id);
            setClaimCustomerName(created.name);
            setClaimCustomerPhone(created.phone ?? '');
          }
          setQuickCustTarget(null);
        }}
      />
    </div>
  );
}
