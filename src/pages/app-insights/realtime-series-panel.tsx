import { useQuery } from '@tanstack/react-query';
import { Card, DatePicker, Segmented, Spin } from 'antd';
import type { Dayjs } from 'dayjs';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { AsyncLine } from '@/components/lazy-chart';
import { Stat, StatGroup } from '@/components/stat-group';
import { RANGE_PRESET_LABEL_KEY } from '@/constants/i18n-keys';
import { api } from '@/services/api';
import {
  buildTimeSeriesLineConfig,
  getRangePresets,
  getRangePresetWindow,
} from '@/utils/charts';
import { patchSearchParams } from '@/utils/helper';
import {
  aggregateSeries,
  attachSharePercent,
  buildLegendDefaults,
} from '@/utils/metrics';
import { metricsKeys } from '@/utils/query-keys';
import { useThemeMode } from '@/utils/theme-mode';
import { BarList, EmptyState, Question } from './shared';

// 5 分钟粒度的实时曲线（/metrics/app），从原实时数据页原样搬过来：
// 原生包时间戳/指纹告警的入口链接带着 attribute / range / focus 跳到这里。

const { RangePicker } = DatePicker;

interface ChartDataPoint {
  time: string;
  value: number;
  category: string;
  attribute?: MetricAttribute;
  isTotal?: boolean;
  sharePercent?: number;
}

type MetricAttribute = 'hash' | 'packageVersion_buildTime';

interface FormattedCategory {
  label: string;
  attribute?: MetricAttribute;
  isTotal: boolean;
}

const CATEGORY_SEPARATOR = '';

const isTotalPoint = (point: ChartDataPoint) => Boolean(point.isTotal);

/** 原生包图例名：结尾的 64 位 hex 指纹截成前 8 位，便于阅读。 */
const packageLabel = (value: string, t: (key: string) => string) =>
  `${t('realtime_metrics.package_prefix')} ${value.replace(
    /([0-9a-f]{64})$/,
    (hash) => `${hash.slice(0, 8)}…`,
  )}`;

const formatCategory = (
  rawCategory: string,
  t: (key: string, opts?: Record<string, unknown>) => string,
): FormattedCategory => {
  const totalLabel = t('realtime_metrics.update_checks');
  if (!rawCategory) {
    return { label: t('realtime_metrics.unknown'), isTotal: false };
  }
  if (rawCategory === '_total' || rawCategory === 'total') {
    return { label: totalLabel, isTotal: true };
  }
  const parts = rawCategory.split(CATEGORY_SEPARATOR);
  if (parts.length >= 2) {
    const key = parts[0];
    let value = parts.slice(1).join();
    if (!value || value === 'unknown') {
      value = t('realtime_metrics.none');
    }
    if (key === 'hash') {
      return {
        label: `${t('realtime_metrics.bundle_prefix')} ${value}`,
        attribute: 'hash',
        isTotal: false,
      };
    }
    if (key === 'packageVersion_buildTime') {
      return {
        label: `${t('realtime_metrics.package_prefix')} ${value}`,
        attribute: 'packageVersion_buildTime',
        isTotal: false,
      };
    }
    if (key === 'packageVersion_bundleHash') {
      // 内容指纹复合键与 buildTime 复合键同属"原生包"面板(新客户端上报
      // 指纹后取代 buildTime);截断 64 位 hex 便于图例阅读
      return {
        label: packageLabel(value, t),
        attribute: 'packageVersion_buildTime',
        isTotal: false,
      };
    }
  }
  if (
    rawCategory.endsWith(CATEGORY_SEPARATOR) ||
    rawCategory.endsWith(`${CATEGORY_SEPARATOR}unknown`)
  ) {
    return {
      label: rawCategory.replace(
        CATEGORY_SEPARATOR,
        `: ${t('realtime_metrics.none')}`,
      ),
      isTotal: false,
    };
  }
  return {
    label: rawCategory.replace(CATEGORY_SEPARATOR, ': '),
    isTotal: false,
  };
};

const getAttributeOptions = (t: (key: string) => string) => [
  { label: t('realtime_metrics.bundle'), value: 'hash' as const },
  {
    label: t('realtime_metrics.package'),
    value: 'packageVersion_buildTime' as const,
  },
];

const formatTooltipItem = (
  point: ChartDataPoint,
  t: (key: string, opts?: Record<string, unknown>) => string,
) => {
  const count = point.value.toLocaleString();
  if (point.isTotal || point.sharePercent === undefined) {
    return t('realtime_metrics.tooltip_count', { count });
  }
  return t('realtime_metrics.tooltip_count_percent', {
    count,
    percent: point.sharePercent.toFixed(1),
  });
};

/** 入口链接带 range / focus 时应直接落到这个面板所在的视图。 */
export const hasRealtimeSeriesEntryParams = (searchParams: URLSearchParams) =>
  searchParams.has('range') || searchParams.has('focus');

