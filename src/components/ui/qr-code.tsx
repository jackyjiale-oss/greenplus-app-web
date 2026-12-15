import { QRCodeSVG } from 'qrcode.react';

import { cn } from '@/lib/cn';

export interface QrCodeProps {
  /** What the code encodes. Never logged. */
  value: string;
  /** The accessible name of the image. */
  label: string;
  className?: string;
}

/**
 * A QR code: dark modules on a light card in both themes (the `qr-*` tokens do not change in dark mode,
 * because scanners need that polarity), with a 4-module quiet zone. It is a sensitive value when it
 * carries a secret: the caller keeps it in state, never in a cache.
 */
export function QrCode({ value, label, className }: QrCodeProps) {
  return (
    <div
      data-slot="qr-code"
      className={cn(
        'inline-flex size-48 items-center justify-center rounded-md border bg-qr-background p-3 text-qr-foreground',
        className,
      )}
    >
      <QRCodeSVG
        value={value}
        role="img"
        aria-label={label}
        marginSize={4}
        fgColor="currentColor"
        bgColor="transparent"
        className="size-full"
      />
    </div>
  );
}
