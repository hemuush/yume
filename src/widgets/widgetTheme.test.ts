/** Widgets keep one light palette, so their derived shades must not follow the app into dark mode. */
import { contrastRatio } from '@/lib/color';
import { BRAND } from '@/theme/brand';
import { PALETTES } from '@/theme/palette';
import { applyScheme } from '@/theme/scheme';
import { AccountsWidget } from './AccountsWidget';
import { WidgetIcon } from './WidgetShell';
import { widgetColor, widgetInk, widgetTint } from './widgetTheme';

afterEach(() => applyScheme('light'));

const shades = () => [widgetTint(BRAND.primary), widgetTint(BRAND.primary, 88), widgetInk(BRAND.primary)];

it('draws the same shades in dark mode as in light', () => {
  applyScheme('light');
  const light = shades();
  applyScheme('dark');
  expect(shades()).toEqual(light);
  expect(contrastRatio(widgetColor.ink, widgetTint(BRAND.primary, 90))).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(widgetInk(BRAND.primary), widgetColor.white)).toBeGreaterThanOrEqual(4.5);
});

it('writes in the same colours as the app’s light mode', () => {
  const { light } = PALETTES;
  const shared = ['ink', 'inkSoft', 'textMuted', 'borderSoft', 'incomeText', 'expenseText', 'tray'] as const;
  const hues = ['flatLime', 'idGoldDeep', 'idCoralDeep'] as const;
  for (const key of [...shared, ...hues]) expect([key, widgetColor[key]]).toEqual([key, light[key]]);
});

it('keeps an account icon dark on its pale tile in dark mode', () => {
  type Piece = { type: unknown; props: { children?: unknown; background: string; color: string } };
  const icons = (node: unknown): Piece[] => {
    if (Array.isArray(node)) return node.flatMap(icons);
    if (!node || typeof node !== 'object') return [];
    const el = node as Piece;
    return el.type === WidgetIcon ? [el] : icons(el.props.children);
  };
  const draw = () => {
    const row = { name: 'SBI', typeLabel: 'Bank', icon: 'bank', hue: BRAND.primary };
    const data = { accounts: [{ ...row, balanceText: '₹1', negative: false }], totalText: null };
    const [icon] = icons(AccountsWidget(data));
    return { background: icon.props.background, color: icon.props.color };
  };
  const light = draw();
  applyScheme('dark');
  expect(draw()).toEqual(light);
  expect(contrastRatio(light.color, light.background)).toBeGreaterThanOrEqual(4.5);
});
