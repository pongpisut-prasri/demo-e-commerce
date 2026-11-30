# API Document: Store Management

API สำหรับจัดการข้อมูลร้านค้า รูปร้าน ประเภทร้าน และข้อมูลพื้นที่

- **Base URL:** `http://localhost:3000/api` (port ตาม `PORT`)
- **รูปแบบข้อมูล:** JSON ยกเว้นการอัปโหลดรูปที่ส่งตัวไฟล์
- **CORS:** รับเฉพาะ origin ที่อยู่ใน `FRONTEND_ORIGINS`

## สารบัญ

| # | Method | Path | Auth | หน้าที่ |
|---|---|---|---|---|
| 1 | GET | [`/store-types`](#1-get-store-types) | - | ประเภทร้าน |
| 2 | GET | [`/provinces`](#2-get-provinces) | - | จังหวัด |
| 3 | GET | [`/provinces/:id/districts`](#3-get-provincesiddistricts) | - | อำเภอ/เขต |
| 4 | GET | [`/districts/:id/subdistricts`](#4-get-districtsidsubdistricts) | - | ตำบล/แขวง และรหัสไปรษณีย์ |
| 5 | GET | [`/stores`](#5-get-stores) | - | ค้นหาร้าน |
| 6 | GET | [`/stores/mine`](#6-get-storesmine) | ✔ admin | ร้านของฉัน |
| 7 | GET | [`/stores/:id`](#7-get-storesid) | - | รายละเอียดร้าน |
| 8 | POST | [`/stores`](#8-post-stores) | ✔ admin | สร้างร้าน |
| 9 | PATCH | [`/stores/:id`](#9-patch-storesid) | ✔ admin และเจ้าของ | แก้ไขร้าน |
| 10 | PUT | [`/stores/:id/profile-image`](#10-put-storesidprofile-image) | ✔ admin และเจ้าของ | อัปโหลดรูปร้าน |
| 11 | DELETE | [`/stores/:id`](#11-delete-storesid) | ✔ admin และเจ้าของ | ลบร้าน |

---

## ข้อตกลงร่วม

### Authentication

endpoint ที่มีเครื่องหมาย ✔ ต้องส่ง header นี้ และต้องมีสิทธิ์ตาม [ตารางสิทธิ์](#สิทธิ์การเข้าถึง)

```
Authorization: Bearer <token>
```

### สิทธิ์การเข้าถึง

| สัญลักษณ์ | เงื่อนไข |
|---|---|
| - | ไม่ต้อง login |
| ✔ admin | บัญชี `ACTIVE` และมี role `admin` |
| ✔ admin และเจ้าของ | เหมือนข้างบน และเป็นเจ้าของร้านตาม `:id` (admin คนอื่นเข้าไม่ได้) |

ระบบอ่านสถานะและ role ปัจจุบันจากฐานข้อมูลทุกครั้ง การให้หรือถอนสิทธิ์จึงมีผลทันทีโดยไม่ต้อง login ใหม่

endpoint ที่ต้อง login ตรวจตามลำดับนี้ **ก่อน** ตรวจ request body:

| ลำดับ | ตรวจ | ไม่ผ่าน |
|---|---|---|
| 1 | token | 401 `token ไม่ถูกต้องหรือหมดอายุ` |
| 2 | มีผู้ใช้อยู่จริง | 401 `ไม่พบผู้ใช้` |
| 3 | บัญชี `ACTIVE` | 403 `บัญชีผู้ใช้ถูกปิดการใช้งาน` |
| 4 | role `admin` | 403 `ไม่มีสิทธิ์เข้าถึง` |
| 5 | ร้านตาม `:id` (เฉพาะ endpoint ของเจ้าของ) | 400 `id ไม่ถูกต้อง`, 404 `ไม่พบร้านค้า`, 403 `ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้` |

error ในตารางนี้ใช้กับข้อ 6, 8, 9, 10 และ 11 ตามขั้นที่เกี่ยวข้อง

ขอ token จาก `POST /api/auth/login` หรือวิธีอื่นใน [เอกสาร authentication](../authentication/README.md) ระบบระบุตัวผู้ใช้จาก token เท่านั้น จึงไม่ต้องส่ง `userId` ถ้าส่ง `userId` ที่ไม่ตรงกับ token ใน `POST` หรือ `PATCH` จะตอบ 400

### Error

```json
{ "status": "NOT_FOUND", "httpCode": 404, "description": "ไม่พบร้านค้า", "message": "ไม่พบร้านค้า" }
```

`message` มีค่าเท่ากับ `description`

| httpCode | status | ความหมาย |
|---|---|---|
| 400 | `BAD_REQUEST` | ข้อมูลไม่ถูกต้อง |
| 401 | `UNAUTHORIZED` | ไม่มี token, token ไม่ถูกต้องหรือหมดอายุ (`token ไม่ถูกต้องหรือหมดอายุ`) |
| 403 | `FORBIDDEN` | ไม่มีสิทธิ์ |
| 404 | `NOT_FOUND` | ไม่พบข้อมูล |
| 409 | `CONFLICT` | ชื่อร้านซ้ำ |
| 500 | `INTERNAL_ERROR` | `เกิดข้อผิดพลาดภายในระบบ` (เกิดได้ทุก endpoint) |

JSON ผิดรูปแบบ หรือ body ใหญ่เกินกำหนด (JSON 10 KB, รูป 2 MB) ตอบ 400 `request body ไม่ถูกต้อง`

path ที่ไม่มีใน API จะตอบ 404 ตามค่าเริ่มต้นของ Express ซึ่ง**ไม่ใช่ JSON**

### Store object

endpoint ของร้านใช้โครงสร้างนี้

```json
{
  "id": "12",
  "storeName": "ร้านกาแฟ A",
  "storeNameEn": "Coffee A",
  "description": "กาแฟคั่วเอง",
  "storeCategory": 2,
  "storeCategoryName": "ร้านกาแฟ",
  "provinceId": 1,
  "provinceName": "กรุงเทพมหานคร",
  "districtId": 1001,
  "districtName": "พระนคร",
  "subdistrictId": 100101,
  "subdistrictName": "พระบรมมหาราชวัง",
  "zipcode": "10200",
  "descriptionStoreLocation": "12 ถ.หน้าพระลาน",
  "storeProfileImage": null,
  "status": "ACTIVE",
  "userId": 7,
  "createdAt": "2026-11-28T10:00:00.000Z",
  "updatedAt": "2026-11-28T10:00:00.000Z"
}
```

| Field | Type | เป็น null ได้ | หมายเหตุ |
|---|---|---|---|
| id | **string** | | ตัวเลขในรูป string เพราะเป็น BIGINT |
| storeName | string | | |
| storeNameEn | string | ✔ | |
| description | string | ✔ | |
| storeCategory | number | | id จาก `/store-types` |
| storeCategoryName | string | | |
| provinceId, districtId, subdistrictId | number | | |
| provinceName, districtName, subdistrictName | string | | ชื่อภาษาไทย |
| zipcode | string | | 5 หลัก |
| descriptionStoreLocation | string | ✔ | |
| storeProfileImage | string | ✔ | path เช่น `/uploads/stores/<uuid>.jpg` ต่อท้าย host ของ API โดยไม่มี `/api` |
| status | string | | เป็น `ACTIVE` เสมอ เพราะร้านที่ลบแล้วไม่ถูกส่งออกมา |
| userId | number | | เจ้าของร้าน |
| createdAt, updatedAt | string | | ISO 8601 (UTC) |

ร้านที่ถูกลบ หรือเจ้าของมีสถานะ `INACTIVE` จะไม่ปรากฏในทุก endpoint

---

## 1. GET /store-types

**Response 200** เรียงตามชื่อ
```json
{ "data": [ { "id": 2, "name": "ร้านกาแฟ" } ] }
```

## 2. GET /provinces

ตอนนี้มีเฉพาะกรุงเทพมหานคร

**Response 200** เรียงตามชื่อภาษาไทย
```json
{ "data": [ { "id": 1, "nameTh": "กรุงเทพมหานคร", "nameEn": "Bangkok" } ] }
```

## 3. GET /provinces/:id/districts

| Path param | Type | เงื่อนไข |
|---|---|---|
| id | integer | id จังหวัด, 1 ถึง 2147483647 |

**Response 200** เรียงตามชื่อภาษาไทย ถ้าไม่มีจังหวัดนั้นจะได้ `data: []`
```json
{ "data": [ { "id": 1001, "nameTh": "พระนคร", "nameEn": "Phra Nakhon" } ] }
```

**Error:** 400 `id ไม่ถูกต้อง`

## 4. GET /districts/:id/subdistricts

| Path param | Type | เงื่อนไข |
|---|---|---|
| id | integer | id อำเภอ/เขต, 1 ถึง 2147483647 |

**Response 200** เรียงตามชื่อภาษาไทย ถ้าไม่มีอำเภอนั้นจะได้ `data: []`
```json
{ "data": [ { "id": 100101, "nameTh": "พระบรมมหาราชวัง", "nameEn": "Phra Borom Maha Ratchawang", "zipcode": "10200" } ] }
```

ใช้ `zipcode` ของตำบลที่เลือกเป็นค่า `zipcode` ตอนบันทึกร้าน

**Error:** 400 `id ไม่ถูกต้อง`

## 5. GET /stores

| Query | Type | ค่าเริ่มต้น | เงื่อนไข |
|---|---|---|---|
| q | string | - | ค้นร้านที่ `storeName` **ขึ้นต้นด้วย**คำนี้ ไม่สนตัวพิมพ์เล็ก/ใหญ่ |
| storeCategory | integer | - | 1 ถึง 32767 |
| provinceId | integer | - | 1 ถึง 2147483647 |
| page | integer | 1 | 1 ถึง 1000000 |
| limit | integer | 20 | 1 ถึง 100 |

ถ้าไม่ต้องการกรอง ให้ตัด parameter ออก อย่าส่งค่าว่าง (เช่น `page=` จะตอบ 400)

```
GET /api/stores?q=ร้านกาแฟ&storeCategory=2&provinceId=1&page=1&limit=20
```

**Response 200** เรียงจากร้านใหม่ไปเก่า
```json
{ "data": [ /* Store object */ ], "page": 1, "limit": 20, "total": 1 }
```

`total` คือจำนวนร้านทั้งหมดที่ตรงเงื่อนไข

**Error:** 400 `query ไม่ถูกต้อง`

## 6. GET /stores/mine

ร้านทั้งหมดของผู้ใช้ตาม token ไม่แบ่งหน้า

**Response 200** เรียงจากร้านใหม่ไปเก่า ถ้าไม่มีร้านจะได้ `data: []`
```json
{ "data": [ /* Store object */ ] }
```

**Error:** 401

## 7. GET /stores/:id

| Path param | เงื่อนไข |
|---|---|
| id | ตัวเลขจำนวนเต็มบวก ไม่เกิน 18 หลัก |

**Response 200:** Store object

| Error | description |
|---|---|
| 400 | `id ไม่ถูกต้อง` |
| 404 | `ไม่พบร้านค้า` |

## 8. POST /stores

สร้างร้าน admin หนึ่งคนมีได้หลายร้าน

**Headers:** `Authorization`, `Content-Type: application/json` (ถ้าไม่ส่ง `Content-Type` นี้ จะตอบ 400 ว่าไม่ได้ระบุ field)

### Request body

| Field | Type | บังคับ | เงื่อนไข |
|---|---|---|---|
| storeName | string | ✔ | 1-150 ตัวอักษร, ห้ามซ้ำ |
| storeNameEn | string | | 1-150, `A-Z a-z 0-9` ช่องว่าง และ `. , ' & ( ) - / + ! # @ : _`, ห้ามซ้ำ |
| description | string | | 1-2000 |
| storeCategory | integer | ✔ | id จาก `/store-types` |
| provinceId | integer | ✔ | |
| districtId | integer | ✔ | ต้องอยู่ในจังหวัดที่เลือก |
| subdistrictId | integer | ✔ | ต้องอยู่ในอำเภอที่เลือก |
| zipcode | string | ✔ | ตัวเลข 5 หลัก ตรงกับตำบล |
| descriptionStoreLocation | string | | 1-500 |

- field ที่เป็นตัวเลขต้องส่งเป็น number ไม่ใช่ `"1"`
- ระบบตัดช่องว่างหัวท้ายของข้อความ ถ้าไม่มีค่าให้ไม่ส่งหรือส่ง `null` (ข้อความว่างตอบ 400)
- `storeName` และ `storeNameEn` จะถูกรวมช่องว่างซ้ำเป็นหนึ่ง และห้ามมีอักขระควบคุมหรืออักขระล่องหน
- ชื่อซ้ำตรวจกับร้านที่ยังใช้งานทั้งระบบ ไม่สนตัวพิมพ์เล็ก/ใหญ่ โดยเทียบ `storeName` กับ `storeName` และ `storeNameEn` กับ `storeNameEn`
- `id`, `status`, `storeProfileImage` ที่ส่งมาจะถูกละเว้น ส่วนรูปให้อัปโหลดด้วย [ข้อ 10](#10-put-storesidprofile-image)

```json
{
  "storeName": "ร้านกาแฟ A",
  "storeNameEn": "Coffee A",
  "description": "กาแฟคั่วเอง",
  "storeCategory": 2,
  "provinceId": 1,
  "districtId": 1001,
  "subdistrictId": 100101,
  "zipcode": "10200",
  "descriptionStoreLocation": "12 ถ.หน้าพระลาน"
}
```

**Response 201:** Store object

| Error | description |
|---|---|
| 400 | `<field> ต้องระบุ` |
| 400 | `<field> ไม่ถูกต้อง` |
| 400 | `<field> ต้องยาว 1-<max> ตัวอักษร` |
| 400 | `<field> มีอักขระที่ไม่อนุญาต` |
| 400 | `storeNameEn ต้องเป็นภาษาอังกฤษ ตัวเลข หรือเครื่องหมายทั่วไป` |
| 400 | `zipcode ต้องเป็นตัวเลข 5 หลัก` |
| 400 | `จังหวัด อำเภอ ตำบล หรือรหัสไปรษณีย์ไม่สัมพันธ์กัน` |
| 400 | `ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้` (`userId` ไม่ตรง token) |
| 401 | token ไม่ผ่าน |
| 403 | `บัญชีผู้ใช้ไม่สามารถสร้างร้านค้าได้` (บัญชี `INACTIVE` หรือไม่มีแล้ว) |
| 404 | `ไม่พบประเภทร้าน` |
| 409 | `ชื่อร้านนี้มีอยู่ในระบบแล้ว` |
| 409 | `ชื่อร้านภาษาอังกฤษนี้มีอยู่ในระบบแล้ว` |

ระบบตอบ error ทีละหนึ่งรายการ

## 9. PATCH /stores/:id

แก้ไขร้าน ใช้ field และเงื่อนไขเดียวกับ [ข้อ 8](#8-post-stores)

| กรณี | วิธีส่ง |
|---|---|
| ไม่แก้ field | ไม่ต้องส่ง |
| ล้างค่า `storeNameEn`, `description`, `descriptionStoreLocation` | ส่ง `null` |
| field บังคับ | ส่ง `null` ไม่ได้ |
| แก้ที่อยู่ | ส่ง `provinceId`, `districtId`, `subdistrictId`, `zipcode` **ครบทั้ง 4** |

ต้องมี field ที่แก้ได้อย่างน้อย 1 รายการ

```json
{ "description": "เปิดทุกวัน", "storeNameEn": null }
```

```json
{ "provinceId": 1, "districtId": 1002, "subdistrictId": 100201, "zipcode": "10300" }
```

**Response 200:** Store object หลังแก้ไข

| Error | description |
|---|---|
| 400 | `id ไม่ถูกต้อง` |
| 400 | `ไม่มีข้อมูลที่ต้องการแก้ไข` |
| 400 | `การแก้ที่อยู่ต้องส่ง provinceId, districtId, subdistrictId, zipcode ครบทุกค่า` |
| 400 | error ของ field, ที่อยู่ และ `userId` แบบเดียวกับข้อ 8 |
| 401 | token ไม่ผ่าน |
| 403 | `ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้` (ไม่ใช่เจ้าของ) |
| 404 | `ไม่พบร้านค้า` หรือ `ไม่พบประเภทร้าน` |
| 409 | ชื่อร้านซ้ำ แบบเดียวกับข้อ 8 |

## 10. PUT /stores/:id/profile-image

อัปโหลดหรือเปลี่ยนรูปร้าน ไฟล์เดิมจะถูกลบ

| รายการ | ค่า |
|---|---|
| Header | `Content-Type: image/jpeg`, `image/png` หรือ `image/webp` |
| Body | **ตัวไฟล์โดยตรง** ไม่ใช่ `multipart/form-data` และไม่ใช่ base64 |
| ขนาด | ไม่เกิน 2 MB |

ระบบกำหนดชนิดไฟล์จากเนื้อหาจริง และตั้งชื่อไฟล์ใหม่ รูปที่อัปโหลดเปิดได้โดยไม่ต้องใช้ token

```bash
curl -X PUT http://localhost:3000/api/stores/12/profile-image \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: image/jpeg" \
  --data-binary @shop.jpg
```

```js
await fetch(`${API}/stores/${id}/profile-image`, {
  method: 'PUT',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.type },
  body: file,
});
```

**Response 200:** Store object ที่มี `storeProfileImage` ใหม่

| Error | description |
|---|---|
| 400 | `id ไม่ถูกต้อง` |
| 400 | `ต้องเป็นไฟล์ภาพ JPEG, PNG หรือ WEBP` |
| 400 | `request body ไม่ถูกต้อง` (เกิน 2 MB) |
| 401 | token ไม่ผ่าน |
| 403 | `ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้` |
| 404 | `ไม่พบร้านค้า` |

## 11. DELETE /stores/:id

ลบแบบ soft delete โดยเปลี่ยน `status` เป็น `INACTIVE` ข้อมูลและรูปยังเก็บไว้ ชื่อร้านนำกลับมาใช้ใหม่ได้ และยังไม่มี API สำหรับกู้คืน

**Response 204:** ไม่มี body

| Error | description |
|---|---|
| 400 | `id ไม่ถูกต้อง` |
| 401 | token ไม่ผ่าน |
| 403 | `ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้` |
| 404 | `ไม่พบร้านค้า` (รวมร้านที่ลบไปแล้ว) |

---

## ลำดับการเรียกสำหรับฟอร์มสร้างร้าน

1. โหลด `GET /store-types` และ `GET /provinces`
2. เมื่อเลือกจังหวัด เรียก `GET /provinces/:id/districts`
3. เมื่อเลือกอำเภอ เรียก `GET /districts/:id/subdistricts`
4. เมื่อเลือกตำบล เติม `zipcode` จากข้อมูลตำบล
5. บันทึกด้วย `POST /stores`
6. ถ้ามีรูป เรียก `PUT /stores/:id/profile-image` ด้วย `id` จากข้อ 5

ถ้าข้อ 6 ไม่สำเร็จ ร้านถูกสร้างแล้ว ให้อัปโหลดรูปซ้ำด้วย `id` เดิม ไม่ต้องสร้างร้านใหม่

เมื่อผู้ใช้เปลี่ยนจังหวัดหรืออำเภอ ให้ล้างค่าที่เลือกไว้ในระดับถัดลงไป
