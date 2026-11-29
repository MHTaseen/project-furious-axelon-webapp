import * as React from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Camera } from 'lucide-react';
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

interface CameraScannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (barcode: string) => void;
}

export function CameraScannerDialog({ open, onOpenChange, onDetected }: CameraScannerDialogProps) {
  const { t } = useTranslation();
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const onDetectedRef = React.useRef(onDetected);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  React.useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let controls: IScannerControls | null = null;
    const reader = new BrowserMultiFormatReader();

    const start = async () => {
      setErrorMessage(null);
      try {
        const videoEl = videoRef.current;
        if (!videoEl) return;

        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoEl,
          (result) => {
            if (cancelled || !result) return;
            const text = result.getText().trim();
            if (text) {
              controls?.stop();
              onDetectedRef.current(text);
              onOpenChange(false);
            }
          },
        );
      } catch {
        if (!cancelled) {
          setErrorMessage(t('products.cameraError'));
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, [open, onOpenChange, t]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-5" aria-hidden="true" />
            <span>{t('products.scanBarcodeTitle')}</span>
          </DialogTitle>
          <DialogDescription>{t('products.scanBarcodeSubtitle')}</DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <div
            role="alert"
            className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-4 text-sm"
          >
            {errorMessage}
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-xl border bg-black">
            <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline />
            <div
              className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-emerald-400/80"
              aria-hidden="true"
            />
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
