import { App } from '@octokit/app';
import { config } from '@/core/config';
import { AppError } from '@/core/errors/app-error';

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
/** Finds the GitHub App installation that belongs to this GitHub user (by githubId). */
export async function getUserInstallationId(githubId: number): Promise<number | null> {
  const { data } = await githubApp().octokit.request('GET /app/installations');
  const inst = data.find((i) => i.account && i.account.id === githubId);
  return inst ? inst.id : null;
}

/** Lists repositories the App can access under an installation. */
export async function listInstallationRepos(installationId: number) {
  const token = await getInstallationToken(installationId);
  const res = await fetch('https://api.github.com/installation/repositories?per_page=100', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    },
  });
  if (!res.ok) throw new AppError(502, 'GITHUB_API_ERROR', 'Failed to list GitHub repositories');

  const data = (await res.json()) as {
    repositories: Array<{
      id: number;
      full_name: string;
      private: boolean;
      default_branch: string;
    }>;
  };

  return data.repositories.map((r) => ({
    id: String(r.id),
    fullName: r.full_name,
    private: r.private,
    defaultBranch: r.default_branch,
  }));
}