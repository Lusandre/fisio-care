import { describe, expect, it } from 'vitest';
import { computeTargetDimensions, formatFileSize } from './image-document-processor';

describe('image-document-processor helpers', () => {
  it('scales down images wider than 1200px preserving aspect ratio', () => {
    expect(computeTargetDimensions(4000, 3000, 1200)).toEqual({
      width: 1200,
      height: 900,
    });
  });

  it('keeps original dimensions when width is <= 1200px', () => {
    expect(computeTargetDimensions(1000, 750, 1200)).toEqual({
      width: 1000,
      height: 750,
    });
  });

  it('formats file sizes cleanly', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(153600)).toBe('150.0 KB');
    expect(formatFileSize(2621440)).toBe('2.50 MB');
  });
});
