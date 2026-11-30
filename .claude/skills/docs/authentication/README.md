# Authentication

ระบบยืนยันตัวตนด้วย email/password และ Google Sign-In ออก JWT ให้ client ใช้เรียก API อื่น

## โครงสร้างไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `src/routes/authRoutes.js` | กำหนด route `/api/auth/*` และ rate limit |
| `src/controllers/authController.js` | logic ของ register / login / google |
| `src/middlewares/auth.js` | ตรวจ JWT (ถูกเรียกโดย `preAuthorize`) |
| `src/middlewares/preAuthorize.js` | ตรวจสิทธิ์ของทุก route |
| `src/middlewares/errors.js` | รูปแบบ error response (`fail`) |
| `src/utils/crypto.js` | เข้า/ถอดรหัส AES-256-GCM ของข้อมูลใน token |
| `src/models/userModel.js` | query ตาราง `users` (`findByEmail`, `findByGoogleId`, `create`) |
| `db/schema.sql` | schema ตาราง `users` |
| `tests/auth.test.js` | test ของ endpoint ทั้งหมด |

## Endpoints

Base path: `/api/auth` (body เป็น JSON ขนาดไม่เกิน 10kb)

### POST /register
Request: `{ "email": string, "password": string, "name"?: string }`

- email ต้องเป็นรูปแบบ email ที่ถูกต้อง และจะถูกแปลงเป็นตัวพิมพ์เล็กก่อนบันทึก
- password ยาว 8-72 ตัวอักษร (bcrypt ใช้ได้ไม่เกิน 72 bytes)
- เก็บ password เป็น bcrypt hash (cost 10)

| Status | เมื่อ |
|---|---|
| 201 | สมัครสำเร็จ คืน `{ token, user }` |
| 400 | email หรือ password ไม่ผ่านเงื่อนไข |
| 409 | email ซ้ำ (รวมกรณีสมัครพร้อมกันที่ชน unique index, code `23505`) |
| 500 | error ภายในระบบ |

### POST /login
Request: `{ "email": string, "password": string }`

| Status | เมื่อ |
|---|---|
| 200 | สำเร็จ คืน `{ token, user }` |
| 400 | ไม่ส่ง email หรือ password เป็น string |
| 401 | email ไม่มีในระบบ, password ผิด หรือบัญชีนั้นสมัครด้วย Google เท่านั้น (ไม่มี password) |
| 500 | error ภายในระบบ |

ข้อความ 401 เหมือนกันทุกกรณี และมี dummy hash เพื่อให้เวลาตอบใกล้เคียงกันไม่ว่า email จะมีอยู่หรือไม่ ป้องกันการเดา email ที่มีในระบบ

### POST /google
Request: `{ "idToken": string }` (Google ID token / credential จาก frontend)

Endpoint นี้ใช้ทั้งสมัครและ login ลำดับการทำงาน:

1. ตรวจ `idToken` ฝั่ง server ด้วย `GOOGLE_CLIENT_ID` เป็น audience
2. ต้องมี email และ `email_verified` เป็น true
3. หา user จาก `google_id` ถ้าเจอก็ login
4. ถ้าไม่เจอ และ email นั้นมีบัญชี password อยู่แล้ว จะตอบ 409 โดย**ไม่ผูกบัญชีให้อัตโนมัติ** เพราะ email ของบัญชี password ไม่เคยถูกยืนยัน การผูกอัตโนมัติเปิดช่องให้ยึดบัญชีได้
5. ถ้าไม่มีทั้งคู่ สร้าง user ใหม่ (ไม่มี password)

| Status | เมื่อ |
|---|---|
| 200 | สำเร็จ คืน `{ token, user }` |
| 400 | ไม่ส่ง `idToken` |
| 401 | Google token ไม่ถูกต้อง หรือ email ยังไม่ยืนยัน |
| 409 | email นี้สมัครด้วย password แล้ว |
| 500 | error ภายในระบบ |

### Response สำเร็จ (ทั้ง 3 endpoint)
```json
{ "token": "<JWT>", "user": { "id": 1, "email": "a@b.com", "name": null } }
```

## JWT

- Payload: `{ data }` โดย `data` คือ `userId` ที่เข้ารหัสด้วย AES-256-GCM ก่อนเซ็น (ดูหัวข้อ "การเข้ารหัสข้อมูลใน token") เซ็นด้วย `JWT_SECRET`
- อายุตาม `JWT_EXPIRES_IN` (ค่าเริ่มต้น `1h`)
- ไม่มี refresh token ต้อง login ใหม่เมื่อหมดอายุ

## การเข้ารหัสข้อมูลใน token

ไฟล์ `src/utils/crypto.js` ให้ `encrypt(text)` / `decrypt(payload)`

- อัลกอริทึม AES-256-GCM ใช้ `DATA_ENCRYPTION_KEY` (32 bytes เป็น hex 64 ตัว) แยกจาก `JWT_SECRET`
- IV สุ่ม 12 bytes ทุกครั้ง จึงได้ผลต่างกันแม้ข้อมูลเดิม
- รูปแบบผลลัพธ์: `base64url(iv).base64url(authTag).base64url(ciphertext)`
- ตอนออก token: `jwt.sign({ data: encrypt(user.id) })` ผู้ที่ decode token จะเห็นแค่ข้อมูลเข้ารหัส ไม่เห็น `userId`
- ตอนตรวจ: `jwt.verify` ก่อน แล้ว `decrypt(data)` เป็น `req.userId` ถ้าข้อมูลถูกแก้ไข auth tag จะไม่ตรงและตอบ 401
- token รุ่นเก่าที่เป็น `{ userId }` plaintext ใช้ไม่ได้อีก (ตอบ 401) ผู้ใช้ต้อง login ใหม่
- `server.js` จะไม่ start ถ้า `DATA_ENCRYPTION_KEY` ไม่ใช่ hex 64 ตัว
- การเปลี่ยน key จะทำให้ token ที่ออกไปแล้วทั้งหมดใช้ไม่ได้

