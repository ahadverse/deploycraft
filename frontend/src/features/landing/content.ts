import {
  Activity,
  Ban,
  Bell,
  Clock,
  Download,
  GitBranch,
  GitPullRequest,
  Globe,
  KeyRound,
  Link2,
  ListChecks,
  ListTree,
  Lock,
  ScrollText,
  ShieldCheck,
  Terminal,
  Undo2,
  type LucideIcon,
} from 'lucide-react';

// The words of the public home page. Say only what the platform does today.

export type Feature = { icon: LucideIcon; title: string; text: string };

export const navLinks = [
  { label: 'How it works', href: '#how' },
  { label: 'Features', href: '#features' },
  { label: 'Analytics', href: '#analytics' },
  { label: 'FAQ', href: '#faq' },
];

export const steps = [
  {
    title: 'Connect GitHub',
    text: 'Sign in with GitHub and install the GitHub App on the repositories you choose.',
  },
  {
    title: 'Create a project',
    text: 'Pick a repository, then set the install command, build command, output folder and Node version.',
  },
  {
    title: 'Push',
    text: 'Every push to an environment’s branch is built and put online, with no extra command.',
  },
];

export const pipeline = [
  { name: 'Clone', text: 'The commit is fetched with a short-lived token.' },
  { name: 'Install', text: 'Your install command runs inside a Docker build.' },
  { name: 'Build', text: 'Your build command produces the files to serve.' },
  { name: 'Push', text: 'The image is stored in the platform’s registry.' },
  { name: 'Start', text: 'A new container starts next to the running one.' },
  { name: 'Health check', text: 'It has to answer before it gets any traffic.' },
  { name: 'Traffic switch', text: 'Your address moves over to the new container.' },
  { name: 'Cleanup', text: 'Containers of older deployments are removed.' },
];

export const deploymentFeatures: Feature[] = [
  {
    icon: Terminal,
    title: 'Live build log',
    text: 'Watch each line as it happens, follow the output and search through it.',
  },
  {
    icon: Undo2,
    title: 'One-click rollback',
    text: 'Start an earlier image again. Nothing is rebuilt.',
  },
  {
    icon: Ban,
    title: 'Cancel, retry, redeploy',
    text: 'Stop a build that should not finish, or run the same commit again.',
  },
  {
    icon: GitPullRequest,
    title: 'Preview deployments',
    text: 'Pull requests get their own deployment, so you can look before you merge.',
  },
];

export const environmentFeatures: Feature[] = [
  {
    icon: GitBranch,
    title: 'A branch per environment',
    text: 'Keep production and staging side by side, each tied to its own branch.',
  },
  {
    icon: Lock,
    title: 'Encrypted at rest',
    text: 'Variables are stored with AES-256-GCM. Secret values are never shown again.',
  },
  {
    icon: KeyRound,
    title: 'Paste a whole .env',
    text: 'Add many variables at once. Secrets are masked in the build log.',
  },
  {
    icon: ListTree,
    title: 'Compare environments',
    text: 'See which variables differ between two environments before you release.',
  },
];

export const domainFeatures: Feature[] = [
  {
    icon: Globe,
    title: 'A subdomain for every project',
    text: 'Your site has an address from the first deployment.',
  },
  {
    icon: Link2,
    title: 'Your own domain',
    text: 'Add it, set the DNS records shown, and it is checked for you.',
  },
  {
    icon: ShieldCheck,
    title: 'HTTPS by itself',
    text: 'Certificates are issued for verified domains, and www can redirect.',
  },
];

export const releaseChecklist = [
  'Database migrations reviewed',
  'Staging checked by the team',
  'Release notes written',
  'Rollback target identified',
];

export const severities = [
  { name: 'SEV1', text: 'Down for everyone' },
  { name: 'SEV2', text: 'Major feature broken' },
  { name: 'SEV3', text: 'Partly degraded' },
  { name: 'SEV4', text: 'Minor issue' },
];

export const incidentStates = ['Open', 'Investigating', 'Mitigated', 'Resolved', 'Closed'];

export const doraMetrics = [
  { name: 'Deployment frequency', text: 'How often changes reach your users.' },
  { name: 'Lead time for changes', text: 'How long a commit takes to get to production.' },
  { name: 'Change failure rate', text: 'How many deployments cause trouble.' },
  { name: 'Time to restore', text: 'How long it takes to recover from an incident.' },
];

export const automation: Feature[] = [
  {
    icon: Clock,
    title: 'Cron jobs',
    text: 'Call a URL on a schedule, per environment, with an on/off switch and run history.',
  },
  {
    icon: Bell,
    title: 'Alerts where you work',
    text: 'Slack, Discord or a webhook hear about failed deploys, incidents and failed jobs.',
  },
];

export const auditFeatures: Feature[] = [
  {
    icon: ScrollText,
    title: 'Who changed what',
    text: 'Each change is recorded with who, when, from where, and the values before and after.',
  },
  {
    icon: Activity,
    title: 'Tamper-evident',
    text: 'Entries are chained by hash, so an edited or removed one can be detected.',
  },
  {
    icon: ListChecks,
    title: 'Filter the history',
    text: 'Narrow the log down to the change you are looking for.',
  },
  { icon: Download, title: 'Export to CSV', text: 'Take the log with you for a review.' },
];

export const questions = [
  {
    question: 'What can I deploy?',
    answer:
      'Next.js, Nuxt, NestJS and Express apps, which keep running as a server, and static sites: plain HTML, Vite, Astro or Create React App. The framework is detected for you.',
  },
  { question: 'Which Git hosts work?', answer: 'GitHub.' },
  {
    question: 'What address does my site get?',
    answer:
      'Your project name and four digits as a subdomain of this platform, with HTTPS. You can also connect a domain of your own.',
  },
  {
    question: 'How do I go back to an older version?',
    answer: 'Open an earlier successful deployment and choose “Roll back to this”.',
  },
  {
    question: 'Are my environment variables safe in a static site?',
    answer:
      'They are encrypted in the database. But a value that your front-end build writes into its files is public, so do not give a static site a secret it would embed.',
  },
];
