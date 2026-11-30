-- Replaces `stores` with `store` + Thai location master tables. Run once, as one transaction.
BEGIN;

-- Guard: never drop real store data.
LOCK TABLE stores IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM stores) THEN
    RAISE EXCEPTION 'stores is not empty; migrate its data before running 003_store.sql';
  END IF;
END $$;
DROP TABLE stores;

ALTER TABLE users ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
  CHECK (status IN ('ACTIVE','INACTIVE'));

CREATE TABLE province (
  id      INT PRIMARY KEY,
  name_th VARCHAR(100) NOT NULL,
  name_en VARCHAR(100)
);
CREATE TABLE district (
  id          INT PRIMARY KEY,
  province_id INT NOT NULL REFERENCES province(id),
  name_th     VARCHAR(100) NOT NULL,
  name_en     VARCHAR(100),
  UNIQUE (id, province_id)
);
CREATE TABLE subdistrict (
  id          INT PRIMARY KEY,
  district_id INT NOT NULL REFERENCES district(id),
  name_th     VARCHAR(100) NOT NULL,
  name_en     VARCHAR(100),
  zipcode     CHAR(5) NOT NULL,
  UNIQUE (id, district_id)
);
CREATE INDEX idx_district_province ON district(province_id);
CREATE INDEX idx_subdistrict_district ON subdistrict(district_id);

CREATE TABLE store (
  id                         BIGSERIAL PRIMARY KEY,
  store_name                 VARCHAR(150) NOT NULL,
  store_name_en              VARCHAR(150),
  description                VARCHAR(2000),
  store_category             SMALLINT NOT NULL REFERENCES store_types(id),
  province_id                INT NOT NULL REFERENCES province(id),
  district_id                INT NOT NULL,
  subdistrict_id             INT NOT NULL,
  description_store_location VARCHAR(500),
  zipcode                    CHAR(5) NOT NULL,
  status                     VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
  user_id                    INT NOT NULL REFERENCES users(id),
  store_profile_image        VARCHAR(500),
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- the DB itself rejects a district outside the province, or a subdistrict outside the district
  FOREIGN KEY (district_id, province_id) REFERENCES district(id, province_id),
  FOREIGN KEY (subdistrict_id, district_id) REFERENCES subdistrict(id, district_id)
);
CREATE INDEX idx_store_user ON store(user_id);
CREATE INDEX idx_store_category_province ON store(store_category, province_id) WHERE status = 'ACTIVE';
-- Names are unique (case-insensitive) among ACTIVE stores; text_pattern_ops also serves prefix search.
CREATE UNIQUE INDEX uq_store_name ON store (lower(store_name) text_pattern_ops) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX uq_store_name_en ON store (lower(store_name_en)) WHERE status = 'ACTIVE';

-- Supabase: RLS with no policy blocks direct anon/authenticated access; the backend (table owner) is unaffected.
ALTER TABLE province    ENABLE ROW LEVEL SECURITY;
ALTER TABLE district    ENABLE ROW LEVEL SECURITY;
ALTER TABLE subdistrict ENABLE ROW LEVEL SECURITY;
ALTER TABLE store       ENABLE ROW LEVEL SECURITY;

COMMIT;
