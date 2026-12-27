import { Button } from '@deploycraft/ui';
import { GitPullRequest, Rocket } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { DeploymentHistory } from './deployment-history';

export type * from './types';
export { createDeployment, listDeployments } from './api';
export { RUNNING_STATUSES } from './format';
export { DeploymentHistory } from './deployment-history';
export { DeploymentDetail } from './deployment-detail';
export { PreviewDeploymentsPage } from './previews-page';

export function DeploymentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        icon={Rocket}
        title="Deployments"
        description="Every deployment of your projects, newest first."
        actions={
          <Button variant="outline" render={<Link href="/deployments/previews" />}>
            <GitPullRequest />
            Preview deployments
          </Button>
        }
      />
      <DeploymentHistory />
    </div>
  );
}
