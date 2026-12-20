-- T20: DORA metrics for one project and an explicit set of production environments.
-- Parameters:
--   $1 project_id                 integer
--   $2 production_environment_ids integer[]
--   $3 period_start               timestamp (UTC, inclusive)
--   $4 period_end                 timestamp (UTC, exclusive)
-- The caller must validate period_start < period_end and that every environment
-- belongs to project_id. This is a read-only query; it writes no rollup rows.
WITH params AS (
  SELECT
    $1::integer AS project_id,
    $2::integer[] AS production_environment_ids,
    $3::timestamp AS period_start,
    $4::timestamp AS period_end
),
production_deployments AS (
  SELECT
    d.id,
    d.environment_id,
    d.status,
    d.trigger,
    d.commit_at,
    d.finished_at,
    d.rollback_of_id
  FROM deployments AS d
  JOIN environments AS e
    ON e.id = d.environment_id
   AND e.project_id = d.project_id
  CROSS JOIN params AS p
  WHERE d.project_id = p.project_id
    AND d.environment_id = ANY(p.production_environment_ids)
    AND d.finished_at >= p.period_start
    AND d.finished_at < p.period_end
    -- SUCCESS is a live deployment. ROLLED_BACK was live before it was reverted.
    AND d.status IN ('SUCCESS'::deployment_status, 'ROLLED_BACK'::deployment_status)
),
deployment_metrics AS (
  SELECT
    COUNT(*)::double precision AS deployment_count,
    PERCENTILE_CONT(0.5) WITHIN GROUP (
      ORDER BY EXTRACT(EPOCH FROM (pd.finished_at - pd.commit_at))
    ) FILTER (
      WHERE pd.commit_at IS NOT NULL
        AND pd.finished_at >= pd.commit_at
    ) AS lead_time_p50_seconds,
    COUNT(*) FILTER (
      WHERE pd.status = 'ROLLED_BACK'::deployment_status
        OR EXISTS (
          SELECT 1
          FROM deployments AS rb
          WHERE rb.rollback_of_id = pd.id
            AND rb.environment_id = pd.environment_id
            AND rb.trigger = 'ROLLBACK'::deployment_trigger
            AND rb.status = 'SUCCESS'::deployment_status
        )
        OR EXISTS (
          SELECT 1
          FROM incidents AS i
          WHERE i.project_id = (SELECT project_id FROM params)
            AND i.environment_id = pd.environment_id
            AND i.deployment_id = pd.id
        )
    )::double precision AS failed_deployment_count
  FROM production_deployments AS pd
),
incident_metrics AS (
  SELECT
    PERCENTILE_CONT(0.5) WITHIN GROUP (
      ORDER BY EXTRACT(EPOCH FROM (i.resolved_at - i.started_at))
    ) FILTER (
      WHERE i.resolved_at IS NOT NULL
        AND i.resolved_at >= i.started_at
        AND i.status IN ('RESOLVED'::incident_status, 'CLOSED'::incident_status)
    ) AS mttr_p50_seconds
  FROM incidents AS i
  JOIN environments AS e
    ON e.id = i.environment_id
   AND e.project_id = i.project_id
  CROSS JOIN params AS p
  WHERE i.project_id = p.project_id
    AND i.environment_id = ANY(p.production_environment_ids)
    AND i.resolved_at >= p.period_start
    AND i.resolved_at < p.period_end
)
SELECT
  dm.deployment_count
    / NULLIF(EXTRACT(EPOCH FROM (p.period_end - p.period_start)) / 86400.0, 0)
      AS "deploymentFrequency",
  dm.lead_time_p50_seconds AS "leadTimeSeconds",
  CASE
    WHEN dm.deployment_count = 0 THEN 0::double precision
    ELSE 100.0 * dm.failed_deployment_count / dm.deployment_count
  END AS "changeFailureRate",
  im.mttr_p50_seconds AS "mttrSeconds"
FROM deployment_metrics AS dm
CROSS JOIN incident_metrics AS im
CROSS JOIN params AS p;
