import { Suspense } from 'react';
import { IncidentsPage } from '@/features/incidents';

// The page reads its filters from the URL (useSearchParams), so it renders on the client.
export default function Page() {
  return (
    <Suspense>
      <IncidentsPage />
    </Suspense>
  );
}
