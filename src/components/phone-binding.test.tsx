import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import { api } from '@/services/api';
import { BindPhoneForm } from './bind-phone-modal';
import { PhoneSetting } from './phone-binding';

const mockedApi = api as unknown as Record<string, unknown>;
const original = {
  sendBindPhoneSmsCode: mockedApi.sendBindPhoneSmsCode,
  bindPhone: mockedApi.bindPhone,
};
let inits: number;

beforeEach(() => {
  window.localStorage.clear();
  inits = 0;
  window.initAliyunCaptcha = (options) => {
    inits += 1;
    options.getInstance({
      show: () => options.success('param'),
      hide: () => {},
    });
  };
});

afterEach(() => {
  cleanup();
  Object.assign(mockedApi, original);
  window.initAliyunCaptcha = undefined;
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));

function setup() {
  const sent: unknown[] = [];
  const bound: unknown[] = [];
  const send = mock(async (params: unknown) => {
    sent.push(params);
    return {};
  });
  const bind = mock(async (params: unknown) => {
    bound.push(params);
    return { phone: '138****8000' };
  });
  const onBound = mock(() => {});
  Object.assign(mockedApi, { sendBindPhoneSmsCode: send, bindPhone: bind });
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <BindPhoneForm
        status={{
          phone: null,
          remind: false,
          captcha: { region: 'cn', prefix: 'p', sceneId: 's' },
        }}
        onBound={onBound}
      />
    </QueryClientProvider>,
  );
  const input = (selector: string, value: string) =>
    fireEvent.change(container.querySelector(selector) as HTMLInputElement, {
      target: { value },
    });
  return {
    sent,
    bound,
    send,
    bind,
    onBound,
    input,
    sendButton: container.querySelector(
      'button[type="button"]',
    ) as HTMLButtonElement,
    submit: container.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement,
  };
}

test('sends a code, then binds the number', async () => {
  const view = setup();
  await settle();
  // 点「获取验证码」之前不加载人机验证脚本
  expect(inits).toBe(0);
  view.input('input[type="tel"]', '+86 138-0013-8000');
  fireEvent.click(view.sendButton);
  fireEvent.click(view.sendButton);
  await waitFor(() => expect(view.sendButton.disabled).toBe(true));
  expect(view.send).toHaveBeenCalledTimes(1);
  expect(view.sent).toEqual([
    { phone: '13800138000', captchaVerifyParam: 'param' },
  ]);

  view.input('input[inputmode="numeric"]', '135 790');
  fireEvent.click(view.submit);
  await waitFor(() => expect(view.onBound).toHaveBeenCalledTimes(1));
  expect(view.bound).toEqual([{ phone: '13800138000', smsCode: '135790' }]);
});

test('a bound number offers no way to change it', () => {
  const setting = (phone: string | null) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PhoneSetting
          status={{
            phone,
            remind: false,
            captcha: { region: 'cn', prefix: 'p', sceneId: 's' },
          }}
        />
      </QueryClientProvider>,
    ).container;
  expect(setting(null).querySelector('button')).not.toBeNull();
  const bound = setting('139****9000');
  expect(bound.textContent).toBe('139****9000');
  expect(bound.querySelector('button')).toBeNull();
});

test('an invalid number is not texted', async () => {
  const view = setup();
  view.input('input[type="tel"]', '+14155550123');
  fireEvent.click(view.sendButton);
  await settle();
  expect(inits).toBe(0);
  expect(view.send).not.toHaveBeenCalled();
});
