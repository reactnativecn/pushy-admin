import { afterEach, beforeEach, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@/i18n';
import { switchLanguage } from '@/i18n/catalogs';
import en from '@/i18n/locales/en.json';
import { serviceStatusKeys } from '@/utils/query-keys';
import { VersionHealthOverviewPanel } from './version-health-overview-panel';

const copy = en.version_health;
let client: QueryClient;
beforeEach(async () => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as any;
  global.ShadowRoot = class {} as any;
  await switchLanguage('en');
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
});
afterEach(() => {
  cleanup();
  client.clear();
});

const show = (counts: Record<string, number>) => {
  client.setQueryData(serviceStatusKeys.versionHealthOverview(7), {
    data: [
      {
        appKey: null,
        appName: 'Example',
        platform: 'android',
        hash: 'a1b2c3d4e5f60718',
        packageVersion: '1.0',
        counts,
        rollbackRate: 0,
        downloadFailRate: null,
        startSamples: 20,
      },
    ],
  });
  render(
    <QueryClientProvider client={client}>
      <VersionHealthOverviewPanel />
    </QueryClientProvider>,
  );
};

test('both blocked types share one tag with a focusable explanation', async () => {
  show({ mark_success: 20, blocked_incompatible: 30, incompatible_bundle: 4 });
  const tag = screen.getByText(`${copy.blocked} 34`);
  expect(screen.getByText('mark_success 20')).not.toBeNull();
  expect(
    screen.queryByText(/blocked_incompatible|incompatible_bundle/),
  ).toBeNull();
  expect(tag.tabIndex).toBe(0);
  fireEvent.focus(tag);
  expect(await screen.findByText(copy.blocked_hint)).not.toBeNull();
});

test('there is no blocked tag when nothing was blocked', () => {
  show({ mark_success: 20 });
  expect(screen.queryByText(new RegExp(copy.blocked))).toBeNull();
});
