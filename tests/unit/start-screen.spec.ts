// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import gsap from 'gsap';
import { createStartScreen } from '@/ui/start-screen';

function q(sel: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
}
const button = () => q('[data-testid="start-button"]') as HTMLButtonElement;
const percent = () => q('[data-testid="start-percent"]').textContent;

function tap(kind: 'touch' | 'mouse' = 'touch') {
  const b = button();
  const up = new Event('pointerup', { bubbles: true }) as Event & { pointerType?: string };
  Object.defineProperty(up, 'pointerType', { value: kind });
  b.dispatchEvent(up);
  b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('start screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });
  afterEach(() => {
    gsap.globalTimeline.timeScale(1);
  });

  it('renders title, subtitle, credit and a disabled button', () => {
    const s = createStartScreen({ recipientName: 'Linh', credit: 'Nhạc: ai đó' });
    expect(s.el.id).toBe('start');
    expect(s.el.dataset.testid).toBe('start-screen');
    expect(q('.start-title').textContent).toBe('Giáng sinh của Linh');
    expect(q('[data-start-name]').textContent).toBe('Linh');
    expect(q('[data-start-subtitle]').textContent).toBe(
      'Một cây thông, mười tấm thiệp, năm hộp quà.',
    );
    expect(q('[data-testid="music-credit"]').textContent).toBe('Nhạc: ai đó');
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(button().textContent).toBe('Chạm để mở 🎄');
    expect(percent()).toBe('Đang tải… 0%');
    expect(s.phase()).toBe('loading');
  });

  it('never injects the name as HTML and hides an empty credit', () => {
    createStartScreen({ recipientName: '<b>x</b>', credit: '' });
    expect(q('.start-title').querySelector('b')).toBeNull();
    expect(q('[data-testid="music-credit"]').hidden).toBe(true);
  });

  it('reuses existing markup in #start (index.html)', () => {
    document.body.innerHTML =
      '<div id="start"><h1 class="start-title">x</h1><p data-start-subtitle></p>' +
      '<div data-testid="start-progress"><div data-start-fill></div></div>' +
      '<p data-testid="start-percent"></p><button data-testid="start-button"></button>' +
      '<p data-testid="music-credit"></p><span id="marker"></span></div>';
    createStartScreen({ recipientName: 'Em' });
    expect(document.getElementById('marker')).not.toBeNull();
    expect(q('.start-title').textContent).toBe('Giáng sinh của Em');
  });

  it('updates the bar and percentage monotonically', () => {
    const s = createStartScreen({ recipientName: 'Em' });
    s.setProgress(0.42);
    expect(percent()).toBe('Đang tải… 42%');
    expect(q('[data-start-fill]').style.transform).toBe('scaleX(0.42)');
    expect(q('[data-testid="start-progress"]').getAttribute('aria-valuenow')).toBe('42');
    s.setProgress(0.3); // never goes backwards
    expect(percent()).toBe('Đang tải… 42%');
    s.setProgress(0.5, 'Đang treo thiệp…');
    expect(percent()).toBe('Đang treo thiệp…');
  });

  it('enableStart turns the button on with a pulse', () => {
    const s = createStartScreen({ recipientName: 'Em' });
    s.enableStart();
    expect(button().getAttribute('aria-disabled')).toBe('false');
    expect(button().classList.contains('is-ready')).toBe(true);
    expect(percent()).toBe('Đang tải… 100%');
    expect(s.phase()).toBe('ready');
  });

  it('waitForTap resolves on tap and onTap runs synchronously, once', async () => {
    const onTap = vi.fn();
    const extra = vi.fn();
    const s = createStartScreen({ recipientName: 'Em', onTap });
    s.onTap(extra);
    s.enableStart();
    const resolved = vi.fn();
    void s.waitForTap().then(resolved);
    tap();
    // Synchronous inside the gesture handler (audio unlock needs that).
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(extra).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(resolved).toHaveBeenCalled();
    tap();
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(s.tapped()).toBe(true);
  });

  it('uses click (not pointerup) for mouse taps', () => {
    const onTap = vi.fn();
    createStartScreen({ recipientName: 'Em', onTap });
    const up = new Event('pointerup') as Event & { pointerType?: string };
    Object.defineProperty(up, 'pointerType', { value: 'mouse' });
    button().dispatchEvent(up);
    expect(onTap).not.toHaveBeenCalled();
    button().click();
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('an early tap shows "Đang chuẩn bị… N%" that follows progress, then resets on enable', async () => {
    const onTap = vi.fn();
    const s = createStartScreen({ recipientName: 'Em', onTap });
    s.setProgress(0.73);
    tap();
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(s.phase()).toBe('preparing');
    expect(button().textContent).toBe('Đang chuẩn bị… 73%');
    expect(button().getAttribute('aria-disabled')).toBe('true');
    s.setProgress(0.9);
    expect(button().textContent).toBe('Đang chuẩn bị… 90%');
    await expect(s.waitForTap()).resolves.toBeUndefined();
    s.enableStart();
    expect(s.phase()).toBe('ready');
    expect(button().textContent).toBe('Chạm để mở 🎄');
  });

  it('showPreparing can be called directly', () => {
    const s = createStartScreen({ recipientName: 'Em' });
    s.showPreparing(12.6);
    expect(button().textContent).toBe('Đang chuẩn bị… 13%');
  });

  it('hide() fades out and hides the screen', async () => {
    gsap.globalTimeline.timeScale(50);
    const s = createStartScreen({ recipientName: 'Em' });
    s.enableStart();
    const p = s.hide();
    expect(s.phase()).toBe('leaving');
    await p;
    expect(s.phase()).toBe('hidden');
    expect(s.el.hidden).toBe(true);
    // Taps after hiding are ignored.
    const onTap = vi.fn();
    s.onTap(onTap);
    tap();
    expect(onTap).not.toHaveBeenCalled();
  });

  it('hideNow() hides instantly and releases waitForTap (debug skipStart)', async () => {
    const onTap = vi.fn();
    const s = createStartScreen({ recipientName: 'Em', onTap });
    s.hideNow();
    expect(s.phase()).toBe('hidden');
    expect(s.el.hidden).toBe(true);
    await expect(s.waitForTap()).resolves.toBeUndefined();
    expect(onTap).not.toHaveBeenCalled(); // audio stays locked/off
    s.enableStart(); // no-op after hide
    expect(s.phase()).toBe('hidden');
  });
});
