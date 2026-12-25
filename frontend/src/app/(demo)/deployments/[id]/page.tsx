import { Suspense } from 'react';
import { DeploymentDetail } from '@/features/deployments';

type Params = { params: Promise<{ id: string }> };

// The id is request data: it is read inside Suspense so the rest of the page can prerender.
async function Content({ params }: Params) {
  const { id } = await params;
  return <DeploymentDetail id={Number(id)} />;
}

export default function Page({ params }: Params) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}
