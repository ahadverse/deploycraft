# T20: DORA SQL design

## Scope

Calculate the four DORA values exposed by `@deploycraft/shared` for one project,
an explicit set of its production environments, and a half-open reporting period
`[period_start, period_end)`. The PostgreSQL query is in
`backend/prisma/queries/dora-metrics.sql`.

This task defines a read-time query, not a new metrics table or API endpoint.
T53 can later schedule the same definitions into daily rollups, and T64 can
display the shared DORA response without changing the metric meaning.

## Metric definitions

| Output | Definition |
| --- | --- |
| `deploymentFrequency` | Completed production deployment events divided by the exact number of days in the requested period. A deployment with status `SUCCESS` or `ROLLED_BACK` reached production and counts. A rollback deployment itself counts when it has status `SUCCESS`. |
| `leadTimeSeconds` | Median elapsed seconds from `deployments.commit_at` to `deployments.finished_at`, for completed production deployments with both timestamps and non-negative duration. Returns `NULL` when no eligible deployment has commit time. |
| `changeFailureRate` | Percentage of completed production deployments that were rolled back or have a linked incident. A deployment counts once even if both conditions apply. Returns `0` when there are no completed production deployments. |
| `mttrSeconds` | Median elapsed seconds from `incidents.started_at` to `incidents.resolved_at`, for production incidents resolved during the requested period and having a non-negative duration. Open incidents are excluded. Returns `NULL` when no eligible incident was resolved in the period. |

All period bounds are UTC timestamps, start-inclusive and end-exclusive. This
avoids double-counting events when adjacent reporting windows are queried.
Percentiles use PostgreSQL `PERCENTILE_CONT(0.5)` and therefore return seconds
as a floating-point value.

## Production scope and inputs

The current `Environment` model has no environment-kind flag. The query therefore
does not guess from environment names such as `prod` or `production`; the caller
must supply the project’s production environment IDs. The caller must verify that
the IDs belong to the requested project and validate `period_start < period_end`.
The SQL also joins through `environments` to reject mismatched project relations.

An incident is attributed to a deployment only through the existing
`incidents.deployment_id` relation and must reference the same production
environment. Rollback failure attribution uses the existing deployment status
and `rollback_of_id` relation. Missing `commit_at` values make lead time
unavailable for that deployment; they do not remove the deployment from
frequency or failure-rate denominators.

## Query shape and performance

The query returns one row even when the period has no matching deployments or
incidents, matching the shared `Dora` response fields. It reads the source tables
directly and does not mutate data.

Existing indexes cover deployment environment/status and incident deployment and
environment. If query plans show slow scans at scale, add composite indexes on
`deployments(environment_id, finished_at)` and `incidents(environment_id,
resolved_at)` in a later migration. Keep that decision with the analytics
ingestion work, where expected query volume and rollup retention can be measured.

## Contract mapping

The SQL aliases match `doraSchema`: `deploymentFrequency`, `leadTimeSeconds`,
`changeFailureRate`, and `mttrSeconds`. Rates are percentages from 0 to 100;
time values are seconds. `NULL` lead-time and MTTR values map to the schema’s
nullable fields.
