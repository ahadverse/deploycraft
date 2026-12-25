import { Suspense } from 'react';
import { AnalyticsPage } from '@/features/analytics';

// The page reads its filters from the URL (useSearchParams), so it renders on the client.
export default function Page() {
  return (
    <Suspense>
      <AnalyticsPage />
    </Suspense>
  );
}
