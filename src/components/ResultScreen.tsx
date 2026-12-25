import { useEffect, useState } from 'react';
import { SITE_CONFIG } from '../config/site';
import { generateShareArtwork, type GeneratedArtwork } from '../lib/artworkGenerator';
import { generateBurnVideo, type GeneratedVideo } from '../lib/videoGenerator';
import { trackEvent } from '../lib/analytics';
import {
  buildWhatsAppShareUrl,
  copyLinkToClipboard,
  nativeShareFile,
  nativeShareImage,
  triggerPngDownload,
  triggerVideoDownload,
} from '../lib/shareAndDownload';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  ShareIcon,
  VideoIcon,
} from './Icons';

interface ResultScreenProps {
  burnedItems: string[];
  onBurnAnother: () => void;
}

export function ResultScreen({ burnedItems, onBurnAnother }: ResultScreenProps) {
  const [revealNote, setRevealNote] = useState(false);
  const [includeListInVideo, setIncludeListInVideo] = useState(true);
  const [artwork, setArtwork] = useState<GeneratedArtwork | null>(null);
  const [artworkError, setArtworkError] = useState('');
  const [video, setVideo] = useState<GeneratedVideo | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [videoError, setVideoError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [showShareFallback, setShowShareFallback] = useState(false);
  const [manualSaveImageUrl, setManualSaveImageUrl] = useState('');
  const [manualSaveVideo, setManualSaveVideo] = useState<GeneratedVideo | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  // Generate 1080x1920 PNG preview on load and whenever privacy toggle changes
  useEffect(() => {
    let cancelled = false;
    setArtworkError('');

    generateShareArtwork({
      items: burnedItems,
      revealNote,
    })
      .then((result) => {
        if (!cancelled) {
          setArtwork(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setArtworkError('Could not render artwork preview on this browser.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [burnedItems, revealNote]);

  // Revoke generated video object URL when replaced or unmounted
  useEffect(() => {
    return () => {
      if (video?.objectUrl) {
        URL.revokeObjectURL(video.objectUrl);
      }
    };
  }, [video]);

  // Clear cached video if list inclusion setting changes
  const handleToggleIncludeInVideo = () => {
    if (videoProgress !== null) return;
    setIncludeListInVideo((prev) => !prev);
    setVideo(null);
    setVideoError('');
  };

  const ensureArtwork = async (): Promise<GeneratedArtwork | null> => {
    if (artwork) return artwork;
    try {
      const fresh = await generateShareArtwork({ items: burnedItems, revealNote });
      setArtwork(fresh);
      return fresh;
    } catch {
      setArtworkError('Unable to create PNG image in this browser.');
      return null;
    }
  };

  const ensureVideo = async (): Promise<GeneratedVideo | null> => {
    if (video) return video;
    setVideoError('');
    setVideoProgress(0.02);

    try {
      const rendered = await generateBurnVideo({
        items: burnedItems,
        includeList: includeListInVideo,
        onProgress: (p) => setVideoProgress(p),
      });
      setVideo(rendered);
      return rendered;
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Video encoding is not supported on this browser.';
      setVideoError(msg);
      return null;
    } finally {
      setVideoProgress(null);
    }
  };

  const handleDownloadVideo = async () => {
    if (isBusy || videoProgress !== null) return;
    setIsBusy(true);
    setStatusMessage('');
    setVideoError('');

    try {
      const readyVideo = await ensureVideo();
      if (!readyVideo) return;

      trackEvent('mp4_downloaded');
      const outcome = triggerVideoDownload(
        readyVideo.blob,
        readyVideo.objectUrl,
        readyVideo.filename
      );

      if (outcome.status === 'manual-save') {
        setManualSaveVideo(readyVideo);
      } else {
        setStatusMessage(
          readyVideo.extension === 'mp4'
            ? `Video saved (${readyVideo.width}×${readyVideo.height} MP4${readyVideo.hasAudio ? ' with sound' : ''}).`
            : 'Saved as WebM (this browser does not support client-side MP4 encoding).'
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleDownloadPng = async () => {
    if (isBusy || videoProgress !== null) return;
    setIsBusy(true);
    setStatusMessage('');

    try {
      const ready = await ensureArtwork();
      if (!ready) return;

      trackEvent('png_downloaded');
      const outcome = triggerPngDownload(ready.blob, ready.dataUrl);

      if (outcome.status === 'manual-save') {
        setManualSaveImageUrl(outcome.dataUrl);
      } else {
        setStatusMessage('PNG saved to your device.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleShare = async () => {
    if (isBusy || videoProgress !== null) return;
    setIsBusy(true);
    setStatusMessage('');
    trackEvent('share_clicked');

    try {
      // Share rendered video if already generated, otherwise share the PNG card
      if (video) {
        const outcome = await nativeShareFile(
          video.blob,
          video.filename,
          video.mimeType,
          {
            onAttempt: () => trackEvent('native_share_attempted'),
            onSuccess: () => trackEvent('native_share_completed'),
          }
        );

        if (outcome.status === 'shared') {
          setStatusMessage('Shared.');
          return;
        }
        if (outcome.status === 'cancelled') {
          setStatusMessage('');
          return;
        }
      }

      const ready = await ensureArtwork();
      if (!ready) {
        setShowShareFallback(true);
        return;
      }

      const outcome = await nativeShareImage(ready.blob, {
        onAttempt: () => trackEvent('native_share_attempted'),
        onSuccess: () => trackEvent('native_share_completed'),
      });

      if (outcome.status === 'shared') {
        setStatusMessage('Shared.');
      } else if (outcome.status === 'cancelled') {
        setStatusMessage('');
      } else {
        setShowShareFallback(true);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleShareVideoFromModal = async () => {
    if (!manualSaveVideo) return;
    trackEvent('share_clicked');
    const outcome = await nativeShareFile(
      manualSaveVideo.blob,
      manualSaveVideo.filename,
      manualSaveVideo.mimeType,
      {
        onAttempt: () => trackEvent('native_share_attempted'),
        onSuccess: () => trackEvent('native_share_completed'),
      }
    );
    if (outcome.status === 'shared') {
      setManualSaveVideo(null);
      setStatusMessage('Video shared.');
    }
  };

  const handleCopyLink = async () => {
    trackEvent('copy_link_clicked');
    const ok = await copyLinkToClipboard();
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2600);
    } else {
      setStatusMessage('Could not copy link automatically. Please copy the page URL.');
    }
  };

  const progressPct =
    videoProgress !== null ? Math.min(100, Math.max(4, Math.round(videoProgress * 100))) : 0;

  return (
    <main className="relative z-10 flex min-h-[100dvh] w-full flex-col justify-between px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.1rem,env(safe-area-inset-top))] sm:px-8 sm:py-8">
      {/* Top Marker */}
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between text-[11px] tracking-[0.26em] text-[#999999] uppercase">
        <span className="text-[#F5F5F5]/80">{SITE_CONFIG.name}</span>
        <span>{SITE_CONFIG.mainTagline}</span>
      </header>

      {/* Main Result Section */}
      <section className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center py-5 text-center">
        <div className="animate-cinema-up">
          <h1 className="font-display text-4xl leading-[1.06] font-semibold tracking-[-0.01em] text-[#F5F5F5] sm:text-5xl">
            2026 CAN KEEP IT.
          </h1>
          <p className="mt-2.5 text-sm text-[#999999] sm:text-base">
            You made space for something new.
          </p>
        </div>

        {/* 9:16 Story Preview (shows live playable MP4 once generated, or PNG card preview) */}
        <div className="animate-cinema-up-delay mt-5 flex flex-col items-center">
          <div className="relative aspect-[9/16] w-[150px] overflow-hidden rounded-lg border border-white/10 bg-[#080808] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.9),0_0_30px_-12px_rgba(255,106,0,0.28)] sm:w-[176px]">
            {video ? (
              <video
                src={video.objectUrl}
                controls
                playsInline
                autoPlay
                muted
                loop
                className="h-full w-full object-cover"
              />
            ) : artwork ? (
              <img
                src={artwork.dataUrl}
                alt={
                  revealNote
                    ? 'Generated 1080 by 1920 Burn 2026 share image including your burned list'
                    : 'Generated 1080 by 1920 anonymous Burn 2026 share image'
                }
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[11px] text-[#999999]">
                {artworkError ? 'Preview unavailable' : 'Preparing...'}
              </div>
            )}
          </div>

          {/* Toggles */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={includeListInVideo}
              onClick={handleToggleIncludeInVideo}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#121212] px-3 py-1.5 text-[10px] tracking-[0.15em] text-[#999999] uppercase transition-colors hover:border-[#FF6A00]/45 hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
                  includeListInVideo ? 'bg-[#FF6A00]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full bg-[#F5F5F5] transition-transform ${
                    includeListInVideo ? 'translate-x-3' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>SHOW LIST IN VIDEO</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={revealNote}
              onClick={() => setRevealNote((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#121212] px-3 py-1.5 text-[10px] tracking-[0.15em] text-[#999999] uppercase transition-colors hover:border-[#FF6A00]/45 hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
                  revealNote ? 'bg-[#FF6A00]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full bg-[#F5F5F5] transition-transform ${
                    revealNote ? 'translate-x-3' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>REVEAL WHAT I BURNED</span>
            </button>
          </div>
        </div>

        {/* Primary Export & Share Buttons */}
        <div className="mt-5 flex w-full max-w-xs flex-col items-stretch gap-2.5 sm:max-w-sm">
          <button
            type="button"
            disabled={isBusy || videoProgress !== null}
            onClick={handleDownloadVideo}
            className="relative inline-flex min-h-[50px] items-center justify-center gap-2.5 overflow-hidden rounded-full border border-[#FF6A00]/80 bg-gradient-to-b from-[#FF6A00]/30 to-[#FF2D00]/18 px-6 py-3 text-xs font-semibold tracking-[0.2em] text-[#F5F5F5] uppercase shadow-[0_0_32px_-8px_rgba(255,106,0,0.6)] transition-all hover:border-[#FFB347] hover:from-[#FF6A00]/40 hover:to-[#FF2D00]/28 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB347] disabled:opacity-80"
          >
            {videoProgress !== null ? (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-[#FF6A00]/30 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            ) : null}
            <VideoIcon className="relative z-10 h-4 w-4 text-[#FFB347]" />
            <span className="relative z-10">
              {videoProgress !== null
                ? `CREATING MP4 VIDEO... ${progressPct}%`
                : 'DOWNLOAD VIDEO (MP4)'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isBusy || videoProgress !== null}
              onClick={handleDownloadPng}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-white/15 bg-[#121212] px-4 py-2.5 text-[11px] font-semibold tracking-[0.15em] text-[#F5F5F5] uppercase transition-all hover:border-[#FF6A00]/55 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347] disabled:opacity-60"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-[#FFB347]" />
              <span>DOWNLOAD PNG</span>
            </button>

            <button
              type="button"
              disabled={isBusy || videoProgress !== null}
              onClick={handleShare}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-white/15 bg-[#121212] px-4 py-2.5 text-[11px] font-semibold tracking-[0.15em] text-[#F5F5F5] uppercase transition-all hover:border-[#FF6A00]/55 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347] disabled:opacity-60"
            >
              <ShareIcon className="h-3.5 w-3.5 text-[#FF6A00]" />
              <span>SHARE</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onBurnAnother}
            className="mt-1 min-h-[36px] py-1.5 text-[11px] tracking-[0.22em] text-[#999999] uppercase transition-colors hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
          >
            BURN SOMETHING ELSE
          </button>
        </div>

        {/* Inline Share Fallback Panel */}
        {showShareFallback ? (
          <div className="mt-4 w-full max-w-sm rounded-xl border border-white/10 bg-[#121212] p-4 text-left">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium tracking-[0.18em] text-[#FFB347] uppercase">
                Share your moment
              </p>
              <button
                type="button"
                aria-label="Close share options"
                onClick={() => setShowShareFallback(false)}
                className="rounded p-1 text-[#999999] hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-[#FFB347]"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#999999]">
              Direct file sharing isn&apos;t available in this browser. Download your MP4 video or
              PNG for Stories, or share the link below.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleDownloadVideo}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#FF6A00]/50 focus-visible:outline-2 focus-visible:outline-[#FFB347]"
              >
                <VideoIcon className="h-3.5 w-3.5 text-[#FFB347]" />
                <span>Download MP4</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#FF6A00]/50 focus-visible:outline-2 focus-visible:outline-[#FFB347]"
              >
                {linkCopied ? (
                  <>
                    <CheckIcon className="h-3.5 w-3.5 text-[#FFB347]" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-3.5 w-3.5 text-[#999999]" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>

              <a
                href={buildWhatsAppShareUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#FF6A00]/30 bg-[#FF6A00]/10 px-3 py-2 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#FFB347] sm:col-span-2 focus-visible:outline-2 focus-visible:outline-[#FFB347]"
              >
                <span>Share on WhatsApp</span>
              </a>
            </div>
          </div>
        ) : null}

        {statusMessage || videoError || artworkError ? (
          <p role="status" aria-live="polite" className="mt-3 text-xs text-[#FFB347]">
            {statusMessage || videoError || artworkError}
          </p>
        ) : null}
      </section>

      {/* Subtle Creator & Privacy Footer */}
      <footer className="mx-auto flex w-full max-w-2xl flex-col items-center justify-between gap-1.5 text-center text-[11px] text-[#999999]/80 sm:flex-row">
        <p>Your words stay in your browser. We don&apos;t save what you burn.</p>
        <p>
          Created by{' '}
          <a
            href={SITE_CONFIG.creatorInstagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#F5F5F5]/75 underline decoration-[#FF6A00]/40 underline-offset-4 transition-colors hover:text-[#FFB347] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
          >
            {SITE_CONFIG.creatorHandle}
          </a>
        </p>
      </footer>

      {/* Mobile / In-App Browser Manual Save Image Modal */}
      {manualSaveImageUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-modal-title"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 px-5 py-6 backdrop-blur-sm"
          onClick={() => setManualSaveImageUrl('')}
        >
          <div
            className="relative flex max-h-[90dvh] w-full max-w-sm flex-col items-center rounded-2xl border border-white/10 bg-[#121212] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between pb-3">
              <h2
                id="save-modal-title"
                className="text-xs font-semibold tracking-[0.18em] text-[#FFB347] uppercase"
              >
                Save your image
              </h2>
              <button
                type="button"
                onClick={() => setManualSaveImageUrl('')}
                aria-label="Close image preview"
                className="rounded-full p-1.5 text-[#999999] hover:bg-white/5 hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-[#FFB347]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <img
              src={manualSaveImageUrl}
              alt="Burn 2026 Moment — press and hold to save"
              className="max-h-[64dvh] w-auto rounded-lg border border-white/10 object-contain"
            />

            <p className="mt-3 text-center text-xs leading-relaxed text-[#999999]">
              Press and hold the image above to save it to your Photos for Instagram Stories or
              WhatsApp Status.
            </p>
          </div>
        </div>
      ) : null}

      {/* Mobile / In-App Browser Video Preview & Save Sheet */}
      {manualSaveVideo ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-video-modal-title"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 px-5 py-6 backdrop-blur-sm"
          onClick={() => setManualSaveVideo(null)}
        >
          <div
            className="relative flex max-h-[92dvh] w-full max-w-sm flex-col items-center rounded-2xl border border-white/10 bg-[#121212] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between pb-3">
              <h2
                id="save-video-modal-title"
                className="text-xs font-semibold tracking-[0.18em] text-[#FFB347] uppercase"
              >
                Save or share your video
              </h2>
              <button
                type="button"
                onClick={() => setManualSaveVideo(null)}
                aria-label="Close video preview"
                className="rounded-full p-1.5 text-[#999999] hover:bg-white/5 hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-[#FFB347]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <video
              src={manualSaveVideo.objectUrl}
              controls
              playsInline
              autoPlay
              loop
              className="max-h-[56dvh] w-auto rounded-lg border border-white/10 object-contain"
            />

            <div className="mt-3 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={handleShareVideoFromModal}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#FF6A00]/75 bg-[#FF6A00]/20 px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#F5F5F5] uppercase"
              >
                <ShareIcon className="h-4 w-4 text-[#FFB347]" />
                <span>Save Video / Share to Stories</span>
              </button>

              <a
                href={manualSaveVideo.objectUrl}
                download={manualSaveVideo.filename}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-xs text-[#999999] hover:text-[#F5F5F5]"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>Direct File Download ({manualSaveVideo.extension.toUpperCase()})</span>
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
