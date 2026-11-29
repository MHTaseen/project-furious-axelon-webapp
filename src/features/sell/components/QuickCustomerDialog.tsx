import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { quickCreateCustomer } from '@/features/sell/api';
import {
  quickCustomerSchema,
  type QuickCustomerInput,
  type QuickCustomerValues,
} from '@/features/sell/schemas';
import type { CustomerRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';

interface QuickCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (customer: CustomerRow) => Promise<void>;
}

export function QuickCustomerDialog({ open, onOpenChange, onCreated }: QuickCustomerDialogProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const form = useForm<QuickCustomerInput, unknown, QuickCustomerValues>({
    resolver: zodResolver(quickCustomerSchema),
    defaultValues: {
      name: '',
      phone: '',
      customer_type: 'retail',
      address: '',
    },
  });

  const onSubmit = async (values: QuickCustomerValues) => {
    try {
      const created = await quickCreateCustomer(values);
      showToast({ title: t('sell.customerAdded'), variant: 'success' });
      await onCreated(created);
      onOpenChange(false);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('sell.quickAddCustomer')}</DialogTitle>
          <DialogDescription>{t('sell.quickAddCustomerSubtitle')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="qc-name">{t('sell.customerName')} *</Label>
            <Input id="qc-name" {...form.register('name')} />
            {form.formState.errors.name ? (
              <p className="text-destructive text-sm">{form.formState.errors.name.message}</p>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qc-phone">{t('suppliers.phone')}</Label>
              <Input
                id="qc-phone"
                placeholder="017XXXXXXXX"
                inputMode="tel"
                {...form.register('phone')}
              />
              {form.formState.errors.phone ? (
                <p className="text-destructive text-sm">{form.formState.errors.phone.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-type">{t('sell.priceTier')}</Label>
              <select
                id="qc-type"
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                {...form.register('customer_type')}
              >
                <option value="retail">{t('products.retailShort')}</option>
                <option value="wholesale">{t('products.wholesaleShort')}</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qc-addr">{t('suppliers.address')}</Label>
            <Input id="qc-addr" {...form.register('address')} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
