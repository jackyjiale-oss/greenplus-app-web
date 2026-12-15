import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { QrCode } from './qr-code';

describe('QrCode', () => {
  it('has an accessible name', () => {
    render(<QrCode value="otpauth://totp/Demo:a@b.c?secret=ABC" label="Scan with your app" />);
    const image = screen.getByRole('img', { name: 'Scan with your app' });
    expect(image.tagName.toLowerCase()).toBe('svg');
    expect(image.querySelector('path')).not.toBeNull();
  });
  it('is a light card in both themes with a quiet zone', () => {
    const { container } = render(<QrCode value="x" label="Scan me" />);
    const card = container.querySelector('[data-slot="qr-code"]');
    expect(card).toHaveClass('bg-qr-background', 'text-qr-foreground');
    // 4 modules of margin: the viewBox is wider than the code by 8 modules.
    const svg = screen.getByRole('img', { name: 'Scan me' });
    const size = Number(svg.getAttribute('viewBox')?.split(' ')[2]);
    expect(size).toBeGreaterThanOrEqual(21 + 8);
  });
});
