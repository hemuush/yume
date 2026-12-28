/** A loan's Overview page: the line about what it paid for. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/SettingsRow', () => ({ SettingsRow: () => null }));

import { SettingsRow } from '@/components/SettingsRow';
import { loanPayoff } from '@/lib/loanPayoff';
import { formatMoney } from '@/lib/money';
import type { Loan } from '@/types';
import { LoanOverview } from './LoanOverview';

it('writes equity below zero with the true minus sign', () => {
  const loan = {
    id: 'car',
    direction: 'borrowed',
    status: 'active',
    principalMinor: 900_000_00,
    outstandingPrincipalMinor: 800_000_00,
    startDate: '2026-01-01',
    assetLabel: 'Car',
    assetValueMinor: 700_000_00,
  } as Loan;
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <LoanOverview
        loan={loan}
        next={null}
        overdue={false}
        payoff={loanPayoff([], loan.outstandingPrincipalMinor)}
        incompleteSchedule={false}
        state="ready"
        accountName="Bank"
        missingCategory={null}
        linkedAccountMissing={false}
        onAccount={() => {}}
        onAddAccount={() => {}}
        onAsset={() => {}}
      />
    );
  });
  const row = tree.root.findAllByType(SettingsRow).find((r) => r.props.label === 'Car')!;
  expect(row.props.sub).toBe(`Worth ${formatMoney(700_000_00)} · −${formatMoney(100_000_00)} equity`);
});
