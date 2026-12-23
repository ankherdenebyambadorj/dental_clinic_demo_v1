import type { Page } from '@playwright/test';

/**
 * Elements whose content is wider than their own box (a button sticking out of a card, a word that does
 * not wrap) and a page that scrolls sideways. Boxes that clip or scroll on purpose (tables, truncated
 * names) are skipped, as is everything inside them.
 */
export async function overflowing(page: Page, selector = 'section.glass-card'): Promise<string[]> {
  return page.evaluate((selector) => {
    for (const a of document.getAnimations()) {
      // Entrance animations only. Endless decoration (the website's floating lights) cannot finish, and
      // scroll-driven effects follow the scroll position; neither moves the layout.
      if (a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
    }
    const bad: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) bad.push(`page: ${doc.scrollWidth}px > ${doc.clientWidth}px`);
    const clipped = (el: Element) => getComputedStyle(el).overflowX !== 'visible';
    for (const card of document.querySelectorAll<HTMLElement>(selector)) {
      const name = card.dataset.testid ?? card.querySelector('h2')?.textContent ?? 'card';
      const walk = (el: Element) => {
        const style = getComputedStyle(el);
        if (style.display === 'none') return;
        if (
          el instanceof HTMLElement &&
          style.display !== 'inline' &&
          !(el !== card && clipped(el)) &&
          el.scrollWidth > el.clientWidth + 1
        ) {
          bad.push(`${name}: <${el.tagName.toLowerCase()}> «${(el.textContent ?? '').trim().slice(0, 40)}»`);
        }
        if (el !== card && clipped(el)) return;
        for (const child of el.children) walk(child);
      };
      walk(card);
    }
    return bad;
  }, selector);
}
