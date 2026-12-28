import { act, create } from 'react-test-renderer';
import { showAlert } from '@/components/AppDialog';
import { useConfirmClose } from './useConfirmClose';

jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));

function setup(entered: boolean) {
  const close = jest.fn();
  let ask!: ReturnType<typeof useConfirmClose>;
  function Probe() {
    ask = useConfirmClose(() => entered, close);
    return null;
  }
  act(() => {
    create(<Probe />);
  });
  return { close, ask };
}

beforeEach(() => jest.mocked(showAlert).mockClear());

it('follows a link at once when nothing was entered', () => {
  const { close, ask } = setup(false);
  const go = jest.fn();
  ask(go);
  expect(close).toHaveBeenCalled();
  expect(go).toHaveBeenCalled();
});

it('follows a link out of an edited sheet only after Discard', () => {
  const { close, ask } = setup(true);
  const go = jest.fn();
  ask(go);
  expect(close).not.toHaveBeenCalled();
  expect(go).not.toHaveBeenCalled();
  const buttons = jest.mocked(showAlert).mock.calls[0][2]!;
  buttons.find((b) => b.text === 'Discard')!.onPress!();
  expect(close).toHaveBeenCalled();
  expect(go).toHaveBeenCalled();
});
