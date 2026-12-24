import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import { Checkbox, Form, Input } from 'antd';
import { api } from '@/services/api';
import { RequestError } from '@/services/response';
import { RegisterPhoneFields } from './register-phone-fields';

const mockedApi = api as unknown as Record<string, unknown>;
const originalSend = mockedApi.sendRegisterSmsCode;

const captcha = { region: 'cn', prefix: 'prefix', sceneId: 'scene' };

// 弹窗一打开就给出结果；null 表示用户关掉了弹窗
let answer: string | null;
let popups: number;
let inits: number;

beforeEach(() => {
  window.localStorage.clear();
  answer = 'param';
  popups = 0;
  inits = 0;
  window.initAliyunCaptcha = (options) => {
    inits += 1;
    options.getInstance({
      show: () => {
        popups += 1;
        if (answer === null) {
          options.onClose('userDismiss');
        } else {
          options.success(answer);
        }
      },
      hide: () => {},
    });
  };
});

afterEach(() => {
  cleanup();
  mockedApi.sendRegisterSmsCode = originalSend;
  window.initAliyunCaptcha = undefined;
});

function setup(
  send: (params: Record<string, string>) => Promise<unknown>,
  phone = '+86 138-0013-8000',
  config: typeof captcha | null = captcha,
  agreed = true,
) {
  const sendMock = mock(send);
  mockedApi.sendRegisterSmsCode = sendMock;
  const { container, unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <Form initialValues={{ email: 'dev@example.com', phone, agreed }}>
        <Form.Item name="name" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="email">
          <Input />
        </Form.Item>
        <RegisterPhoneFields captcha={config} />
        <Form.Item
          name="agreed"
          valuePropName="checked"
          rules={[
            {
              validator: (_, value) =>
                value ? Promise.resolve() : Promise.reject(Error('agree')),
            },
          ]}
        >
          <Checkbox />
        </Form.Item>
      </Form>
    </QueryClientProvider>,
  );
  const button = container.querySelector('button') as HTMLButtonElement;
  return { button, container, sendMock, unmount };
}

const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));

test('sends once on a double click, then counts down', async () => {
  const sent: unknown[] = [];
  const { button, container, sendMock } = setup(async (params) => {
    sent.push(params);
    return {};
  });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(button.disabled).toBe(true));
  expect(sendMock).toHaveBeenCalledTimes(1);
  expect(popups).toBe(1);
  expect(sent).toEqual([
    {
      email: 'dev@example.com',
      phone: '13800138000',
      captchaVerifyParam: 'param',
    },
  ]);
  // 没填的用户名不应因为获取验证码而报错
  expect(container.querySelectorAll('.ant-form-item-has-error').length).toBe(0);
  expect(JSON.stringify({ ...window.localStorage })).not.toContain('138');
});

test('does not send when the phone is invalid', async () => {
  const { button, sendMock } = setup(async () => ({}), '+14155550123');
  fireEvent.click(button);
  await settle();
  expect(sendMock).not.toHaveBeenCalled();
  expect(popups).toBe(0);
  expect(button.disabled).toBe(false);
});

test('does not send unless the captcha is passed', async () => {
  answer = null;
  const { button, sendMock } = setup(async () => ({}));
  fireEvent.click(button);
  await settle();
  expect(popups).toBe(1);
  expect(sendMock).not.toHaveBeenCalled();
  // 关掉弹窗后可以再来一次
  answer = 'param';
  fireEvent.click(button);
  await settle();
  expect(sendMock).toHaveBeenCalledTimes(1);
});

const modalButton = (kind: 'primary' | 'default') =>
  document.querySelector(
    `.ant-modal-footer .ant-btn-${kind}`,
  ) as HTMLButtonElement;

test('asks for the agreement, then sends without a second click', async () => {
  const { button, container, sendMock } = setup(
    async () => ({}),
    undefined,
    captcha,
    false,
  );
  fireEvent.click(button);
  await settle();
  // 同意之前不能加载验证码脚本
  expect(inits).toBe(0);
  expect(sendMock).not.toHaveBeenCalled();
  fireEvent.click(modalButton('primary'));
  await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1));
  await settle();
  expect(sendMock).toHaveBeenCalledTimes(1);
  expect(popups).toBe(1);
  const agreed = container.querySelector(
    'input[type="checkbox"]',
  ) as HTMLInputElement;
  expect(agreed.checked).toBe(true);
});

test('declining the agreement sends nothing and marks the checkbox', async () => {
  const { button, container, sendMock } = setup(
    async () => ({}),
    undefined,
    captcha,
    false,
  );
  fireEvent.click(button);
  await settle();
  fireEvent.click(modalButton('default'));
  await waitFor(() =>
    expect(container.querySelectorAll('.ant-form-item-has-error').length).toBe(
      1,
    ),
  );
  expect(inits).toBe(0);
  expect(sendMock).not.toHaveBeenCalled();
  // 之后自己勾选只准备验证码，不会自动发送
  fireEvent.click(
    container.querySelector('input[type="checkbox"]') as HTMLInputElement,
  );
  await settle();
  expect(inits).toBe(1);
  expect(sendMock).not.toHaveBeenCalled();
});

test('does not send when the captcha is not configured', async () => {
  const { button, sendMock } = setup(async () => ({}), undefined, null);
  fireEvent.click(button);
  await settle();
  expect(sendMock).not.toHaveBeenCalled();
  expect(button.disabled).toBe(false);
});

test('a failure leaves the button usable', async () => {
  const { button, sendMock } = setup(async () => {
    throw new RequestError('unavailable', 503);
  });
  fireEvent.click(button);
  await settle();
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  await settle();
  expect(sendMock).toHaveBeenCalledTimes(2);
});

test('a rate limit starts the countdown', async () => {
  const { button } = setup(async () => {
    throw new RequestError('too many', 429);
  });
  fireEvent.click(button);
  await waitFor(() => expect(button.disabled).toBe(true));
});

test('unmounting clears the countdown timer', () => {
  const started: unknown[] = [];
  const cleared: unknown[] = [];
  const { setInterval, clearInterval } = window;
  window.setInterval = ((...args: Parameters<typeof setInterval>) => {
    const id = setInterval.apply(window, args);
    started.push(id);
    return id;
  }) as typeof setInterval;
  window.clearInterval = ((id: number) => {
    cleared.push(id);
    clearInterval.call(window, id);
  }) as typeof clearInterval;
  try {
    const { unmount } = setup(async () => ({}));
    unmount();
    expect(started.length).toBeGreaterThan(0);
    expect(started.every((id) => cleared.includes(id))).toBe(true);
  } finally {
    window.setInterval = setInterval;
    window.clearInterval = clearInterval;
  }
});