export const RealtimeSeriesPanel = ({
  appKey,
}: {
  appKey: string | undefined;
}) => {
  const { t } = useTranslation();
  const { isDark } = useThemeMode();
  const [searchParams, setSearchParams] = useSearchParams({
    attribute: 'hash',
  });
  // 时间窗可由入口链接指定（如原生包时间戳告警按 7 天窗口计算，
  // 跳转过来必须用同样的窗口才能查到对应数据），默认过去 24 小时
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(
    () =>
      getRangePresetWindow(searchParams.get('range')) ??
      getRangePresetWindow('24h')!,
  );
  const legendValuesRef = useRef<string[]>([]);
  const selectedAttribute: MetricAttribute =
    searchParams.get('attribute') === 'packageVersion_buildTime'
      ? 'packageVersion_buildTime'
      : 'hash';

  const attributeOptions = getAttributeOptions(t);
  const totalLabel = t('realtime_metrics.update_checks');

  const { data, isLoading } = useQuery({
    queryKey: metricsKeys.app(
      appKey,
      dateRange[0].toISOString(),
      dateRange[1].toISOString(),
    ),
    queryFn: () =>
      api.getAppMetrics({
        appKey: appKey!,
        start: dateRange[0].toISOString(),
        end: dateRange[1].toISOString(),
      }),
    enabled: !!appKey && !!dateRange[0] && !!dateRange[1],
  });

  const chartData = useMemo(() => {
    if (!data?.data || !data?.dict) return [];
    const points: ChartDataPoint[] = [];
    for (const bucket of data.data) {
      for (const [dictIndex, count] of bucket.data) {
        const rawCategory = data.dict[dictIndex] || '';
        const { label, attribute, isTotal } = formatCategory(rawCategory, t);
        points.push({
          time: bucket.time,
          value: count,
          category: label,
          attribute,
          isTotal,
        });
      }
    }
    return points;
  }, [data, t]);

  const filteredChartData = useMemo(
    () =>
      attachSharePercent(
        chartData.filter(
          (point) => point.isTotal || point.attribute === selectedAttribute,
        ),
        isTotalPoint,
      ),
    [chartData, selectedAttribute],
  );

  const {
    categoryTotals,
    sortedCategories,
    topCategories,
    hasTotal,
    total: totalRequests,
  } = useMemo(
    () => aggregateSeries(filteredChartData, { isTotal: isTotalPoint }),
    [filteredChartData],
  );

  const dateRangeLabel = useMemo(() => {
    return `${dateRange[0].format('YYYY/MM/DD HH:mm')} - ${dateRange[1].format('YYYY/MM/DD HH:mm')}`;
  }, [dateRange]);

  const selectedAttributeLabel = useMemo(() => {
    return (
      attributeOptions.find((option) => option.value === selectedAttribute)
        ?.label || selectedAttribute
    );
  }, [selectedAttribute, attributeOptions]);

  // 入口链接标记的类别（原生包时间戳/指纹告警的跳转）强制加入默认图例，
  // 不受 Top 10 截断影响——它们通常量很小,否则点进来什么都看不到
  const focusLabels = useMemo(() => {
    const focusParam = searchParams.get('focus') ?? '';
    return (
      focusParam
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
        // 指纹告警的 focus 值带完整 64 位 hex，与图例标签用同一个函数生成才能匹配上
        .map((value) => packageLabel(value, t))
    );
  }, [searchParams, t]);

  const { defaultLegendValues, colorDomain } = useMemo(
    () =>
      buildLegendDefaults(sortedCategories, {
        totalLabel: hasTotal ? totalLabel : undefined,
        pinned: focusLabels,
      }),
    [sortedCategories, focusLabels, hasTotal, totalLabel],
  );

  legendValuesRef.current = defaultLegendValues;

  const lineConfig = buildTimeSeriesLineConfig({
    data: filteredChartData,
    isDark,
    height: 420,
    xTitle: t('realtime_metrics.time'),
    formatTooltipValue: (point) => formatTooltipItem(point, t),
    colorDomain,
    legendValuesRef,
  });

  const handleDateChange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    if (dates?.[0] && dates[1]) {
      setDateRange([dates[0], dates[1]]);
    }
  };

  return (
    <Card
      size="small"
      title={t('realtime_metrics.request_overview')}
      extra={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<MetricAttribute>
            size="small"
            value={selectedAttribute}
            onChange={(attribute) =>
              patchSearchParams(setSearchParams, { attribute })
            }
            options={attributeOptions}
          />
          <RangePicker
            size="small"
            showTime
            value={dateRange}
            onChange={handleDateChange}
            presets={getRangePresets(
              t,
              RANGE_PRESET_LABEL_KEY.realtime_metrics,
            )}
          />
        </div>
      }
    >
      <Question>{t('app_insights.series_question')}</Question>
      <Spin spinning={isLoading}>
        {!appKey ? (
          <div className="h-20 flex items-center justify-center text-gray-400">
            {t('realtime_metrics.please_select_app')}
          </div>
        ) : (
          <div className="mb-6 grid gap-6 xl:grid-cols-[240px_minmax(0,1fr)]">
            <StatGroup plain className="grid-cols-2 self-start xl:grid-cols-1">
              <Stat
                label={t('realtime_metrics.total_requests')}
                value={isLoading ? '-' : totalRequests.toLocaleString()}
                hint={<span title={dateRangeLabel}>{dateRangeLabel}</span>}
              />
              <Stat
                label={t('realtime_metrics.category_count')}
                value={categoryTotals.size}
                hint={t('realtime_metrics.current_dimension_label', {
                  dimension: selectedAttributeLabel,
                })}
              />
            </StatGroup>

            {topCategories.length > 0 ? (
              <BarList
                items={topCategories.map(([category, count]) => ({
                  key: category,
                  label: category,
                  title: category,
                  count,
                  percent:
                    totalRequests > 0 ? (count / totalRequests) * 100 : 0,
                }))}
              />
            ) : (
              <EmptyState height="h-20">
                {t('realtime_metrics.no_top_data')}
              </EmptyState>
            )}
          </div>
        )}
        {appKey &&
          (filteredChartData.length > 0 ? (
            <AsyncLine {...lineConfig} />
          ) : (
            <div className="h-60 flex items-center justify-center text-gray-400">
              {t('realtime_metrics.no_data')}
            </div>
          ))}
      </Spin>
      <div className="mt-3 text-xs text-gray-400">
        {t('app_insights.series_footnote')}
      </div>
    </Card>
  );
};
