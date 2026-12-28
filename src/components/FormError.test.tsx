import { AccessibilityInfo } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { FormError } from './FormError';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
beforeEach(() => announce.mockClear());

it('draws nothing and stays quiet while there is no error', async () => {
  await render(<FormError message={null} />);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(announce).not.toHaveBeenCalled();
});

it('reads each failure out once, and again when the next try fails the same way', async () => {
  await render(<FormError message="Enter a name" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a name');
  await screen.rerender(<FormError message="Enter a name" />);
  expect(announce.mock.calls).toEqual([['Enter a name']]);

  await screen.rerender(<FormError message={null} />);
  await screen.rerender(<FormError message="Enter a name" />);
  expect(announce).toHaveBeenCalledTimes(2);
});
