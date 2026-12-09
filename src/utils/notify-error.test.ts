import { beforeEach, describe, expect, it, mock } from 'bun:test';
// Spread the real antd namespace: bun's mock.module leaks across test files.
import * as antd from 'antd';

const mockMessageError = mock(() => {});

mock.module('antd', () => ({
  ...antd,
  message: { ...antd.message, error: mockMessageError },
}));

import { notifyError } from './notify-error';

describe('notifyError', () => {
  beforeEach(() => {
    mockMessageError.mockClear();
  });

  it('skips errors the request layer already toasted', () => {
    const error = Object.assign(new Error('boom'), { handled: true });
    notifyError(error, 'fallback');
    expect(mockMessageError).not.toHaveBeenCalled();
  });

  it('shows the error message for unhandled errors', () => {
    notifyError(new Error('boom'));
    expect(mockMessageError).toHaveBeenCalledWith('boom');
  });

  it('prefers the fallback text when given', () => {
    notifyError(new Error('boom'), 'fallback');
    expect(mockMessageError).toHaveBeenCalledWith('fallback');
  });

  it('accepts a plain string', () => {
    notifyError('failed');
    expect(mockMessageError).toHaveBeenCalledWith('failed');
  });
});
