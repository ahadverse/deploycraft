import { ProjectDetail } from '@/features/projects';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectDetail id={Number(id)} />;
}