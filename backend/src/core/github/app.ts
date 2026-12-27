import { App } from '@octokit/app';
import { config } from '@/core/config';
import { AppError, badRequest } from '@/core/errors/app-error';

// T08: the GitHub App, which gives repo access. Login uses a separate OAuth App (modules/auth).
let app: App | undefined;

function githubApp(): App {
  if (!app) {
    const { GITHUB_APP_ID: appId, GITHUB_APP_PRIVATE_KEY: privateKey } = config;
    if (!appId || !privateKey) {
      throw new AppError(503, 'GITHUB_APP_NOT_CONFIGURED', 'GitHub App is not configured');
    }
    // .env files often keep the key on one line with literal \n.
    app = new App({ appId, privateKey: privateKey.replaceAll('\\n', '\n') });
  }
  return app;
}

/** A token for one installation, valid for an hour: cloning, commit status. Octokit caches it. */
export async function getInstallationToken(installationId: number): Promise<string> {
  const auth = (await githubApp().octokit.auth({ type: 'installation', installationId })) as {
    token: string;
  };
  return auth.token;
}

/** For work that no webhook started (manual deploy): which installation covers this repo? */
export async function getRepoInstallationId(repoFullName: string): Promise<number> {
  const [owner = '', repo = ''] = repoFullName.split('/');
  const { data } = await githubApp().octokit.request('GET /repos/{owner}/{repo}/installation', {
    owner,
    repo,
  });
  return data.id;
}
let installUrl: string | undefined;

/** Where a user installs the App, or changes which repositories it may read (same page). */
export async function getAppInstallUrl(): Promise<string> {
  if (!installUrl) {
    const { data } = await githubApp().octokit.request('GET /app');
    if (!data?.slug) throw new AppError(502, 'GITHUB_API_ERROR', 'Could not read the GitHub App');
    installUrl = `https://github.com/apps/${data.slug}/installations/new`;
  }
  return installUrl;
}

/** Finds the GitHub App installation that belongs to this GitHub user (by githubId). */
export async function getUserInstallationId(githubId: number): Promise<number | null> {
  const { data } = await githubApp().octokit.request('GET /app/installations');
  const inst = data.find((i) => i.account && i.account.id === githubId);
  return inst ? inst.id : null;
}

const REPOS_PER_PAGE = 100;

interface RepoPage {
  total_count: number;
  repositories: Array<{
    id: number;
    full_name: string;
    private: boolean;
    default_branch: string;
  }>;
}

/** Lists every repository the App can access under an installation. */
export async function listInstallationRepos(installationId: number) {
  const token = await getInstallationToken(installationId);
  const fetchPage = async (page: number) => {
    const res = await fetch(
      `https://api.github.com/installation/repositories?per_page=${REPOS_PER_PAGE}&page=${page}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
        },
      },
    );
    if (!res.ok) {
      throw new AppError(502, 'GITHUB_API_ERROR', 'Failed to list GitHub repositories');
    }
    return (await res.json()) as RepoPage;
  };

  // GitHub gives one page at a time; the first says how many there are in all.
  const first = await fetchPage(1);
  const pages = Math.ceil(first.total_count / REPOS_PER_PAGE);
  const rest = await Promise.all(
    Array.from({ length: Math.max(pages - 1, 0) }, (_, index) => fetchPage(index + 2)),
  );

  return [first, ...rest]
    .flatMap((page) => page.repositories)
    .map((r) => ({
      id: String(r.id),
      fullName: r.full_name,
      private: r.private,
      defaultBranch: r.default_branch,
    }));
}

/** A token that can read this repo, for work that no webhook started. */
export async function getRepoToken(repoFullName: string): Promise<string> {
  let installationId: number;
  try {
    installationId = await getRepoInstallationId(repoFullName);
  } catch (error) {
    if ((error as { status?: number }).status !== 404) throw error;
    throw badRequest(`The GitHub App is not installed on "${repoFullName}"`);
  }
  return getInstallationToken(installationId);
}

/** The commit a branch name or SHA points at, or null when the repo has no such ref. */
export async function getCommit(repoFullName: string, ref: string) {
  const token = await getRepoToken(repoFullName);
  const path = ref.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`https://api.github.com/repos/${repoFullName}/commits/${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
  });
  if (res.status === 404 || res.status === 422) return null;
  if (!res.ok) throw new AppError(502, 'GITHUB_API_ERROR', 'Failed to read the commit from GitHub');

  const data = (await res.json()) as {
    sha: string;
    commit: {
      message: string;
      author: { name: string } | null;
      committer: { date: string } | null;
    };
  };
  return {
    sha: data.sha,
    message: data.commit.message,
    author: data.commit.author?.name ?? null,
    committedAt: data.commit.committer?.date ? new Date(data.commit.committer.date) : null,
  };
}

/** What GitHub says about a repository, or null when the App cannot see it. */
export async function getRepository(repoFullName: string) {
  let installationId: number;
  try {
    installationId = await getRepoInstallationId(repoFullName);
  } catch (error) {
    if ((error as { status?: number }).status === 404) return null;
    throw error;
  }
  const token = await getInstallationToken(installationId);
  const res = await fetch(`https://api.github.com/repos/${repoFullName}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new AppError(502, 'GITHUB_API_ERROR', 'Failed to read the repository');

  const data = (await res.json()) as { id: number; private: boolean; owner: { id: number } };
  return { id: data.id, private: data.private, ownerId: data.owner.id };
}
