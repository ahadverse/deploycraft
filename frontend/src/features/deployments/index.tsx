import { DeploymentHistory } from './deployment-history';

export type * from './types';
export { DeploymentHistory } from './deployment-history';
export { DeploymentDetail } from './deployment-detail';
export { statusVariant } from './format';

export function DeploymentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Deployments</h1>
        <p className="text-sm text-muted-foreground">Deployment history for your projects.</p>
      </div>
      <DeploymentHistory />
    </div>
  );
}
