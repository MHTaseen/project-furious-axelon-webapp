import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ACTIVE_SHOP_KEY, useAuth } from '@/features/auth/AuthProvider';
import type { ShopRow } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

const DEFAULT_ACCENT = '#2563eb';

export interface ShopContextValue {
  shops: ShopRow[];
  activeShop: ShopRow | null;
  setActiveShopId: (shopId: string) => void;
  canSwitchShops: boolean;
  loading: boolean;
  refetchShops: () => Promise<void>;
}

const ShopContext = React.createContext<ShopContextValue | undefined>(undefined);

function readSavedShopId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_SHOP_KEY);
  } catch {
    return null;
  }
}

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const supabase = getSupabaseClient();
  const { session, profile, needsMfaSetup, needsMfaVerify } = useAuth();
  const [selectedId, setSelectedId] = React.useState<string | null>(readSavedShopId);

  const canQueryShops = Boolean(
    supabase && session && profile && !needsMfaSetup && !needsMfaVerify,
  );

  const query = useQuery({
    queryKey: ['shops', profile?.id],
    enabled: canQueryShops,
    queryFn: async (): Promise<ShopRow[]> => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('shops')
        .select('*')
        .is('deleted_at', null)
        .eq('is_active', true)
        .order('created_at', { ascending: true });

      if (error) {
        throw error;
      }
      return data ?? [];
    },
  });

  const shops = React.useMemo(() => query.data ?? [], [query.data]);

  const activeShop = React.useMemo(() => {
    if (shops.length === 0) return null;
    if (selectedId) {
      const found = shops.find((shop) => shop.id === selectedId);
      if (found) return found;
    }
    return shops[0] ?? null;
  }, [shops, selectedId]);

  // Apply the active shop's accent color globally so staff always know which shop they are in
  React.useEffect(() => {
    const accent = activeShop?.accent_color ?? DEFAULT_ACCENT;
    document.documentElement.style.setProperty('--shop-accent', accent);
  }, [activeShop]);

  const setActiveShopId = React.useCallback((shopId: string) => {
    setSelectedId(shopId);
    try {
      window.localStorage.setItem(ACTIVE_SHOP_KEY, shopId);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refetchShops = React.useCallback(async () => {
    await query.refetch();
  }, [query]);

  const value = React.useMemo<ShopContextValue>(
    () => ({
      shops,
      activeShop,
      setActiveShopId,
      canSwitchShops: shops.length > 1,
      loading: query.isLoading,
      refetchShops,
    }),
    [shops, activeShop, setActiveShopId, query.isLoading, refetchShops],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopContextValue {
  const ctx = React.useContext(ShopContext);
  if (!ctx) {
    throw new Error('useShop must be used within a ShopProvider');
  }
  return ctx;
}
