// PRD: ids are auto-increment numbers. BIGINT tables (audit_logs, build_logs,
// request_stats_hourly, cron_runs) are sent as strings.
export type Id = number;
export type BigId = string;
