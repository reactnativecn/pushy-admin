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
import { BindPhoneForm } from './phone-binding';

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

function setup(phone: string | null) {
  const sent: unknown[] = [];
  const bound: { pwd?: string }[] = [];
  const send = mock(async (params: unknown) => {
    sent.push(params);
    return {};
  });
  const bind = mock(async (params: { pwd?: string }) => {
    bound.push(params);
    return { phone: '138****8000' };
  });
  const onBound = mock(() => {});
  Object.assign(mockedApi, { sendBindPhoneSmsCode: send, bindPhone: bind });
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <BindPhoneForm
        status={{
          phone,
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
    container,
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
  const view = setup(null);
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
  expect(view.container.querySelector('input[type="password"]')).toBeNull();

  view.input('input[inputmode="numeric"]', '135 790');
  fireEvent.click(view.submit);
  await waitFor(() => expect(view.onBound).toHaveBeenCalledTimes(1));
  expect(view.bound).toEqual([{ phone: '13800138000', smsCode: '135790' }]);
});

test('replacing a number needs the password', async () => {
  const view = setup('139****9000');
  view.input('input[type="tel"]', '13800138000');
  view.input('input[inputmode="numeric"]', '135790');
  fireEvent.click(view.submit);
  await settle();
  expect(view.bind).not.toHaveBeenCalled();
  view.input('input[type="password"]', 'hunter2');
  fireEvent.click(view.submit);
  await waitFor(() => expect(view.bind).toHaveBeenCalledTimes(1));
  expect(/^[0-9a-f]{32}$/.test(view.bound[0]?.pwd ?? '')).toBe(true);
});

test('an invalid number is not texted', async () => {
  const view = setup(null);
  view.input('input[type="tel"]', '+14155550123');
  fireEvent.click(view.sendButton);
  await settle();
  expect(inits).toBe(0);
  expect(view.send).not.toHaveBeenCalled();
});
