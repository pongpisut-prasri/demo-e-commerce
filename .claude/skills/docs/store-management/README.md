# Store Management

สร้าง แก้ไข ดูรายละเอียด ค้นหา และลบ (soft delete) ร้านค้า พร้อมรูปร้านและข้อมูลพื้นที่
Requirement: `.claude/skills/requirement/store-management-requirement.md`
API Document: [API.md](API.md) · ผลทดสอบ: [test-report.md](test-report.md)

## โครงสร้างไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `src/routes/storeRoutes.js` | route ของร้านค้าและข้อมูลพื้นที่, สิทธิ์ของแต่ละ route, ตัวรับไฟล์รูป |
| `src/middlewares/preAuthorize.js` | ตรวจ login, สถานะ, role และความเป็นเจ้าของ |
| `src/controllers/storeController.js` | validate, ตอบ response |
| `src/models/storeModel.js` | SQL ทั้งหมด |
| `src/utils/upload.js` | ตรวจชนิดไฟล์, บันทึกและลบรูป |
| `migrations/003_store.sql` | แทนตาราง `stores` ด้วย `store`, สร้างตารางพื้นที่, เพิ่ม `users.status` |
| `migrations/004_seed_bangkok.sql` | ข้อมูลกรุงเทพ: 50 เขต 180 แขวง พร้อมรหัสไปรษณีย์ |
| `tests/store.test.js`, `tests/preAuthorize.test.js` | test ของร้านค้าและตารางสิทธิ์ |

ลำดับ migration: `001` → `002` → `003` → `004` โดย `003` รันครั้งเดียว และจะหยุดถ้า `stores` มีข้อมูล ส่วน `004` รันซ้ำได้

## Database

```
province (id PK)
  └─ district (id PK, province_id FK)
       └─ subdistrict (id PK, district_id FK, zipcode)
store (province_id, district_id, subdistrict_id) → ตารางพื้นที่ข้างต้น
store.store_category → store_types.id
store.user_id → users.id
```

### store

| Column | Type | หมายเหตุ |
|---|---|---|
| id | BIGSERIAL PK | |
| store_name | VARCHAR(150) | NOT NULL, ห้ามซ้ำ |
| store_name_en | VARCHAR(150) | ห้ามซ้ำถ้ามีค่า |
| description | VARCHAR(2000) | |
| store_category | SMALLINT | NOT NULL |
| province_id, district_id, subdistrict_id | INT | NOT NULL |
| zipcode | CHAR(5) | NOT NULL |
| description_store_location | VARCHAR(500) | |
| status | VARCHAR(20) | `ACTIVE` (ค่าเริ่มต้น) / `INACTIVE` |
| user_id | INT | เจ้าของ, 1 user มีได้หลายร้าน |
| store_profile_image | VARCHAR(500) | path เช่น `/uploads/stores/<uuid>.jpg` |
| created_at, updated_at | TIMESTAMPTZ | |

