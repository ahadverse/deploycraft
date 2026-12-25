import { Suspense } from 'react';
import { PreviewDeploymentsPage } from '@/features/deployments';

// The project and page are read from the URL (useSearchParams), so it renders on the client.
export default function Page() {
  return (
    <Suspense>
      <PreviewDeploymentsPage />
    </Suspense>
  );
}
