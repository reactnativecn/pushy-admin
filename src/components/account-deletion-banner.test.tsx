import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import '@/i18n';
import { switchLanguage } from '@/i18n/catalogs';
import { api } from '@/services/api';
import { clearSession, setToken } from '@/services/session';
import { clearWorkspace, setWorkspaceAccountId } from '@/services/workspace';
import { memberKeys, userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';
import { AccountDeletionBanner } from './account-deletion-banner';

const mockedApi = api as unknown as Record<string, unknown>;
const original = {
  me: mockedApi.me,
  cancel: mockedApi.cancelAccountDeletion,
  workspaces: mockedApi.listWorkspaces,
};

beforeEach(() => switchLanguage('zh-CN'));

afterEach(() => {
  cleanup();
  queryClient.clear();
  clearSession();
  clearWorkspace();
  mockedApi.me = original.me;
  mockedApi.cancelAccountDeletion = original.cancel;
  mockedApi.listWorkspaces = original.workspaces;
});

function show(deletionScheduledAt?: string) {
  const user = {
    id: 1,
    email: 'owner@example.com',
    serverTime: '2026-12-24T00:00:00.000Z',
    deletionScheduledAt,
  };
  mockedApi.me = async () => user;
  mockedApi.listWorkspaces = async () => ({ data: [] });
  queryClient.setQueryData(userKeys.info(), user);
  setToken('token');
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <AccountDeletionBanner />
    </QueryClientProvider>,
  );
  // 只看自身：其他用例弹出的 antd message 也带 alert 角色
  return {
    text: container.textContent ?? '',
    button: container.querySelector('button'),
  };
}

test('stays hidden without a pending deletion', () => {
  expect(show().text).toBe('');
});

test('counts down and withdraws the deletion', async () => {
  const cancel = mock(async () => ({}));
  mockedApi.cancelAccountDeletion = cancel;
  const view = show('2026-12-26T12:00:00.000Z');
  expect(view.text).toContain('owner@example.com');
  expect(/3 天|3 day/.test(view.text)).toBe(true);
  fireEvent.click(view.button as HTMLButtonElement);
  await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
});

test('switches to hours on the last day', () => {
  const { text } = show('2026-12-24T04:30:00.000Z');
  expect(/5 小时|5 hour/.test(text)).toBe(true);
});

test('offers no withdrawal once the deletion is due', () => {
  const view = show('2026-12-23T00:00:00.000Z');
  expect(view.text === '').toBe(false);
  expect(view.button).toBeNull();
});

test('warns members of the account without offering a withdrawal', () => {
  setWorkspaceAccountId(9);
  queryClient.setQueryData(memberKeys.workspaces(), {
    data: [
      {
        id: 5,
        role: 'developer',
        status: 'active',
        appIds: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        account: { id: 9, email: 'boss@example.com', name: 'Boss' },
        deletionScheduledAt: '2026-12-26T12:00:00.000Z',
      },
    ],
  });
  const view = show();
  expect(view.text).toContain('boss@example.com');
  expect(view.button).toBeNull();
});
