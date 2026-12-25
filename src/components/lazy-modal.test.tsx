import { afterEach, expect, mock, test } from 'bun:test';
import { cleanup, render, waitFor } from '@testing-library/react';
import { lazyModal } from './lazy-modal';

afterEach(cleanup);

const Content = ({ open }: { open: boolean; onClose: () => void }) => (
  <p>{open ? 'open' : 'closed'}</p>
);

test('downloads on first open and stays mounted after closing', async () => {
  const load = mock(async () => Content);
  const Modal = lazyModal(load);
  const onClose = () => {};
  const view = render(<Modal open={false} onClose={onClose} />);
  expect(load).not.toHaveBeenCalled();
  view.rerender(<Modal open onClose={onClose} />);
  await waitFor(() => expect(view.container.textContent).toBe('open'));
  view.rerender(<Modal open={false} onClose={onClose} />);
  expect(view.container.textContent).toBe('closed');
  expect(load).toHaveBeenCalledTimes(1);
});

test('a failed download closes the modal so it can be opened again', async () => {
  const Modal = lazyModal<{ open: boolean; onClose: () => void }>(() =>
    Promise.reject(Error('offline')),
  );
  const onClose = mock(() => {});
  render(<Modal open onClose={onClose} />);
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});
