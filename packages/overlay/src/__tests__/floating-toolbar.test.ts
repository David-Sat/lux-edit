// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { sanitizeImageSrc } from '../inspector/floating-toolbar.js';

describe('sanitizeImageSrc', () => {
  it('allows safe http, https, blob, relative, empty, and raster base64 data image URLs', () => {
    expect(sanitizeImageSrc('')).toBe('');
    expect(sanitizeImageSrc('   ')).toBe('');
    expect(sanitizeImageSrc('https://example.com/photo.png')).toBe('https://example.com/photo.png');
    expect(sanitizeImageSrc('http://localhost:3000/img.webp')).toBe('http://localhost:3000/img.webp');
    expect(sanitizeImageSrc('blob:https://example.com/1234-5678')).toBe('blob:https://example.com/1234-5678');

    const relative = sanitizeImageSrc('/assets/logo.png');
    expect(relative).toMatch(/^https?:\/\/.*\/assets\/logo\.png$/);

    const dataPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk';
    expect(sanitizeImageSrc(dataPng)).toBe(dataPng);
  });

  it('rejects dangerous schemes and non-raster data URIs', () => {
    expect(sanitizeImageSrc('javascript:alert(1)')).toBeNull();
    expect(sanitizeImageSrc('  JAVASCRIPT:alert(document.domain)  ')).toBeNull();
    expect(sanitizeImageSrc('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeImageSrc('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeImageSrc('data:image/svg+xml,<svg onload=alert(1)>')).toBeNull();
    expect(sanitizeImageSrc('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+')).toBeNull();
  });
});
