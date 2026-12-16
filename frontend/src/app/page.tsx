import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Skeleton,
} from '@deploycraft/ui';

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-muted-foreground text-sm">
          UI kit, layout, theme and Cmd+K are ready for the team.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Projects</CardTitle>
            <CardDescription>Connected repositories</CardDescription>
          </CardHeader>
          <CardContent>
            <Badge variant="secondary">Coming in Sprint 3</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Deployments</CardTitle>
            <CardDescription>Latest build status</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Search</CardTitle>
            <CardDescription>Press Ctrl+K anywhere</CardDescription>
          </CardHeader>
          <CardContent>
            <Input placeholder="Project name…" />
          </CardContent>
        </Card>
      </div>
      <EmptyState
        title="No projects yet"
        description="Create your first project to start deploying."
        action={<Button>Create project</Button>}
      />
    </div>
  );
}
