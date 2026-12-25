'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Skeleton,
} from '@deploycraft/ui';
import { ApiRequestError } from '@deploycraft/api-client';
import { Link2, RefreshCw, Settings2 } from 'lucide-react';
import {
  createProject,
  getGithubInstallUrl,
  getMe,
  githubConnectHref,
  listGithubRepos,
  type CreateProjectInput,
  type GithubRepo,
} from './api';

export function ProjectNewForm() {
  const router = useRouter();

  // Importing needs a linked GitHub account: someone who signed in with Google connects it first.
  const me = useQuery({ queryKey: ['me'], queryFn: getMe });
  const githubLinked = me.data ? me.data.githubId !== null : undefined;
  const readOnly = Boolean(me.data?.impersonatedBy);

  // Repo list
  const reposQuery = useQuery({
    queryKey: ['github-repos'],
    queryFn: listGithubRepos,
    enabled: githubLinked === true,
    retry: false,
    meta: { inlineError: true },
  });
  // The App's install page: to install it, or to give it more repositories.
  const installQuery = useQuery({
    queryKey: ['github-install-url'],
    queryFn: getGithubInstallUrl,
    enabled: githubLinked === true,
    staleTime: Infinity,
    retry: false,
    meta: { inlineError: true },
  });
  const installUrl = installQuery.data?.url;
  const notInstalled =
    reposQuery.error instanceof ApiRequestError && reposQuery.error.code === 'GITHUB_APP_NOT_INSTALLED';

  const [search, setSearch] = useState('');
  const [selectedRepo, setSelectedRepo] = useState<GithubRepo | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('main');
  const [framework, setFramework] = useState('');
  const [installCommand, setInstallCommand] = useState('');
  const [buildCommand, setBuildCommand] = useState('');
  const [outputDirectory, setOutputDirectory] = useState('');
  const [rootDirectory, setRootDirectory] = useState('');
  const [nodeVersion, setNodeVersion] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredRepos = useMemo(() => {
    const repos = reposQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter((r) => r.fullName.toLowerCase().includes(q));
  }, [reposQuery.data, search]);

  const selectRepo = (repo: GithubRepo) => {
    setSelectedRepo(repo);
    const namePart = repo.fullName.split('/')[1] ?? repo.fullName;
    setName(namePart);
    setDefaultBranch(repo.defaultBranch || 'main');
    setFormError(null);
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateProjectInput) => createProject(payload),
    onSuccess: (result) => {
      // apiFetch হয় unwrapped Project দেয়, নয়তো { data: Project } — দুটোই handle করি
      const anyResult = result as unknown as { id?: number; data?: { id?: number } };
      const projectId = anyResult.id ?? anyResult.data?.id;
      if (projectId) {
        router.push(`/projects/${projectId}`);
      } else {
        router.push('/projects');
      }
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to create project';
      setFormError(message);
    },
  });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedRepo) {
      setFormError('Please pick a repository first.');
      return;
    }
    if (!name.trim()) {
      setFormError('Project name is required.');
      return;
    }
    if (!defaultBranch.trim()) {
      setFormError('Default branch is required.');
      return;
    }

    const payload: CreateProjectInput = {
      name: name.trim(),
      repoFullName: selectedRepo.fullName,
      defaultBranch: defaultBranch.trim(),
      framework: framework.trim() || null,
      installCommand: installCommand.trim() || null,
      buildCommand: buildCommand.trim() || null,
      outputDirectory: outputDirectory.trim() || null,
      rootDirectory: rootDirectory.trim() || null,
      nodeVersion: nodeVersion.trim() || null,
      envVars: [],
    };

    createMutation.mutate(payload);
  };

  // Repo list section states
  let repoListSection: React.ReactNode;
  if (me.isPending) {
    repoListSection = <Skeleton className="h-24 w-full" />;
  } else if (me.isError) {
    repoListSection = <p className="text-sm text-destructive">{me.error.message}</p>;
  } else if (githubLinked === false) {
    repoListSection = (
      <div className="flex flex-col items-start gap-3 rounded-md border border-dashed p-4 text-sm">
        <div className="space-y-1">
          <p className="font-medium">Connect GitHub to import a repository</p>
          <p className="text-muted-foreground">
            You signed in without GitHub. Link your GitHub account once; you keep signing in the way
            you do now.
          </p>
        </div>
        {readOnly ? (
          <p className="text-muted-foreground">Not available while viewing as this user.</p>
        ) : (
          <Button render={<a href={githubConnectHref('/projects/new')} />}>
            <Link2 />
            Connect GitHub
          </Button>
        )}
      </div>
    );
  } else if (reposQuery.isLoading) {
    repoListSection = (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  } else if (notInstalled) {
    repoListSection = (
      <div className="flex flex-col items-start gap-3 rounded-md border border-dashed p-4 text-sm">
        <div className="space-y-1">
          <p className="font-medium">Install the DeployCraft GitHub App</p>
          <p className="text-muted-foreground">
            It lets DeployCraft read the repositories you choose, and nothing else. GitHub brings you
            back here when it is done.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {installUrl && (
            <Button render={<a href={installUrl} />}>
              <Link2 />
              Install GitHub App
            </Button>
          )}
          <Button variant="outline" disabled={reposQuery.isFetching} onClick={() => void reposQuery.refetch()}>
            <RefreshCw className={reposQuery.isFetching ? 'animate-spin' : undefined} />
            I installed it
          </Button>
        </div>
      </div>
    );
  } else if (reposQuery.isError) {
    repoListSection = (
      <div className="space-y-2 text-sm">
        <p className="text-destructive">
          Could not load repositories:{' '}
          {reposQuery.error instanceof Error ? reposQuery.error.message : 'Unknown error'}
        </p>
        <Button onClick={() => void reposQuery.refetch()}>Retry</Button>
      </div>
    );
  } else if ((reposQuery.data ?? []).length === 0) {
    repoListSection = (
      <div className="flex flex-col items-start gap-3 text-sm">
        <p className="text-muted-foreground">
          The GitHub App cannot see any repository yet. Choose which ones it may read.
        </p>
        {installUrl && (
          <Button variant="outline" render={<a href={installUrl} />}>
            <Settings2 />
            Choose repositories
          </Button>
        )}
      </div>
    );
  } else if (filteredRepos.length === 0) {
    repoListSection = (
      <p className="text-sm text-muted-foreground">No repositories match your search.</p>
    );
  } else {
    repoListSection = (
      <div className="max-h-72 overflow-y-auto rounded-md border">
        {filteredRepos.map((repo) => {
          const isSelected = selectedRepo?.fullName === repo.fullName;
          return (
            <button
              key={repo.id}
              type="button"
              onClick={() => selectRepo(repo)}
              className={`flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted ${
                isSelected ? 'bg-muted' : ''
              }`}
            >
              <span className="truncate font-medium">{repo.fullName}</span>
              <span className="flex items-center gap-2">
                {repo.private && <Badge variant="secondary">private</Badge>}
                <span className="text-xs text-muted-foreground">{repo.defaultBranch}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">New project</h1>
        <p className="text-sm text-muted-foreground">
          Pick a GitHub repository, then confirm the build settings.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-3 p-6">
          <h2 className="text-lg font-semibold">1. Repository</h2>
          {githubLinked && !notInstalled && (
            <Input
              placeholder="Search repositories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}
          {repoListSection}
          {installUrl && (reposQuery.data?.length ?? 0) > 0 && (
            <p className="text-xs text-muted-foreground">
              Missing a repository?{' '}
              <a className="underline" href={installUrl}>
                Give the GitHub App access to it
              </a>
              .
            </p>
          )}
          {selectedRepo && (
            <p className="text-sm text-muted-foreground">
              Selected: <span className="font-medium text-foreground">{selectedRepo.fullName}</span>
            </p>
          )}
        </CardContent>
      </Card>

      {selectedRepo && (
        <form onSubmit={handleSubmit}>
          <Card>
            <CardContent className="space-y-4 p-6">
              <h2 className="text-lg font-semibold">2. Project settings</h2>

              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="defaultBranch">Default branch</Label>
                <Input
                  id="defaultBranch"
                  value={defaultBranch}
                  onChange={(e) => setDefaultBranch(e.target.value)}
                  required
                />
              </div>

              <div>
                <p className="text-sm font-medium">Optional build settings</p>
                <p className="text-xs text-muted-foreground">Leave blank to use defaults.</p>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="framework">Framework</Label>
                  <Input
                    id="framework"
                    placeholder="next, vite, astro…"
                    value={framework}
                    onChange={(e) => setFramework(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="nodeVersion">Node version</Label>
                  <Input
                    id="nodeVersion"
                    placeholder="20"
                    value={nodeVersion}
                    onChange={(e) => setNodeVersion(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="installCommand">Install command</Label>
                  <Input
                    id="installCommand"
                    placeholder="npm ci"
                    value={installCommand}
                    onChange={(e) => setInstallCommand(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="buildCommand">Build command</Label>
                  <Input
                    id="buildCommand"
                    placeholder="npm run build"
                    value={buildCommand}
                    onChange={(e) => setBuildCommand(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="outputDirectory">Output directory</Label>
                  <Input
                    id="outputDirectory"
                    placeholder="dist"
                    value={outputDirectory}
                    onChange={(e) => setOutputDirectory(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="rootDirectory">Root directory</Label>
                  <Input
                    id="rootDirectory"
                    placeholder="apps/web"
                    value={rootDirectory}
                    onChange={(e) => setRootDirectory(e.target.value)}
                  />
                </div>
              </div>

              {formError && <p className="text-sm text-destructive">{formError}</p>}

              <div className="flex gap-2">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating…' : 'Create project'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push('/projects')}
                  disabled={createMutation.isPending}
                >
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  );
}