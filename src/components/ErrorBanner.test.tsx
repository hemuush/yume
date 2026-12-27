import { AccessibilityInfo } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ErrorBanner } from './ErrorBanner';
import { ScreenLoadError } from './ScreenLoadError';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
beforeEach(() => announce.mockClear());

it('says what failed and why, reads it out once, and retries', async () => {
  const retry = jest.fn();
  await render(<ErrorBanner title="Some updates couldn’t load" detail="disk busy" onRetry={retry} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Some updates couldn’t load');
  expect(screen.getByText('disk busy')).toBeTruthy();
  await screen.rerender(
    <ErrorBanner title="Some updates couldn’t load" detail="disk busy" onRetry={retry} />
  );
  expect(announce.mock.calls).toEqual([['Some updates couldn’t load. disk busy']]);
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(retry).toHaveBeenCalledTimes(1);
});

it('is what an embedded load error draws, named after what could not be loaded', async () => {
  const retry = jest.fn();
  await render(<ScreenLoadError title="your loans" message="disk busy" onRetry={retry} embedded />);
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load your loans');
  expect(announce.mock.calls).toEqual([['Couldn’t load your loans. disk busy']]);
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(retry).toHaveBeenCalledTimes(1);
});
