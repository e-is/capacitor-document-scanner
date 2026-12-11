import { describe, expect, it, vi } from 'vitest';

import { toFetchableUrl } from '../../src/web';

const platform = vi.hoisted(() => ({ value: 'web' }));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: () => platform.value,
    convertFileSrc: (path: string) => `capacitor://localhost/_capacitor_file_${path.replace(/^file:\/\//, '')}`,
  },
  WebPlugin: class {},
}));

describe('toFetchableUrl', () => {
  it('keeps web URLs', () => {
    platform.value = 'web';
    expect(toFetchableUrl('blob:http://localhost/1')).toBe('blob:http://localhost/1');
    expect(toFetchableUrl('/assets/page.jpg')).toBe('/assets/page.jpg');
  });

  it('keeps file URIs on other platforms (Electron: read by the renderer)', () => {
    platform.value = 'electron';
    expect(toFetchableUrl('file:///tmp/photo.jpg')).toBe('file:///tmp/photo.jpg');
  });

  it('serves native files through the Capacitor scheme (iOS)', () => {
    platform.value = 'ios';
    expect(toFetchableUrl('file:///var/mobile/tmp/photo.jpg')).toBe(
      'capacitor://localhost/_capacitor_file_/var/mobile/tmp/photo.jpg',
    );
    // A relative URL of the app is not a file path
    expect(toFetchableUrl('/assets/page.jpg')).toBe('/assets/page.jpg');
    expect(toFetchableUrl('capacitor://localhost/_capacitor_file_/a.jpg')).toBe(
      'capacitor://localhost/_capacitor_file_/a.jpg',
    );
    expect(toFetchableUrl('blob:capacitor://localhost/1')).toBe('blob:capacitor://localhost/1');
  });
});
