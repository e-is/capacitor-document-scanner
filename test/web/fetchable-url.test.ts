import { describe, expect, it, vi } from 'vitest';

import { toFetchableUrl } from '../../src/web';

const native = vi.hoisted(() => ({ value: false }));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => native.value,
    convertFileSrc: (path: string) => `capacitor://localhost/_capacitor_file_${path.replace(/^file:\/\//, '')}`,
  },
  WebPlugin: class {},
}));

describe('toFetchableUrl', () => {
  it('keeps web URLs', () => {
    native.value = false;
    expect(toFetchableUrl('blob:http://localhost/1')).toBe('blob:http://localhost/1');
    expect(toFetchableUrl('/assets/page.jpg')).toBe('/assets/page.jpg');
  });

  it('serves native files through the Capacitor scheme (iOS)', () => {
    native.value = true;
    expect(toFetchableUrl('file:///var/mobile/tmp/photo.jpg')).toBe(
      'capacitor://localhost/_capacitor_file_/var/mobile/tmp/photo.jpg',
    );
    expect(toFetchableUrl('/var/mobile/tmp/photo.jpg')).toBe(
      'capacitor://localhost/_capacitor_file_/var/mobile/tmp/photo.jpg',
    );
    expect(toFetchableUrl('capacitor://localhost/_capacitor_file_/a.jpg')).toBe(
      'capacitor://localhost/_capacitor_file_/a.jpg',
    );
    expect(toFetchableUrl('blob:capacitor://localhost/1')).toBe('blob:capacitor://localhost/1');
  });
});
