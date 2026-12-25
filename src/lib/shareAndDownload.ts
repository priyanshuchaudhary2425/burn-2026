import { getShareMessage, getShareUrl } from '../config/site';

export type DownloadOutcome =
  | { status: 'downloaded' }
  | { status: 'manual-save'; dataUrl: string };

export type VideoDownloadOutcome =
  | { status: 'downloaded' }
  | { status: 'manual-save'; objectUrl: string };

export type NativeShareOutcome =
  | { status: 'shared' }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
  | { status: 'failed' };

export function isLikelyInAppOrIosBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSocialInApp = /Instagram|FBAN|FBAV|WhatsApp|Snapchat|Line\//i.test(ua);
  return isIos || isSocialInApp;
}

export function triggerPngDownload(
  blob: Blob,
  dataUrl: string,
  filename = 'burn-2026-moment.png'
): DownloadOutcome {
  if (isLikelyInAppOrIosBrowser()) {
    return { status: 'manual-save', dataUrl };
  }

  try {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    return { status: 'downloaded' };
  } catch {
    return { status: 'manual-save', dataUrl };
  }
}

export function triggerVideoDownload(
  blob: Blob,
  objectUrl: string,
  filename = 'burn-2026-moment.mp4'
): VideoDownloadOutcome {
  if (isLikelyInAppOrIosBrowser()) {
    return { status: 'manual-save', objectUrl };
  }

  try {
    const tempUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = tempUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(tempUrl), 8000);
    return { status: 'downloaded' };
  } catch {
    return { status: 'manual-save', objectUrl };
  }
}

export function canNativeShareFile(
  blob: Blob,
  filename: string,
  mimeType: string
): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File !== 'function'
  ) {
    return false;
  }

  try {
    const file = new File([blob], filename, { type: mimeType });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export function canNativeShareImage(blob: Blob): boolean {
  return canNativeShareFile(blob, 'burn-2026-moment.png', 'image/png');
}

export async function nativeShareFile(
  blob: Blob,
  filename: string,
  mimeType: string,
  callbacks: { onAttempt: () => void; onSuccess: () => void }
): Promise<NativeShareOutcome> {
  if (!canNativeShareFile(blob, filename, mimeType)) {
    return { status: 'unsupported' };
  }

  const shareUrl = getShareUrl();
  const shareText = getShareMessage(shareUrl);
  const file = new File([blob], filename, { type: mimeType });

  callbacks.onAttempt();

  try {
    await navigator.share({
      files: [file],
      title: 'BURN 2026',
      text: shareText,
    });
    callbacks.onSuccess();
    return { status: 'shared' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return { status: 'failed' };
  }
}

export async function nativeShareImage(
  blob: Blob,
  callbacks: { onAttempt: () => void; onSuccess: () => void }
): Promise<NativeShareOutcome> {
  return nativeShareFile(blob, 'burn-2026-moment.png', 'image/png', callbacks);
}

export async function copyLinkToClipboard(url = getShareUrl()): Promise<boolean> {
  const targetUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
  if (!targetUrl) return false;

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(targetUrl);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }

  try {
    const input = document.createElement('textarea');
    input.value = targetUrl;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    input.style.left = '-9999px';
    document.body.appendChild(input);
    input.focus();
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch {
    return false;
  }
}

export function buildWhatsAppShareUrl(url = getShareUrl()): string {
  const text = getShareMessage(url);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
