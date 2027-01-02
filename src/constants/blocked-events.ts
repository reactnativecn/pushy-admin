/**
 * Reports of an update the system kept away from a device it cannot run on:
 * withheld by the server, or refused by the device itself. Nothing went wrong
 * on the device, so they belong to no failure count, rate or total.
 */
const BLOCKED_EVENT_TYPES = [
  'blocked_incompatible',
  'incompatible_bundle',
] as const;

export type BlockedEventType = (typeof BLOCKED_EVENT_TYPES)[number];

export const isBlockedEventType = (type: string): type is BlockedEventType =>
  BLOCKED_EVENT_TYPES.includes(type as BlockedEventType);
