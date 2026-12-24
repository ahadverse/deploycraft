import { ProjectSettings } from '@/features/projects';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectSettings id={Number(id)} />;
}
