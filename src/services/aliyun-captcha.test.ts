import { afterEach, beforeEach, expect, test } from 'bun:test';
import { createCaptchaSession } from './aliyun-captcha';

type Options = Parameters<NonNullable<Window['initAliyunCaptcha']>>[0];

let inits: Options[] = [];
let shown = 0;
let hidden = 0;

beforeEach(() => {
  inits = [];
  shown = 0;
  hidden = 0;
  window.initAliyunCaptcha = (options) => {
    inits.push(options);
    options.getInstance({
      show: () => {
        shown += 1;
      },
      hide: () => {
        hidden += 1;
      },
    });
  };
});

afterEach(() => {
  window.initAliyunCaptcha = undefined;
});

const create = () =>
  createCaptchaSession({
    config: { region: 'cn', prefix: 'prefix', sceneId: 'scene' },
    language: 'en',
    element: '#element',
    button: '#button',
  });

const failed = (promise: Promise<unknown>) =>
  promise.then(
    () => false,
    () => true,
  );

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('opens the popup and returns its parameter, then starts over', async () => {
  const session = create();
  await session.prepare();
  await session.prepare();
  expect(inits.length).toBe(1);
  expect(inits[0]).toMatchObject({
    SceneId: 'scene',
    mode: 'popup',
    element: '#element',
    button: '#button',
    language: 'en',
  });
  const passed = session.verify();
  await tick();
  expect(shown).toBe(1);
  // 通过后弹窗先关闭，参数随后才到
  inits[0]?.onClose('verifyComplete');
  inits[0]?.success('param');
  expect(await passed).toBe('param');
  await tick();
  expect(inits.length).toBe(2);
});

test('closing the popup, or opening it again, gives up on the first', async () => {
  const session = create();
  const closed = session.verify();
  await tick();
  inits[0]?.onClose('userDismiss');
  expect(await closed).toBeNull();
  const first = session.verify();
  await tick();
  const second = session.verify();
  expect(await first).toBeNull();
  inits[0]?.success('param');
  expect(await second).toBe('param');
});

test('a failed start is retried', async () => {
  const working = window.initAliyunCaptcha;
  window.initAliyunCaptcha = (options) => options.onError({ code: 'x' });
  const session = create();
  expect(await failed(session.prepare())).toBe(true);
  window.initAliyunCaptcha = working;
  await session.prepare();
  expect(inits.length).toBe(1);
});

test('starts over before Aliyun drops an old one', async () => {
  const { now } = Date;
  try {
    const session = create();
    await session.prepare();
    Date.now = () => now() + 16 * 60_000;
    await session.prepare();
    expect(inits.length).toBe(2);
  } finally {
    Date.now = now;
  }
});

test('leaving the page closes the popup and settles it', async () => {
  const session = create();
  const pending = session.verify();
  await tick();
  session.dispose();
  expect(await pending).toBeNull();
  await tick();
  expect(hidden).toBe(1);
  expect(await failed(session.prepare())).toBe(true);
});

test('an SDK that fails after starting is not restarted by itself', async () => {
  const failing = () => {
    let calls = 0;
    window.initAliyunCaptcha = (options) => {
      calls += 1;
      options.getInstance({ show: () => {}, hide: () => {} });
      // 真实 SDK 的顺序：先给出自造的参数，再报错
      setTimeout(() => {
        options.success('made-up');
        options.onError({ code: 'DYNAMICJS_FAIL' });
      }, 1);
    };
    return () => calls;
  };
  const calls = failing();
  const session = create();
  await session.prepare();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(calls()).toBe(1);
  // 点按钮时才再试一次
  await session.prepare();
  expect(calls()).toBe(2);
});

test('an error while the popup is open is reported', async () => {
  const session = create();
  const pending = failed(session.verify());
  await tick();
  inits[0]?.onError({ code: 'x' });
  expect(await pending).toBe(true);
});

test('leaving while it is starting does not wait for the timeout', async () => {
  window.initAliyunCaptcha = () => {};
  const session = create();
  const preparing = failed(session.prepare());
  await tick();
  session.dispose();
  expect(await preparing).toBe(true);
});
