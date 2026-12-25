import { Button } from '@deploycraft/ui';
import Link from 'next/link';
import { DeploymentHistory } from './deployment-history';

export type * from './types';
export { DeploymentHistory } from './deployment-history';
export { DeploymentDetail } from './deployment-detail';
export { PreviewDeploymentsPage } from './previews-page';
export { statusVariant } from './format';

export function DeploymentsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Deployments</h1>
          <p className="text-sm text-muted-foreground">Deployment history for your projects.</p>
        </div>
        <Button variant="outline" render={<Link href="/deployments/previews" />}>
          Preview deployments
        </Button>
      </div>
      <DeploymentHistory />
    </div>
  );
}
