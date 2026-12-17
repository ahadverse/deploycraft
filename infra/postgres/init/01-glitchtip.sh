#!/bin/sh
# Runs once, when the database volume is empty. GlitchTip gets its own role and database.
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v password="$GLITCHTIP_DB_PASSWORD" <<'SQL'
CREATE ROLE glitchtip LOGIN PASSWORD :'password';
CREATE DATABASE glitchtip OWNER glitchtip;
SQL
