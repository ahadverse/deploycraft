import { AnalyticsPageContent } from './analytics-page';

export type * from './types';
export { AccountUsage } from './account-usage';
export { ProjectUsage } from './usage-tiles';
export { AnalyticsPageContent };

export function AnalyticsPage() {
  return <AnalyticsPageContent />;
}
