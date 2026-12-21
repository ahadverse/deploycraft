import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@deploycraft/ui';
import Link from 'next/link';
import {
  demoAuditEvents,
  demoDeployments,
  demoIncidents,
  demoNotifications,
  demoProjects,
  demoReleases,
  demoTraffic,
} from './demo-data';
import { DemoMetric, DemoPageHeader, DemoPanel, DemoStatus } from './demo-ui';

export function DemoOverviewPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <DemoPageHeader
        title="Overview"
        description="A quick look at your projects, deployments, and platform health."
        action={<Button render={<Link href="/projects" />}>View projects</Button>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DemoMetric label="Active projects" value="3" detail="All connected to GitHub" />
        <DemoMetric
          label="Deployments today"
          value="12"
          detail="10 succeeded · 1 building · 1 failed"
        />
        <DemoMetric label="Success rate" value="98.4%" detail="+2.1% compared with last week" />
        <DemoMetric label="Build time" value="1m 42s" detail="Average across the last 7 days" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <DemoPanel title="Recent deployments" description="Latest activity across your projects">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="pb-3 font-medium">Project</th>
                  <th className="pb-3 font-medium">Commit</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 text-right font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {demoDeployments.slice(0, 3).map((deployment) => (
                  <tr key={deployment.commit} className="border-b last:border-0">
                    <td className="py-3 font-medium">{deployment.project}</td>
                    <td className="py-3">
                      <div>{deployment.message}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {deployment.commit}
                      </div>
                    </td>
                    <td className="py-3">
                      <DemoStatus status={deployment.status} />
                    </td>
                    <td className="py-3 text-right text-muted-foreground">{deployment.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <Button variant="outline" size="sm" render={<Link href="/deployments" />}>
              See all deployments
            </Button>
          </div>
        </DemoPanel>
        <DemoPanel title="Project health" description="Production environments">
          <div className="space-y-4">
            {demoProjects.map((project) => (
              <div key={project.name} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{project.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{project.url}</p>
                </div>
                <DemoStatus status={project.status} />
              </div>
            ))}
          </div>
        </DemoPanel>
      </div>
      <DemoPanel
        title="DeployCraft at a glance"
        description="A single place to ship and operate your apps"
      >
        <div className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="font-medium">Connect</p>
            <p className="mt-1 text-muted-foreground">
              Link a GitHub repository and choose a branch.
            </p>
          </div>
          <div>
            <p className="font-medium">Deploy</p>
            <p className="mt-1 text-muted-foreground">
              Build from every push and follow logs in real time.
            </p>
          </div>
          <div>
            <p className="font-medium">Operate</p>
            <p className="mt-1 text-muted-foreground">
              Track releases, incidents, and service health.
            </p>
          </div>
        </div>
      </DemoPanel>
    </div>
  );
}

export function DemoProjectsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <DemoPageHeader
        title="Projects"
        description="Your connected repositories and production environments."
        action={
          <Button variant="outline" render={<Link href="/deployments" />}>
            View deployments
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {demoProjects.map((project) => (
          <Card key={project.name}>
            <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
              <div className="space-y-1">
                <CardTitle>{project.name}</CardTitle>
                <CardDescription>{project.repository}</CardDescription>
              </div>
              <DemoStatus status={project.status} />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Framework</p>
                  <p className="mt-1 font-medium">{project.framework}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Production branch</p>
                  <p className="mt-1 font-mono">{project.branch}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Production URL</p>
                  <p className="mt-1 truncate font-medium">{project.url}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Last deployment</p>
                  <p className="mt-1 font-medium">{project.lastDeployment}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" render={<Link href="/deployments" />}>
                  Deployment history
                </Button>
                <Button size="sm" variant="ghost" render={<Link href="/releases" />}>
                  Releases
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DemoDeploymentsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <DemoPageHeader
        title="Deployments"
        description="Build and release history across all your projects."
      />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Project / commit</th>
              <th className="px-4 py-3 font-medium">Branch</th>
              <th className="px-4 py-3 font-medium">Trigger</th>
              <th className="px-4 py-3 font-medium">Duration</th>
              <th className="px-4 py-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody>
            {demoDeployments.map((deployment) => (
              <tr key={deployment.commit} className="border-t">
                <td className="px-4 py-4">
                  <DemoStatus status={deployment.status} />
                </td>
                <td className="px-4 py-4">
                  <p className="font-medium">{deployment.project}</p>
                  <p className="text-xs text-muted-foreground">
                    {deployment.message} · <span className="font-mono">{deployment.commit}</span>
                  </p>
                </td>
                <td className="px-4 py-4 font-mono text-xs">{deployment.branch}</td>
                <td className="px-4 py-4">{deployment.trigger}</td>
                <td className="px-4 py-4">{deployment.duration}</td>
                <td className="px-4 py-4 text-muted-foreground">{deployment.time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DemoReleasesPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <DemoPageHeader title="Releases" description="Versioned releases across your projects." />
      <div className="grid gap-4 lg:grid-cols-2">
        {demoReleases.map((release) => (
          <Card key={release.version}>
            <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
              <div className="space-y-1">
                <CardTitle className="font-mono">{release.version}</CardTitle>
                <CardDescription>
                  {release.project} · {release.date}
                </CardDescription>
              </div>
              <DemoStatus status={release.status} />
            </CardHeader>
            <CardContent className="flex items-center justify-between border-t pt-4 text-sm">
              <span className="text-muted-foreground">{release.changes} changes included</span>
              <span className="font-medium">{release.project}</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DemoIncidentsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <DemoPageHeader
        title="Incidents"
        description="Incident status and service impact at a glance."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <DemoMetric label="Open incidents" value="1" detail="Needs attention" />
        <DemoMetric label="Investigating" value="1" detail="On-call team notified" />
        <DemoMetric label="Resolved this week" value="4" detail="Median time to resolve: 23m" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Recent incidents</CardTitle>
          <CardDescription>Active and recently resolved events</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {demoIncidents.map((incident) => (
            <div
              key={incident.title}
              className="flex flex-wrap items-center justify-between gap-4 border-b pb-4 last:border-0 last:pb-0"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DemoStatus status={incident.severity} />
                  <p className="font-medium">{incident.title}</p>
                </div>
                <p className="text-sm text-muted-foreground">
                  {incident.service} · {incident.owner} · {incident.since}
                </p>
              </div>
              <DemoStatus status={incident.status} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function DemoAnalyticsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <DemoPageHeader
        title="Analytics"
        description="Traffic, reliability, and build performance for the last 7 days."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DemoMetric label="Requests" value="48.2k" detail="+12.8% from previous week" />
        <DemoMetric label="Availability" value="99.96%" detail="Within your 99.9% target" />
        <DemoMetric label="Avg. response time" value="142 ms" detail="p95 response time: 310 ms" />
        <DemoMetric label="Build minutes" value="86 min" detail="214 minutes remaining" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Requests</CardTitle>
            <CardDescription>Daily requests, thousands</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end gap-3 border-b px-2">
              {demoTraffic.map((point) => (
                <div
                  key={point.day}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                >
                  <span className="text-xs text-muted-foreground">{point.requests}k</span>
                  <div
                    className="w-full max-w-12 rounded-t-md bg-primary/80"
                    style={{ height: `${point.requests}%` }}
                  />
                  <span className="pb-2 text-xs text-muted-foreground">{point.day}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Deployment health</CardTitle>
            <CardDescription>Last 7 days</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span>Successful</span>
                <span className="font-medium">98.4%</span>
              </div>
              <div className="h-2 rounded-full bg-muted">
                <div className="h-2 w-[98.4%] rounded-full bg-emerald-500" />
              </div>
            </div>
            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span>Failed</span>
                <span className="font-medium">1.6%</span>
              </div>
              <div className="h-2 rounded-full bg-muted">
                <div className="h-2 w-[1.6%] min-w-2 rounded-full bg-destructive" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 text-sm">
              <div>
                <p className="text-muted-foreground">Total deploys</p>
                <p className="mt-1 text-xl font-semibold">76</p>
              </div>
              <div>
                <p className="text-muted-foreground">Avg. build</p>
                <p className="mt-1 text-xl font-semibold">1m 42s</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function DemoAuditPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <DemoPageHeader
        title="Audit log"
        description="A record of recent changes and actions in this workspace."
      />
      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
          <CardDescription>Latest workspace events</CardDescription>
        </CardHeader>
        <CardContent className="space-y-0">
          {demoAuditEvents.map((event) => (
            <div
              key={`${event.action}-${event.time}`}
              className="flex gap-4 border-b py-4 last:border-0"
            >
              <span
                className={`mt-1.5 size-2 shrink-0 rounded-full ${event.tone === 'error' ? 'bg-destructive' : event.tone === 'success' ? 'bg-emerald-500' : 'bg-muted-foreground'}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-medium">{event.action}</p>
                  <time className="text-xs text-muted-foreground">{event.time}</time>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{event.detail}</p>
                <p className="mt-2 text-xs text-muted-foreground">by {event.actor}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function DemoNotificationsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <DemoPageHeader
        title="Notifications"
        description="Deployment and release updates for your workspace."
      />
      <Card>
        <CardHeader>
          <CardTitle>Recent notifications</CardTitle>
          <CardDescription>Updates from your projects</CardDescription>
        </CardHeader>
        <CardContent className="space-y-0">
          {demoNotifications.map((notification) => (
            <div
              key={notification.title}
              className="flex items-start gap-3 border-b py-4 last:border-0"
            >
              <span
                className={`mt-2 size-2 shrink-0 rounded-full ${notification.unread ? 'bg-primary' : 'bg-muted'}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{notification.title}</p>
                  {notification.unread ? <Badge variant="secondary">New</Badge> : null}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{notification.detail}</p>
              </div>
              <time className="shrink-0 text-xs text-muted-foreground">{notification.time}</time>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Notification channels</CardTitle>
          <CardDescription>Where workspace updates are delivered</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {['Email · Enabled', 'Slack · Connected', 'Webhook · Not configured'].map((channel) => (
            <div key={channel} className="rounded-lg border p-3 text-sm">
              {channel}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function DemoSettingsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <DemoPageHeader
        title="Settings"
        description="Workspace configuration and connected services."
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Workspace</CardTitle>
            <CardDescription>Account and plan details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Workspace name</span>
              <span className="font-medium">Ahad's workspace</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Plan</span>
              <Badge variant="secondary">Free · Demo</Badge>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Projects</span>
              <span className="font-medium">3 of 3</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Connected services</CardTitle>
            <CardDescription>Integrations used by this workspace</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex justify-between gap-4">
              <span>GitHub</span>
              <Badge>Connected</Badge>
            </div>
            <div className="flex justify-between gap-4">
              <span>Build worker</span>
              <Badge variant="secondary">Online</Badge>
            </div>
            <div className="flex justify-between gap-4">
              <span>Custom domains</span>
              <Badge variant="outline">2 configured</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
