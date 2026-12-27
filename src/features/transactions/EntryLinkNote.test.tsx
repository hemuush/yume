import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from '@/components/Text';
import { EntryLinkNote } from './EntryLinkNote';

const note = async (link: Parameters<typeof EntryLinkNote>[0]['link'], failed = false) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<EntryLinkNote link={link} failed={failed} />);
  });
  return tree.root.findAllByType(Text).map((t) => t.props.children)[0] as string | undefined;
};

it('says every step that frees an entry with a tracked refund: a received refund keeps it locked after tracking stops', async () => {
  const text = await note({ kind: 'refund-expected' });
  expect(text).toContain('undo any refund received');
  expect(text).toContain('stop tracking');
});

it('says nothing for an ordinary entry, and that an unread link leaves it editable', async () => {
  expect(await note(null)).toBeUndefined();
  expect(await note(null, true)).toContain('You can still edit it');
});
