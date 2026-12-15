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
});
