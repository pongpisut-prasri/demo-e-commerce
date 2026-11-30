const db = require('../config/db');

// All queries are parameterized ($1..) — never concatenate input into SQL.
// Never SELECT * here: the users join would expose password_hash / OAuth ids.
const FROM = `FROM store s
  JOIN users u        ON u.id = s.user_id AND u.status <> 'INACTIVE'
  JOIN store_types t  ON t.id = s.store_category
  JOIN province p     ON p.id = s.province_id
  JOIN district d     ON d.id = s.district_id
  JOIN subdistrict sd ON sd.id = s.subdistrict_id
  WHERE s.status = 'ACTIVE'`;

const SELECT = `SELECT s.id, s.store_name AS "storeName", s.store_name_en AS "storeNameEn", s.description,
  s.store_category AS "storeCategory", t.name AS "storeCategoryName",
  s.province_id AS "provinceId", p.name_th AS "provinceName",
  s.district_id AS "districtId", d.name_th AS "districtName",
  s.subdistrict_id AS "subdistrictId", sd.name_th AS "subdistrictName",
  s.zipcode, s.description_store_location AS "descriptionStoreLocation",
  s.store_profile_image AS "storeProfileImage", s.status, s.user_id AS "userId",
  s.created_at AS "createdAt", s.updated_at AS "updatedAt"
  ${FROM}`;

// API field -> column. This fixed list is the only source of column names in UPDATE.
const COLUMNS = {
  storeName: 'store_name', storeNameEn: 'store_name_en', description: 'description', storeCategory: 'store_category',
  provinceId: 'province_id', districtId: 'district_id', subdistrictId: 'subdistrict_id', zipcode: 'zipcode',
  descriptionStoreLocation: 'description_store_location',
};

exports.findById = async (id) =>
  (await db.query(`${SELECT} AND s.id = $1`, [id])).rows[0];

exports.findByOwner = async (userId) =>
  (await db.query(`${SELECT} AND s.user_id = $1 ORDER BY s.id DESC`, [userId])).rows;

// shortcut: OFFSET paging; switch to keyset paging if deep pages get slow.
exports.list = async ({ q, storeCategory, provinceId, limit, offset }) => {
  const where = `AND ($1::text IS NULL OR lower(s.store_name) LIKE lower($1) || '%')
    AND ($2::smallint IS NULL OR s.store_category = $2) AND ($3::int IS NULL OR s.province_id = $3)`;
  const params = [q ? q.replace(/[\\%_]/g, '\\$&') : null, storeCategory ?? null, provinceId ?? null];
  const [{ rows }, count] = await Promise.all([
    db.query(`${SELECT} ${where} ORDER BY s.id DESC LIMIT $4 OFFSET $5`, [...params, limit, offset]),
    db.query(`SELECT count(*)::int AS n ${FROM} ${where}`, params),
  ]);
  return { rows, total: count.rows[0].n };
};

exports.isValidLocation = async ({ provinceId, districtId, subdistrictId, zipcode }) =>
  (await db.query(
    `SELECT 1 FROM subdistrict sd JOIN district d ON d.id = sd.district_id
     WHERE sd.id = $1 AND d.id = $2 AND d.province_id = $3 AND sd.zipcode = $4`,
    [subdistrictId, districtId, provinceId, zipcode]
  )).rowCount > 0;

// Returns undefined when the user is missing or INACTIVE.
exports.create = async (userId, f) =>
  (await db.query(
    `INSERT INTO store (store_name, store_name_en, description, store_category, province_id, district_id,
       subdistrict_id, zipcode, description_store_location, user_id)
     SELECT $2, $3, $4, $5::smallint, $6::int, $7::int, $8::int, $9, $10, u.id FROM users u
     WHERE u.id = $1 AND u.status <> 'INACTIVE'
     RETURNING id`,
    [userId, f.storeName, f.storeNameEn ?? null, f.description ?? null, f.storeCategory, f.provinceId,
      f.districtId, f.subdistrictId, f.zipcode, f.descriptionStoreLocation ?? null]
  )).rows[0]?.id;

// Only provided fields change (null clears an optional one); user_id in WHERE backs up the controller check.
exports.update = async (id, userId, f) => {
  const keys = Object.keys(COLUMNS).filter((k) => f[k] !== undefined);
  const set = keys.map((k, i) => `${COLUMNS[k]} = $${i + 3}`).join(', ');
  return (await db.query(
    `UPDATE store SET ${set}, updated_at = now() WHERE id = $1 AND user_id = $2 AND status = 'ACTIVE'`,
    [id, userId, ...keys.map((k) => f[k])]
  )).rowCount;
};

// Swaps the image and returns { old } (the previous path), or undefined if nothing was updated.
exports.setImage = async (id, userId, image) =>
  (await db.query(
    `UPDATE store s SET store_profile_image = $3, updated_at = now()
     FROM (SELECT id, store_profile_image AS old FROM store WHERE id = $1 FOR UPDATE) prev
     WHERE s.id = prev.id AND s.user_id = $2 AND s.status = 'ACTIVE'
     RETURNING prev.old`,
    [id, userId, image]
  )).rows[0];

exports.softDelete = async (id, userId) =>
  (await db.query(
    `UPDATE store SET status = 'INACTIVE', updated_at = now() WHERE id = $1 AND user_id = $2 AND status = 'ACTIVE'`,
    [id, userId]
  )).rowCount;

exports.listTypes = async () => (await db.query('SELECT id, name FROM store_types ORDER BY name')).rows;

exports.listProvinces = async () =>
  (await db.query('SELECT id, name_th AS "nameTh", name_en AS "nameEn" FROM province ORDER BY name_th')).rows;

exports.listDistricts = async (provinceId) =>
  (await db.query(
    'SELECT id, name_th AS "nameTh", name_en AS "nameEn" FROM district WHERE province_id = $1 ORDER BY name_th',
    [provinceId]
  )).rows;

exports.listSubdistricts = async (districtId) =>
  (await db.query(
    'SELECT id, name_th AS "nameTh", name_en AS "nameEn", zipcode FROM subdistrict WHERE district_id = $1 ORDER BY name_th',
    [districtId]
  )).rows;
