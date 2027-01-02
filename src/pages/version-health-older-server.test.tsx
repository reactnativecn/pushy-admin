import { afterAll, beforeAll, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import '@/i18n';
import { switchLanguage } from '@/i18n/catalogs';
import en from '@/i18n/locales/en.json';
import { api } from '@/services/api';
import * as requestModule from '@/services/request';
import { VersionHealthTable } from './version-health-table';
import type { EventType } from './version-health.logic';

// The shared setup replaces the api and request modules. This test needs the
// real ones, down to fetch: the toast it rules out is raised in between.
const stubbedApi = { ...api };
const stubbedRequest = { ...requestModule };
const originalFetch = global.fetch;
const originalToast = message.error;
const toast = mock(() => undefined);
const fetched: string[] = [];

beforeAll(async () => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as any;
  global.ShadowRoot = class {} as any;
  await switchLanguage('en');
  message.error = toast as any;
  global.fetch = (async (url: unknown) => {
    fetched.push(String(url));
    return new Response(JSON.stringify({ message: 'Not Found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });
  }) as any;
  const realRequest = await import(`${'@/services/request'}?real`);
  mock.module('@/services/request', () => ({ ...realRequest }));
  const realApi = await import(`${'@/services/api'}?real`);
  Object.assign(api, realApi.api);
});
afterAll(() => {
  cleanup();
  for (const key of Object.keys(api)) delete (api as any)[key];
  Object.assign(api, stubbedApi);
  mock.module('@/services/request', () => stubbedRequest);
  message.error = originalToast;
  global.fetch = originalFetch;
});

test('a 404 for the diagnosis leaves the table as it is, without a toast or a retry', async () => {
  const client = new QueryClient();
  const labels = {} as Record<EventType, string>;
  const now = new Date().toISOString();
  render(
    <QueryClientProvider client={client}>
      <VersionHealthTable
        appKey="older-server"
        start={now}
        end={now}
        eventTypeLabels={labels}
        rows={[
          {
            version: 'V1',
            packageVersion: '1.0',
            counts: {
              download_success: 0,
              download_fail: 0,
              patch_fail: 0,
              rollback: 50,
              mark_success: 50,
            },
            blocked: 0,
            rollbackRate: 0.5,
            downloadFailRate: null,
            total: 100,
          },
        ]}
      />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(client.getQueryCache().getAll()[0]?.state.status).toBe('error'),
  );
  client.clear();
  expect(
    fetched.filter((url) =>
      url.includes(
        '/metrics/app/rollback-diagnosis?appKey=older-server&days=1',
      ),
    ),
  ).toHaveLength(1);
  expect(toast).not.toHaveBeenCalled();
  expect(screen.getByText('V1')).not.toBeNull();
  expect(screen.getByText('50.0%')).not.toBeNull();
  expect(screen.queryByText(en.version_health.causes)).toBeNull();
});
