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
 * A QR code drawn as SVG in the text colour on the page background, so it keeps its contrast in both
 * themes. It is a sensitive value when it carries a secret: the caller keeps it in state, never in a cache.
 */
export function QrCode({ value, label, className }: QrCodeProps) {
  return (
    <div
      data-slot="qr-code"
      className={cn(
        'inline-flex size-48 items-center justify-center rounded-md border bg-background p-3 text-foreground',
        className,
      )}
    >
      <QRCodeSVG
        value={value}
        role="img"
        aria-label={label}
        fgColor="currentColor"
        bgColor="transparent"
        className="size-full"
      />
    </div>
  );
}
