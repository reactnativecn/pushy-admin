import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import '@/i18n';
import { switchLanguage } from '@/i18n/catalogs';
import { api } from '@/services/api';
import { clearSession, setToken } from '@/services/session';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';
import { OverseasBanner } from './overseas-banner';

const mockedApi = api as unknown as Record<string, unknown>;
const original = { me: mockedApi.me, overseas: mockedApi.overseasShare };

beforeEach(async () => {
  window.localStorage.clear();
  await switchLanguage('zh-CN');
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  clearSession();
  mockedApi.me = original.me;
  mockedApi.overseasShare = original.overseas;
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));

function show(overseasShare: () => Promise<unknown>, extra = {}) {
  const user = { id: 1, email: 'owner@example.com', ...extra };
  const load = mock(overseasShare);
  mockedApi.me = async () => user;
  mockedApi.overseasShare = load;
  setToken('token');
  queryClient.setQueryData(userKeys.info(), user);
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <OverseasBanner />
    </QueryClientProvider>,
  );
  return { container, load };
}

const suggested = async () => ({ suggestCresc: true, percent: 93, days: 7 });

test('points mostly overseas accounts to Cresc and stays closed for 30 days', async () => {
  const { container } = show(suggested);
  await waitFor(() => expect(container.textContent).toContain('93%'));
  expect(container.querySelector('a')?.getAttribute('href')).toBe(
    'https://cresc.dev',
  );
  fireEvent.click(container.querySelector('button') as HTMLButtonElement);
  await waitFor(() => expect(container.textContent).toBe(''));

  cleanup();
  queryClient.clear();
  const again = show(suggested);
  await settle();
  expect(again.container.textContent).toBe('');
  expect(again.load).not.toHaveBeenCalled();

  const reopenAfter = (days: number) => {
    cleanup();
    queryClient.clear();
    window.localStorage.setItem(
      'overseas-notice-dismissed-1',
      String(Date.now() - days * 86_400_000),
    );
    return show(suggested).container;
  };
  const early = reopenAfter(29);
  await settle();
  expect(early.textContent).toBe('');
  const later = reopenAfter(31);
  await waitFor(() => expect(later.textContent).toContain('93%'));
});

test('stays hidden when not suggested, unavailable or being deleted', async () => {
  const cases: [() => Promise<unknown>, object][] = [
    [async () => ({ suggestCresc: false, percent: 20, days: 7 }), {}],
    [async () => Promise.reject(new Error('404')), {}],
    [suggested, { deletionScheduledAt: '2027-01-05T00:00:00.000Z' }],
  ];
  for (const [load, extra] of cases) {
    const { container } = show(load, extra);
    await settle();
    expect(container.textContent).toBe('');
    cleanup();
    queryClient.clear();
  }
});
