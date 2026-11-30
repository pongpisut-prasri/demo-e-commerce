CREATE TABLE store_types (
  id   SMALLSERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE
);

-- NOTE: owner_id must match the type of users.id (assumed BIGINT; adjust if users.id is INT/UUID).
CREATE TABLE stores (
  id            BIGSERIAL PRIMARY KEY,
  owner_id      BIGINT NOT NULL REFERENCES users(id),
  store_type_id SMALLINT NOT NULL REFERENCES store_types(id),
  name          VARCHAR(150) NOT NULL,
  address       VARCHAR(500) NOT NULL,
  subdistrict   VARCHAR(100),
  district      VARCHAR(100),
  province      VARCHAR(100) NOT NULL,
  postal_code   CHAR(5),
  latitude      NUMERIC(9,6) CHECK (latitude  BETWEEN -90  AND 90),
  longitude     NUMERIC(9,6) CHECK (longitude BETWEEN -180 AND 180),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_stores_owner      ON stores(owner_id);
CREATE INDEX idx_stores_type_prov  ON stores(store_type_id, province) WHERE is_active;
CREATE INDEX idx_stores_name_lower ON stores(lower(name) text_pattern_ops);

INSERT INTO store_types (name) VALUES ('ร้านอาหาร'), ('ร้านกาแฟ'), ('ร้านสะดวกซื้อ'), ('ร้านเสื้อผ้า'), ('ร้านอิเล็กทรอนิกส์'), ('อื่นๆ');
