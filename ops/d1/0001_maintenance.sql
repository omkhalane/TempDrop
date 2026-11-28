CREATE TABLE IF NOT EXISTS maintenance_runs (
 bucket INTEGER PRIMARY KEY,
 checked INTEGER NOT NULL CHECK(checked BETWEEN 0 AND 8),
 failed INTEGER NOT NULL CHECK(failed BETWEEN 0 AND 8),
 probe_ok INTEGER CHECK(probe_ok IN (0,1))
);
