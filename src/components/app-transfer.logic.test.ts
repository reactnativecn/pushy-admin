import { describe, expect, test } from 'bun:test';
import type { AppTransfer } from '@/types';
import {
  canInitiateAppTransfer,
  findOutgoingTransfer,
  formatTransferApp,
  formatTransferParty,
  isTransferConfirmed,
  splitAppTransfers,
} from './app-transfer.logic';

const makeTransfer = (
  id: number,
  appId: number,
  incoming: boolean,
): AppTransfer => ({
  id,
  app: { id: appId, name: `app${appId}`, platform: 'ios' },
  from: { id: 1, name: 'Owner', email: 'owner@example.com' },
  to: { id: 2 },
  incoming,
  expiresAt: '2026-01-04T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('canInitiateAppTransfer', () => {
  test('only in the own account', () => {
    expect(canInitiateAppTransfer(null)).toBe(true);
    expect(canInitiateAppTransfer(42)).toBe(false);
  });
});

describe('splitAppTransfers / findOutgoingTransfer', () => {
  const transfers = [
    makeTransfer(1, 7, true),
    makeTransfer(2, 7, false),
    makeTransfer(3, 8, false),
  ];

  test('splits by direction', () => {
    const { incoming, outgoing } = splitAppTransfers(transfers);
    expect(incoming.map((transfer) => transfer.id)).toEqual([1]);
    expect(outgoing.map((transfer) => transfer.id)).toEqual([2, 3]);
  });

  test('finds only the outgoing transfer of the app', () => {
    expect(findOutgoingTransfer(transfers, 7)?.id).toBe(2);
    expect(findOutgoingTransfer(transfers, 9)).toBeUndefined();
    expect(findOutgoingTransfer(undefined, 7)).toBeUndefined();
  });
});

describe('formatting', () => {
  test('party falls back from name+email to the id', () => {
    expect(formatTransferParty({ id: 1, name: 'A', email: 'a@x.y' })).toBe(
      'A <a@x.y>',
    );
    expect(formatTransferParty({ id: 1, email: 'a@x.y' })).toBe('a@x.y');
    expect(formatTransferParty({ id: 1, name: 'A' })).toBe('A');
    expect(formatTransferParty({ id: 9 })).toBe('#9');
  });

  test('app falls back to the id', () => {
    expect(formatTransferApp({ id: 3, name: 'Demo' })).toBe('Demo');
    expect(formatTransferApp({ id: 3 })).toBe('#3');
  });
});

describe('isTransferConfirmed', () => {
  test('requires the exact app name', () => {
    expect(isTransferConfirmed('Demo App', 'Demo App')).toBe(true);
    expect(isTransferConfirmed('  Demo App ', 'Demo App')).toBe(true);
    expect(isTransferConfirmed('demo app', 'Demo App')).toBe(false);
    expect(isTransferConfirmed('', '')).toBe(false);
  });
});
