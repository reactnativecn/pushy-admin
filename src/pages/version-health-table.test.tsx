import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import dayjs from 'dayjs';
import '@/i18n';
import { switchLanguage } from '@/i18n/catalogs';
import en from '@/i18n/locales/en.json';
import zhCN from '@/i18n/locales/zh-CN.json';
import { api } from '@/services/api';
import { getVersionHealthDevMock } from '@/services/version-health-dev-mock';
import { VersionHealthTable } from './version-health-table';
import {
  type AppEventsMetrics,
  buildVersionHealth,
  type EventType,
} from './version-health.logic';

const copy = en.version_health;
const labels: Record<EventType, string> = {
  download_success: 'downloaded',
  download_fail: 'download failed',
  patch_fail: 'patch failed',
  rollback: 'rolled back',
  mark_success: 'started',
};
const mockOf = (path: string) => getVersionHealthDevMock('get', path) as any;

const originalApi = { ...api };
const clients: QueryClient[] = [];
beforeEach(async () => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as any;
  global.ShadowRoot = class {} as any;
  await switchLanguage('en');
});
afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  for (const key of Object.keys(api)) delete (api as any)[key];
  Object.assign(api, originalApi);
});

const show = (
  getRollbackDiagnosis: () => Promise<any>,
  end = new Date().toISOString(),
) => {
  api.getRollbackDiagnosis = mock(getRollbackDiagnosis);
  api.getClientError = mock(async (app: number, id: number) =>
    mockOf(`/app/${app}/errors/${id}`),
  );
  const client = new QueryClient();
  clients.push(client);
  const { rows } = buildVersionHealth(
    mockOf('/metrics/app/events?') as AppEventsMetrics,
    labels,
  );
  render(
    <QueryClientProvider client={client}>
      <VersionHealthTable
        appKey="mock-app"
        appId={101}
        start={new Date().toISOString()}
        end={end}
        rows={rows}
        eventTypeLabels={labels}
      />
    </QueryClientProvider>,
  );
};
const fromMock = async () => mockOf('/metrics/app/rollback-diagnosis?days=7');
const causeTexts = () =>
  screen.getAllByTestId('rollback-cause').map((item) => item.textContent ?? '');

const open = async (version: string, packageVersion: string) =>
  fireEvent.click(
    await screen.findByLabelText(
      `Possible causes for ${version} on native package ${packageVersion}`,
    ),
  );
/** The mock's answer with other findings for 2.5.0 */
const withFindings = (findings: unknown[]) => async () => {
  const response = await fromMock();
  const first = response.versions[0];
  return { ...response, versions: [{ ...first, findings }] };
};

test('an elevated row opens to its causes, likely ones first', async () => {
  show(fromMock);
  // Not 2.4.0 on 5.2.0, which has no rollbacks
  expect(await screen.findAllByText(copy.causes)).toHaveLength(4);
  expect(screen.queryByTestId('rollback-cause')).toBeNull();

  await open('2.4.0', '6.0.0');
  const causes = causeTexts();
  expect(causes).toHaveLength(3);
  expect(causes[0]).toContain(copy.cause_bundle_title);
  expect(causes[0]).toContain('update 96, native package 99');
  expect(causes[1]).toContain(copy.cause_js_partial_title);
  expect(causes[1]).not.toContain(copy.cause_possible);
  expect(causes[1]).toContain('newest 500 JavaScript error issues');
  expect(causes[2]).toContain(copy.cause_concentrated_title);
  expect(causes[2]).toContain('100.0% here, 0.0% on the rest');
});

test('the more severe of equally possible causes comes first', async () => {
  show(fromMock);
  await open('2.5.0', '6.0.0');
  const causes = causeTexts();
  expect(causes).toHaveLength(3);
  expect(causes[0]).toContain(copy.cause_js_title);
  expect(causes[0]).toContain('At least 2 more not listed');
  expect(causes[1]).toContain(copy.cause_deps_title);
  expect(causes[1]).toContain('2 more not listed');
  expect(causes[2]).toContain('system android 36');
  expect(causes[2]).toContain('75.8% here, 33.3% on the rest');
});

test('unread JavaScript errors are not told as no clues', async () => {
  show(
    withFindings([
      {
        code: 'JS_ERRORS_NOT_READ',
        severity: 'info',
        certainty: 'possible',
        params: {},
      },
    ]),
  );
  await open('2.5.0', '6.0.0');
  const causes = causeTexts();
  expect(causes).toHaveLength(1);
  expect(causes[0]).toContain(copy.cause_js_unread_title);
  expect(causes[0]).toContain(copy.cause_js_unread_next);
  // It is no cause, so it is not rated as one
  expect(causes[0]).not.toContain(copy.cause_possible);
  expect(screen.queryByText(copy.cause_none)).toBeNull();
});

test('a higher rollback rate is never told as a count or a majority', async () => {
  show(
    withFindings([
      {
        code: 'CONCENTRATED',
        severity: 'info',
        certainty: 'possible',
        params: {
          dimension: 'package',
          value: '6.0.0',
          count: 25,
          total: 91,
          share: 0.275,
          basis: 'events',
        },
      },
    ]),
  );
  await open('2.5.0', '6.0.0');
  // This server sent no rates: the sentence stands without numbers
  const [cause] = causeTexts();
  expect(cause).toContain('rollback rate on native package 6.0.0');
  expect(/25|91|27\.5|most|undefined|NaN|-%/.test(cause!)).toBe(false);
});

