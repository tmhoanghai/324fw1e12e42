// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UpdateLogModal, UPDATE_LOG_ITEMS } from '../src/components/UpdateLogModal';
import { Language } from '../src/types';

const VIET_DIACRITICS_RE = /[ăđơưĂĐƠƯạảãầấậẩẫằắặẳẵẹẻẽềếệểễỉịọỏõồốộổỗờớợởỡụủũừứựửữỳýỵỷỹẠẢÃẦẤẬẨẪẰẮẶẲẴẸẺẼỀẾỆỂỄỈỊỌỎÕỒỐỘỔỖỜỚỢỞỠỤỦŨỪỨỰỬỮỲÝỴỶỸ]/;

const memStorage = new Map<string, string>();

beforeEach(() => {
  memStorage.clear();
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: (k: string) => memStorage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStorage.set(k, v);
      },
      removeItem: (k: string) => {
        memStorage.delete(k);
      },
      clear: () => {
        memStorage.clear();
      },
    },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('UpdateLogModal ver 2.8 entries & behavior (30 tests)', () => {
  it('01: renders nothing when isOpen is false', () => {
    const { container } = render(
      <UpdateLogModal isOpen={false} onClose={vi.fn()} isLight={false} language={Language.ENGLISH} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('02: renders Update Log header, TheMaster title, and ver 2.8 badge when open', () => {
    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.ENGLISH} />);
    expect(screen.getByRole('dialog', { name: 'Update Log' })).toBeInTheDocument();
    expect(screen.getByText('TheMaster')).toBeInTheDocument();
    expect(screen.getByText('ver 2.8')).toBeInTheDocument();
  });

  it('03: exports 15 changelog items covering original items plus ver 2.8 additions', () => {
    expect(UPDATE_LOG_ITEMS).toHaveLength(15);
  });

  it('04: preserves all 7 original changelog items intact', () => {
    expect(UPDATE_LOG_ITEMS.slice(0, 7)).toEqual([
      'added MCP (demo)',
      'added graph drawer',
      'added shape drawer',
      'fixed code running error',
      'added song playlist',
      'added new algorithms',
      'added chart drawer',
    ]);
  });

  it('05: includes 2 new narrators entry (Gojo Satoru, Mitsuri)', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added 2 new narrators (Gojo Satoru, Mitsuri)');
  });

  it('06: includes physics & black hole simulations entry', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added physics & black hole simulations');
  });

  it('07: includes quantum, nuclear & orbital simulations entry', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added quantum, nuclear & orbital simulations');
  });

  it('08: includes circuit EDA & redstone 3D simulations entry', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added circuit EDA & redstone 3D simulations');
  });

  it('09: includes 3D/4D/5D model & web simulations entry', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added 3D/4D/5D model & web simulations');
  });

  it('10: includes interactive flowchart & spreadsheet entry', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added interactive flowchart & spreadsheet');
  });

  it('11: includes medical EMR & drug interaction checker entry', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added medical EMR & drug interaction checker');
  });

  it('12: includes AI file patching & undo support entry', () => {
    expect(UPDATE_LOG_ITEMS).toContain('added AI file patching & undo support');
  });

  it('13: every item follows exact lowercase English verb format ("added ..." or "fixed ...")', () => {
    for (const item of UPDATE_LOG_ITEMS) {
      expect(item).toMatch(/^(added|fixed)\s+[a-z0-9]/i);
      expect(item.startsWith('added ') || item.startsWith('fixed ')).toBe(true);
    }
  });

  it('14: contains zero Vietnamese diacritics or trailing punctuation across all items', () => {
    for (const item of UPDATE_LOG_ITEMS) {
      expect(VIET_DIACRITICS_RE.test(item)).toBe(false);
      expect(item.endsWith('.')).toBe(false);
    }
  });

  it('15: contains no duplicate changelog entries', () => {
    const normalized = UPDATE_LOG_ITEMS.map((x) => x.toLowerCase().trim());
    expect(new Set(normalized).size).toBe(UPDATE_LOG_ITEMS.length);
  });

  it('16: renders every item in the DOM prefixed with "- "', () => {
    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.ENGLISH} />);
    for (const item of UPDATE_LOG_ITEMS) {
      expect(screen.getByText(`- ${item}`)).toBeInTheDocument();
    }
  });

  it('17: invokes onClose when Close button is clicked', () => {
    const onClose = vi.fn();
    render(<UpdateLogModal isOpen={true} onClose={onClose} isLight={false} language={Language.ENGLISH} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('18: invokes onClose when Escape key is pressed', () => {
    const onClose = vi.fn();
    render(<UpdateLogModal isOpen={true} onClose={onClose} isLight={false} language={Language.ENGLISH} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('19: invokes onClose when clicking backdrop overlay outside dialog', () => {
    const onClose = vi.fn();
    const { container } = render(
      <UpdateLogModal isOpen={true} onClose={onClose} isLight={false} language={Language.ENGLISH} />
    );
    const backdrop = container.firstElementChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('20: does not close when clicking inside the dialog card', () => {
    const onClose = vi.fn();
    render(<UpdateLogModal isOpen={true} onClose={onClose} isLight={false} language={Language.ENGLISH} />);
    fireEvent.click(screen.getByText('TheMaster'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('21: renders light theme styling when isLight is true', () => {
    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={true} language={Language.ENGLISH} />);
    const panel = screen.getByText('TheMaster').closest('div.backdrop-blur-xl')!;
    expect(panel.className).toContain('bg-white/92');
  });

  it('22: renders dark theme styling when isLight is false', () => {
    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.ENGLISH} />);
    const panel = screen.getByText('TheMaster').closest('div.backdrop-blur-xl')!;
    expect(panel.className).toContain('bg-[#10192b]/88');
  });

  it('23: does not call translation endpoint when language is English', () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as any;
    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.ENGLISH} />);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('24: requests translation endpoint with all 15 ver 2.8 items when language is Vietnamese', async () => {
    const translatedItems = UPDATE_LOG_ITEMS.map((item, idx) => `mục ${idx + 1}: ${item}`);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        header: 'Nhật ký cập nhật',
        closeLabel: 'Đóng',
        items: translatedItems,
      }),
    });
    globalThis.fetch = fetchMock as any;

    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.VIETNAMESE} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.items).toEqual(UPDATE_LOG_ITEMS);
    expect(body.targetLanguage).toBe(Language.VIETNAMESE);

    expect(await screen.findByText('Nhật ký cập nhật')).toBeInTheDocument();
    expect(screen.getByText(`- ${translatedItems[14]}`)).toBeInTheDocument();
  });

  it('25: invalidates stale localStorage translation cache whose length/signature is from pre-2.8 list', async () => {
    window.localStorage.setItem(
      `tm_update_log_i18n_v1:${Language.FRENCH}`,
      JSON.stringify({
        signature: 'old-signature',
        header: 'Old Header',
        closeLabel: 'Fermer',
        items: UPDATE_LOG_ITEMS.slice(0, 7),
      })
    );

    const frItems = UPDATE_LOG_ITEMS.map((_, idx) => `élément ${idx + 1}`);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        header: 'Journal des mises à jour',
        closeLabel: 'Fermer',
        items: frItems,
      }),
    });
    globalThis.fetch = fetchMock as any;

    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.FRENCH} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Journal des mises à jour')).toBeInTheDocument();
  });

  it('26: reuses fresh localStorage translation cache on subsequent opens without refetching', async () => {
    const esItems = UPDATE_LOG_ITEMS.map((_, idx) => `punto ${idx + 1}`);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        header: 'Registro de cambios',
        closeLabel: 'Cerrar',
        items: esItems,
      }),
    });
    globalThis.fetch = fetchMock as any;

    const { rerender } = render(
      <UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.SPANISH} />
    );
    expect(await screen.findByText('Registro de cambios')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender(<UpdateLogModal isOpen={false} onClose={vi.fn()} isLight={false} language={Language.SPANISH} />);
    rerender(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.SPANISH} />);
    expect(screen.getByText('Registro de cambios')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('27: displays retry control on translation API error and retries on click', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ error: 'Service unavailable' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          header: 'アップデート履歴',
          closeLabel: '閉じる',
          items: UPDATE_LOG_ITEMS.map((_, i) => `項目 ${i + 1}`),
        }),
      });
    globalThis.fetch = fetchMock as any;

    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.JAPANESE} />);

    const retryBtn = await screen.findByRole('button', { name: '再試行' });
    expect(screen.getByText('Service unavailable')).toBeInTheDocument();

    fireEvent.click(retryBtn);
    expect(await screen.findByText('アップデート履歴')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('28: falls back cleanly to English source items if translation API returns mismatched item count', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        header: 'Actualizaciones',
        closeLabel: 'Cerrar',
        items: ['only one item'],
      }),
    });
    globalThis.fetch = fetchMock as any;

    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.GERMAN} />);

    expect(await screen.findByText('Actualizaciones')).toBeInTheDocument();
    expect(screen.getByText(`- ${UPDATE_LOG_ITEMS[7]}`)).toBeInTheDocument();
  });

  it('29: transitions corner frame between assembled and detached phases smoothly over time', () => {
    vi.useFakeTimers();
    render(<UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.ENGLISH} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.innerHTML).toContain('translate3d(0px, 0px, 0px)');

    act(() => {
      vi.advanceTimersByTime(1250);
    });
    expect(dialog.innerHTML).toContain('translate3d(-24px, -24px, 0px)');
  });

  it('30: cleans up window keydown listener and animation timers on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const { unmount } = render(
      <UpdateLogModal isOpen={true} onClose={vi.fn()} isLight={false} language={Language.ENGLISH} />
    );
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function));
    expect(clearSpy).toHaveBeenCalled();
  });
});
