// Versions of the Android app: which one is newer, and what GitHub says about the latest release.

const APK_NAME = 'traza.apk';
const VERSION = /^v?(\d{1,3})\.(\d{1,3})(?:\.(\d{1,3}))?$/;
const CHECKSUM = /^sha256:([0-9a-f]{64})$/;

/** "v1.3.0" or "1.3" as [1, 3, 0]; null for anything else. */
export function parseVersion(text) {
  const match = VERSION.exec(text ?? '');
  return match && [match[1], match[2], match[3] ?? 0].map(Number);
}

/** Whether `candidate` is a later version than `installed`. Unreadable versions never are. */
export function isNewer(candidate, installed) {
  const [next, current] = [parseVersion(candidate), parseVersion(installed)];
  if (!next || !current) return false;
  const index = next.findIndex((figure, i) => figure !== current[i]);
  return index >= 0 && next[index] > current[index];
}

/**
 * What the app needs from GitHub's "latest release" answer.
 * @returns {{tag: string, version: string, size: number, sha256: string|null}|null} null while there is no finished APK
 */
export function readRelease(json) {
  if (!json || json.draft || json.prerelease || !parseVersion(json.tag_name)) return null;
  const apk = json.assets?.find((asset) => asset.name === APK_NAME && asset.state === 'uploaded');
  if (!apk) return null;
  return {
    tag: json.tag_name,
    version: json.tag_name.replace(/^v/, ''),
    size: apk.size,
    sha256: CHECKSUM.exec(apk.digest ?? '')?.[1] ?? null,
  };
}

/** The download is offered in browsers, except on Apple phones and tablets, which cannot use it. */
export const offersAndroidApp = ({ isNative, userAgent }) => !isNative && !/iPhone|iPad|iPod/.test(userAgent);
