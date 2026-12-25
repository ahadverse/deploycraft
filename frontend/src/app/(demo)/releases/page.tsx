import { Suspense } from 'react';
import { ReleasesPage } from '@/features/releases';

// The page reads its filters from the URL (useSearchParams), so it renders on the client.
export default function Page() {
  return (
    <Suspense>
      <ReleasesPage />
    </Suspense>
  );
}
