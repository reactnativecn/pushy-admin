import type { TFunction } from 'i18next';
import { lazy, type ReactNode, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusText, type StatusTone } from '@/components/status-text';
import type { ObservationWindow } from '@/pages/app-insights/types';
import { formatInteger, formatPercent } from '@/utils/format';
import {
  type ConcentrationDimension,
  type DependencyChange,
  type FatalIssue,
  type Finding,
  findingKey,
  type FindingSeverity,
  isUnchecked,
  readFindings,
  type RollbackDiagnosisVersion,
} from './version-health-diagnosis.logic';

// json-diff-kit is only needed once a dependency difference is opened
const DepsDiff = lazy(() =>
  import('@/pages/manage/components/deps-diff').then((m) => ({
    default: m.DepsDiff,
  })),
);

const SEVERITY_TONE: Record<FindingSeverity, StatusTone> = {
  error: 'error',
  warning: 'warning',
  info: 'neutral',
};

const DIMENSION_LABEL_KEY: Record<ConcentrationDimension, string> = {
  package: 'version_health.cause_dimension_package',
  os: 'version_health.cause_dimension_os',
};

const DependencyChanges = ({
  changes,
  total,
}: {
  changes: DependencyChange[];
  total: number;
}) => {
  const { t } = useTranslation();
  const { oldDeps, newDeps } = useMemo(() => {
    const side = (key: 'packageVersion' | 'bundleVersion') =>
      Object.fromEntries(
        changes.flatMap((item) => {
          const version = item[key];
          return version === null ? [] : [[item.name, version]];
        }),
      );
    return { oldDeps: side('packageVersion'), newDeps: side('bundleVersion') };
  }, [changes]);
  return (
    <div className="max-w-3xl">
      <div className="mb-1 flex text-text-tertiary text-xs">
        <span className="flex-1">{t('version_health.cause_deps_package')}</span>
        <span className="flex-1">{t('version_health.cause_deps_bundle')}</span>
      </div>
      <Suspense fallback={null}>
        <DepsDiff oldDeps={oldDeps} newDeps={newDeps} />
      </Suspense>
      {total > changes.length && (
        <div className="mt-1 text-text-tertiary text-xs">
          {t('version_health.cause_more', {
            count: total - changes.length,
          })}
        </div>
      )}
    </div>
  );
};

