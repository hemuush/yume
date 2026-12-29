/** Search before anything is typed: things to try and past searches, each one tap to run. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));

import { formatMoney } from '@/lib/money';
import { SearchStatus } from './ActivityFilterChips';

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

function render(over: Partial<React.ComponentProps<typeof SearchStatus>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<SearchStatus query="" minChars={2} loading={false} resultCount={0} {...over} />);
  });
  return r;
}

describe('search, before typing', () => {
  it('runs a suggestion or a past search in one tap', () => {
    const onPick = jest.fn();
    const r = render({ suggestions: ['Food', '156'], recent: ['swiggy'], onPick });
    expect(texts(r)).toEqual(
      expect.arrayContaining(['Search everything', 'Food', '156', 'Recent', 'swiggy'])
    );
    act(() =>
      r.root.find((n) => n.props.accessibilityLabel === 'Search for 156' && n.props.onPress).props.onPress()
    );
    act(() =>
      r.root
        .find((n) => n.props.accessibilityLabel === 'Search again for swiggy' && n.props.onPress)
        .props.onPress()
    );
    expect(onPick.mock.calls).toEqual([['156'], ['swiggy']]);
  });

  it('has no Recent block until something has been searched', () => {
    expect(texts(render())).not.toContain('Recent');
  });

  it('says when nothing matched', () => {
    expect(texts(render({ query: 'zzz' }))).toContain('No matches for “zzz”');
  });

  it('distinguishes failed queries from no matches and lets the user retry', () => {
    const onRetry = jest.fn();
    const tree = render({ query: 'food', failed: true, onRetry });
    expect(texts(tree)).toContain('Couldn’t search');
    expect(texts(tree)).not.toContain('No matches for “food”');
    const retry = tree.root.findAll((n) => n.props.onPress === onRetry)[0];
    act(() => retry.props.onPress());
    expect(onRetry).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });
});

describe('search, with results', () => {
  it('says how many matched, in the singular too', () => {
    expect(texts(render({ query: 'food', resultCount: 12 }))).toContain('12 matches');
    expect(texts(render({ query: 'food', resultCount: 1 }))).toContain('1 match');
  });

  it('says the list is only the newest when more matched, and what to do about it', () => {
    const shown = texts(render({ query: 'food', resultCount: 50, capped: true, limit: 50 }));
    expect(shown).toContain('Newest 50 matches. Add a word to narrow it.');
    expect(shown).not.toContain('50 matches');
  });

  it('names how many matched in all and what they add up to', () => {
    const totals = { count: 87, spentMinor: 1234000, receivedMinor: 50000, movedMinor: 0, leftOut: 2 };
    const shown = texts(render({ query: 'food', resultCount: 50, capped: true, limit: 50, totals }));
    expect(shown).toContain('Newest 50 of 87 matches');
    expect(shown).toContain('₹12,340 spent · ₹500 received · 2 not counted');
  });

  it('names refunds and transfers, and says nothing of money when nothing is counted', () => {
    const none = { count: 1, spentMinor: 0, receivedMinor: 0, movedMinor: 0, leftOut: 0 };
    const line = (over: object) =>
      texts(render({ query: 'x1', resultCount: 1, totals: { ...none, ...over } }));
    expect(line({ spentMinor: -5000 })).toContain('₹50 refunded');
    expect(line({ movedMinor: 900000000000 })).toContain(`${formatMoney(900000000000)} moved`);
    expect(line({ leftOut: 1 })).toContain('1 not counted');
    expect(line({})).toEqual(['1 match']);
  });

  it('is announced to a screen reader as it changes', () => {
    const r = render({ query: 'food', resultCount: 3 });
    const line = r.root.findAllByType(Text).find((t) => [t.props.children].flat().join('') === '3 matches')!;
    expect(line.props.accessibilityLiveRegion).toBe('polite');
  });

  it('shows no count while it is still searching or when nothing matched', () => {
    expect(texts(render({ query: 'food', resultCount: 0, loading: true })).join(' ')).not.toMatch(/match/);
    expect(texts(render({ query: 'zzz', resultCount: 0 })).join(' ')).not.toMatch(/\d+ match/);
  });
});
