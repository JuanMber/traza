// Hands a text file to the user: the installed app opens Android's share sheet (Strava, Drive,
// WhatsApp…); a browser downloads it.
import { isNativeApp } from '../platform.js';

const REVOKE_AFTER_MS = 10000;

async function shareNative({ name, text, title }) {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title, files: [uri] });
}

function download({ name, text, type }) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The download starts on its own turn: free the copy once it has had time to begin.
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Closing the share sheet without choosing is not a failure. */
const isCancelled = (error) => /cancel/i.test(error?.message ?? '');

/**
 * @param {{name: string, text: string, type: string, title: string}} file
 * @returns {Promise<void>} rejects when the file could not be handed over
 */
export async function shareTextFile(file) {
  if (!isNativeApp()) return download(file);
  return shareNative(file).catch((error) => {
    if (!isCancelled(error)) throw error;
  });
}
