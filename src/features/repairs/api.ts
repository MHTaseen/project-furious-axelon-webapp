import type {
  Json,
  RepairJobPartRow,
  RepairJobRow,
  RepairJobStatus,
  WarrantyClaimRow,
  WarrantyClaimStatus,
} from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured');
  return client;
}

export interface RepairJobWithParts extends RepairJobRow {
  parts: RepairJobPartRow[];
}

export async function fetchRepairJobs(shopId: string): Promise<RepairJobWithParts[]> {
  const client = requireClient();
  const [jobsRes, partsRes] = await Promise.all([
    client
      .from('repair_jobs')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(100),
    client
      .from('repair_job_parts')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
  ]);

  if (jobsRes.error) throw jobsRes.error;
  if (partsRes.error) throw partsRes.error;

  const partsByJob = new Map<string, RepairJobPartRow[]>();
  for (const part of (partsRes.data ?? []) as RepairJobPartRow[]) {
    const arr = partsByJob.get(part.repair_job_id) ?? [];
    arr.push(part);
    partsByJob.set(part.repair_job_id, arr);
  }

  return ((jobsRes.data ?? []) as RepairJobRow[]).map((job) => ({
    ...job,
    parts: partsByJob.get(job.id) ?? [],
  }));
}

export async function createRepairJobRpc(payload: {
  shopId: string;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string;
  bikeModel: string;
  registrationNo: string;
  problem: string;
  mechanicName: string;
  laborCharge: number;
  note?: string;
}): Promise<{ id: string; job_number: string }> {
  const { data, error } = await requireClient().rpc('create_repair_job', {
    p_payload: {
      shop_id: payload.shopId,
      customer_id: payload.customerId ?? null,
      customer_name: payload.customerName,
      customer_phone: payload.customerPhone ?? '',
      bike_model: payload.bikeModel,
      registration_no: payload.registrationNo,
      problem: payload.problem,
      mechanic_name: payload.mechanicName,
      labor_charge: payload.laborCharge,
      note: payload.note ?? '',
    } as unknown as Json,
  });
  if (error) throw error;
  return data as unknown as { id: string; job_number: string };
}

export async function addRepairJobPartRpc(params: {
  shopId: string;
  jobId: string;
  variantId: string;
  quantity: number;
}): Promise<void> {
  const { error } = await requireClient().rpc('add_repair_job_part', {
    p_shop_id: params.shopId,
    p_job_id: params.jobId,
    p_variant_id: params.variantId,
    p_quantity: params.quantity,
  });
  if (error) throw error;
}

export async function updateRepairJobRpc(params: {
  jobId: string;
  status: RepairJobStatus;
  laborCharge?: number;
  mechanicName?: string;
  note?: string;
}): Promise<void> {
  const { error } = await requireClient().rpc('update_repair_job', {
    p_job_id: params.jobId,
    p_status: params.status,
    p_labor_charge: params.laborCharge ?? null,
    p_mechanic_name: params.mechanicName ?? null,
    p_note: params.note ?? null,
  });
  if (error) throw error;
}

export async function fetchWarrantyClaims(shopId: string): Promise<WarrantyClaimRow[]> {
  const { data, error } = await requireClient()
    .from('warranty_claims')
    .select('*')
    .eq('shop_id', shopId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as WarrantyClaimRow[];
}

export async function createWarrantyClaimRpc(payload: {
  shopId: string;
  variantId: string;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string;
  serialNumber?: string;
  issue: string;
}): Promise<{ id: string; claim_number: string }> {
  const { data, error } = await requireClient().rpc('create_warranty_claim', {
    p_payload: {
      shop_id: payload.shopId,
      variant_id: payload.variantId,
      customer_id: payload.customerId ?? null,
      customer_name: payload.customerName,
      customer_phone: payload.customerPhone ?? '',
      serial_number: payload.serialNumber ?? '',
      issue: payload.issue,
    } as unknown as Json,
  });
  if (error) throw error;
  return data as unknown as { id: string; claim_number: string };
}

export async function updateWarrantyClaimRpc(params: {
  claimId: string;
  status: WarrantyClaimStatus;
  resolutionNote: string;
}): Promise<void> {
  const { error } = await requireClient().rpc('update_warranty_claim', {
    p_claim_id: params.claimId,
    p_status: params.status,
    p_resolution_note: params.resolutionNote,
  });
  if (error) throw error;
}
