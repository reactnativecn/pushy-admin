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
import { RegisterCodeFields } from './register-code-fields';

const mockedApi = api as unknown as Record<string, unknown>;
const originalSms = mockedApi.sendRegisterSmsCode;
const originalEmail = mockedApi.sendRegisterEmailCode;
const unexpectedSend = async () => {
  throw Error('sent the wrong kind of code');
};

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
  mockedApi.sendRegisterSmsCode = originalSms;
  mockedApi.sendRegisterEmailCode = originalEmail;
  window.initAliyunCaptcha = undefined;
});

function setup(
  send: (params: Record<string, string>) => Promise<unknown>,
  phone = '+86 138-0013-8000',
  config: typeof captcha | null = captcha,
  agreed = true,
  kind: 'sms' | 'email' = 'sms',
) {
  const sendMock = mock(send);
  mockedApi.sendRegisterSmsCode = kind === 'sms' ? sendMock : unexpectedSend;
  mockedApi.sendRegisterEmailCode =
    kind === 'email' ? sendMock : unexpectedSend;
  return { ...renderFields(phone, config, agreed, kind === 'sms'), sendMock };
}

function renderFields(
  phone: string,
  config: typeof captcha | null,
  agreed: boolean,
  phoneRequired: boolean,
) {
  const { container, unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <Form initialValues={{ email: 'dev@example.com', phone, agreed }}>
        <Form.Item name="name" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <RegisterCodeFields captcha={config} phoneRequired={phoneRequired} />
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
  // 邮箱的按钮在前，短信的在后
  const button = [...container.querySelectorAll('button')].at(
    -1,
  ) as HTMLButtonElement;
  return { button, container, unmount };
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

test('mails a code after the captcha, without asking for a phone', async () => {
  let sent: unknown;
  const { button, container } = setup(
    async (params) => {
      sent = params;
      return {};
    },
    undefined,
    captcha,
    true,
    'email',
  );
  expect(container.querySelector('input[type="tel"]')).toBeNull();
  fireEvent.click(button);
  await waitFor(() => expect(button.disabled).toBe(true));
  expect(popups).toBe(1);
  expect(sent).toEqual({
    email: 'dev@example.com',
    captchaVerifyParam: 'param',
  });
  expect(JSON.stringify({ ...window.localStorage })).not.toContain('dev@');
});

test('mails a code without a captcha when none is configured', async () => {
  const { button, sendMock } = setup(
    async () => ({}),
    undefined,
    null,
    true,
    'email',
  );
  fireEvent.click(button);
  await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1));
  expect(popups).toBe(0);
});

test('accepting the agreement resumes the code that was asked for', async () => {
  const { button, sendMock } = setup(
    async () => ({}),
    undefined,
    captcha,
    false,
    'email',
  );
  fireEvent.click(button);
  await settle();
  expect(sendMock).not.toHaveBeenCalled();
  fireEvent.click(modalButton('primary'));
  await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1));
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

/** 两种验证码都能发的表单，记录每次提交的参数 */
function setupBoth(
  answerFor: (kind: string) => Promise<{ captchaPass?: string }>,
) {
  const sent: Record<string, string>[] = [];
  mockedApi.sendRegisterEmailCode = async (params: Record<string, string>) => {
    sent.push({ kind: 'email', ...params });
    return answerFor('email');
  };
  mockedApi.sendRegisterSmsCode = async (params: Record<string, string>) => {
    sent.push({ kind: 'sms', ...params });
    return answerFor('sms');
  };
  const { container } = renderFields('13800138000', captcha, true, true);
  const [email, sms] = [...container.querySelectorAll('button')] as [
    HTMLButtonElement,
    HTMLButtonElement,
  ];
  return { container, sent, buttons: { email, sms } };
}

for (const [first, second] of [
  ['email', 'sms'],
  ['sms', 'email'],
] as const) {
  test(`one captcha is enough for ${first}, then ${second}`, async () => {
    const { buttons, sent } = setupBoth(async (kind) =>
      kind === first ? { captchaPass: 'pass' } : {},
    );
    fireEvent.click(buttons[first]);
    await waitFor(() => expect(buttons[second].disabled).toBe(false));
    await settle();
    fireEvent.click(buttons[second]);
    await waitFor(() => expect(sent.length).toBe(2));
    expect(popups).toBe(1);
    expect(sent[0]).toMatchObject({ kind: first, captchaVerifyParam: 'param' });
    expect(sent[1]).toMatchObject({ kind: second, captchaPass: 'pass' });
    expect(sent[1]?.captchaVerifyParam).toBeUndefined();
  });
}

test('another address needs its own captcha', async () => {
  const { buttons, container, sent } = setupBoth(async () => ({
    captchaPass: 'pass',
  }));
  fireEvent.click(buttons.email);
  await settle();
  fireEvent.change(
    container.querySelector('input[type="email"]') as HTMLInputElement,
    { target: { value: 'other@example.com' } },
  );
  fireEvent.click(buttons.sms);
  await waitFor(() => expect(sent.length).toBe(2));
  expect(popups).toBe(2);
  expect(sent[1]?.captchaPass).toBeUndefined();
});

test('a refused pass falls back to the captcha', async () => {
  let refuse = true;
  const { buttons, sent } = setupBoth(async (kind) => {
    if (kind === 'sms' && refuse) {
      refuse = false;
      throw new RequestError('expired', 400);
    }
    return { captchaPass: 'pass' };
  });
  fireEvent.click(buttons.email);
  await settle();
  fireEvent.click(buttons.sms);
  await waitFor(() => expect(sent.length).toBe(2));
  await settle();
  fireEvent.click(buttons.sms);
  await waitFor(() => expect(sent.length).toBe(3));
  expect(popups).toBe(2);
  expect(sent[2]).toMatchObject({ captchaVerifyParam: 'param' });
});

test('the other code waits while one is being sent', async () => {
  let finish = (_: { captchaPass?: string }) => {};
  const { buttons } = setupBoth(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  fireEvent.click(buttons.email);
  await waitFor(() => expect(buttons.sms.disabled).toBe(true));
  await settle();
  await act(async () => finish({ captchaPass: 'pass' }));
  await waitFor(() => expect(buttons.sms.disabled).toBe(false));
});
