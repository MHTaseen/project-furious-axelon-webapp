import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createSaleRpc } from '@/features/sell/api';
import {
  OFFLINE_QUEUE_EVENT,
  countPendingSales,
  isLikelyOfflineError,
  listPendingSales,
  markPendingSaleFailed,
  removePendingSale,
  resetPendingSaleForRetry,
} from '@/lib/offlineDb';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = React.useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  React.useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export interface SyncRunSummary {
  syncedCount: number;
  failedCount: number;
}

let globalSyncInFlight = false;

export function useOfflineOutboxSync(enabled: boolean) {
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const [pendingCount, setPendingCount] = React.useState(0);
  const [syncing, setSyncing] = React.useState(false);

  const refreshPendingCount = React.useCallback(async () => {
    const count = await countPendingSales();
    setPendingCount(count);
  }, []);

  const syncNow = React.useCallback(
    async (includeFailed = false): Promise<SyncRunSummary> => {
      if (!enabled || !isOnline || globalSyncInFlight) {
        return { syncedCount: 0, failedCount: 0 };
      }
      globalSyncInFlight = true;
      setSyncing(true);

      let syncedCount = 0;
      let failedCount = 0;

      try {
        const allPending = await listPendingSales();
        const queue = includeFailed
          ? allPending
          : allPending.filter((item) => item.status === 'pending');

        for (const sale of queue) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            break;
          }
          if (sale.status === 'failed' && includeFailed) {
            await resetPendingSaleForRetry(sale.clientUuid);
          }
          try {
            await createSaleRpc({
              shopId: sale.shopId,
              customerId: sale.customerId,
              clientUuid: sale.clientUuid,
              priceTier: sale.priceTier,
              billDiscountType: sale.billDiscountType,
              billDiscountValue: sale.billDiscountValue,
              note: sale.note,
              ownerOverride: sale.ownerOverride,
              quotationId: sale.quotationId,
              isOfflineSync: true,
              offlineCreatedAt: sale.createdAt,
              items: sale.items,
              payments: sale.payments,
            });
            await removePendingSale(sale.clientUuid);
            syncedCount += 1;
          } catch (err) {
            if (isLikelyOfflineError(err)) {
              // Network dropped mid-sync; keep as pending for next reconnect
              break;
            }
            const msg =
              err instanceof Error
                ? err.message
                : typeof err === 'object' &&
                    err !== null &&
                    'message' in err &&
                    typeof (err as { message?: unknown }).message === 'string'
                  ? (err as { message: string }).message
                  : 'Sync failed';
            await markPendingSaleFailed(sale.clientUuid, msg);
            failedCount += 1;
          }
        }

        if (syncedCount > 0) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['shop-products'] }),
            queryClient.invalidateQueries({ queryKey: ['shop-stock-summary'] }),
            queryClient.invalidateQueries({ queryKey: ['shop-customers'] }),
            queryClient.invalidateQueries({ queryKey: ['shop-sales'] }),
            queryClient.invalidateQueries({ queryKey: ['needs-review-sales'] }),
            queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
            queryClient.invalidateQueries({ queryKey: ['reports-data'] }),
          ]);
        }
      } finally {
        globalSyncInFlight = false;
        setSyncing(false);
        await refreshPendingCount();
      }

      return { syncedCount, failedCount };
    },
    [enabled, isOnline, queryClient, refreshPendingCount],
  );

  React.useEffect(() => {
    let cancelled = false;
    const loadCount = async () => {
      const count = await countPendingSales();
      if (!cancelled) setPendingCount(count);
    };
    void loadCount();
    const handler = () => {
      void loadCount();
    };
    window.addEventListener(OFFLINE_QUEUE_EVENT, handler);
    return () => {
      cancelled = true;
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handler);
    };
  }, []);

  // Auto-sync queued sales whenever connectivity returns
  React.useEffect(() => {
    if (!enabled || !isOnline || pendingCount === 0 || globalSyncInFlight) return;
    const timer = window.setTimeout(() => {
      void syncNow(false);
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
  }, [enabled, isOnline, pendingCount, syncNow]);

  return {
    isOnline,
    pendingCount,
    syncing,
    syncNow,
    refreshPendingCount,
  };
}
