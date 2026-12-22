import gsap from 'gsap';
import { STRINGS } from '@/ui/strings';
import type { GiftReveal } from './types';

function ticket(owner: string, back: string, index: number): HTMLButtonElement {
  const t = document.createElement('button');
  t.type = 'button';
  t.className = `ticket ticket--${index}`;
  t.dataset.testid = 'ticket';
  t.setAttribute('aria-pressed', 'false');
  t.innerHTML = `
    <span class="ticket__inner">
      <span class="ticket__face ticket__front">
        <span class="ticket__stub">
          <span class="ticket__kicker">${STRINGS.ticketKicker}</span>
          <span class="ticket__barcode" aria-hidden="true"></span>
          <span class="ticket__owner">${owner}</span>
        </span>
        <span class="ticket__main">
          <span class="ticket__tour">${STRINGS.ticketTour}</span>
          <span class="ticket__when">${STRINGS.ticketWhen}</span>
          <span class="ticket__row"><b>${STRINGS.ticketSeatLabel}</b> ${STRINGS.ticketSeat}</span>
          <span class="ticket__row"><b>${STRINGS.ticketDateLabel}</b> ${STRINGS.ticketDate}</span>
        </span>
      </span>
      <span class="ticket__face ticket__back">
        <span class="ticket__back-title">${STRINGS.ticketBackTitle}</span>
        <span class="ticket__back-text"></span>
      </span>
    </span>`;
  (t.querySelector('.ticket__back-text') as HTMLElement).textContent = back;
  return t;
}

/**
 * Two self-designed "promise voucher" tickets (plan 07): purple-night gradient, fake barcode,
 * stacked 6° apart; tapping a ticket flips it to show the caption. No real brand or logo.
 */
export function createBtsTicketsReveal(): GiftReveal {
  let wrap: HTMLElement | null = null;
  return {
    mount(container, gift, ctx) {
      wrap = document.createElement('div');
      wrap.className = 'tickets';
      const tickets = [
        ticket(STRINGS.ticketAdmitOne, gift.caption, 1),
        ticket(STRINGS.ticketAdmitTwo, gift.caption, 2),
      ];
      for (const t of tickets) {
        t.addEventListener('click', () => {
          const flipped = t.classList.toggle('is-flipped');
          t.setAttribute('aria-pressed', String(flipped));
          ctx.sfx('tap-bell');
          ctx.vibrate(10);
        });
      }
      // The second ticket is drawn first (behind).
      wrap.append(tickets[1]!, tickets[0]!);
      const hint = document.createElement('p');
      hint.className = 'reveal-hint';
      hint.textContent = STRINGS.ticketFlipHint;
      container.append(wrap, hint);
      ctx.panel.classList.add('reveal-panel--tickets');
      if (!ctx.reducedMotion)
        gsap.from(tickets, {
          y: 40,
          opacity: 0,
          rotate: -10,
          duration: 0.55,
          stagger: 0.12,
          ease: 'back.out(1.6)',
          delay: 0.2,
        });
    },
    unmount() {
      if (wrap) gsap.killTweensOf(wrap.querySelectorAll('.ticket'));
      wrap = null;
    },
  };
}
