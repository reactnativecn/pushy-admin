import { describe, expect, test } from 'bun:test';
import { RequestError } from '@/services/response';
import {
  buildRegisterParams,
  loadRegisterOptions,
  normalizeCode,
  normalizePhone,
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

test('normalizeCode keeps at most six digits', () => {
  expect(normalizeCode(' 135 790 ')).toBe('135790');
  expect(normalizeCode('1357901')).toBe('135790');
  expect(normalizeCode(undefined)).toBe('');
});

describe('loadRegisterOptions', () => {
  const captcha = { region: 'cn', prefix: 'prefix', sceneId: 'scene' };
  const off = { phoneRequired: false, captcha: null };

  test('follows the server', async () => {
    const required = { phoneRequired: true, captcha };
    expect(await loadRegisterOptions(async () => required)).toEqual(required);
    expect(
      await loadRegisterOptions(async () => ({ phoneRequired: false })),
    ).toEqual(off);
  });

  test('drops an incomplete captcha', async () => {
    expect(
      await loadRegisterOptions(async () => ({
        phoneRequired: true,
        captcha: { ...captcha, sceneId: '' },
      })),
    ).toEqual({ phoneRequired: true, captcha: null });
  });

  test('falls back to off on 404, network failure or an odd body', async () => {
    const failures = [new RequestError('Not Found', 404), new TypeError('x')];
    for (const error of failures) {
      expect(
        await loadRegisterOptions(async () => {
          throw error;
        }),
      ).toEqual(off);
    }
    expect(await loadRegisterOptions(async () => ({}))).toEqual(off);
    expect(
      await loadRegisterOptions(async () => ({ phoneRequired: 'true' })),
    ).toEqual(off);
  });

  test('falls back to off when the server never answers', async () => {
    expect(await loadRegisterOptions(() => new Promise(() => {}), 5)).toEqual(
      off,
    );
  });
});

describe('buildRegisterParams', () => {
  const values = {
    name: 'Dev',
    email: 'dev@example.com',
    emailCode: '246801',
    pwd: 'Secret1',
    pwd2: 'Secret1',
    agreed: true,
    phone: '+86 138-0013-8000',
    smsCode: '135790',
  };

  test('leaves the plain password and the phone out', () => {
    expect(buildRegisterParams(values, 'hash', false)).toEqual({
      name: 'Dev',
      email: 'dev@example.com',
      emailCode: '246801',
      pwd: 'hash',
    });
  });

  test('adds the normalized phone and the code when required', () => {
    expect(buildRegisterParams(values, 'hash', true)).toEqual({
      name: 'Dev',
      email: 'dev@example.com',
      emailCode: '246801',
      pwd: 'hash',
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