## การป้องกัน route อื่น

ใช้ middleware `src/middlewares/auth.js` ส่ง header `Authorization: Bearer <token>` ถ้าผ่านจะได้ `req.userId` ซึ่งมาจาก token ที่ verify และถอดรหัสแล้วเท่านั้น ห้ามรับ identity จาก request body ถ้าไม่ผ่านตอบ 401 `token ไม่ถูกต้องหรือหมดอายุ`

## การตรวจสิทธิ์ (preAuthorize)

ทุก route ต้องประกาศกติกาด้วย `preAuthorize(...)` ทำงานคล้าย `@PreAuthorize` ของ Spring คือตรวจก่อนเข้า handler ให้ใช้ตัวนี้แทนการใช้ `auth.js` ตรงๆ

```js
router.get('/stores', preAuthorize(permitAll), c.list);
router.get('/me', preAuthorize(isAuthenticated), c.me);
router.post('/stores', preAuthorize(hasRole('admin')), c.create);
router.patch('/stores/:id', preAuthorize(hasRole('admin'), isStoreOwner), c.update);
```

| กติกา | ความหมาย |
|---|---|
| `permitAll` | ไม่ต้อง login |
| `isAuthenticated` | token ถูกต้องและบัญชี `ACTIVE` |
| `hasRole(r)` / `hasAnyRole(a, b)` | มี role ตามกำหนด |
| `isStoreOwner` | เป็นเจ้าของร้านตาม `:id` และตั้ง `req.store` ให้ handler |

ลำดับการทำงานเมื่อไม่ใช่ `permitAll`:
1. ตรวจและถอดรหัส JWT ได้ `req.userId` (ไม่ผ่านตอบ 401)
2. อ่านสถานะและ role ปัจจุบันจาก `users` และ `user_role` ด้วย `req.userId` (ไม่พบตอบ 401, ไม่ `ACTIVE` ตอบ 403)
3. ตรวจกติกาตามลำดับ ต้องผ่านทุกข้อ

- role มาจากฐานข้อมูลเท่านั้น ไม่เชื่อค่าใน token หรือที่ client ส่งมา
- ผู้ใช้ที่ไม่มีแถวใน `user_role` ถือว่าไม่มี role แม้ `/me` จะแสดงเป็น `customer`
- ถ้าอ่านฐานข้อมูลไม่สำเร็จ จะตอบ 500 และไม่ให้ผ่าน
- `preAuthorize()` ที่ไม่ใส่กติกาจะ error ตอนเริ่มระบบ
- `tests/preAuthorize.test.js` มีตารางสิทธิ์ของทุก route ใน `src/routes` ถ้าเพิ่มหรือเปลี่ยน route ต้องแก้ตารางนี้ด้วย ส่วน static `/uploads` เป็น public และไม่อยู่ในการตรวจนี้

| Route ใน `/api/auth` | กติกา |
|---|---|
| `GET /me` (บัญชีไม่ `ACTIVE` ตอบ 403) | `isAuthenticated` |
| ที่เหลือทั้งหมด | `permitAll` |

## Error format

```json
{ "status": "UNAUTHORIZED", "httpCode": 401, "description": "..." }
```

`status` มีค่า `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INTERNAL_ERROR`

## Rate limit

ทุก route ใน `/api/auth` จำกัด 50 requests ต่อ 15 นาที (ตามค่า default ของ express-rate-limit คือแยกตาม IP) ตอน `NODE_ENV=test` ขยายเป็น 1000

## Database: ตาราง `users`

| Column | Type | หมายเหตุ |
|---|---|---|
| id | SERIAL PK | |
| email | VARCHAR(255) | NOT NULL, UNIQUE |
| name | VARCHAR(255) | nullable |
| password_hash | TEXT | null ได้ถ้าเป็นบัญชี Google |
| google_id | VARCHAR(255) | UNIQUE, null ได้ถ้าเป็นบัญชี password |
| created_at | TIMESTAMPTZ | default `now()` |

มี CHECK ว่า `password_hash` หรือ `google_id` ต้องมีอย่างน้อยหนึ่งค่า

## Environment variables

| ตัวแปร | ความหมาย |
|---|---|
| `JWT_SECRET` | secret สำหรับเซ็น/ตรวจ JWT (ต้องสุ่มและยาว) |
| `JWT_EXPIRES_IN` | อายุ token เช่น `1h` |
| `DATA_ENCRYPTION_KEY` | key เข้ารหัสข้อมูลใน token (hex 64 ตัว สุ่มสร้างด้วย `crypto.randomBytes(32)`) |
| `GOOGLE_CLIENT_ID` | OAuth client id ใช้เป็น audience ตอน verify idToken |

## ข้อจำกัดที่ทราบ

- ไม่มี refresh token, logout หรือ revoke token
- ไม่มียืนยัน email และไม่มี reset password
- บัญชีที่สมัครด้วย password แล้วจะ login ด้วย Google ไม่ได้ (ต้องใช้ password) และกลับกัน
- rate limit เก็บใน memory ของ process เดียว ถ้ารันหลาย instance ต้องใช้ store กลาง