test('a rate compared with one native package names it', async () => {
  show(
    withFindings([
      {
        code: 'CONCENTRATED',
        severity: 'info',
        certainty: 'possible',
        params: {
          dimension: 'package',
          value: '6.0.0',
          basis: 'events',
          rollbackRate: 1,
          rollbackRateElsewhere: 0.01,
          comparedWith: '5.1.0',
        },
      },
    ]),
  );
  await open('2.5.0', '6.0.0');
  const [cause] = causeTexts();
  expect(cause).toContain('higher than on native package 5.1.0');
  expect(cause).toContain('100.0% on 6.0.0, 1.0% on 5.1.0');
  expect(cause).not.toContain('rest of this version');
});

test('a total that is a minimum says so even when every issue is listed', async () => {
  const fatal = (totalIsMinimum?: boolean) => ({
    code: 'JS_FATAL_ERRORS',
    severity: 'error',
    certainty: 'possible',
    params: {
      issues: [{ id: 1, errorName: 'Error', message: 'a', count: 1 }],
      total: 1,
      totalIsMinimum,
    },
  });
  show(withFindings([fatal(true)]));
  await open('2.5.0', '6.0.0');
  expect(causeTexts()[0]).toContain(copy.cause_js_maybe_more);
  cleanup();
  show(withFindings([fatal()]));
  await open('2.5.0', '6.0.0');
  expect(causeTexts()[0]).not.toContain('more');
});

test('a fatal error opens the error details', async () => {
  show(fromMock);
  await open('2.5.0', '6.0.0');
  fireEvent.click(
    screen.getByText("TypeError: Cannot read property 'locale' of undefined"),
  );
  expect(await screen.findByText('mock-fingerprint-9001')).not.toBeNull();
  expect(api.getClientError).toHaveBeenCalledWith(101, 9001);
});

test('a missing JS error is not called native', async () => {
  show(fromMock);
  await open('2.4.1', '5.2.0');
  const causes = causeTexts();
  expect(causes[0]).toContain('10.58.1; fixed in 10.62.3');
  expect(causes[1]).toContain('does not point to native code');
  expect(causes[1]).not.toContain('crash');
});

test('a row with only unknown findings says that no clue was found', async () => {
  show(
    withFindings([
      { code: 'FUTURE_CODE', severity: 'info', certainty: 'possible' },
    ]),
  );
  await open('2.5.0', '6.0.0');
  expect(screen.queryByTestId('rollback-cause')).toBeNull();
  expect(screen.getByText(copy.cause_none)).not.toBeNull();
});

test('blocked updates have their own column outside the failure colour', async () => {
  show(fromMock);
  await screen.findAllByText(copy.causes);
  expect(screen.getAllByText(copy.blocked).length).toBeGreaterThan(0);
  // (14 + 1) in each of 10 hours
  const cell = screen.getByText('150');
  expect(cell.closest('.text-red-500')).toBeNull();
  expect(screen.getByText('60').className).toContain('text-red-500');
  expect(screen.getByText('62.5%')).not.toBeNull();
});

test('causes open in the visible width of the table and can wrap', async () => {
  show(fromMock);
  await open('2.5.0', '6.0.0');
  const cause = screen.getAllByTestId('rollback-cause')[0]!;
  // rc-table adds this sticky wrapper only when a column is fixed
  const wrapper = cause.closest('.ant-table-expanded-row-fixed') as HTMLElement;
  expect(wrapper?.style.position).toBe('sticky');
  expect(screen.getByText(copy.cause_js_title).className).toContain(
    'whitespace-normal',
  );
});

test('each link names its version, and hints can be focused', async () => {
  show(fromMock);
  const link = await screen.findByLabelText(
    'Possible causes for 2.5.0 on native package 6.0.0',
  );
  expect(link.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(link);
  expect(link.getAttribute('aria-expanded')).toBe('true');

  const hinted = screen
    .getAllByText(copy.blocked)
    .find((item) => !item.closest('[aria-hidden]'))!;
  expect(hinted.tabIndex).toBe(0);
  fireEvent.focus(hinted);
  expect(await screen.findByText(copy.blocked_hint)).not.toBeNull();
});

test('a range that ended earlier and a shortened answer are both explained', async () => {
  show(async () => {
    const response = await fromMock();
    return {
      ...response,
      versions: [null, ...response.versions],
      truncated: true,
    };
  }, dayjs().subtract(2, 'day').toISOString());
  fireEvent.click((await screen.findAllByText(copy.causes))[0]!);
  expect(screen.getByText(copy.cause_until_today)).not.toBeNull();
  expect(screen.getByText(copy.causes_truncated)).not.toBeNull();
});

test('a range up to today with a full answer needs no explanation', async () => {
  show(fromMock);
  fireEvent.click((await screen.findAllByText(copy.causes))[0]!);
  expect(screen.queryByText(copy.cause_until_today)).toBeNull();
  expect(screen.queryByText(copy.causes_truncated)).toBeNull();
});

test('Chinese copy uses full-width punctuation', () => {
  const halfWidth = /[\u4e00-\u9fff][,;:!?()]|[,;:!?()][\u4e00-\u9fff]/;
  const copyKeys = Object.entries(zhCN.version_health).filter(([key]) =>
    /^(cause|blocked|rollback_hint)/.test(key),
  );
  expect(copyKeys.length).toBeGreaterThan(30);
  for (const [key, value] of copyKeys) {
    expect({ key, value, halfWidth: halfWidth.test(value) }).toEqual({
      key,
      value,
      halfWidth: false,
    });
  }
});
