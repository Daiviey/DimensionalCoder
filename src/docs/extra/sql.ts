import type { DocEntry } from "../types";

/**
 * PostgreSQL teaching entries: relational modelling, joins, aggregates,
 * window functions, CTEs, DML/DDL, indexes, transactions, functions,
 * triggers, JSONB, security, operations and edge cases.
 */
export const SQL_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "psql and connection basics",
    signature: "psql \"$DATABASE_URL\" -v ON_ERROR_STOP=1 -f main.sql",
    summary:
      "psql is PostgreSQL's interactive client and script runner. Pass a connection URL or standard PG* environment variables. ON_ERROR_STOP=1 makes a script fail at the first error instead of continuing with partial work.",
    example:
      "psql \"postgresql://user:pass@localhost:5432/app\" -v ON_ERROR_STOP=1 -f main.sql\n\n# Interactive meta-commands:\n# \\l        list databases\n# \\c app    connect to app\n# \\dt       list tables\n# \\d notes   describe a table\n# \\x        expanded output\n# \\timing   show query time",
    notes: [
      "A connection string is postgresql://user:password@host:port/database?sslmode=require.",
      "`-v ON_ERROR_STOP=1` is essential for CI and migrations; without it psql keeps going after an error.",
      "`-1` wraps a script in a single transaction, so it applies all-or-nothing.",
      "`\\copy` is a client-side bulk loader; server-side `COPY` is faster but needs server file access.",
      "Use `pg_dump`/`pg_restore` for backups and `pg_isready` to check availability.",
    ],
  },
  {
    category: "Concepts",
    name: "The relational model and keys",
    signature: "table · primary key · foreign key · normal form",
    summary:
      "A table is a set of rows with typed columns. A primary key uniquely identifies a row; a foreign key references another table's key and enforces referential integrity. Normalisation removes duplicated facts so one change happens in one place.",
    example:
      "CREATE TABLE customers (\n    id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n    email   text NOT NULL UNIQUE,\n    name    text NOT NULL\n);\n\nCREATE TABLE orders (\n    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n    customer_id bigint NOT NULL REFERENCES customers(id),\n    total_cents bigint NOT NULL CHECK (total_cents >= 0),\n    created_at  timestamptz NOT NULL DEFAULT now()\n);",
    notes: [
      "Use bigint identity keys rather than natural keys that can change.",
      "A foreign key prevents orphan rows but does not automatically create an index on the child column.",
      "Third normal form: every non-key column depends on the key, the whole key and nothing but the key.",
      "Denormalise deliberately for read performance, and document how the copy stays correct.",
      "Constraints are the database's contract; application validation alone drifts.",
    ],
  },
  {
    category: "Language",
    name: "SELECT, WHERE, ORDER BY and LIMIT",
    signature: "SELECT … FROM … WHERE … ORDER BY … LIMIT",
    summary:
      "A query reads rows, filters with WHERE, projects columns and orders the result. LIMIT/OFFSET paginate; OFFSET gets slower as it grows. Without ORDER BY, row order is not defined.",
    example:
      "SELECT id, email, name\nFROM customers\nWHERE name ILIKE 'a%'\nORDER BY name, id\nLIMIT 20 OFFSET 40;",
    notes: [
      "Execution order is FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT — not the written order.",
      "`LIMIT` without `ORDER BY` returns an arbitrary subset.",
      "Keyset pagination (`WHERE id > :last ORDER BY id LIMIT 20`) scales better than large OFFSETs.",
      "`DISTINCT` applies to the whole selected row, not one column.",
      "Use `IS NULL`/`IS NOT NULL`, never `= NULL`.",
    ],
  },
  {
    category: "Concepts",
    name: "NULL and three-valued logic",
    signature: "NULL · IS NULL · COALESCE · NULLIF",
    summary:
      "NULL means unknown, not zero or empty. Comparisons with NULL yield NULL, which WHERE treats as false. Use IS NULL to test, COALESCE to substitute, and NULLIF to turn a value into NULL.",
    example:
      "SELECT COALESCE(nickname, name) AS display\nFROM customers;\n\nSELECT NULLIF(price, 0) AS nonzero_price FROM items;\n\n-- NOT (x = 1) is not the same as x <> 1 when x is NULL\nSELECT * FROM t WHERE x IS DISTINCT FROM 1;",
    notes: [
      "`NULL = NULL` is NULL, so a normal unique constraint allows many NULLs.",
      "`COUNT(*)` counts rows; `COUNT(column)` skips NULLs.",
      "`SUM`/`AVG` ignore NULLs; `AVG` of no rows is NULL, not 0.",
      "`IS DISTINCT FROM` is the NULL-safe inequality operator.",
      "`NOT IN (subquery with NULL)` can return no rows; prefer NOT EXISTS.",
    ],
  },
  {
    category: "Queries",
    name: "Joins: inner, outer, cross and self",
    signature: "JOIN · LEFT JOIN · FULL JOIN · CROSS JOIN · LATERAL",
    summary:
      "A join combines rows from two tables on a condition. INNER keeps matches, LEFT keeps all left rows, RIGHT all right rows, FULL all rows, CROSS the Cartesian product. LATERAL lets the right side reference the left side's columns.",
    example:
      "SELECT o.id, c.email, i.price\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nLEFT JOIN order_items i ON i.order_id = o.id\nWHERE o.created_at >= now() - interval '30 days';\n\nSELECT c.name, recent.total\nFROM customers c\nCROSS JOIN LATERAL (\n    SELECT sum(total_cents) AS total\n    FROM orders o WHERE o.customer_id = c.id\n) recent;",
    notes: [
      "A condition on a LEFT JOIN's right table in WHERE turns it back into an INNER JOIN; put it in the ON clause to keep unmatched rows.",
      "A missing join condition produces a Cartesian product and an explosion of rows.",
      "Join on indexed keys; a join on expressions may not use an index unless one matches.",
      "Self-joins model hierarchies: `JOIN employees e ON e.manager_id = m.id`.",
      "`LATERAL` is how a per-row subquery can reference the current row.",
    ],
  },
  {
    category: "Queries",
    name: "Aggregation: GROUP BY, HAVING and FILTER",
    signature: "count · sum · avg · min · max · GROUP BY · HAVING",
    summary:
      "Aggregates collapse many rows into one per group. GROUP BY defines the groups, HAVING filters groups after aggregation, and FILTER restricts which rows feed an aggregate. Every selected non-aggregate must be grouped.",
    example:
      "SELECT customer_id,\n       count(*) AS orders,\n       sum(total_cents) AS cents,\n       avg(total_cents)::numeric(10,2) AS average,\n       count(*) FILTER (WHERE total_cents > 10000) AS big_orders\nFROM orders\nGROUP BY customer_id\nHAVING count(*) >= 2\nORDER BY cents DESC;",
    notes: [
      "WHERE filters rows before grouping; HAVING filters groups after.",
      "`count(DISTINCT x)` counts unique non-NULL values.",
      "`FILTER (WHERE ...)` is clearer and faster than `sum(CASE WHEN ... THEN ... END)`.",
      "Grouping by a nullable column puts all NULLs in one group.",
      "`GROUPING SETS`, `ROLLUP` and `CUBE` produce subtotal rows in one query.",
    ],
  },
  {
    category: "Queries",
    name: "Window functions",
    signature: "OVER (PARTITION BY … ORDER BY …) · row_number · lag",
    summary:
      "Window functions compute across related rows without collapsing them. PARTITION BY restarts the window, ORDER BY defines the sequence, and the frame controls which rows are included. They replace many self-joins and correlated subqueries.",
    example:
      "SELECT id, customer_id, total_cents,\n       row_number() OVER (PARTITION BY customer_id ORDER BY created_at DESC) AS rn,\n       sum(total_cents) OVER (PARTITION BY customer_id ORDER BY created_at\n           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total,\n       lag(total_cents) OVER (PARTITION BY customer_id ORDER BY created_at) AS previous\nFROM orders;",
    notes: [
      "row_number gives unique sequence numbers; rank leaves gaps after ties; dense_rank does not.",
      "The default frame with ORDER BY is RANGE UNBOUNDED PRECEDING TO CURRENT ROW.",
      "Window functions run after WHERE/GROUP BY/HAVING, so filter in a CTE before ranking.",
      "`first_value`, `last_value`, `ntile`, `lead` and `lag` cover most reporting needs.",
      "A window without PARTITION BY spans the whole result set.",
    ],
  },
  {
    category: "Queries",
    name: "CTEs and recursive queries",
    signature: "WITH name AS ( … ) · WITH RECURSIVE",
    summary:
      "A common table expression names a subquery so a complex statement reads top to bottom. WITH RECURSIVE repeats a query against its own result, which is how hierarchies, graphs and series are walked.",
    example:
      "WITH recent AS (\n    SELECT * FROM orders WHERE created_at >= now() - interval '7 days'\n), totals AS (\n    SELECT customer_id, sum(total_cents) AS cents FROM recent GROUP BY customer_id\n)\nSELECT c.email, t.cents\nFROM totals t JOIN customers c ON c.id = t.customer_id;\n\nWITH RECURSIVE tree AS (\n    SELECT id, manager_id, 1 AS depth FROM employees WHERE manager_id IS NULL\n    UNION ALL\n    SELECT e.id, e.manager_id, t.depth + 1\n    FROM employees e JOIN tree t ON e.manager_id = t.id\n)\nSELECT * FROM tree ORDER BY depth;",
    notes: [
      "PostgreSQL 12+ inlines simple CTEs; older versions always materialised them.",
      "A recursive CTE needs a base case and a recursive term joined by UNION ALL (or UNION).",
      "Add a depth or visited guard to stop cycles in graph data.",
      "`MATERIALIZED` / `NOT MATERIALIZED` control whether the CTE is computed once.",
      "CTEs can precede SELECT, INSERT, UPDATE and DELETE.",
    ],
  },
  {
    category: "Queries",
    name: "Subqueries, EXISTS and set operations",
    signature: "EXISTS · IN · ANY · UNION · INTERSECT · EXCEPT",
    summary:
      "Scalar subqueries return one value, EXISTS tests for at least one row, and IN/ANY compare against a set. UNION combines results, INTERSECT keeps common rows and EXCEPT subtracts. Set operators remove duplicates unless ALL is used.",
    example:
      "SELECT c.*\nFROM customers c\nWHERE EXISTS (\n    SELECT 1 FROM orders o\n    WHERE o.customer_id = c.id AND o.total_cents > 5000\n);\n\nSELECT email FROM customers\nUNION\nSELECT email FROM leads;\n\nSELECT id FROM a INTERSECT SELECT id FROM b;\nSELECT id FROM a EXCEPT SELECT id FROM b;",
    notes: [
      "EXISTS usually beats IN for correlated checks and handles NULLs correctly.",
      "A scalar subquery that returns more than one row is an error.",
      "UNION sorts and deduplicates; UNION ALL is faster and keeps duplicates.",
      "Set operations require the same number of columns with compatible types.",
      "`= ANY(array)` is the array form of IN and works with parameters.",
    ],
  },
  {
    category: "DML",
    name: "INSERT, upsert and RETURNING",
    signature: "INSERT … ON CONFLICT … DO UPDATE · RETURNING",
    summary:
      "INSERT adds rows. ON CONFLICT makes it an upsert keyed by a unique constraint. RETURNING gives back generated keys or changed rows, avoiding a second round trip.",
    example:
      "INSERT INTO customers (email, name)\nVALUES ('ada@example.com', 'Ada')\nON CONFLICT (email) DO UPDATE\nSET name = EXCLUDED.name\nRETURNING id, email;\n\nINSERT INTO notes (body)\nSELECT body FROM staging_notes\nRETURNING id;",
    notes: [
      "ON CONFLICT needs a unique or exclusion constraint to identify the conflict target.",
      "EXCLUDED refers to the row proposed for insertion.",
      "`ON CONFLICT DO NOTHING` silently skips duplicates; it does not tell you which rows were skipped unless you use RETURNING.",
      "Bulk insert with a multi-row VALUES list or COPY rather than many single inserts.",
      "RETURNING works for INSERT, UPDATE and DELETE.",
    ],
  },
  {
    category: "DML",
    name: "UPDATE, DELETE and safe bulk changes",
    signature: "UPDATE … FROM · DELETE … USING · WHERE",
    summary:
      "UPDATE changes rows that match WHERE; DELETE removes them. A missing WHERE changes every row, so write the predicate first and test it as a SELECT. UPDATE … FROM and DELETE … USING join another table into the change.",
    example:
      "UPDATE orders o\nSET total_cents = o.total_cents * 2\nWHERE o.created_at < '2024-01-01';\n\nDELETE FROM notes\nUSING archived_notes a\nWHERE notes.id = a.id;\n\n-- Dry run first:\nSELECT count(*) FROM notes WHERE created_at < '2020-01-01';",
    notes: [
      "Run the WHERE clause as a SELECT and check the row count before changing data.",
      "Wrap risky changes in BEGIN … ROLLBACK to inspect the result before committing.",
      "`UPDATE … RETURNING *` shows exactly what changed.",
      "A large DELETE holds locks and bloats the table; batch by id ranges.",
      "TRUNCATE is faster than DELETE but cannot be filtered and resets identity optionally.",
    ],
  },
  {
    category: "DDL",
    name: "Tables, constraints and identity",
    signature: "CREATE TABLE · PRIMARY KEY · UNIQUE · CHECK · REFERENCES",
    summary:
      "DDL defines the schema. Constraints enforce correctness at the database: primary keys, unique keys, foreign keys, checks and not-null. Identity columns generate keys. Add constraints with NOT VALID then VALIDATE to avoid long locks on big tables.",
    example:
      "CREATE TABLE notes (\n    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n    body       text NOT NULL CHECK (length(body) > 0),\n    owner_id   bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n    created_at timestamptz NOT NULL DEFAULT now()\n);\n\nALTER TABLE notes ADD CONSTRAINT notes_body_uniq UNIQUE (owner_id, body);",
    notes: [
      "`ON DELETE CASCADE` deletes children automatically; `RESTRICT` blocks the parent delete.",
      "A unique constraint allows multiple NULLs unless the columns are NOT NULL or you use NULLS NOT DISTINCT.",
      "CHECK constraints cannot reference other rows or use volatile functions.",
      "Adding a NOT NULL column with a default can rewrite the table on old versions; add it in stages.",
      "Use `GENERATED ALWAYS AS IDENTITY` rather than the legacy serial pseudo-type.",
    ],
  },
  {
    category: "Indexes",
    name: "B-tree, GIN, GiST and partial indexes",
    signature: "CREATE INDEX · USING gin · WHERE · INCLUDE",
    summary:
      "An index speeds reads at the cost of write space and time. B-tree is the default and handles equality and ranges. GIN suits arrays, JSONB and full-text; GiST suits geometry and ranges. Partial indexes index only rows matching a predicate.",
    example:
      "CREATE INDEX orders_customer_created_idx\n    ON orders (customer_id, created_at DESC);\n\nCREATE INDEX notes_body_trgm_idx\n    ON notes USING gin (body gin_trgm_ops);\n\nCREATE INDEX orders_open_idx\n    ON orders (created_at) WHERE status = 'open';\n\nCREATE INDEX orders_covering_idx\n    ON orders (customer_id) INCLUDE (total_cents);",
    notes: [
      "Index the columns used by WHERE, JOIN and ORDER BY; a leading-column rule applies to composite B-trees.",
      "An index on `lower(email)` matches `WHERE lower(email) = ...`; an index on `email` does not.",
      "Too many indexes slow INSERT/UPDATE/DELETE and consume disk.",
      "Partial indexes are small and fast when queries always share the predicate.",
      "Use `CREATE INDEX CONCURRENTLY` in production to avoid blocking writes (cannot run inside a transaction).",
    ],
  },
  {
    category: "Performance",
    name: "EXPLAIN, ANALYZE and query plans",
    signature: "EXPLAIN (ANALYZE, BUFFERS) …",
    summary:
      "EXPLAIN shows the planner's chosen plan; ANALYZE executes the query and reports real time and row counts; BUFFERS shows cache hits and disk reads. Compare estimated and actual rows to spot bad statistics or missing indexes.",
    example:
      "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)\nSELECT c.email, count(*)\nFROM orders o JOIN customers c ON c.id = o.customer_id\nGROUP BY c.email;",
    notes: [
      "A sequential scan is fine for small tables; it is a problem when the table is large and few rows match.",
      "A nested loop is fine for few rows, bad for large inputs without an index.",
      "Large differences between estimated and actual rows usually mean stale statistics: run ANALYZE.",
      "VACUUM reclaims dead tuples; autovacuum should be tuned, not disabled.",
      "Use `pg_stat_statements` to find the queries that cost the most overall.",
    ],
  },
  {
    category: "Transactions",
    name: "Transactions, isolation and locks",
    signature: "BEGIN · COMMIT · ROLLBACK · SAVEPOINT",
    summary:
      "A transaction makes a group of statements atomic. PostgreSQL is MVCC: readers do not block writers. Isolation levels trade consistency for concurrency. Locks and SELECT FOR UPDATE coordinate writers; deadlocks are detected and one transaction is aborted.",
    example:
      "BEGIN;\nUPDATE accounts SET balance = balance - 100 WHERE id = 1;\nSAVEPOINT after_debit;\nUPDATE accounts SET balance = balance + 100 WHERE id = 2;\n-- ROLLBACK TO after_debit; to undo only the second step\nCOMMIT;\n\nBEGIN ISOLATION LEVEL SERIALIZABLE;\nSELECT * FROM accounts WHERE id = 1 FOR UPDATE;\nCOMMIT;",
    notes: [
      "Default isolation is READ COMMITTED; SERIALIZABLE prevents write skew but requires retry logic.",
      "Keep transactions short; long transactions delay vacuum and hold locks.",
      "`SELECT ... FOR UPDATE` locks selected rows; `SKIP LOCKED` turns a table into a work queue.",
      "Deadlocks happen with inconsistent lock order; retry the aborted transaction.",
      "Savepoints allow partial rollback inside a transaction.",
    ],
  },
  {
    category: "Functions",
    name: "CREATE FUNCTION and PL/pgSQL",
    signature: "CREATE FUNCTION · RETURNS · LANGUAGE plpgsql · $$",
    summary:
      "A function wraps SQL or PL/pgSQL logic and can be called from queries. PL/pgSQL adds variables, IF, loops and exception handling. Mark it IMMUTABLE, STABLE or VOLATILE honestly so the planner can optimise.",
    example:
      "CREATE OR REPLACE FUNCTION order_total(p_order_id bigint)\nRETURNS bigint\nLANGUAGE plpgsql\nSTABLE\nAS $$\nDECLARE\n    total bigint;\nBEGIN\n    SELECT coalesce(sum(price_cents * quantity), 0)\n    INTO total\n    FROM order_items\n    WHERE order_id = p_order_id;\n    RETURN total;\nEND;\n$$;\n\nSELECT order_total(42);",
    notes: [
      "IMMUTABLE means same inputs always give the same result and no database reads; STABLE can read the database but not modify it.",
      "Use `LANGUAGE sql` for a single query; PL/pgSQL for procedural logic.",
      "Use `SECURITY DEFINER` carefully; it runs with the definer's privileges.",
      "A set-returning function can be used in FROM like a table.",
      "The studio emits a CREATE FUNCTION for each Function node and a DO block for the main flow.",
    ],
  },
  {
    category: "Functions",
    name: "Triggers and audit columns",
    signature: "CREATE TRIGGER · BEFORE/AFTER · NEW/OLD",
    summary:
      "A trigger runs a function in response to INSERT, UPDATE or DELETE. BEFORE triggers can modify NEW; AFTER triggers see the committed row. Triggers are useful for audit trails and derived columns, but hidden logic can surprise application developers.",
    example:
      "CREATE OR REPLACE FUNCTION touch_updated_at()\nRETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n    NEW.updated_at := now();\n    RETURN NEW;\nEND;\n$$;\n\nCREATE TRIGGER notes_touch\nBEFORE UPDATE ON notes\nFOR EACH ROW EXECUTE FUNCTION touch_updated_at();",
    notes: [
      "A BEFORE trigger must return NEW (or NULL to skip the row); an AFTER trigger's return value is ignored.",
      "FOR EACH ROW runs per row; FOR EACH STATEMENT runs once per statement.",
      "Triggers fire inside the transaction, so a failure rolls back the change.",
      "Avoid recursive triggers; the database limits nesting but the logic becomes hard to follow.",
      "For audit logs, write an explicit history table or use a well-known extension rather than inventing one per table.",
    ],
  },
  {
    category: "Data Structures",
    name: "JSONB: operators and functions",
    signature: "-> · ->> · #> · @> · jsonb_set · jsonb_agg",
    summary:
      "jsonb stores binary JSON with indexing and operators. `->` returns JSON, `->>` returns text, `@>` tests containment, and jsonb_set updates a path. Use JSONB for flexible attributes, not as a replacement for relational columns.",
    example:
      "SELECT data->>'name' AS name,\n       data->'tags' AS tags,\n       data #>> '{address,city}' AS city\nFROM events\nWHERE data @> '{\"type\":\"signup\"}';\n\nUPDATE events\nSET data = jsonb_set(data, '{status}', '\"done\"')\nWHERE id = 1;\n\nSELECT jsonb_agg(id ORDER BY id) FROM events;",
    notes: [
      "`->` keeps JSON quoting; `->>` unquotes to text.",
      "A GIN index on jsonb_path_ops accelerates containment queries.",
      "`jsonb_set` creates missing keys only if create_missing is true (the default).",
      "`jsonb_build_object` and `jsonb_agg` build documents from relational rows.",
      "JSONB has no column statistics per key; extracting hot fields into real columns often performs better.",
    ],
  },
  {
    category: "Data Structures",
    name: "Arrays and unnest",
    signature: "text[] · ARRAY[ … ] · unnest · array_agg · ANY",
    summary:
      "PostgreSQL arrays hold values of one type. `unnest` expands an array into rows, array_agg rebuilds one, and `= ANY(array)` tests membership. Arrays are one-based and can be multidimensional.",
    example:
      "SELECT id, tags\nFROM notes\nWHERE 'work' = ANY(tags);\n\nSELECT id, tag\nFROM notes, unnest(tags) AS tag\nWHERE tag LIKE 'w%';\n\nSELECT customer_id, array_agg(id ORDER BY id) AS order_ids\nFROM orders\nGROUP BY customer_id;",
    notes: [
      "`tags[1]` is the first element; an out-of-range subscript returns NULL.",
      "`array_length(tags, 1)` is the length of the first dimension.",
      "GIN indexes support array containment and overlap operators.",
      "For many-to-many relationships a join table is usually better than an array column.",
      "`ARRAY(SELECT ...)` builds an array from a query; the studio uses it for list helpers.",
    ],
  },
  {
    category: "Search",
    name: "Full-text search",
    signature: "to_tsvector · to_tsquery · @@ · ts_rank",
    summary:
      "Full-text search tokenises text into lexemes, stems words and ranks matches. `to_tsvector` converts a document, `to_tsquery`/plainto_tsquery` builds the query, and `@@` tests a match. A GIN index makes it fast.",
    example:
      "CREATE INDEX notes_fts_idx ON notes USING gin (to_tsvector('english', body));\n\nSELECT id, body, ts_rank(to_tsvector('english', body), q) AS rank\nFROM notes, plainto_tsquery('english', 'database index') q\nWHERE to_tsvector('english', body) @@ q\nORDER BY rank DESC;",
    notes: [
      "Use `plainto_tsquery` for user text and `to_tsquery` for a controlled syntax.",
      "The index expression must match the query expression, including the language configuration.",
      "`websearch_to_tsquery` accepts search-engine-like input with quotes and OR.",
      "For fuzzy substring matching, combine with pg_trgm rather than full-text search.",
      "Highlight matches with ts_headline for display.",
    ],
  },
  {
    category: "Security",
    name: "Roles, grants and row-level security",
    signature: "CREATE ROLE · GRANT · RLS · POLICY",
    summary:
      "Roles are users or groups. GRANT gives privileges on objects; row-level security filters which rows a role can see or change. Give the application the least privilege it needs, and never connect as a superuser.",
    example:
      "CREATE ROLE app LOGIN PASSWORD 'secret';\nGRANT SELECT, INSERT, UPDATE ON notes TO app;\n\nALTER TABLE notes ENABLE ROW LEVEL SECURITY;\nCREATE POLICY notes_owner ON notes\n    USING (owner_id = current_setting('app.user_id')::bigint);",
    notes: [
      "Table owners bypass RLS unless FORCE ROW LEVEL SECURITY is set.",
      "A policy's USING clause filters reads; WITH CHECK validates writes.",
      "`current_user` is the logged-in role; `session_user` is the original connection role.",
      "Use a connection pool that sets the current user per transaction for multi-tenant RLS.",
      "Revoke PUBLIC privileges on sensitive schemas; defaults are often too open.",
    ],
  },
  {
    category: "Security",
    name: "SQL injection and parameters",
    signature: "PREPARE · EXECUTE · \\set · :'var'",
    summary:
      "Injection happens when untrusted text becomes SQL syntax. Parameters keep values separate from the statement. In application code use prepared statements; in psql use `\\set` plus `:'var'` or `format`/`EXECUTE` with `%L` for identifiers.",
    example:
      "-- psql variable, safely quoted as a literal:\n\\set user_id 42\nSELECT * FROM notes WHERE owner_id = :'user_id';\n\n-- Dynamic SQL in PL/pgSQL:\nEXECUTE format('SELECT * FROM %I WHERE id = $1', table_name)\nUSING user_id;\n\n-- Never:\n-- 'SELECT * FROM notes WHERE id = ' || input",
    notes: [
      "`%I` quotes an identifier; `%L` quotes a literal; `$1` is a bind parameter.",
      "Parameter values never need manual escaping.",
      "Identifiers cannot be passed as ordinary parameters; validate them against a whitelist.",
      "The studio's generated SQL uses fixed statements and the canvas has no raw user input, but imported SQL must still be reviewed.",
      "Log errors without logging the full SQL plus parameters if they contain secrets.",
    ],
  },
  {
    category: "Operations",
    name: "Migrations, backups and pooling",
    signature: "migrate · pg_dump · pg_restore · PgBouncer",
    summary:
      "Schema changes belong in ordered, repeatable migration files. Back up with pg_dump/pg_restore (logical) or base backups plus WAL (physical). A connection pooler such as PgBouncer protects the database from too many client connections.",
    example:
      "pg_dump --format=custom --file=app.dump app\npg_restore --dbname=app_restored app.dump\n\n# Check size and activity:\nSELECT pg_size_pretty(pg_database_size('app'));\nSELECT count(*) FROM pg_stat_activity;\n\n# Migration file naming:\n# 001_create_notes.sql\n# 002_add_owner.sql",
    notes: [
      "Migrations must be forward-only in production; write a new migration to undo a change.",
      "Test a restore, not just a dump; an untested backup is a hope.",
      "PgBouncer in transaction mode requires applications not to rely on session state.",
      "Monitor connection count, long transactions, replication lag and disk usage.",
      "`pg_stat_activity` shows running queries; terminate a runaway backend with pg_terminate_backend.",
    ],
  },
  {
    category: "Edge cases",
    name: "Numbers, money and rounding",
    signature: "numeric · double precision · round · ::numeric",
    summary:
      "Use numeric for exact decimal values such as money, and double precision for scientific measurements. Integer division truncates; cast to numeric to get a fractional result. Rounding mode and scale must be explicit.",
    example:
      "SELECT 7 / 2;                 -- 3 (integer division)\nSELECT 7::numeric / 2;        -- 3.5\nSELECT round(2.5::numeric);   -- 3 (numeric rounds half away from zero)\nSELECT round(2.5::double precision); -- 2 (banker's rounding on float)\nSELECT 19.99::numeric(10,2) * 3;",
    notes: [
      "`real`/`float4` and `double precision`/`float8` are binary floating point.",
      "Store money as integer cents or numeric, never as float.",
      "`numeric` arithmetic is slower than float but exact within its scale.",
      "`avg` of integers returns numeric, which is usually what you want.",
      "Division by zero raises an error that an EXCEPTION block can catch.",
    ],
  },
  {
    category: "Edge cases",
    name: "Dates, timestamps and time zones",
    signature: "date · timestamp · timestamptz · interval · now()",
    summary:
      "`date` is a calendar day, `timestamp` is a local date-time without zone, and `timestamptz` stores an instant in UTC and displays it in the session zone. Use timestamptz for events and date for calendar days. Intervals express durations.",
    example:
      "SELECT now(), now() AT TIME ZONE 'UTC';\nSELECT created_at AT TIME ZONE 'Europe/Paris' FROM orders;\nSELECT created_at + interval '7 days' FROM orders;\nSELECT date_trunc('month', created_at) AS month FROM orders;\nSELECT count(*) FROM orders\nWHERE created_at >= date_trunc('day', now());",
    notes: [
      "`timestamp` does not mean UTC; it means no zone. Mixing it with timestamptz applies the session zone.",
      "Store the IANA zone name if you need local rules, not a fixed offset.",
      "`date_trunc` groups by day/month; `extract` pulls a field.",
      "Intervals with months are not fixed durations; adding one month to Jan 31 is February 28/29.",
      "Set the session time zone deliberately; the server default may not be UTC.",
    ],
  },
  {
    category: "Extensions",
    name: "PostGIS, pgvector and pgcrypto",
    signature: "CREATE EXTENSION · ST_DWithin · <-> · digest",
    summary:
      "PostgreSQL extensions add specialised types and functions. PostGIS adds geometry/geography, pgvector adds vector distance search, and pgcrypto adds hashing and encryption. Enable them with CREATE EXTENSION and use the matching index type.",
    example:
      "CREATE EXTENSION IF NOT EXISTS postgis;\nCREATE EXTENSION IF NOT EXISTS vector;\nCREATE EXTENSION IF NOT EXISTS pgcrypto;\n\nSELECT id FROM places\nWHERE ST_DWithin(geom, ST_MakePoint(-0.1, 51.5)::geography, 1000);\n\nSELECT id FROM items ORDER BY embedding <-> '[0.1,0.2,0.3]' LIMIT 5;\n\nSELECT encode(digest('secret', 'sha256'), 'hex');",
    notes: [
      "PostGIS: use a GiST index on geom and ST_DWithin for radius queries.",
      "pgvector: choose the operator matching the model training (`<->` L2, `<=>` cosine, `<#>` inner product).",
      "pgvector ANN indexes (HNSW/IVFFlat) trade recall for speed; measure with real queries.",
      "pgcrypto's digest is a hash, not a password KDF; use crypt() with a modern algorithm for passwords.",
      "Extensions must be installed on the server, not just declared in SQL.",
    ],
  },
];
