-- Whitlock's own copy of US court opinions, loaded by scripts/load-cases.ts from
-- CourtListener's public bulk files. Public data, shared by every firm, so there is no
-- org_id. The nightly backup skips the rows of every table named case_library_*: they
-- can be loaded again.

-- One row per court that has finished loading. Search uses only what is listed here.
CREATE TABLE IF NOT EXISTS case_library_courts (
  id        text PRIMARY KEY,
  name      text NOT NULL,
  snapshot  date NOT NULL,
  opinions  int NOT NULL DEFAULT 0,
  loaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS case_library_clusters (
  id        bigint PRIMARY KEY,
  court     text NOT NULL,
  name      text NOT NULL,
  slug      text NOT NULL DEFAULT '',
  decided   date,
  cited_by  int NOT NULL DEFAULT 0,
  status    text NOT NULL DEFAULT '',
  snapshot  date NOT NULL
);
CREATE INDEX IF NOT EXISTS case_library_clusters_court_idx ON case_library_clusters(court, snapshot);

-- key is "volume|reporter|page" in lower case with no spaces or dots, like "410|us|113".
CREATE TABLE IF NOT EXISTS case_library_citations (
  key        text NOT NULL,
  cluster_id bigint NOT NULL REFERENCES case_library_clusters(id) ON DELETE CASCADE,
  label      text NOT NULL,
  kind       int NOT NULL DEFAULT 0,
  PRIMARY KEY (key, cluster_id)
);
CREATE INDEX IF NOT EXISTS case_library_citations_cluster_idx ON case_library_citations(cluster_id);

-- court, decided and cited_by repeat the case's row so a search can narrow the matches without a join.
CREATE TABLE IF NOT EXISTS case_library_opinions (
  id         bigint PRIMARY KEY,
  cluster_id bigint NOT NULL REFERENCES case_library_clusters(id) ON DELETE CASCADE,
  kind       text NOT NULL DEFAULT '',
  court      text NOT NULL,
  decided    date,
  cited_by   int NOT NULL DEFAULT 0,
  modified   text NOT NULL DEFAULT '',
  text       text NOT NULL,
  words      tsvector NOT NULL
);
CREATE INDEX IF NOT EXISTS case_library_opinions_cluster_idx ON case_library_opinions(cluster_id);
CREATE INDEX IF NOT EXISTS case_library_opinions_words_idx ON case_library_opinions USING gin(words);

-- Opinions read from CourtListener's website, kept so the same case is not asked for twice.
CREATE TABLE IF NOT EXISTS case_library_reads (
  id      bigint PRIMARY KEY,
  name    text NOT NULL,
  url     text NOT NULL,
  text    text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now()
);
