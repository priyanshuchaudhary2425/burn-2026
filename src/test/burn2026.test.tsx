import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { SITE_CONFIG, getShareMessage } from '../config/site';
import { wrapLinesForCanvas } from '../lib/burnEngine';
import { buildWhatsAppShareUrl, copyLinkToClipboard, nativeShareImage } from '../lib/shareAndDownload';

describe('BURN 2026 multi-item & MP4 ritual', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders the cinematic homepage with exact core copy and CTA', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', {
        name: /BURN WHAT YOU DON'T WANT TO CARRY INTO 2027\./i,
      })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BURN IT.' })).toBeInTheDocument();
    expect(screen.getByText(/A private moment\. Nothing is saved\./i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: SITE_CONFIG.creatorHandle })).toHaveAttribute(
      'href',
      SITE_CONFIG.creatorInstagramUrl
    );
  });

  it('supports up to 10 items on the burn list, validates empty input, and never persists text', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'BURN IT.' }));

    expect(
      screen.getByRole('heading', { name: /WHAT ARE YOU LEAVING BEHIND\?/i })
    ).toBeInTheDocument();

    // Empty submission shows required subtle prompt
    fireEvent.click(screen.getByRole('button', { name: 'BURN IT' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Write something before you burn it.'
    );

    const input = screen.getByLabelText(/Add something to leave behind in 2026/i);

    // Add 3 individual items
    for (const entry of ['My overthinking', 'Fear of failure', 'Late-night doomscrolling']) {
      fireEvent.change(input, { target: { value: entry } });
      fireEvent.click(screen.getByRole('button', { name: /Add item to burn list/i }));
    }

    expect(screen.getByText('3 / 10 items')).toBeInTheDocument();

    // Remove the 2nd item
    fireEvent.click(screen.getByRole('button', { name: /Remove item 2: Fear of failure/i }));
    expect(screen.getByText('2 / 10 items')).toBeInTheDocument();

    // Paste 10 lines -> capped cleanly at 10 total items
    fireEvent.paste(input, {
      clipboardData: {
        getData: () =>
          Array.from({ length: 10 }, (_, idx) => `${idx + 1}. Habit ${idx + 1}`).join('\n'),
      },
    });

    expect(screen.getByText('10 / 10 items')).toBeInTheDocument();
    expect(screen.getByText(/Maximum 10 items added/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Add something to leave behind in 2026/i)).not.toBeInTheDocument();

    // Ensure zero storage persistence
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('');

    // START OVER clears all 10 items cleanly
    fireEvent.click(screen.getByRole('button', { name: 'START OVER' }));
    expect(screen.getByText('0 / 10 items')).toBeInTheDocument();
  });

  it('transitions from writing to burning and exposes MP4, PNG, and Share options on result screen', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'BURN IT.' }));

    const input = screen.getByLabelText(/Add something to leave behind in 2026/i);
    fireEvent.change(input, { target: { value: 'My fear of starting over' } });
    fireEvent.click(screen.getByRole('button', { name: 'BURN IT' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /2026 CAN KEEP IT\./i })
      ).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /DOWNLOAD VIDEO \(MP4\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /DOWNLOAD PNG/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^SHARE$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /BURN SOMETHING ELSE/i })).toBeInTheDocument();

    // Video list inclusion defaults ON, PNG reveal defaults OFF
    const videoToggle = screen.getByRole('switch', { name: /SHOW LIST IN VIDEO/i });
    const pngToggle = screen.getByRole('switch', { name: /REVEAL WHAT I BURNED/i });
    expect(videoToggle).toHaveAttribute('aria-checked', 'true');
    expect(pngToggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(pngToggle);
    expect(pngToggle).toHaveAttribute('aria-checked', 'true');

    // BURN SOMETHING ELSE resets items cleanly
    fireEvent.click(screen.getByRole('button', { name: /BURN SOMETHING ELSE/i }));
    expect(
      screen.getByRole('heading', { name: /WHAT ARE YOU LEAVING BEHIND\?/i })
    ).toBeInTheDocument();
    expect(screen.getByText('0 / 10 items')).toBeInTheDocument();

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('renders private /stats gate and 404 page appropriately', async () => {
    window.history.replaceState({}, '', '/stats');
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Aggregate Metrics/i })).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Access Token/i)).toBeInTheDocument();

    window.history.replaceState({}, '', '/some-missing-path');
    render(<App />);
    expect(screen.getByRole('heading', { name: /Nothing remains here\./i })).toBeInTheDocument();
  });

  it('handles native Web Share cancellation gracefully without faking success', async () => {
    const abortError = new Error('Share cancelled');
    abortError.name = 'AbortError';

    const shareMock = vi.fn().mockRejectedValue(abortError);
    const canShareMock = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: canShareMock, configurable: true });

    const blob = new Blob(['png'], { type: 'image/png' });
    const result = await nativeShareImage(blob, {
      onAttempt: vi.fn(),
      onSuccess: vi.fn(),
    });

    expect(result.status).toBe('cancelled');
  });

  it('wraps long words cleanly for canvas rendering', () => {
    const mockCtx = {
      measureText: (str: string) => ({ width: str.length * 10 }),
    } as unknown as CanvasRenderingContext2D;

    const lines = wrapLinesForCanvas(
      mockCtx,
      'Line one\n' + 'supercalifragilisticexpialidocious '.repeat(3),
      150
    );

    expect(lines.length).toBeGreaterThan(4);
    for (const line of lines) {
      expect(line.length * 10).toBeLessThanOrEqual(150);
    }
  });

  it('copies share link cleanly and builds valid WhatsApp share URL from central config', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const copied = await copyLinkToClipboard('https://burn2026.example/');
    expect(copied).toBe(true);
    expect(writeTextMock).toHaveBeenCalledWith('https://burn2026.example/');

    const url = buildWhatsAppShareUrl('https://burn2026.example');
    expect(url).toContain('https://wa.me/?text=');
    expect(decodeURIComponent(url)).toContain(getShareMessage('https://burn2026.example'));
  });
});
