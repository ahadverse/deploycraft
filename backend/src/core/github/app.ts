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
