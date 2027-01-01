/**
 * Yume's own dialog in place of Android's grey alert: same call as Alert.alert, Cancel on the left,
 * risky button in red, and a button closes the dialog before doing its job.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.unmock('@/components/AppDialog');
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({
    title,
    titleIcon,
    children,
    footer,
  }: {
    title: string;
    titleIcon?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
  }) => (
    <>
      {titleIcon}
      {require('react').createElement(require('react-native').Text, null, title)}
      {children}
      {footer}
    </>
  ),
}));

import { AppDialogHost, showAlert } from './AppDialog';
import { ModalSheet } from './ModalSheet';

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const buttons = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.props.title === 'string' && typeof n.props.onPress === 'function');

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<AppDialogHost />);
  });
  return tree;
}

describe('showAlert', () => {
  it('consumes a confirmation once even when two taps arrive before rendering', async () => {
    const tree = await render();
    const confirm = jest.fn();
    act(() => showAlert('Continue?', undefined, [{ text: 'Continue', onPress: confirm }]));
    const press = buttons(tree)[0].props.onPress;
    act(() => {
      press();
      press();
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('ignores callbacks from a replaced dialog without dismissing its replacement', async () => {
    const tree = await render();
    const obsolete = jest.fn();
    act(() => showAlert('Old confirmation', undefined, [{ text: 'Old', onPress: obsolete }]));
    const press = buttons(tree)[0].props.onPress;
    act(() => {
      showAlert('New notice');
      press();
    });
    expect(obsolete).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('New notice');
    act(() => tree.unmount());
  });

  it('tells whoever waits on a replaced dialog that it was cancelled', async () => {
    const tree = await render();
    const answer = jest.fn();
    act(() =>
      showAlert('Stop tracking?', undefined, [
        { text: 'Cancel', style: 'cancel', onPress: () => answer(false) },
        { text: 'Stop', onPress: () => answer(true) },
      ])
    );
    act(() => showAlert('Something else'));
    expect(answer.mock.calls).toEqual([[false]]);
    expect(texts(tree)).toContain('Something else');
    act(() => tree.unmount());
  });

  it('keeps a follow-up dialog open when the old confirmation receives another tap', async () => {
    const tree = await render();
    const confirm = jest.fn(() => showAlert('Saved'));
    act(() => showAlert('Continue?', undefined, [{ text: 'Continue', onPress: confirm }]));
    const press = buttons(tree)[0].props.onPress;
    act(() => {
      press();
      press();
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(texts(tree)).toContain('Saved');
    act(() => tree.unmount());
  });

  it('ignores a queued action after its host unmounts', async () => {
    const tree = await render();
    const confirm = jest.fn();
    act(() => showAlert('Continue?', undefined, [{ text: 'Continue', onPress: confirm }]));
    const press = buttons(tree)[0].props.onPress;
    act(() => tree.unmount());
    act(() => press());
    expect(confirm).not.toHaveBeenCalled();
  });

  it('shows an unanswered dialog again when its host comes back, and only until it is answered', async () => {
    const first = await render();
    const confirm = jest.fn();
    act(() => showAlert('Restore complete', undefined, [{ text: 'OK', onPress: confirm }]));
    act(() => first.unmount());

    const second = await render();
    expect(texts(second)).toContain('Restore complete');
    act(() => buttons(second)[0].props.onPress());
    expect(confirm).toHaveBeenCalledTimes(1);
    act(() => second.unmount());

    const third = await render();
    expect(texts(third)).toEqual([]);
    act(() => third.unmount());
  });

  it('cancels an unanswered question when its host goes away, and does not ask it again', async () => {
    const first = await render();
    const answer = jest.fn();
    act(() =>
      showAlert('Delete this entry?', undefined, [
        { text: 'Cancel', style: 'cancel', onPress: () => answer(false) },
        { text: 'Delete', style: 'destructive', onPress: () => answer(true) },
      ])
    );
    act(() => first.unmount());
    expect(answer.mock.calls).toEqual([[false]]);

    const second = await render();
    expect(texts(second)).toEqual([]);
    act(() => second.unmount());
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('leaves an answerable dialog on screen when a replaced one asks something as it is cancelled', async () => {
    const tree = await render();
    const answered = jest.fn();
    act(() =>
      showAlert('First', undefined, [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => showAlert('From cancel', undefined, [{ text: 'OK', onPress: answered }]),
        },
      ])
    );
    act(() => showAlert('Second'));
    expect(texts(tree)).toContain('From cancel');
    act(() => buttons(tree)[0].props.onPress());
    expect(answered).toHaveBeenCalledTimes(1);
    expect(texts(tree)).toEqual([]);
    act(() => tree.unmount());
  });

  it('colours one answer at most, the last of the plain ones', async () => {
    const tree = await render();
    const looks = () =>
      buttons(tree)
        .filter((b) => b.props.variant)
        .map((b) => [b.props.title, b.props.variant]);
    act(() =>
      showAlert('Refund', undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Expecting later' },
        { text: 'Received now' },
      ])
    );
    expect(new Map(looks() as [string, string][])).toEqual(
      new Map([
        ['Received now', 'primary'],
        ['Expecting later', 'secondary'],
        ['Cancel', 'secondary'],
      ])
    );
    act(() => tree.unmount());
  });

  it.each([
    ['Delete', 1],
    ['Discard', 1],
    ['Archive', 0],
    ['Put back', 0],
  ])('draws the bin only where something is thrown away: %s', async (text, bins) => {
    const tree = await render();
    act(() =>
      showAlert('Sure?', undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text, style: 'destructive' },
      ])
    );
    expect(tree.root.findAll((n) => n.props.name === 'trash-2' && n.props.size === 18).length > 0).toBe(
      bins > 0
    );
    act(() => tree.unmount());
  });

  it('holds a dialog asked while no host is mounted, cancelling the one it replaces', async () => {
    const cancel = jest.fn();
    showAlert('First', undefined, [{ text: 'Cancel', style: 'cancel', onPress: cancel }]);
    showAlert('Second');
    expect(cancel).toHaveBeenCalledTimes(1);
    const tree = await render();
    expect(texts(tree)).toContain('Second');
    expect(texts(tree)).not.toContain('First');
    act(() => buttons(tree)[0].props.onPress());
    act(() => tree.unmount());
  });

  it('runs cancellation only once and ignores a queued confirmation after dismissal', async () => {
    const tree = await render();
    const cancel = jest.fn();
    const confirm = jest.fn();
    act(() =>
      showAlert('Continue?', undefined, [
        { text: 'Cancel', style: 'cancel', onPress: cancel },
        { text: 'Continue', onPress: confirm },
      ])
    );
    const close = tree.root.findByType(ModalSheet).props.onClose;
    const press = buttons(tree)[1].props.onPress;
    act(() => {
      close();
      close();
      press();
    });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('shows a notice with one OK that closes it', async () => {
    const tree = await render();
    act(() => showAlert('Couldn’t save', 'The disk is full.'));
    expect(texts(tree)).toEqual(expect.arrayContaining(['Couldn’t save', 'The disk is full.']));
    expect(tree.root.findByType(ModalSheet).props.scrollable).toBe(true);
    expect(tree.root.findByType(ModalSheet).props.footer).toBeDefined();
    const [ok] = buttons(tree);
    expect(ok.props.title).toBe('OK');
    act(() => ok.props.onPress());
    expect(texts(tree)).toEqual([]);
  });

  it('puts Cancel first, makes Delete red, and runs it after closing', async () => {
    const tree = await render();
    const onDelete = jest.fn();
    act(() =>
      showAlert('Delete this?', undefined, [
        { text: 'Delete', style: 'destructive', onPress: onDelete },
        { text: 'Cancel', style: 'cancel' },
      ])
    );
    const [first, second] = buttons(tree);
    expect([first.props.title, first.props.variant]).toEqual(['Cancel', 'secondary']);
    expect([second.props.title, second.props.variant]).toEqual(['Delete', 'danger']);
    act(() => second.props.onPress());
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(buttons(tree)).toHaveLength(0);
  });

  it('draws the only button as the main one, even when Back runs it too', async () => {
    const tree = await render();
    act(() => showAlert('This entry no longer exists', undefined, [{ text: 'OK', style: 'cancel' }]));
    expect(buttons(tree)[0].props.variant).toBe('primary');
    act(() => tree.unmount());
  });

  it('ends its message as a sentence', async () => {
    const tree = await render();
    act(() => showAlert('Couldn’t save', 'Loan not found'));
    expect(texts(tree)).toContain('Loan not found.');
  });
});