- composite FK `(district_id, province_id)` และ `(subdistrict_id, district_id)` กันพื้นที่ผิดความสัมพันธ์ในระดับ database
- unique index `uq_store_name`, `uq_store_name_en` บน `lower(...)` เฉพาะร้าน `ACTIVE`
- `users.status` เพิ่มใหม่ ค่าเริ่มต้น `ACTIVE` ร้านของ user ที่ `INACTIVE` จะไม่ถูกแสดง และ user นั้นสร้างร้านไม่ได้
- ตาราง `province`, `district`, `subdistrict`, `store` เปิด RLS โดยไม่มี policy จึงเข้าผ่าน Supabase API ตรงๆ ไม่ได้ ต้องผ่าน backend
- ข้อมูลพื้นที่มาจาก [kongvut/thai-province-data](https://github.com/kongvut/thai-province-data) ใช้ id ตามชุดข้อมูล (เช่น กรุงเทพ `1`, เขตพระนคร `1001`, แขวง `100101`)

### Query ตั้งต้น

Requirement ใช้ `RIGHT JOIN user` ระบบใช้ `JOIN users u ON u.id = s.user_id AND u.status <> 'INACTIVE'` ซึ่งได้ผลเท่ากันเมื่อมี `WHERE s.user_id = $1` และเลือกคอลัมน์เองเพื่อไม่ให้ `password_hash` หรือ OAuth id หลุดออกไป ระบบกรอง `s.status = 'ACTIVE'` เพิ่มด้วย

## Endpoints

Base path `/api` — error ใช้รูปแบบ `{ status, httpCode, description, message }`

| Method | Path | Auth | สำเร็จ | error |
|---|---|---|---|---|
| GET | `/store-types` | - | 200 `{data}` | |
| GET | `/provinces` | - | 200 `{data}` | |
| GET | `/provinces/:id/districts` | - | 200 `{data}` | 400 |
| GET | `/districts/:id/subdistricts` | - | 200 `{data}` (มี `zipcode`) | 400 |
| GET | `/stores` | - | 200 `{data,page,limit,total}` | 400 |
| GET | `/stores/mine` | admin | 200 `{data}` | 401, 403 |
| GET | `/stores/:id` | - | 200 store | 400, 404 |
| POST | `/stores` | admin | 201 store | 400, 401, 403, 404, 409 |
| PATCH | `/stores/:id` | admin + เจ้าของ | 200 store | 400, 401, 403, 404, 409 |
| PUT | `/stores/:id/profile-image` | admin + เจ้าของ | 200 store | 400, 401, 403, 404 |
| DELETE | `/stores/:id` | admin + เจ้าของ | 204 | 400, 401, 403, 404 |

ทุก endpoint อาจตอบ 500 (log ฝั่ง server ไม่ส่งรายละเอียดภายในออกไป)

Query ของ `GET /stores`: `q` (ขึ้นต้นด้วยชื่อร้าน), `storeCategory`, `provinceId`, `page` (ค่าเริ่มต้น 1), `limit` (ค่าเริ่มต้น 20 สูงสุด 100)

### Body ของ POST และ PATCH

| Field | บังคับตอนสร้าง | เงื่อนไข |
|---|---|---|
| storeName | ✔ | 1-150 ตัวอักษร, ห้ามมีอักขระควบคุมหรืออักขระล่องหน |
| storeNameEn | | 1-150, อังกฤษ ตัวเลข ช่องว่าง `. , ' & ( ) - / + ! # @ : _` |
| description | | 1-2000 |
| storeCategory | ✔ | id ใน `store_types` (ไม่พบตอบ 404) |
| provinceId, districtId, subdistrictId | ✔ | ต้องสัมพันธ์กัน |
| zipcode | ✔ | ตัวเลข 5 หลัก ตรงกับแขวง/ตำบล |
| descriptionStoreLocation | | 1-500 |

- PATCH ส่งเฉพาะฟิลด์ที่แก้ ส่ง `null` เพื่อล้างฟิลด์ที่ไม่บังคับ ถ้าแก้ที่อยู่ต้องส่ง 4 ฟิลด์ครบ
- `id`, `status`, `storeProfileImage` จาก body จะถูกละเว้น
- `userId` ใน body ที่ไม่ตรงกับ token ตอบ 400

ตัวอย่าง:
```json
{ "storeName": "ร้านกาแฟ A", "storeNameEn": "Coffee A", "storeCategory": 2,
  "provinceId": 1, "districtId": 1001, "subdistrictId": 100101, "zipcode": "10200" }
```

### Response ของ store

`id, storeName, storeNameEn, description, storeCategory, storeCategoryName, provinceId, provinceName, districtId, districtName, subdistrictId, subdistrictName, zipcode, descriptionStoreLocation, storeProfileImage, status, userId, createdAt, updatedAt`

## สิทธิ์การเข้าถึง

เฉพาะ `admin` ที่ `ACTIVE` เท่านั้นที่จัดการร้านได้ และแก้ได้เฉพาะร้านของตัวเอง ผู้ดูแลระบบเป็นคนให้สิทธิ์ `admin` แก่เจ้าของร้าน ยังไม่มี API สำหรับให้สิทธิ์ รายละเอียดการทำงานอยู่ใน [เอกสาร authentication](../authentication/README.md#การตรวจสิทธิ์-preauthorize)

ให้สิทธิ์ (รันซ้ำได้):
```sql
INSERT INTO user_role (user_id, role_code)
SELECT id, 'admin' FROM users WHERE email = '<email>'
ON CONFLICT DO NOTHING;
```

ถอนสิทธิ์:
```sql
DELETE FROM user_role
WHERE role_code = 'admin' AND user_id = (SELECT id FROM users WHERE email = '<email>');
```

email ที่สมัครผ่านระบบถูกเก็บเป็นตัวพิมพ์เล็กสำหรับ `/register` และ Google ID token ตรวจจำนวนแถวที่ได้รับผลหลังรัน ถ้าเป็น 0 ตอนให้สิทธิ์ครั้งแรก แปลว่าไม่พบ email นั้น

## การตรวจชื่อซ้ำ

- ตรวจทั้งระบบ แยกกันระหว่าง `storeName` และ `storeNameEn` ไม่สนตัวพิมพ์เล็ก/ใหญ่
- ก่อนบันทึกจะตัดช่องว่างหัวท้าย รวมช่องว่างซ้ำเป็นหนึ่ง และทำ Unicode NFC
- ใช้ unique index จึงกันได้แม้มีคำขอพร้อมกัน ซ้ำตอบ 409
- ชื่อของร้านที่ถูกลบ (`INACTIVE`) นำกลับมาใช้ได้

## รูปร้านค้า

สร้างร้านก่อน แล้วอัปโหลดรูปด้วย `PUT /stores/:id/profile-image` โดยส่งตัวไฟล์เป็น body ตรงๆ (ไม่ใช่ multipart)

```js
fetch(`/api/stores/${id}/profile-image`, {
  method: 'PUT',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.type },
  body: file,
});
```

- รับ JPEG, PNG, WEBP ขนาดไม่เกิน 2 MB
- ชนิดไฟล์ตรวจจาก signature ต้นไฟล์ ชื่อไฟล์สุ่มใหม่ (UUID)
- อัปโหลดใหม่จะลบไฟล์เดิม ส่วนการ soft delete ร้านจะไม่ลบรูป
- เสิร์ฟที่ `/uploads/stores/<file>` (public) พร้อม `X-Content-Type-Options: nosniff`
- เก็บที่ `UPLOAD_DIR` (ค่าเริ่มต้น `./uploads`)

## การเปลี่ยนแปลงจากระบบเดิม (ไม่ backward compatible)

| เดิม | ใหม่ |
|---|---|
| `name`, `storeTypeId`, `storeTypeName`, `ownerId`, `postalCode` | `storeName`, `storeCategory`, `storeCategoryName`, `userId`, `zipcode` |
| `address` | `descriptionStoreLocation` |
| `province`, `district`, `subdistrict` (ข้อความ) | `provinceId`, `districtId`, `subdistrictId` |
| `latitude`, `longitude` | ตัดออก |
| query `storeTypeId`, `province` | `storeCategory`, `provinceId` |

## ข้อจำกัดที่ทราบ

- มีข้อมูลพื้นที่เฉพาะกรุงเทพ
- รูปเก็บบน disk ของ server ต้องย้ายไป object storage ก่อนรันหลาย instance หรือ deploy บน host ที่ไฟล์หายเมื่อ restart
- ไม่ resize รูป และไม่ลบ metadata (EXIF)
- ตรวจแค่ signature ต้นไฟล์ ไม่ได้ decode ภาพทั้งไฟล์
- ยังไม่มี rate limit ของ route ร้านค้าและการอัปโหลด และไม่จำกัดจำนวนร้านต่อ user
- `users.status = 'INACTIVE'` ยังไม่ห้าม login แต่ token ใช้กับ endpoint ที่ต้อง login ไม่ได้
- ร้านของผู้ที่ถูกถอนสิทธิ์ `admin` ยังแสดงในหน้าสาธารณะ แต่แก้ไขไม่ได้
