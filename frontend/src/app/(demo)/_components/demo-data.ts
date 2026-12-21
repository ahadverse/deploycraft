export const demoProjects = [
  {
    name: 'storefront',
    repository: 'ahadverse/storefront',
    framework: 'Next.js',
    branch: 'main',
    status: 'Healthy',
    url: 'storefront.example.com',
    lastDeployment: '2 minutes ago',
  },
  {
    name: 'api-service',
    repository: 'ahadverse/api-service',
    framework: 'Node.js',
    branch: 'main',
    status: 'Healthy',
    url: 'api.example.com',
    lastDeployment: '18 minutes ago',
  },
  {
    name: 'docs-site',
    repository: 'ahadverse/docs-site',
    framework: 'Astro',
    branch: 'main',
    status: 'Building',
    url: 'docs.example.com',
    lastDeployment: 'Just now',
  },
];

export const demoDeployments = [
  {
    project: 'storefront',
    status: 'Ready',
    branch: 'main',
    commit: 'a83f21c',
    message: 'feat: add product filters',
    trigger: 'Push',
    time: '2 min ago',
    duration: '1m 42s',
  },
  {
    project: 'api-service',
    status: 'Ready',
    branch: 'main',
    commit: '7c1d9e4',
    message: 'fix: handle empty search results',
    trigger: 'Push',
    time: '18 min ago',
    duration: '2m 08s',
  },
  {
    project: 'docs-site',
    status: 'Building',
    branch: 'feat/new-guides',
    commit: 'd09b6a2',
    message: 'docs: add deployment guide',
    trigger: 'Pull request',
    time: 'Just now',
    duration: '—',
  },
  {
    project: 'storefront',
    status: 'Failed',
    branch: 'feat/cart-v2',
    commit: 'f4b0d13',
    message: 'feat: update cart summary',
    trigger: 'Push',
    time: '1 hour ago',
    duration: '48s',
  },
];

export const demoReleases = [
  {
    version: 'v2.8.0',
    project: 'storefront',
    status: 'Released',
    date: 'Today, 10:42 AM',
    changes: 8,
  },
  {
    version: 'v1.14.2',
    project: 'api-service',
    status: 'Released',
    date: 'Today, 9:18 AM',
    changes: 3,
  },
  {
    version: 'v2.9.0-rc.1',
    project: 'storefront',
    status: 'In progress',
    date: 'Yesterday',
    changes: 5,
  },
];

export const demoIncidents = [
  {
    title: 'Elevated API latency',
    service: 'api-service',
    severity: 'SEV2',
    status: 'Investigating',
    since: '12 min ago',
    owner: 'Maya Chen',
  },
  {
    title: 'Checkout errors after deploy',
    service: 'storefront',
    severity: 'SEV3',
    status: 'Resolved',
    since: 'Yesterday',
    owner: 'Alex Morgan',
  },
];

export const demoAuditEvents = [
  {
    action: 'Deployment succeeded',
    detail: 'storefront · a83f21c · production',
    actor: 'Maya Chen',
    time: '2 min ago',
    tone: 'success',
  },
  {
    action: 'Environment variable updated',
    detail: 'api-service · staging',
    actor: 'Alex Morgan',
    time: '16 min ago',
    tone: 'neutral',
  },
  {
    action: 'Release published',
    detail: 'storefront · v2.8.0',
    actor: 'Maya Chen',
    time: '1 hour ago',
    tone: 'success',
  },
  {
    action: 'Deployment failed',
    detail: 'storefront · f4b0d13 · build step',
    actor: 'System',
    time: '1 hour ago',
    tone: 'error',
  },
];

export const demoNotifications = [
  {
    title: 'Deployment completed',
    detail: 'storefront is live on production.',
    time: '2 min ago',
    unread: true,
  },
  {
    title: 'Build failed',
    detail: 'storefront · feat/cart-v2 · See build logs for details.',
    time: '1 hour ago',
    unread: true,
  },
  {
    title: 'Release published',
    detail: 'api-service v1.14.2 was published.',
    time: '3 hours ago',
    unread: false,
  },
];

export const demoTraffic = [
  { day: 'Mon', requests: 54 },
  { day: 'Tue', requests: 72 },
  { day: 'Wed', requests: 61 },
  { day: 'Thu', requests: 88 },
  { day: 'Fri', requests: 76 },
  { day: 'Sat', requests: 94 },
  { day: 'Sun', requests: 83 },
];
