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
import { clearWorkspace, setWorkspaceAccountId } from '@/services/workspace';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';
import { QuotaNudgeBanner } from './quota-nudge-banner';

const mockedApi = api as unknown as Record<string, unknown>;
const original = { ...mockedApi };

beforeEach(async () => {
  window.localStorage.clear();
  await switchLanguage('zh-CN');
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  clearSession();
  clearWorkspace();
  for (const key of Object.keys(mockedApi)) {
    delete mockedApi[key];
  }
  Object.assign(mockedApi, original);
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 30)));

const proration = { amount: 500, dailyAmount: 1, days: 100, mode: 'year' };
const quotes = {
  checkUpdateAddons: [
    {
      checkUpdateAddonUnits: 1,
      key: '1',
      quote: { amount: 328.77, proration, tier: 'custom', type: 'upgrade' },
    },
  ],
  current: { checkUpdateAddonMonthlyPrice: 0, checkUpdateAddonUnits: 0 },
  renewals: [],
  upgrades: [
    {
      key: 'pro',
      tier: 'pro',
      quote: { amount: 1315, proration, tier: 'pro', type: 'upgrade' },
    },
  ],
};

function show({
  used = [20_000, 47_500, 45_000, 42_500, 20_000, 20_000, 20_000],
  getOrderQuotes = async (): Promise<unknown> => quotes,
  getAppTraffic = async (): Promise<unknown> => ({
    days: used.map((requests, index) => ({
      date: `2027-01-0${7 - index}`,
      requests,
    })),
  }),
} = {}) {
  const user = {
    id: 1,
    email: 'owner@example.com',
    tier: 'premium',
    tierExpiresAt: new Date(Date.now() + 100 * 86_400_000).toISOString(),
    last7dCounts: [60_000, 5_000, 10_000, 15_000, 60_000, 60_000, 60_000],
  };
  const traffic = mock(getAppTraffic);
  Object.assign(mockedApi, {
    me: async () => user,
    appList: async () => ({
      data: [
        { id: 1, appKey: 'a' },
        { id: 2, appKey: 'b' },
      ],
    }),
    getAppTraffic: traffic,
    getOrderQuotes,
    getOrderBillingConfig: async () => ({
      checkUpdateAddon: { monthlyUnitPrice: 100, quota: 100_000 },
    }),
  });
  setToken('token');
  queryClient.setQueryData(userKeys.info(), user);
  const { container, getByText } = render(
    <QueryClientProvider client={queryClient}>
      <QuotaNudgeBanner />
    </QueryClientProvider>,
  );
  return { container, getByText, traffic };
}

test('shows the trend, limit and quoted options, then stays closed', async () => {
  const { container, getByText } = show();
  await waitFor(() => expect(container.textContent).toContain('连续 3 天'));
  const text = container.textContent;
  expect(text).toContain('当前上限 100,000 次 / 日，近 7 天最高 95,000 次。');
  expect(text).toContain(
    '加购 100,000 次 / 日，上限增至 200,000 次 / 日（每月 ￥100，本次按剩余有效期补 ￥328.77）；或升级到专业版，上限 1,000,000 次 / 日（按剩余有效期补差价 ￥1315）',
  );
  const trend = container.querySelector('[role="img"][aria-label*="01-06"]');
  expect(trend?.getAttribute('aria-label')).toContain('01-06：95,000 次');
  expect(trend?.getAttribute('aria-label')).toContain(
    '01-07（今天，截至目前）：40,000 次',
  );

  fireEvent.click(getByText('14 天内不再提醒'));
  await waitFor(() => expect(container.textContent).toBe(''));
  cleanup();
  queryClient.clear();
  const again = show();
  await settle();
  expect(again.container.textContent).toBe('');
  expect(again.traffic).not.toHaveBeenCalled();
});

test('stays hidden when actual usage is lower or cannot be read', async () => {
  const cases = [
    { used: [450, 450, 450, 450, 450, 450, 450] },
    { getAppTraffic: async () => Promise.reject(new Error('503')) },
  ];
  for (const options of cases) {
    const { container, traffic } = show(options);
    await settle();
    expect(traffic).toHaveBeenCalled();
    expect(container.textContent).toBe('');
    cleanup();
    queryClient.clear();
  }
});

test("stays hidden in someone else's workspace", async () => {
  setWorkspaceAccountId(2);
  const { container, traffic } = show();
  await settle();
  expect(container.textContent).toBe('');
  expect(traffic).not.toHaveBeenCalled();
});

test('only claims nothing fits when quotes were actually read', async () => {
  const failed = show({
    getOrderQuotes: async () => Promise.reject(new Error('500')),
  });
  await waitFor(() =>
    expect(failed.container.textContent).toContain('可在账户页查看'),
  );
  cleanup();
  queryClient.clear();
  const none = show({
    getOrderQuotes: async () => ({
      ...quotes,
      checkUpdateAddons: [],
      upgrades: [],
    }),
  });
  await waitFor(() =>
    expect(none.container.textContent).toContain('hi@charmlot.com'),
  );
});
