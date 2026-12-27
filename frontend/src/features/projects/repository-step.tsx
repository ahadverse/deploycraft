'use client';

import { ApiRequestError } from '@deploycraft/api-client';
import { Badge, Button, cn, Input, Skeleton } from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import { Check, Link2, RefreshCw, Settings2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  getGithubInstallUrl,
  getMe,
  githubConnectHref,
  listGithubRepos,
  type GithubRepo,
} from './api';

interface RepositoryStepProps {
  selected: GithubRepo | null;
  onSelect: (repo: GithubRepo) => void;
}

/** The first step of a new project: connect GitHub if needed, then pick a repository. */
export function RepositoryStep({ selected, onSelect }: RepositoryStepProps) {
  // Importing needs a linked GitHub account: someone who signed in with Google connects it first.
  const me = useQuery({ queryKey: ['me'], queryFn: getMe });
  const githubLinked = me.data ? me.data.githubId !== null : undefined;
  const readOnly = Boolean(me.data?.impersonatedBy);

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
    reposQuery.error instanceof ApiRequestError &&
    reposQuery.error.code === 'GITHUB_APP_NOT_INSTALLED';

  const [search, setSearch] = useState('');
  const filteredRepos = useMemo(() => {
    const repos = reposQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter((r) => r.fullName.toLowerCase().includes(q));
  }, [reposQuery.data, search]);

  if (me.isPending) return <Skeleton className="h-24 w-full" />;
  if (me.isError) return <p className="text-sm text-destructive">{me.error.message}</p>;

  if (!githubLinked) {
    return (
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
  }

  if (reposQuery.isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (notInstalled) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-md border border-dashed p-4 text-sm">
        <div className="space-y-1">
          <p className="font-medium">Install the DeployCraft GitHub App</p>
          <p className="text-muted-foreground">
            It lets DeployCraft read the repositories you choose, and nothing else. GitHub brings
            you back here when it is done.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {installUrl && (
            <Button render={<a href={installUrl} />}>
              <Link2 />
              Install GitHub App
            </Button>
          )}
          <Button
            variant="outline"
            disabled={reposQuery.isFetching}
            onClick={() => void reposQuery.refetch()}
          >
            <RefreshCw className={reposQuery.isFetching ? 'animate-spin' : undefined} />
            <span>I installed it</span>
          </Button>
        </div>
      </div>
    );
  }

  if (reposQuery.isError) {
    return (
      <div className="space-y-2 text-sm">
        <p className="text-destructive">Could not load repositories: {reposQuery.error.message}</p>
        <Button onClick={() => void reposQuery.refetch()}>Retry</Button>
      </div>
    );
  }

  if ((reposQuery.data ?? []).length === 0) {
    return (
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
  }

  return (
    <div className="space-y-3">
      <Input
        aria-label="Search repositories"
        placeholder="Search repositories..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {filteredRepos.length === 0 ? (
        <p className="text-sm text-muted-foreground">No repositories match your search.</p>
      ) : (
        <div className="max-h-72 overflow-y-auto rounded-md border">
          {filteredRepos.map((repo) => {
            const isSelected = selected?.id === repo.id;
            return (
              <button
                key={repo.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(repo)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted',
                  isSelected && 'bg-muted',
                )}
              >
                <span className="truncate font-medium">{repo.fullName}</span>
                <span className="flex shrink-0 items-center gap-2">
                  {repo.private && <Badge variant="secondary">private</Badge>}
                  <span className="text-xs text-muted-foreground">{repo.defaultBranch}</span>
                  {isSelected && <Check className="size-4 text-primary" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {installUrl && (
        <p className="text-xs text-muted-foreground">
          Missing a repository?{' '}
          <a className="underline" href={installUrl}>
            Give the GitHub App access to it
          </a>
          .
        </p>
      )}
      {selected && (
        <p className="text-sm break-words text-muted-foreground">
          Selected: <span className="font-medium text-foreground">{selected.fullName}</span>
        </p>
      )}
    </div>
  );
}
