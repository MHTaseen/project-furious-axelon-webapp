import * as React from 'react';
import { Grid3X3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  generateSizeColorVariants,
  parseCommaList,
  type VariantInputValues,
} from '@/features/products/schemas';

const PRESET_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const PRESET_COLORS = ['Black', 'White', 'Navy', 'Red', 'Olive', 'Grey'];

interface VariantGridHelperProps {
  defaultBuyingPrice?: number;
  defaultRetailPrice?: number;
  defaultWholesalePrice?: number;
  defaultOpeningStock?: number;
  onGenerate: (variants: VariantInputValues[]) => void;
}

export function VariantGridHelper({
  defaultBuyingPrice = 0,
  defaultRetailPrice = 0,
  defaultWholesalePrice = 0,
  defaultOpeningStock = 0,
  onGenerate,
}: VariantGridHelperProps) {
  const { t } = useTranslation();
  const [selectedSizes, setSelectedSizes] = React.useState<string[]>(['M', 'L', 'XL']);
  const [selectedColors, setSelectedColors] = React.useState<string[]>(['Black', 'Navy']);
  const [extraColors, setExtraColors] = React.useState('');
  const [fabric, setFabric] = React.useState('');
  const [buyingPrice, setBuyingPrice] = React.useState(() => String(defaultBuyingPrice));
  const [retailPrice, setRetailPrice] = React.useState(() => String(defaultRetailPrice));
  const [wholesalePrice, setWholesalePrice] = React.useState(() => String(defaultWholesalePrice));
  const [openingStock, setOpeningStock] = React.useState(() => String(defaultOpeningStock));

  const toggleItem = (list: string[], item: string, setter: (next: string[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleBuild = () => {
    const allColors = [...new Set([...selectedColors, ...parseCommaList(extraColors)])];
    const variants = generateSizeColorVariants({
      sizes: selectedSizes,
      colors: allColors,
      fabric,
      buyingPrice: Math.max(0, Number(buyingPrice) || 0),
      retailPrice: Math.max(0, Number(retailPrice) || 0),
      wholesalePrice: Math.max(0, Number(wholesalePrice) || 0),
      openingStock: Math.max(0, Number(openingStock) || 0),
    });
    if (variants.length > 0) {
      onGenerate(variants);
    }
  };

  return (
    <div className="bg-muted/40 border-border space-y-4 rounded-xl border p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Grid3X3 className="size-4" aria-hidden="true" />
        <span>{t('products.variantGridTitle')}</span>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">{t('products.sizes')}</p>
        <div className="flex flex-wrap gap-2">
          {PRESET_SIZES.map((size) => {
            const active = selectedSizes.includes(size);
            return (
              <Button
                key={size}
                type="button"
                size="sm"
                variant={active ? 'default' : 'outline'}
                onClick={() => toggleItem(selectedSizes, size, setSelectedSizes)}
              >
                {size}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">{t('products.colors')}</p>
        <div className="flex flex-wrap gap-2">
          {PRESET_COLORS.map((color) => {
            const active = selectedColors.includes(color);
            return (
              <Button
                key={color}
                type="button"
                size="sm"
                variant={active ? 'default' : 'outline'}
                onClick={() => toggleItem(selectedColors, color, setSelectedColors)}
              >
                {color}
              </Button>
            );
          })}
        </div>
        <Input
          value={extraColors}
          onChange={(e) => setExtraColors(e.target.value)}
          placeholder={t('products.extraColorsPlaceholder')}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="grid-fabric">{t('products.fabric')}</Label>
          <Input
            id="grid-fabric"
            value={fabric}
            onChange={(e) => setFabric(e.target.value)}
            placeholder="Cotton, Denim..."
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grid-stock">{t('products.openingStockEach')}</Label>
          <Input
            id="grid-stock"
            type="number"
            min={0}
            value={openingStock}
            onChange={(e) => setOpeningStock(e.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="grid-buying">{t('products.buyingPrice')}</Label>
          <Input
            id="grid-buying"
            type="number"
            min={0}
            step="0.01"
            value={buyingPrice}
            onChange={(e) => setBuyingPrice(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grid-retail">{t('products.retailPrice')}</Label>
          <Input
            id="grid-retail"
            type="number"
            min={0}
            step="0.01"
            value={retailPrice}
            onChange={(e) => setRetailPrice(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grid-wholesale">{t('products.wholesalePrice')}</Label>
          <Input
            id="grid-wholesale"
            type="number"
            min={0}
            step="0.01"
            value={wholesalePrice}
            onChange={(e) => setWholesalePrice(e.target.value)}
          />
        </div>
      </div>

      <Button type="button" variant="secondary" size="sm" onClick={handleBuild}>
        {t('products.generateVariantsButton')}
      </Button>
    </div>
  );
}
