import { getSupabaseClient } from '@/lib/supabase';
import type {
  CustomerPaymentRow,
  CustomerRow,
  Database,
  InstallmentPlanRow,
  InstallmentRow,
  Json,
  RepairJobRow,
  SaleItemRow,
  SaleReturnRow,
  SaleRow,
  WhatsappTemplateRow,
} from '@/lib/database.types';
import {
  buildCustomerStatementRows,
  type CollectPaymentValues,
  type CustomerFormValues,
  type CustomerStatementEntry,
  type EmiPlanValues,
} from '@/features/customers/schemas';
import type { CustomerWithDue } from '@/features/sell/types';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured');
  return client;
}

export interface CustomerStatementData {
  customer: CustomerWithDue;
  unpaidSales: SaleRow[];
  entries: CustomerStatementEntry[];
  favoriteItems: { name: string; totalQty: number }[];
  repairJobs: RepairJobRow[];
}

export interface InstallmentPlanWithItems extends InstallmentPlanRow {
  customerName: string;
  customerPhone: string | null;
  installments: InstallmentRow[];
}

export async function createCustomer(
  values: CustomerFormValues,
  canSetCredit: boolean,
): Promise<CustomerRow> {
  const { data, error } = await requireClient()
    .from('customers')
    .insert({
      name: values.name.trim(),
      phone: values.phone ?? null,
      email: values.email ?? null,
      address: values.address ?? '',
      birthday: values.birthday || null,
      customer_type: values.customer_type,
      credit_limit: canSetCredit ? values.credit_limit : 0,
      notes: values.notes ?? '',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as CustomerRow;
}

export async function updateCustomer(
  customerId: string,
  values: CustomerFormValues,
  canSetCredit: boolean,
): Promise<CustomerRow> {
  const patch: Database['public']['Tables']['customers']['Update'] = {
    name: values.name.trim(),
    phone: values.phone ?? null,
    email: values.email ?? null,
    address: values.address ?? '',
    birthday: values.birthday || null,
    customer_type: values.customer_type,
    notes: values.notes ?? '',
  };
  if (canSetCredit) {
    patch.credit_limit = values.credit_limit;
  }
  const { data, error } = await requireClient()
    .from('customers')
    .update(patch)
    .eq('id', customerId)
    .select('*')
    .single();
  if (error) throw error;
  return data as CustomerRow;
}

export async function softDeleteCustomer(customerId: string): Promise<void> {
  const { error } = await requireClient().rpc('soft_delete_customer', {
    p_customer_id: customerId,
  });
  if (error) throw error;
}

export async function collectCustomerPayment(
  shopId: string,
  customerId: string,
  values: CollectPaymentValues,
): Promise<string> {
  const { data, error } = await requireClient().rpc('collect_customer_payment', {
    p_shop_id: shopId,
    p_customer_id: customerId,
    p_amount: values.amount,
    p_payment_method: values.payment_method,
    p_payment_date: values.payment_date,
    p_sale_id: values.sale_id ? values.sale_id : null,
    p_reference_no: values.reference_no ?? '',
    p_note: values.note ?? '',
  });
  if (error) throw error;
  return data as string;
}

export async function fetchCustomerStatement(
  shopId: string,
  customer: CustomerWithDue,
): Promise<CustomerStatementData> {
  const [salesRes, payRes, retRes, repairsRes] = await Promise.all([
    requireClient()
      .from('sales')
      .select('*')
      .eq('shop_id', shopId)
      .eq('customer_id', customer.id)
      .is('deleted_at', null)
      .order('sale_date', { ascending: false }),
    requireClient()
      .from('customer_payments')
      .select('*')
      .eq('shop_id', shopId)
      .eq('customer_id', customer.id)
      .order('payment_date', { ascending: false }),
    requireClient()
      .from('sale_returns')
      .select('*')
      .eq('shop_id', shopId)
      .eq('customer_id', customer.id)
      .order('return_date', { ascending: false }),
    requireClient()
      .from('repair_jobs')
      .select('*')
      .eq('shop_id', shopId)
      .eq('customer_id', customer.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  if (salesRes.error) throw salesRes.error;
  if (payRes.error) throw payRes.error;
  if (retRes.error) throw retRes.error;

  const sales = (salesRes.data ?? []) as SaleRow[];
  const payments = (payRes.data ?? []) as CustomerPaymentRow[];
  const returns = (retRes.data ?? []) as SaleReturnRow[];
  const repairJobs = (repairsRes.data ?? []) as RepairJobRow[];

  let favoriteItems: { name: string; totalQty: number }[] = [];
  if (sales.length > 0) {
    const saleIds = sales.slice(0, 50).map((s) => s.id);
    const itemsRes = await requireClient()
      .from('sale_items')
      .select('product_name_snapshot, quantity')
      .in('sale_id', saleIds);
    if (!itemsRes.error && itemsRes.data) {
      const counts = new Map<string, number>();
      for (const row of itemsRes.data as Pick<
        SaleItemRow,
        'product_name_snapshot' | 'quantity'
      >[]) {
        counts.set(
          row.product_name_snapshot,
          (counts.get(row.product_name_snapshot) ?? 0) + Number(row.quantity),
        );
      }
      favoriteItems = Array.from(counts.entries())
        .map(([name, totalQty]) => ({ name, totalQty }))
        .sort((a, b) => b.totalQty - a.totalQty)
        .slice(0, 5);
    }
  }

  return {
    customer,
    unpaidSales: sales.filter((s) => Number(s.due_amount) > 0),
    entries: buildCustomerStatementRows(sales, payments, returns),
    favoriteItems,
    repairJobs,
  };
}

export async function fetchInstallmentPlans(
  shopId: string,
  customers: CustomerWithDue[],
): Promise<InstallmentPlanWithItems[]> {
  const [plansRes, instRes] = await Promise.all([
    requireClient()
      .from('installment_plans')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false }),
    requireClient()
      .from('installments')
      .select('*')
      .eq('shop_id', shopId)
      .order('installment_no', { ascending: true }),
  ]);
  if (plansRes.error) throw plansRes.error;
  if (instRes.error) throw instRes.error;

  const custMap = new Map(customers.map((c) => [c.id, c]));
  const byPlan = new Map<string, InstallmentRow[]>();
  for (const row of (instRes.data ?? []) as InstallmentRow[]) {
    const arr = byPlan.get(row.plan_id) ?? [];
    arr.push(row);
    byPlan.set(row.plan_id, arr);
  }

  return ((plansRes.data ?? []) as InstallmentPlanRow[]).map((plan) => {
    const cust = custMap.get(plan.customer_id);
    return {
      ...plan,
      customerName: cust?.name ?? '—',
      customerPhone: cust?.phone ?? null,
      installments: byPlan.get(plan.id) ?? [],
    };
  });
}

export async function createInstallmentPlan(
  shopId: string,
  values: EmiPlanValues,
): Promise<string> {
  const { data, error } = await requireClient().rpc('create_installment_plan', {
    p_payload: {
      shop_id: shopId,
      customer_id: values.customer_id,
      total_amount: values.total_amount,
      down_payment: values.down_payment,
      num_installments: values.num_installments,
      frequency: values.frequency,
      start_date: values.start_date,
      note: values.note ?? '',
    } as unknown as Json,
  });
  if (error) throw error;
  return data as string;
}

export async function payInstallmentRpc(params: {
  shopId: string;
  installmentId: string;
  amount: number;
  paymentMethod: string;
  referenceNo?: string;
}): Promise<string> {
  const { data, error } = await requireClient().rpc('pay_installment', {
    p_shop_id: params.shopId,
    p_installment_id: params.installmentId,
    p_amount: params.amount,
    p_payment_method: params.paymentMethod,
    p_reference_no: params.referenceNo ?? '',
  });
  if (error) throw error;
  return data as string;
}

export async function fetchWhatsappTemplates(): Promise<WhatsappTemplateRow[]> {
  const { data, error } = await requireClient()
    .from('whatsapp_templates')
    .select('*')
    .order('template_key', { ascending: true });
  if (error) throw error;
  return (data ?? []) as WhatsappTemplateRow[];
}

export async function updateWhatsappTemplate(
  id: string,
  bodyEn: string,
  bodyBn: string,
): Promise<void> {
  const { error } = await requireClient()
    .from('whatsapp_templates')
    .update({ body_en: bodyEn, body_bn: bodyBn })
    .eq('id', id);
  if (error) throw error;
}

export async function updateLoyaltySettings(
  loyaltyEnabled: boolean,
  earnPer100: number,
  pointValue: number,
): Promise<void> {
  const { error } = await requireClient()
    .from('app_settings')
    .update({
      loyalty_enabled: loyaltyEnabled,
      loyalty_earn_per_100: earnPer100,
      loyalty_point_value: pointValue,
    })
    .eq('singleton', true);
  if (error) throw error;
}