const FatalIssues = ({
  issues,
  total,
  totalIsMinimum,
  onOpenIssue,
}: {
  issues: FatalIssue[];
  total: number;
  totalIsMinimum: boolean;
  /** Absent when the app, and with it the error details, cannot be opened */
  onOpenIssue?: (issueId: number) => void;
}) => {
  const { t } = useTranslation();
  const count = total - issues.length;
  const more =
    count > 0
      ? totalIsMinimum
        ? t('version_health.cause_more_at_least', { count })
        : t('version_health.cause_more', { count })
      : totalIsMinimum
        ? t('version_health.cause_js_maybe_more')
        : null;
  return (
    <>
      <ul className="m-0 list-none space-y-1 p-0">
        {issues.map((issue) => {
          const label = issue.message
            ? `${issue.errorName}: ${issue.message}`
            : issue.errorName;
          return (
            <li key={issue.id} className="flex max-w-3xl items-baseline gap-2">
              {onOpenIssue ? (
                <button
                  type="button"
                  title={label}
                  onClick={() => onOpenIssue(issue.id)}
                  className="min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-primary hover:underline"
                >
                  {label}
                </button>
              ) : (
                <span className="min-w-0 truncate" title={label}>
                  {label}
                </span>
              )}
              <span className="shrink-0 text-text-tertiary text-xs tabular-nums">
                {t('version_health.error_total', { count: issue.count })}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-1 text-text-tertiary text-xs">
        {t('version_health.cause_js_counts')}
        {more && ` ${more}`}
      </div>
    </>
  );
};

interface FindingText {
  title: string;
  summary: string;
  evidence?: ReactNode;
  next: string;
}

const describeFinding = (
  finding: Finding,
  t: TFunction,
  onOpenIssue?: (issueId: number) => void,
): FindingText => {
  switch (finding.code) {
    case 'SDK_FALSE_ROLLBACK':
      return {
        title: t('version_health.cause_sdk_title'),
        summary: t('version_health.cause_sdk_summary', finding.params),
        evidence: t('version_health.cause_sdk_evidence', finding.params),
        next: t('version_health.cause_sdk_next', finding.params),
      };
    case 'BUNDLE_FOR_OTHER_PACKAGE': {
      const { bundleBytecode, packageBytecode, bundleRN, packageRN } =
        finding.params;
      return {
        title: t('version_health.cause_bundle_title'),
        summary: t('version_health.cause_bundle_summary'),
        evidence: (
          <>
            {bundleRN !== null && packageRN !== null && (
              <div>
                {t('version_health.cause_bundle_rn', { bundleRN, packageRN })}
              </div>
            )}
            {bundleBytecode !== null && packageBytecode !== null && (
              <div>
                {t('version_health.cause_bundle_bytecode', {
                  bundleBytecode,
                  packageBytecode,
                })}
              </div>
            )}
          </>
        ),
        next: t('version_health.cause_bundle_next'),
      };
    }
    case 'CONCENTRATED': {
      const { dimension, value, rates, comparedWith } = finding.params;
      const scope = { dimension: t(DIMENSION_LABEL_KEY[dimension]), value };
      return {
        title: t('version_health.cause_concentrated_title'),
        summary: comparedWith
          ? t('version_health.cause_concentrated_summary_one', {
              value,
              comparedWith,
            })
          : t('version_health.cause_concentrated_summary', scope),
        evidence:
          rates &&
          (comparedWith
            ? t('version_health.cause_concentrated_rates_one', {
                value,
                comparedWith,
                here: formatPercent(rates.here),
                elsewhere: formatPercent(rates.elsewhere),
              })
            : t('version_health.cause_concentrated_rates', {
                here: formatPercent(rates.here),
                elsewhere: formatPercent(rates.elsewhere),
              })),
        next: t('version_health.cause_concentrated_next', scope),
      };
    }
    case 'NATIVE_DEPS_CHANGED':
      return {
        title: t('version_health.cause_deps_title'),
        summary: t('version_health.cause_deps_summary', {
          count: finding.params.total,
        }),
        evidence: <DependencyChanges {...finding.params} />,
        next: t('version_health.cause_deps_next'),
      };
    case 'JS_FATAL_ERRORS':
      return {
        title: t('version_health.cause_js_title'),
        summary: t('version_health.cause_js_summary'),
        evidence: <FatalIssues {...finding.params} onOpenIssue={onOpenIssue} />,
        next: t('version_health.cause_js_next'),
      };
    case 'JS_ERRORS_NOT_FULLY_CHECKED':
      return {
        title: t('version_health.cause_js_partial_title'),
        summary: t('version_health.cause_js_partial_summary', {
          checked: formatInteger(finding.params.checked),
        }),
        next: t('version_health.cause_js_partial_next'),
      };
    case 'JS_ERRORS_NOT_READ':
      return {
        title: t('version_health.cause_js_unread_title'),
        summary: t('version_health.cause_js_unread_summary'),
        next: t('version_health.cause_js_unread_next'),
      };
    case 'NO_JS_ERROR_RECEIVED':
      return {
        title: t('version_health.cause_no_js_title'),
        summary: t('version_health.cause_no_js_summary'),
        next: t('version_health.cause_no_js_next'),
      };
  }
};

/** The "possible causes" of one table row: what was observed and what to try */
export const RollbackCauses = ({
  diagnoses,
  window,
  untilToday,
  onOpenIssue,
}: {
  diagnoses: RollbackDiagnosisVersion[];
  window?: ObservationWindow | null;
  /** The selected range ended earlier, the diagnosis runs up to today */
  untilToday?: boolean;
  onOpenIssue?: (issueId: number) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-5 whitespace-normal py-2">
      {untilToday && <div>{t('version_health.cause_until_today')}</div>}
      {diagnoses.map((diagnosis) => {
        const findings = readFindings(diagnosis.findings);
        return (
          <section key={diagnosis.hash} className="space-y-4">
            <div className="text-text-tertiary text-xs">
              {diagnoses.length > 1 && (
                <span className="mr-2 font-mono">
                  {diagnosis.hash.slice(0, 8)}
                </span>
              )}
              {window &&
                `${t('app_insights.window_exact', {
                  timezone: window.timezone,
                  start: window.startDate,
                  end: window.endDate,
                })} · `}
              {t('version_health.cause_counts', {
                rollbacks: formatInteger(diagnosis.rollbacks),
                activations: formatInteger(diagnosis.activations),
              })}
            </div>
            {findings.length === 0 && (
              <div>{t('version_health.cause_none')}</div>
            )}
            {findings.map((finding) => {
              const content = describeFinding(finding, t, onOpenIssue);
              return (
                <div key={findingKey(finding)} data-testid="rollback-cause">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <StatusText tone={SEVERITY_TONE[finding.severity]}>
                      <span className="whitespace-normal font-medium">
                        {content.title}
                      </span>
                    </StatusText>
                    {!isUnchecked(finding) && (
                      <span className="text-text-tertiary text-xs">
                        {finding.certainty === 'likely'
                          ? t('version_health.cause_likely')
                          : t('version_health.cause_possible')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 space-y-1 pl-3.5">
                    <div className="max-w-3xl">{content.summary}</div>
                    {content.evidence && (
                      <div className="text-text-secondary tabular-nums">
                        {content.evidence}
                      </div>
                    )}
                    <div className="max-w-3xl">
                      <span className="text-text-tertiary">
                        {t('version_health.cause_next_label')}
                      </span>
                      {content.next}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
};
