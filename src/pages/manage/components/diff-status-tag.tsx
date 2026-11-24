import {
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { Tag, Tooltip } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { VersionDiffFailureItem } from '@/types';
import { describeDiffFailure } from '@/utils/diff-status';
import { useManageContext } from '../hooks/useManageContext';

const DONE_TAG_VISIBLE_MS = 5000;
// 一个版本可能绑定很多原生包，提示里最多逐条列出这么多
const MAX_FAILURE_LINES = 8;

// 失败提示：原有说明 + 每个失败原生包的原因。所有失败项都没有 failure 字段
// （旧服务端 / 旧数据）时只显示原有说明。
const FailedTip = ({ failures }: { failures: VersionDiffFailureItem[] }) => {
  const { t } = useTranslation();
  const { packageMap } = useManageContext();
  const hasReason = failures.some((item) => item.failure);
  const shown = failures.slice(0, MAX_FAILURE_LINES);
  const hidden = failures.length - shown.length;

  return (
    <div>
      <div>{t('diff_status.failed_tip')}</div>
      {hasReason && (
        <ul className="m-0 mt-1 list-disc pl-4">
          {shown.map(({ packageId, failure }) => {
            const { key, params } = describeDiffFailure(failure);
            const name =
              packageMap.get(packageId)?.name ??
              t('diff_status.failed_reason_package_fallback', {
                id: packageId,
              });
            return (
              <li key={packageId}>
                {t('diff_status.failed_reason_item', {
                  name,
                  reason: t(key, params),
                })}
                {failure?.detail && (
                  <div className="line-clamp-3 text-xs break-all opacity-70">
                    {failure.detail}
                  </div>
                )}
              </li>
            );
          })}
          {hidden > 0 && (
            <li>{t('diff_status.failed_reason_more', { num: hidden })}</li>
          )}
        </ul>
      )}
    </div>
  );
};

// 版本行内的补丁生成状态：生成中带进度轮询展示；失败常驻并列出原因（受影响的是
// 该原生包上尚未应用过热更的用户——上报了 buildTime 的客户端改下全量包，未上报的
// 收不到本次更新；不提供重试）；成功只在本次会话内从“生成中”转为完成时短暂展示，
// 避免历史版本行常年挂着成功标签。
const DiffStatusTag = ({ versionId }: { versionId: number }) => {
  const { t } = useTranslation();
  const { diffStatusByVersion } = useManageContext();
  const summary = diffStatusByVersion.get(versionId);
  const [showDone, setShowDone] = useState(false);
  const wasPendingRef = useRef(false);

  const pending = summary?.pending ?? 0;
  const failed = summary?.failed ?? 0;
  const hasSummary = !!summary;

  useEffect(() => {
    if (!hasSummary) {
      return;
    }
    if (pending > 0) {
      wasPendingRef.current = true;
      setShowDone(false);
      return;
    }
    if (wasPendingRef.current) {
      wasPendingRef.current = false;
      if (failed === 0) {
        setShowDone(true);
        const timer = setTimeout(() => {
          setShowDone(false);
        }, DONE_TAG_VISIBLE_MS);
        return () => clearTimeout(timer);
      }
    }
  }, [hasSummary, pending, failed]);

  if (!summary) {
    return null;
  }

  if (summary.pending > 0) {
    return (
      <Tooltip title={t('diff_status.generating_tip')}>
        <Tag color="processing" icon={<SyncOutlined spin />} className="m-0">
          {t('diff_status.generating', {
            done: summary.done + summary.failed,
            total: summary.total,
          })}
        </Tag>
      </Tooltip>
    );
  }

  if (summary.failed > 0) {
    return (
      <Tooltip
        title={<FailedTip failures={summary.failures} />}
        // 有原因列表时放宽，避免逐条原因被挤成窄长条；没有原因时保持默认宽度
        styles={
          summary.failures.some((item) => item.failure)
            ? {
                root: { maxWidth: 'min(420px, 90vw)' },
                container: { maxHeight: '60vh', overflowY: 'auto' },
              }
            : undefined
        }
      >
        <Tag
          color="warning"
          icon={<ExclamationCircleOutlined />}
          className="m-0"
        >
          {t('diff_status.failed', { num: summary.failed })}
        </Tag>
      </Tooltip>
    );
  }

  if (showDone) {
    return (
      <Tag color="success" icon={<CheckCircleOutlined />} className="m-0">
        {t('diff_status.done')}
      </Tag>
    );
  }

  return null;
};

export default DiffStatusTag;
