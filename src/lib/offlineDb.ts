import Dexie, { type Table } from 'dexie';
import type {
  CustomerWithDue,
  OfferRow,
  PosCartItem,
  PosPaymentLine,
  PosProductOption,
} from '@/features/sell/types';
import type { DiscountType, PriceTier } from '@/lib/database.types';

export interface CachedProductRecord extends PosProductOption {
  shopId: string;
}

export interface CachedCustomerRecord extends CustomerWithDue {
  shopId: string;
}

export type PendingSaleStatus = 'pending' | 'failed';

export interface PendingOfflineSale {
  clientUuid: string;
  shopId: string;
  shopName: string;
  customerId: string | null;
  customerName: string;
  priceTier: PriceTier;
  billDiscountType: DiscountType;
  billDiscountValue: number;
  note: string;
  ownerOverride: boolean;
  quotationId: string | null;
  items: PosCartItem[];
  payments: PosPaymentLine[];
  grandTotalPreview: number;
  createdAt: string;
  status: PendingSaleStatus;
  errorMessage: string | null;
}

export const OFFLINE_QUEUE_EVENT = 'fa-offline-queue-changed';
const DB_NAME = 'furious_axelon_offline_v1';

class FuriousAxelonOfflineDB extends Dexie {
  cachedProducts!: Table<CachedProductRecord, string>;
  cachedCustomers!: Table<CachedCustomerRecord, string>;
  cachedOffers!: Table<OfferRow, string>;
  pendingSales!: Table<PendingOfflineSale, string>;

  constructor() {
    super(DB_NAME);
    this.version(1).stores({
      cachedProducts: 'variantId, shopId',
      cachedCustomers: 'id, shopId',
      cachedOffers: 'id, shop_id',
      pendingSales: 'clientUuid, shopId, status, createdAt',
    });
  }
}

let dbInstance: FuriousAxelonOfflineDB | null = null;

function hasIndexedDb(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
}

function getOfflineDb(): FuriousAxelonOfflineDB | null {
  if (!hasIndexedDb()) return null;
  if (!dbInstance) {
    dbInstance = new FuriousAxelonOfflineDB();
  }
  return dbInstance;
}

export function notifyOfflineQueueChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  }
}

/**
 * Cache role-safe POS catalog data (NO buying/cost prices are ever included in PosProductOption).
 */
export async function cachePosData(
  shopId: string,
  products: PosProductOption[],
  customers: CustomerWithDue[],
  offers: OfferRow[],
): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  try {
    await db.transaction('rw', db.cachedProducts, db.cachedCustomers, db.cachedOffers, async () => {
      await db.cachedProducts.where('shopId').equals(shopId).delete();
      if (products.length > 0) {
        await db.cachedProducts.bulkPut(products.map((p) => ({ ...p, shopId })));
      }

      await db.cachedCustomers.where('shopId').equals(shopId).delete();
      if (customers.length > 0) {
        await db.cachedCustomers.bulkPut(customers.map((c) => ({ ...c, shopId })));
      }

      await db.cachedOffers.where('shop_id').equals(shopId).delete();
      if (offers.length > 0) {
        await db.cachedOffers.bulkPut(offers);
      }
    });
  } catch {
    // Ignore quota or private-mode IndexedDB errors gracefully
  }
}

export async function readCachedPosData(shopId: string): Promise<{
  products: PosProductOption[];
  customers: CustomerWithDue[];
  offers: OfferRow[];
}> {
  const db = getOfflineDb();
  if (!db) return { products: [], customers: [], offers: [] };
  try {
    const [products, customers, offers] = await Promise.all([
      db.cachedProducts.where('shopId').equals(shopId).toArray(),
      db.cachedCustomers.where('shopId').equals(shopId).toArray(),
      db.cachedOffers.where('shop_id').equals(shopId).toArray(),
    ]);
    return { products, customers, offers };
  } catch {
    return { products: [], customers: [], offers: [] };
  }
}

export async function decrementCachedStockPreview(
  shopId: string,
  items: Pick<PosCartItem, 'variantId' | 'quantity'>[],
): Promise<void> {
  const db = getOfflineDb();
  if (!db || items.length === 0) return;
  try {
    await db.transaction('rw', db.cachedProducts, async () => {
      for (const item of items) {
        const existing = await db.cachedProducts.get(item.variantId);
        if (existing && existing.shopId === shopId) {
          const nextStock = Math.round((existing.stockQty - item.quantity) * 1000) / 1000;
          await db.cachedProducts.update(item.variantId, { stockQty: nextStock });
        }
      }
    });
  } catch {
    // Ignore cache update failures
  }
}

export async function queueOfflineSale(sale: PendingOfflineSale): Promise<void> {
  const db = getOfflineDb();
  if (!db) {
    throw new Error('Offline storage is unavailable in this browser.');
  }
  await db.pendingSales.put(sale);
  notifyOfflineQueueChanged();
}

export async function listPendingSales(shopId?: string): Promise<PendingOfflineSale[]> {
  const db = getOfflineDb();
  if (!db) return [];
  try {
    const rows = shopId
      ? await db.pendingSales.where('shopId').equals(shopId).toArray()
      : await db.pendingSales.toArray();
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function countPendingSales(): Promise<number> {
  const db = getOfflineDb();
  if (!db) return 0;
  try {
    return await db.pendingSales.count();
  } catch {
    return 0;
  }
}

export async function removePendingSale(clientUuid: string): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  try {
    await db.pendingSales.delete(clientUuid);
    notifyOfflineQueueChanged();
  } catch {
    // Ignore storage errors
  }
}

export async function markPendingSaleFailed(
  clientUuid: string,
  errorMessage: string,
): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  try {
    await db.pendingSales.update(clientUuid, {
      status: 'failed',
      errorMessage,
    });
    notifyOfflineQueueChanged();
  } catch {
    // Ignore storage errors
  }
}

export async function resetPendingSaleForRetry(clientUuid: string): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  try {
    await db.pendingSales.update(clientUuid, {
      status: 'pending',
      errorMessage: null,
    });
    notifyOfflineQueueChanged();
  } catch {
    // Ignore storage errors
  }
}

/**
 * Completely wipe all local IndexedDB cache and pending sales.
 * Called on Sign Out, Sign Out All Devices, 12-hour session expiry, and deactivated account detection.
 */
export async function wipeOfflineDatabase(): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    if (dbInstance) {
      dbInstance.close();
      dbInstance = null;
    }
    await Dexie.delete(DB_NAME);
    notifyOfflineQueueChanged();
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Pure helper to determine whether a network error indicates connectivity loss.
 */
export function isLikelyOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) {
    return true;
  }
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    const msg = (err as { message: string }).message;
    return /failed to fetch|networkerror|network request failed|load failed/i.test(msg);
  }
  return false;
}
