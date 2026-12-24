import { afterEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { adminApi } from '@/services/admin-api';
import { UnbindPhoneButton } from './user-detail-drawer';

const mockedApi = adminApi as unknown as Record<string, unknown>;
const original = mockedApi.unbindUserPhone;

afterEach(() => {
  cleanup();
  mockedApi.unbindUserPhone = original;
});

test('unbinds only after the confirmation', async () => {
  const unbound: number[] = [];
  const unbind = mock(async (id: number) => {
    unbound.push(id);
    return { id, phone: null };
  });
  mockedApi.unbindUserPhone = unbind;
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <UnbindPhoneButton userId={42} />
    </QueryClientProvider>,
  );
  fireEvent.click(container.querySelector('button') as HTMLButtonElement);
  const confirm = await waitFor(() => {
    const button = document.querySelector('.ant-popconfirm .ant-btn-dangerous');
    expect(button).not.toBeNull();
    return button as HTMLButtonElement;
  });
  expect(unbind).not.toHaveBeenCalled();
  fireEvent.click(confirm);
  await waitFor(() => expect(unbind).toHaveBeenCalledTimes(1));
  expect(unbound).toEqual([42]);
});
