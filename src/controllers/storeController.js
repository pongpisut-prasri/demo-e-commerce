const Store = require('../models/storeModel');
const upload = require('../utils/upload');
const { fail, logError } = require('../middlewares/errors');

const MAX_INT = 2147483647;
const ID_RE = /^[1-9]\d{0,17}$/;
const TEXT = { storeName: 150, storeNameEn: 150, description: 2000, descriptionStoreLocation: 500 };
const INTS = { storeCategory: 32767, provinceId: MAX_INT, districtId: MAX_INT, subdistrictId: MAX_INT };
const LOCATION = ['provinceId', 'districtId', 'subdistrictId', 'zipcode'];
const REQUIRED = ['storeName', 'storeCategory', ...LOCATION];
const NAMES = ['storeName', 'storeNameEn'];
const NAME_EN_RE = /^[A-Za-z0-9 .,'&()\-/+!#@:_]+$/;
const DUPLICATE = { uq_store_name: 'ชื่อร้านนี้มีอยู่ในระบบแล้ว', uq_store_name_en: 'ชื่อร้านภาษาอังกฤษนี้มีอยู่ในระบบแล้ว' };

// Returns { v } (clean fields) or { error }. On update, null clears an optional field.
const validate = (b, create) => {
  const v = {};
  for (const k of [...Object.keys(TEXT), ...Object.keys(INTS), 'zipcode']) {
    let x = b[k];
    if (x === undefined || x === null) {
      if (REQUIRED.includes(k) && (create || x === null)) return { error: `${k} ต้องระบุ` };
      if (x === null) v[k] = null;
      continue;
    }
    if (k in INTS) {
      if (!Number.isInteger(x) || x < 1 || x > INTS[k]) return { error: `${k} ไม่ถูกต้อง` };
    } else if (k === 'zipcode') {
      if (typeof x !== 'string' || !/^\d{5}$/.test(x)) return { error: 'zipcode ต้องเป็นตัวเลข 5 หลัก' };
    } else {
      if (typeof x !== 'string' || x.includes('\0')) return { error: `${k} ไม่ถูกต้อง` };
      x = x.trim();
      if (NAMES.includes(k)) {
        // Normalize so look-alike names cannot slip past the duplicate check.
        x = x.normalize('NFC').replace(/\s+/g, ' ');
        if (/[\p{Cc}\p{Cf}]/u.test(x)) return { error: `${k} มีอักขระที่ไม่อนุญาต` };
      }
      if (!x || x.length > TEXT[k]) return { error: `${k} ต้องยาว 1-${TEXT[k]} ตัวอักษร` };
      if (k === 'storeNameEn' && !NAME_EN_RE.test(x)) return { error: 'storeNameEn ต้องเป็นภาษาอังกฤษ ตัวเลข หรือเครื่องหมายทั่วไป' };
    }
    v[k] = x;
  }
  if (!create) {
    if (!Object.keys(v).length) return { error: 'ไม่มีข้อมูลที่ต้องการแก้ไข' };
    if (LOCATION.some((k) => k in v) && !LOCATION.every((k) => k in v))
      return { error: `การแก้ที่อยู่ต้องส่ง ${LOCATION.join(', ')} ครบทุกค่า` };
  }
  return { v };
};

// api-agent rule: a userId in the body that differs from the token is rejected.
const foreignBody = (req) => req.body?.userId !== undefined && String(req.body.userId) !== String(req.userId);

const int = (x, def, max) => {
  if (x === undefined) return def;
  const n = Number(x);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : NaN;
};

// Wraps a handler: duplicate name -> 409, bad category FK -> 404, anything else -> logged 500.
const h = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (e) {
    if (e.code === '23505' && DUPLICATE[e.constraint]) return fail(res, 409, DUPLICATE[e.constraint]);
    if (e.code === '23503' && e.constraint === 'store_store_category_fkey') return fail(res, 404, 'ไม่พบประเภทร้าน');
    logError(req, e);
    fail(res, 500, 'เกิดข้อผิดพลาดภายในระบบ');
  }
};

