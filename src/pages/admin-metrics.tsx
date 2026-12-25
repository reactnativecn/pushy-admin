import { useQuery } from '@tanstack/react-query';
import { Card, DatePicker, Segmented, Select, Spin, Tabs } from 'antd';
import type { Dayjs } from 'dayjs';
import { useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { AsyncLine } from '@/components/lazy-chart';
import { PageContainer } from '@/components/page-container';
import { Stat, StatGroup } from '@/components/stat-group';
import { RANGE_PRESET_LABEL_KEY } from '@/constants/i18n-keys';
import { adminApi } from '@/services/admin-api';
import { api } from '@/services/api';
import { buildTimeSeriesLineConfig, getRangePresets } from '@/utils/charts';
import { patchSearchParams } from '@/utils/helper';
import {
  aggregateSeries,
  attachSharePercent,
  buildLegendDefaults,
  buildTotalSeries,
} from '@/utils/metrics';
import { metricsKeys } from '@/utils/query-keys';
import { formatRegion } from '@/utils/region';
import { useThemeMode } from '@/utils/theme-mode';
import {
  buildChartPoints,
  buildDistributionPoints,
  createDefaultDateRange,
  type DailyDistributionRow,
  type DistributionPoint,
  formatDistributionTooltip,
  formatTooltipItem,
  getCategoryPrefix,
  getDistributionCategoryOrder,
  getMetricsTotal,
  getModeLabels,
  metricKeyOptions,
  type MetricMode,
  parseDateRange,
  parseKeyPrefix,
  parseMetricsTab,
  parseMode,
  TOTAL_SERIES_LABEL,
} from './admin-metrics.logic';
import { UNKNOWN_REGION } from './app-insights/geo.logic';
import { BarList } from './app-insights/shared';

const { RangePicker } = DatePicker;
const DISTRIBUTION_DAYS = 30;

const DistributionPanel = ({
  rows,
  loading,
  labelOf,
}: {
  rows: DailyDistributionRow[] | undefined;
  loading: boolean;
  labelOf?: (category: string) => string;
}) => {
  const { t } = useTranslation();
  const { isDark } = useThemeMode();
  const legendValuesRef = useRef<string[]>([]);
  const points = useMemo(
    () => buildDistributionPoints(rows, labelOf),
    [rows, labelOf],
  );
  const sortedCategories = useMemo(
    () => getDistributionCategoryOrder(points),
    [points],
  );
  const { defaultLegendValues, colorDomain } = useMemo(
    () => buildLegendDefaults(sortedCategories),
    [sortedCategories],
  );
  legendValuesRef.current = defaultLegendValues;

  const lineConfig = buildTimeSeriesLineConfig<DistributionPoint>({
    data: points,
    isDark,
    height: 480,
    xTitle: t('admin_metrics.time'),
    yTitle: t('admin_metrics.share_percent'),
    axisTimeFormat: 'MM/DD',
    tooltipTimeFormat: 'MM/DD',
    formatTooltipValue: formatDistributionTooltip,
    colorDomain,
    legendValuesRef,
  });

  return (
    <Spin spinning={loading}>
      <div className="mb-4 text-sm text-gray-500">
        {t('admin_metrics.distribution_hint')}
      </div>
      <Card size="small">
        {points.length > 0 ? (
          <AsyncLine {...lineConfig} />
        ) : (
          <div className="flex h-80 items-center justify-center text-gray-400">
            {t('admin_metrics.no_data')}
          </div>
        )}
      </Card>
    </Spin>
  );
};

export const Component = () => {
  const { t, i18n } = useTranslation();
  const { isDark } = useThemeMode();
  const [searchParams, setSearchParams] = useSearchParams();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const regionLabel = useCallback(
    (region: string) =>
      region === UNKNOWN_REGION
        ? t('realtime_metrics.geo_unknown')
        : formatRegion(region, language),
    [t, language],
  );
  const legendValuesRef = useRef<string[]>([]);
  const defaultRangeRef = useRef<[Dayjs, Dayjs] | null>(null);
  defaultRangeRef.current ??= createDefaultDateRange();

  const activeTab = parseMetricsTab(searchParams.get('tab'));
  const mode = parseMode(searchParams.get('mode'));
  const selectedKeyPrefix = parseKeyPrefix(searchParams.get('prefix'));
  const [rangeStart, rangeEnd] = parseDateRange(
    searchParams,
    defaultRangeRef.current,
  );
  const startDate = rangeStart.toISOString();
  const endDate = rangeEnd.toISOString();
  const modeLabels = getModeLabels(t);

  const { data: pvMetrics, isLoading: isLoadingPv } = useQuery({
    queryKey: metricsKeys.global(startDate, endDate, 'pv'),
    queryFn: () =>
      api.getGlobalMetrics({ start: startDate, end: endDate, mode: 'pv' }),
    enabled: activeTab === 'requests',
  });
  const { data: uvMetrics, isLoading: isLoadingUv } = useQuery({
    queryKey: metricsKeys.global(startDate, endDate, 'uv'),
    queryFn: () =>
      api.getGlobalMetrics({ start: startDate, end: endDate, mode: 'uv' }),
    enabled: activeTab === 'requests',
  });
  const customerRegions = useQuery({
    queryKey: metricsKeys.customerRegions(DISTRIBUTION_DAYS),
    queryFn: () => adminApi.getAnalyticsOverview(DISTRIBUTION_DAYS),
    enabled: activeTab === 'request-regions',
  });
  const writeRegions = useQuery({
    queryKey: metricsKeys.writeOperations('region', DISTRIBUTION_DAYS),
    queryFn: () =>
      adminApi.getWriteOperationAnalytics('region', DISTRIBUTION_DAYS),
    enabled: activeTab === 'write-regions',
  });
  const writeClients = useQuery({
    queryKey: metricsKeys.writeOperations('client', DISTRIBUTION_DAYS),
    queryFn: () =>
      adminApi.getWriteOperationAnalytics('client', DISTRIBUTION_DAYS),
    enabled: activeTab === 'write-clients',
  });
  const customerRegionRows = useMemo<DailyDistributionRow[]>(
    () =>
      (customerRegions.data?.data || []).map((day) => ({
        date: day.date,
        values: day.countries,
      })),
    [customerRegions.data],
  );

  const metricsData = mode === 'pv' ? pvMetrics : uvMetrics;
  const isChartLoading = mode === 'pv' ? isLoadingPv : isLoadingUv;
  const chartData = useMemo(() => buildChartPoints(metricsData), [metricsData]);
  const prefixFilteredChartData = useMemo(
    () =>
      attachSharePercent(
        chartData.filter(
          (point) => getCategoryPrefix(point.category) === selectedKeyPrefix,
        ),
      ),
    [chartData, selectedKeyPrefix],
  );
  const {
    sortedCategories,
    topCategories,
    total: displayTotal,
  } = useMemo(
    () => aggregateSeries(prefixFilteredChartData),
    [prefixFilteredChartData],
  );
  const totalSeriesData = useMemo(
    () => buildTotalSeries(prefixFilteredChartData, TOTAL_SERIES_LABEL),
    [prefixFilteredChartData],
  );
  const { defaultLegendValues, colorDomain } = useMemo(
    () =>
      buildLegendDefaults(sortedCategories, {
        totalLabel: totalSeriesData.length ? TOTAL_SERIES_LABEL : undefined,
      }),
    [sortedCategories, totalSeriesData],
  );
  const lineData = useMemo(
    () => [...prefixFilteredChartData, ...totalSeriesData],
    [prefixFilteredChartData, totalSeriesData],
  );
  legendValuesRef.current = defaultLegendValues;

  const totalPv = useMemo(() => getMetricsTotal(pvMetrics), [pvMetrics]);
  const totalUv = useMemo(() => getMetricsTotal(uvMetrics), [uvMetrics]);
  const lineConfig = buildTimeSeriesLineConfig({
    data: lineData,
    isDark,
    height: 480,
    xTitle: t('admin_metrics.time'),
    yTitle: modeLabels[mode],
    formatTooltipValue: formatTooltipItem,
    colorDomain,
    legendValuesRef,
  });

  const handleDateChange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    patchSearchParams(setSearchParams, {
      start: dates?.[0] ? dates[0].toISOString() : undefined,
      end: dates?.[1] ? dates[1].toISOString() : undefined,
    });
  };

  const requestOverview = (
    <>
      <div className="mb-4 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <Segmented<MetricMode>
          className="self-start md:self-auto"
          value={mode}
          onChange={(value) =>
            patchSearchParams(setSearchParams, { mode: value })
          }
          options={[
            { value: 'pv', label: t('admin_metrics.mode_requests') },
            { value: 'uv', label: t('admin_metrics.mode_users') },
          ]}
        />
        <Select
          placeholder={t('admin_metrics.key_prefix')}
          showSearch
          optionFilterProp="label"
          value={selectedKeyPrefix}
          options={metricKeyOptions}
          onChange={(value) => {
            patchSearchParams(setSearchParams, { prefix: value });
          }}
          className="w-full md:w-40"
        />
        <RangePicker
          showTime
          value={[rangeStart, rangeEnd]}
          onChange={handleDateChange}
          className="w-full md:w-auto"
          presets={getRangePresets(t, RANGE_PRESET_LABEL_KEY.admin_metrics)}
        />
      </div>

      <Spin spinning={isChartLoading}>
        <StatGroup className="mb-4 grid-cols-2">
          <Stat
            label={t('admin_metrics.total_requests')}
            value={isLoadingPv ? '-' : totalPv.toLocaleString()}
          />
          <Stat
            label={t('admin_metrics.total_users')}
            value={isLoadingUv ? '-' : totalUv.toLocaleString()}
          />
        </StatGroup>
        <Card size="small" className="mb-4">
          {lineData.length > 0 ? (
            <AsyncLine {...lineConfig} />
          ) : (
            <div className="flex h-80 items-center justify-center text-gray-400">
              {t('admin_metrics.no_data')}
            </div>
          )}
        </Card>
        {topCategories.length > 0 && (
          <Card title={t('admin_metrics.category_breakdown')} size="small">
            <BarList
              items={topCategories.map(([category, count]) => ({
                key: category,
                label: category,
                title: category,
                count,
                percent: displayTotal > 0 ? (count / displayTotal) * 100 : 0,
              }))}
            />
          </Card>
        )}
      </Spin>
    </>
  );

  return (
    <PageContainer
      title={t('admin_metrics.title')}
      description={t('admin_metrics.description')}
    >
      <Tabs
        activeKey={activeTab}
        onChange={(tab) => {
          patchSearchParams(setSearchParams, {
            tab: tab === 'requests' ? undefined : tab,
          });
        }}
        items={[
          {
            key: 'requests',
            label: t('admin_metrics.tab_requests'),
            children: requestOverview,
          },
          {
            key: 'request-regions',
            label: t('admin_metrics.tab_request_regions'),
            children: (
              <DistributionPanel
                rows={customerRegionRows}
                loading={customerRegions.isLoading}
                labelOf={regionLabel}
              />
            ),
          },
          {
            key: 'write-regions',
            label: t('admin_metrics.tab_write_regions'),
            children: (
              <DistributionPanel
                rows={writeRegions.data?.data}
                loading={writeRegions.isLoading}
                labelOf={regionLabel}
              />
            ),
          },
          {
            key: 'write-clients',
            label: t('admin_metrics.tab_write_clients'),
            children: (
              <DistributionPanel
                rows={writeClients.data?.data}
                loading={writeClients.isLoading}
              />
            ),
          },
        ]}
      />
    </PageContainer>
  );
};
