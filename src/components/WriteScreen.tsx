import { useEffect, useRef, useState } from 'react';
import { SITE_CONFIG } from '../config/site';
import { CloseIcon } from './Icons';

interface WriteScreenProps {
  items: string[];
  reducedMotion: boolean;
  onChangeItems: (next: string[]) => void;
  onBurn: (finalItems: string[]) => void;
  onStartOver: () => void;
}

export function WriteScreen({
  items,
  reducedMotion,
  onChangeItems,
  onBurn,
  onStartOver,
}: WriteScreenProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState('');
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [validationMessage, setValidationMessage] = useState('');

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (reducedMotion || draft.length > 0 || items.length > 0) return;
    const interval = window.setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % SITE_CONFIG.placeholderExamples.length);
    }, 2800);
    return () => window.clearInterval(interval);
  }, [reducedMotion, draft.length, items.length]);

  const atLimit = items.length >= SITE_CONFIG.maxItems;

  const tryAddDraft = (): boolean => {
    const trimmed = draft.trim().slice(0, SITE_CONFIG.maxItemLength);
    if (!trimmed) {
      return false;
    }
    if (items.length >= SITE_CONFIG.maxItems) {
      setValidationMessage(`You can burn up to ${SITE_CONFIG.maxItems} items at once.`);
      return false;
    }
    onChangeItems([...items, trimmed]);
    setDraft('');
    setValidationMessage('');
    inputRef.current?.focus();
    return true;
  };

  const handleInputChange = (value: string) => {
    const clamped = value.slice(0, SITE_CONFIG.maxItemLength);
    setDraft(clamped);
    if (validationMessage) {
      setValidationMessage('');
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted.includes('\n')) return;

    e.preventDefault();
    const lines = pasted
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
      .filter(Boolean)
      .map((line) => line.slice(0, SITE_CONFIG.maxItemLength));

    if (lines.length === 0) return;

    const available = SITE_CONFIG.maxItems - items.length;
    if (available <= 0) {
      setValidationMessage(`You can burn up to ${SITE_CONFIG.maxItems} items at once.`);
      return;
    }

    const combined = [...items, ...lines.slice(0, available)];
    onChangeItems(combined);
    setDraft('');
    setValidationMessage(
      lines.length > available
        ? `Added the first ${available} items (maximum ${SITE_CONFIG.maxItems}).`
        : ''
    );
  };

  const handleRemoveItem = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    onChangeItems(next);
    setValidationMessage('');
    inputRef.current?.focus();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (draft.trim().length > 0) {
        tryAddDraft();
      } else if (items.length > 0) {
        onBurn(items);
      } else {
        setValidationMessage('Write something before you burn it.');
      }
    }
  };

  const handleBurnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDraft = draft.trim().slice(0, SITE_CONFIG.maxItemLength);
    const finalItems =
      trimmedDraft && items.length < SITE_CONFIG.maxItems
        ? [...items, trimmedDraft]
        : items;

    if (finalItems.length === 0) {
      setValidationMessage('Write something before you burn it.');
      inputRef.current?.focus();
      return;
    }

    setValidationMessage('');
    setDraft('');
    onChangeItems(finalItems);
    onBurn(finalItems);
  };

  const handleStartOver = () => {
    setDraft('');
    setValidationMessage('');
    onStartOver();
    if (items.length > 0 || draft.length > 0) {
      inputRef.current?.focus();
    }
  };

  const activePlaceholder =
    items.length === 0
      ? SITE_CONFIG.placeholderExamples[placeholderIndex]
      : `Add item ${items.length + 1} of ${SITE_CONFIG.maxItems}...`;

  return (
    <main className="relative z-10 flex min-h-[100dvh] w-full flex-col justify-between px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 sm:py-8">
      {/* Minimal Header */}
      <header className="mx-auto flex w-full max-w-xl items-center justify-between text-[11px] tracking-[0.26em] text-[#999999] uppercase">
        <button
          type="button"
          onClick={() => {
            setDraft('');
            setValidationMessage('');
            if (items.length > 0) onChangeItems([]);
            onStartOver();
          }}
          className="text-[#F5F5F5]/75 transition-colors hover:text-[#FFB347] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
        >
          {SITE_CONFIG.name}
        </button>
        <span>{SITE_CONFIG.mainTagline}</span>
      </header>

      {/* Main Writing Form */}
      <section className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center py-4">
        <div className="mb-4 text-center sm:mb-5">
          <h1 className="font-display text-[2.15rem] leading-tight font-semibold tracking-tight text-[#F5F5F5] sm:text-[2.75rem]">
            WHAT ARE YOU LEAVING BEHIND?
          </h1>
          <p className="mt-1.5 text-sm text-[#999999] sm:text-base">
            Add up to {SITE_CONFIG.maxItems} things. Write them down and let them burn.
          </p>
        </div>

        <form onSubmit={handleBurnSubmit} className="w-full" noValidate>
          <div className="paper-sheet mx-auto w-full max-w-[460px] rounded-sm px-5 pb-4 pt-5 sm:px-7 sm:pb-5 sm:pt-6">
            {/* Existing Added List Items */}
            {items.length > 0 ? (
              <ol
                aria-label="Items to burn"
                className="mb-3 max-h-[225px] space-y-1.5 overflow-y-auto pr-1 sm:max-h-[260px]"
              >
                {items.map((item, idx) => (
                  <li
                    key={`${idx}-${item}`}
                    className="flex items-start justify-between gap-2 border-b border-[#8B6B47]/18 pb-1 text-[#1E1815]"
                  >
                    <span className="font-hand flex-1 text-[1.6rem] leading-[1.18] font-medium break-words sm:text-[1.8rem]">
                      <span className="mr-2 text-[1.2rem] text-[#6E5C49]">
                        {idx + 1}.
                      </span>
                      {item}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      aria-label={`Remove item ${idx + 1}: ${item}`}
                      className="mt-1 shrink-0 rounded p-1 text-[#6E5C49] transition-colors hover:bg-[#8B6B47]/15 hover:text-[#1E1815] focus-visible:outline-2 focus-visible:outline-[#FF6A00]"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : null}

            {/* Add Item Input Row */}
            {!atLimit ? (
              <div className="flex items-center gap-2 border-b border-[#8B6B47]/30 pb-2">
                <span className="font-hand shrink-0 text-[1.2rem] text-[#6E5C49]">
                  {items.length + 1}.
                </span>
                <label htmlFor="burn-item-input" className="sr-only">
                  Add something to leave behind in 2026
                </label>
                <input
                  ref={inputRef}
                  id="burn-item-input"
                  type="text"
                  value={draft}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  onPaste={handlePaste}
                  maxLength={SITE_CONFIG.maxItemLength}
                  placeholder={activePlaceholder}
                  aria-describedby="burn-list-count note-validation"
                  className="font-hand min-w-0 flex-1 bg-transparent text-[1.65rem] leading-snug text-[#1E1815] placeholder:text-[#5F5041]/75 focus:outline-none sm:text-[1.82rem]"
                />
                <button
                  type="button"
                  onClick={tryAddDraft}
                  disabled={draft.trim().length === 0}
                  aria-label="Add item to burn list"
                  className="shrink-0 rounded-full border border-[#6E5C49]/35 bg-[#8B6B47]/10 px-3 py-1 text-[10px] font-semibold tracking-[0.14em] text-[#3A2E23] uppercase transition-colors hover:bg-[#8B6B47]/20 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[#FF6A00]"
                >
                  + Add
                </button>
              </div>
            ) : (
              <p className="py-1.5 text-center text-xs font-medium text-[#6E5C49]">
                Maximum {SITE_CONFIG.maxItems} items added — ready to burn.
              </p>
            )}

            <div className="mt-3 flex items-center justify-between text-[11px] tracking-wider text-[#6E5C49]">
              <span>In memory only · Press Enter to add</span>
              <span id="burn-list-count" aria-live="polite">
                {items.length} / {SITE_CONFIG.maxItems} items
              </span>
            </div>
          </div>

          {/* Empty / Validation Alert */}
          <div className="mt-3 min-h-[22px] text-center">
            {validationMessage ? (
              <p
                id="note-validation"
                role="alert"
                className="text-xs font-medium tracking-wide text-[#FFB347]"
              >
                {validationMessage}
              </p>
            ) : null}
          </div>

          {/* Actions */}
          <div className="mt-2 flex flex-col items-center gap-3">
            <button
              type="submit"
              className="inline-flex min-h-[50px] min-w-[200px] items-center justify-center rounded-full border border-[#FF6A00]/75 bg-gradient-to-b from-[#FF6A00]/25 to-[#FF2D00]/15 px-10 py-3 text-xs font-semibold tracking-[0.26em] text-[#F5F5F5] uppercase shadow-[0_0_32px_-8px_rgba(255,106,0,0.65)] transition-all duration-200 hover:border-[#FFB347] hover:from-[#FF6A00]/35 hover:to-[#FF2D00]/25 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB347] active:scale-[0.98]"
            >
              BURN IT
            </button>

            <button
              type="button"
              onClick={handleStartOver}
              className="min-h-[36px] px-4 py-1.5 text-[11px] tracking-[0.22em] text-[#999999] uppercase transition-colors hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
            >
              START OVER
            </button>
          </div>
        </form>
      </section>

      {/* Privacy Reassurance */}
      <footer className="mx-auto w-full max-w-xl text-center">
        <p className="text-[11px] text-[#999999]/80">
          Your words stay in your browser. We don&apos;t save what you burn.
        </p>
      </footer>
    </main>
  );
}