const badLocation = async (res, v) => {
  if (!('provinceId' in v) || await Store.isValidLocation(v)) return false;
  fail(res, 400, 'จังหวัด อำเภอ ตำบล หรือรหัสไปรษณีย์ไม่สัมพันธ์กัน');
  return true;
};

exports.create = h(async (req, res) => {
  if (foreignBody(req)) return fail(res, 400, 'ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้');
  const { v, error } = validate(req.body || {}, true);
  if (error) return fail(res, 400, error);
  if (await badLocation(res, v)) return;
  const id = await Store.create(req.userId, v);
  if (!id) return fail(res, 403, 'บัญชีผู้ใช้ไม่สามารถสร้างร้านค้าได้');
  res.status(201).json(await Store.findById(id));
});

exports.list = h(async (req, res) => {
  const { q } = req.query;
  const page = int(req.query.page, 1, 1e6), limit = int(req.query.limit, 20, 100);
  const storeCategory = int(req.query.storeCategory, undefined, 32767);
  const provinceId = int(req.query.provinceId, undefined, MAX_INT);
  if ([page, limit, storeCategory, provinceId].some(Number.isNaN) || (q !== undefined && (typeof q !== 'string' || q.includes('\0'))))
    return fail(res, 400, 'query ไม่ถูกต้อง');
  const { rows, total } = await Store.list({ q, storeCategory, provinceId, limit, offset: (page - 1) * limit });
  res.json({ data: rows, page, limit, total });
});

exports.mine = h(async (req, res) => res.json({ data: await Store.findByOwner(req.userId) }));

exports.get = h(async (req, res) => {
  if (!ID_RE.test(req.params.id)) return fail(res, 400, 'id ไม่ถูกต้อง');
  const s = await Store.findById(req.params.id);
  s ? res.json(s) : fail(res, 404, 'ไม่พบร้านค้า');
});

exports.update = h(async (req, res) => {
  if (foreignBody(req)) return fail(res, 400, 'ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้');
  const s = req.store;
  const { v, error } = validate(req.body || {}, false);
  if (error) return fail(res, 400, error);
  if (await badLocation(res, v)) return;
  if (!await Store.update(s.id, req.userId, v)) return fail(res, 404, 'ไม่พบร้านค้า');
  res.json(await Store.findById(s.id));
});

exports.uploadImage = h(async (req, res) => {
  const s = req.store;
  const ext = Buffer.isBuffer(req.body) && upload.detect(req.body);
  if (!ext) return fail(res, 400, 'ต้องเป็นไฟล์ภาพ JPEG, PNG หรือ WEBP');
  const url = await upload.save(req.body, ext);
  let swapped;
  try {
    swapped = await Store.setImage(s.id, req.userId, url);
  } catch (e) {
    await upload.remove(url).catch((x) => logError(req, x));
    throw e;
  }
  // The file that is no longer referenced goes away; a cleanup failure must not fail the request.
  await upload.remove(swapped ? swapped.old : url).catch((x) => logError(req, x));
  if (!swapped) return fail(res, 404, 'ไม่พบร้านค้า');
  res.json(await Store.findById(s.id));
});

exports.remove = h(async (req, res) => {
  await Store.softDelete(req.store.id, req.userId);
  res.status(204).end();
});

exports.types = h(async (req, res) => res.json({ data: await Store.listTypes() }));

exports.provinces = h(async (req, res) => res.json({ data: await Store.listProvinces() }));

const children = (list) => h(async (req, res) => {
  const id = int(req.params.id, NaN, MAX_INT);
  if (Number.isNaN(id)) return fail(res, 400, 'id ไม่ถูกต้อง');
  res.json({ data: await list(id) });
});
exports.districts = children((id) => Store.listDistricts(id));
exports.subdistricts = children((id) => Store.listSubdistricts(id));
