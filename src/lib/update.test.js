import { describe, expect, test } from 'vitest';
import { isNewer, offersAndroidApp, parseVersion, readRelease } from './update.js';

const release = (extra = {}) => ({
  tag_name: 'v1.3.0',
  draft: false,
  prerelease: false,
  assets: [{ name: 'traza.apk', state: 'uploaded', size: 27000000, digest: `sha256:${'a'.repeat(64)}` }],
  ...extra,
});

describe('versions', () => {
  test('reads tags and version names, with or without the last figure', () => {
    expect(parseVersion('v1.3.0')).toEqual([1, 3, 0]);
    expect(parseVersion('1.2')).toEqual([1, 2, 0]);
  });

  test('anything that is not a plain version is refused', () => {
    for (const text of ['', null, undefined, 'latest', 'v1.3.0-beta', '1.2.3.4', '../1.2.3']) {
      expect(parseVersion(text)).toBeNull();
    }
  });

  test('compares by number, not by text', () => {
    expect(isNewer('v1.10.0', '1.9.0')).toBe(true);
    expect(isNewer('v1.2.0', '1.2')).toBe(false);
    expect(isNewer('v1.1.9', '1.2')).toBe(false);
  });

  test('an unreadable version never counts as newer', () => {
    expect(isNewer('latest', '1.2')).toBe(false);
    expect(isNewer('v1.3.0', '')).toBe(false);
  });
});

describe('latest release', () => {
  test('gives what the app needs to download and check the APK', () => {
    expect(readRelease(release())).toEqual({ tag: 'v1.3.0', version: '1.3.0', size: 27000000, sha256: 'a'.repeat(64) });
  });

  test('a release without checksum is still usable', () => {
    const assets = [{ name: 'traza.apk', state: 'uploaded', size: 5, digest: null }];
    expect(readRelease(release({ assets })).sha256).toBeNull();
  });

  test('is ignored while it has no finished APK', () => {
    expect(readRelease(release({ assets: [] }))).toBeNull();
    expect(readRelease(release({ assets: [{ name: 'traza.apk', state: 'starter', size: 5 }] }))).toBeNull();
    expect(readRelease(release({ assets: [{ name: 'otra.apk', state: 'uploaded', size: 5 }] }))).toBeNull();
  });

  test('drafts, previews and odd answers are ignored', () => {
    expect(readRelease(release({ draft: true }))).toBeNull();
    expect(readRelease(release({ prerelease: true }))).toBeNull();
    expect(readRelease(release({ tag_name: 'nightly' }))).toBeNull();
    expect(readRelease({ message: 'API rate limit exceeded' })).toBeNull();
    expect(readRelease(null)).toBeNull();
  });
});

describe('who is offered the Android app', () => {
  const android = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/143 Mobile';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1';
  const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143';

  test('browsers on Android and on computers', () => {
    expect(offersAndroidApp({ isNative: false, userAgent: android })).toBe(true);
    expect(offersAndroidApp({ isNative: false, userAgent: desktop })).toBe(true);
  });

  test('not inside the app itself, nor on an iPhone', () => {
    expect(offersAndroidApp({ isNative: true, userAgent: android })).toBe(false);
    expect(offersAndroidApp({ isNative: false, userAgent: iphone })).toBe(false);
  });
});
