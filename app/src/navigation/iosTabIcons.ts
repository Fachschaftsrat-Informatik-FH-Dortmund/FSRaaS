import type { SFSymbol } from 'sf-symbols-typescript';

// Apple-SF-Symbols je Tab der iOS-Tab-Leiste (Requirement „Plattformübliche
// iOS-Oberfläche mit Liquid Glass", UX-F-150). Die Schlüssel entsprechen exakt
// denen in `tabIcons.tsx`.
export const iosTabSymbols: Record<string, { default: SFSymbol; selected: SFSymbol }> = {
  '(schedule)': { default: 'calendar', selected: 'calendar' },
  canteen: { default: 'fork.knife', selected: 'fork.knife' },
  news: { default: 'newspaper', selected: 'newspaper.fill' },
  rooms: { default: 'magnifyingglass', selected: 'magnifyingglass' },
  more: { default: 'ellipsis.circle', selected: 'ellipsis.circle.fill' },
};
