import { describe, expect, test } from 'bun:test';
import { RequestError } from '@/services/response';
import {
  buildRegisterParams,
  loadPhoneRequired,
  normalizePhone,
  normalizeSmsCode,
  shouldCooldownAfterError,
} from './register.logic';

describe('normalizePhone', () => {
  test('reduces the usual spellings to 11 digits', () => {
    for (const raw of [
      '13800138000',
      ' +86 138-0013-8000 ',
      '8613800138000',
      '008613800138000',
    ]) {
      expect(normalizePhone(raw)).toBe('13800138000');
    }
  });

  test('rejects anything but a mainland mobile number', () => {
    for (const raw of [
      undefined,
      '',
      '12800138000',
      '1380013800',
      '138001380001',
      '+14155550123',
      '+86+8613800138000',
      '138.0013.8000',
    ]) {
      expect(normalizePhone(raw)).toBeNull();
    }
  });
});

test('normalizeSmsCode keeps at most six digits', () => {
  expect(normalizeSmsCode(' 135 790 ')).toBe('135790');
  expect(normalizeSmsCode('1357901')).toBe('135790');
  expect(normalizeSmsCode(undefined)).toBe('');
});

describe('loadPhoneRequired', () => {
  test('follows the server', async () => {
    expect(await loadPhoneRequired(async () => ({ phoneRequired: true }))).toBe(
      true,
    );
    expect(
      await loadPhoneRequired(async () => ({ phoneRequired: false })),
    ).toBe(false);
  });

  test('falls back to false on 404, network failure or an odd body', async () => {
    const failures = [new RequestError('Not Found', 404), new TypeError('x')];
    for (const error of failures) {
      expect(
        await loadPhoneRequired(async () => {
          throw error;
        }),
      ).toBe(false);
    }
    expect(await loadPhoneRequired(async () => ({}))).toBe(false);
    expect(
      await loadPhoneRequired(async () => ({ phoneRequired: 'true' })),
    ).toBe(false);
  });

  test('falls back to false when the server never answers', async () => {
    expect(await loadPhoneRequired(() => new Promise(() => {}), 5)).toBe(false);
  });
});

describe('buildRegisterParams', () => {
  const values = {
    name: 'Dev',
    email: 'dev@example.com',
    agreed: true,
    phone: '+86 138-0013-8000',
    smsCode: '135790',
  };

  test('sends only the original fields when no phone is needed', () => {
    expect(buildRegisterParams(values, false)).toEqual({
      name: 'Dev',
      email: 'dev@example.com',
    });
  });

  test('adds the normalized phone and the code when required', () => {
    expect(buildRegisterParams(values, true)).toEqual({
      name: 'Dev',
      email: 'dev@example.com',
      phone: '13800138000',
      smsCode: '135790',
    });
  });
});

test('only a rate limit starts the countdown after a failure', () => {
  expect(shouldCooldownAfterError(new RequestError('busy', 429))).toBe(true);
  expect(shouldCooldownAfterError(new RequestError('down', 503))).toBe(false);
  expect(shouldCooldownAfterError(new TypeError('offline'))).toBe(false);
});
