import { useMutation } from '@tanstack/react-query';
import { message } from 'antd';
import { useEffect } from 'react';
import { activationEmailResendCooldownStorageKey } from '@/constants/local-storage';
import { rootRouterPath, router } from '@/router';
import { api } from '@/services/api';
import { getUserEmail } from '@/services/auth';
import { useLocalStorageCooldown } from '@/utils/hooks';
import { notifyError } from '@/utils/notify-error';

/**
 * 激活邮件重发：没有待激活邮箱时跳回登录页，发送成功后进入 60 秒冷却。
 * 只服务于改用验证码之前注册、还没激活的账号；提示文案由调用方传入。
 */
export function useResendActivationEmail({
  sentMessage,
  failedMessage,
}: {
  sentMessage: string;
  failedMessage: string;
}) {
  useEffect(() => {
    if (!getUserEmail()) {
      router.navigate(rootRouterPath.login);
    }
  }, []);

  const { isCoolingDown, remainingSeconds, startCooldown } =
    useLocalStorageCooldown({
      storageKey: activationEmailResendCooldownStorageKey,
      durationMs: 60_000,
    });

  const { mutate, isPending } = useMutation({
    mutationFn: () => api.sendEmail({ email: getUserEmail() }),
    onSuccess: () => {
      startCooldown();
      message.info(sentMessage);
    },
    // 自己给出固定文案，不走全局兜底提示
    meta: { silentError: true },
    onError: (error) => {
      notifyError(error, failedMessage);
    },
  });

  return {
    sendEmail: () => mutate(),
    isPending,
    isCoolingDown,
    remainingSeconds,
  };
}
