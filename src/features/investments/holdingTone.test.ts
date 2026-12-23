import { contrastRatio } from '@/lib/color';
import type { Holding } from '@/lib/portfolio';
import { applyScheme } from '@/theme/scheme';
import type { InvestmentKind } from '@/types';
import { holdingTones, ringOrder } from './holdingTone';

const holding = (id: string, kind: InvestmentKind | null, valueMinor: number) =>
  ({ id, kind, valueMinor }) as Holding;
const KINDS: (InvestmentKind | null)[] = [
  'mutual_fund',
  'stocks',
  'gold',
  'fixed_deposit',
  'ppf_epf',
  'other',
  null,
];

afterEach(() => applyScheme('light'));

it('goes round the ring by kind, the biggest kind and holding first', () => {
  const list = [
    holding('gold', 'gold', 50),
    holding('small fund', 'mutual_fund', 10),
    holding('big fund', 'mutual_fund', 60),
  ];
  expect(ringOrder(list).map((h) => h.id)).toEqual(['big fund', 'small fund', 'gold']);
});

it.each(['light', 'dark'] as const)('keeps every picture readable on its slice in %s', (scheme) => {
  applyScheme(scheme);
  const list = KINDS.flatMap((kind, k) =>
    [0, 1, 2, 3, 4].map((n) => holding(`${kind}-${n}`, kind, 100 - k * 10 - n))
  );
  const tones = [...holdingTones(list).values()];
  expect(tones).toHaveLength(list.length);
  for (const tone of tones) expect(contrastRatio(tone.onFill, tone.fill)).toBeGreaterThanOrEqual(3);
});

it('tells two holdings of one kind apart', () => {
  const tones = holdingTones([holding('a', 'mutual_fund', 2), holding('b', 'mutual_fund', 1)]);
  expect(tones.get('a')!.fill).not.toBe(tones.get('b')!.fill);
});
