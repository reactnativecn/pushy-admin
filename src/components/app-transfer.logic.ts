import type { AppTransfer, AppTransferParty } from '@/types';

/** Pure helpers for the app ownership transfer UI */

/**
 * Only the account owner may give an app away: the server refuses every
 * workspace member, so inside someone else's workspace the entry is hidden.
 */
export const canInitiateAppTransfer = (workspaceAccountId: number | null) =>
  workspaceAccountId === null;

export const splitAppTransfers = (transfers: AppTransfer[]) => ({
  incoming: transfers.filter((transfer) => transfer.incoming),
  outgoing: transfers.filter((transfer) => !transfer.incoming),
});

/** The pending outgoing transfer of one app, if any */
export const findOutgoingTransfer = (
  transfers: AppTransfer[] | undefined,
  appId: number,
) =>
  transfers?.find(
    (transfer) => !transfer.incoming && transfer.app.id === appId,
  );

/** "Name <email>", falling back to whichever is known, then the id */
export const formatTransferParty = (party: AppTransferParty) => {
  if (party.name && party.email) {
    return `${party.name} <${party.email}>`;
  }
  return party.email ?? party.name ?? `#${party.id}`;
};

export const formatTransferApp = (app: AppTransfer['app']) =>
  app.name ?? `#${app.id}`;

/**
 * The typed confirmation must repeat the app name exactly (surrounding
 * whitespace aside), as for other irreversible actions.
 */
export const isTransferConfirmed = (typedName: string, appName: string) =>
  appName.trim() !== '' && typedName.trim() === appName.trim();
