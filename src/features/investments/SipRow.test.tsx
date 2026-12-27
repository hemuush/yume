import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { ComponentProps } from 'react';
import { SettingsRow } from '@/components/SettingsRow';
import { SipRow } from './SipRow';

it('names the year of a next date that is not in this year', () => {
  const sip = {
    holdingName: 'Index fund',
    fromName: 'HDFC',
    active: true,
    rule: { id: 'r', frequency: 'yearly', intervalCount: 1, nextRunDate: '2099-03-03' },
  } as unknown as ComponentProps<typeof SipRow>['sip'];
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<SipRow sip={sip} value="₹500" divider={false} onOpen={jest.fn()} />);
  });
  expect(String(tree.root.findByType(SettingsRow).props.sub)).toContain('2099');
  act(() => tree.unmount());
});
