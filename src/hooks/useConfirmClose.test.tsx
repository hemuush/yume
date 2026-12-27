import { Pressable } from 'react-native';
import { act, create } from 'react-test-renderer';

jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));

import { showAlert } from '@/components/AppDialog';
import { useConfirmClose } from './useConfirmClose';

function Form({ entered, close }: { entered: boolean; close: () => void }) {
  return <Pressable onPress={useConfirmClose(() => entered, close)} />;
}

it('closes at once while nothing was entered, and asks first when something was', () => {
  const close = jest.fn();
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Form entered={false} close={close} />);
  });
  const requestClose = () => tree.root.find((n) => n.props.onPress).props.onPress();
  requestClose();
  expect(close).toHaveBeenCalledTimes(1);
  expect(showAlert).not.toHaveBeenCalled();

  act(() => tree.update(<Form entered close={close} />));
  requestClose();
  expect(close).toHaveBeenCalledTimes(1);
  const buttons = jest.mocked(showAlert).mock.lastCall![2]!;
  expect(buttons.map((b) => b.text)).toEqual(['Keep editing', 'Discard']);
  expect(buttons[0].onPress).toBeUndefined();
  buttons[1].onPress!();
  expect(close).toHaveBeenCalledTimes(2);
});
