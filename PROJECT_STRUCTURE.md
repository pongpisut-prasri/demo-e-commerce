# โครงสร้าง Project: ecommerce-api

REST API ระบบ E-Commerce — Express 5 + PostgreSQL, สถาปัตยกรรม MVC, ทดสอบด้วย Jest + Supertest

## Tech Stack
- Backend: ExpressJS (Node.js)
- Database: PostgreSQL (`pg`)
- Security: JWT, bcrypt, Google Sign-In (`google-auth-library`), AES-256-GCM, rate limit, parameterized query
- Test: Jest, Supertest

## โครงสร้างโฟลเดอร์

```
ClaudeProject/
├── package.json            # dependencies, scripts (start, test)
├── .env.example            # PORT, DATABASE_URL, JWT_SECRET, JWT_EXPIRES_IN, DATA_ENCRYPTION_KEY, GOOGLE_CLIENT_ID
├── .gitignore
├── db/
│   └── schema.sql          # users, store_types, stores (+ index, seed store_types)
├── migrations/
│   ├── 001_stores.sql      # store_types (+ stores เดิม)
│   ├── 002_roles.sql       # role, user_role
│   ├── 003_store.sql       # store, province, district, subdistrict, users.status
│   └── 004_seed_bangkok.sql # ข้อมูลพื้นที่กรุงเทพ
├── src/
│   ├── server.js           # จุดเริ่มต้น (listen)
│   ├── app.js              # สร้าง express app, mount routes
│   ├── config/db.js        # pg Pool
│   ├── routes/             # กำหนด URL + middleware
│   │   ├── authRoutes.js   # /api/auth/* (rate limit)
│   │   └── storeRoutes.js  # /api/store-types, /api/provinces*, /api/districts*, /api/stores*
│   ├── controllers/        # รับ request, validate, ตอบ response
│   │   ├── authController.js   # register, login, google
│   │   └── storeController.js  # create, list, mine, get, update, uploadImage, remove, types, พื้นที่
│   ├── models/             # query database เท่านั้น
│   │   ├── userModel.js    # findByEmail, findByGoogleId, create
│   │   └── storeModel.js   # query ของ store, store_types และพื้นที่
│   ├── middlewares/
│   │   ├── auth.js         # ตรวจ JWT
│   │   ├── preAuthorize.js # สิทธิ์ของแต่ละ route (role, สถานะ, เจ้าของ)
│   │   └── errors.js       # fail() รูปแบบ { status, httpCode, description }
│   └── utils/
│       ├── crypto.js       # encrypt / decrypt (AES-256-GCM)
│       └── upload.js       # ตรวจ/บันทึก/ลบรูปร้าน
├── tests/
│   ├── auth.test.js
│   └── store.test.js
└── .claude/skills/         # ชุด skill/agent สำหรับ workflow ของ Claude
    ├── agent-flow/SKILL.md # ลำดับงาน: sa-agent → user ยืนยัน → api-agent → เขียน docs
    ├── sa-agent/SKILL.md   # System Analyst: วิเคราะห์/ออกแบบ API และ table
    ├── api-agent/SKILL.md  # Senior Engineer: พัฒนา API ตาม references
    ├── references/
    │   ├── TechStack.md    # tech stack ที่ใช้
    │   └── Backend.md      # กฎการเขียน Controller/Model/Routes
    └── docs/
        ├── authentication/README.md   # เอกสารระบบ authentication
        └── store-management/README.md # เอกสารระบบร้านค้า
```

## ระบบที่มีอยู่

### Authentication — `/api/auth` (rate limit 50 req / 15 นาที)
| Method | Path | หน้าที่ |
|---|---|---|
| POST | `/register` | สมัครด้วย email/password |
| POST | `/login` | เข้าสู่ระบบ ได้ JWT |
| POST | `/google` | Google Sign-In (idToken) |
| GET | `/google?redirect=` , `/google/callback` | Google OAuth redirect → กลับ `<redirect>?token=` |
| GET | `/facebook?redirect=` , `/facebook/callback` | Facebook OAuth redirect → กลับ `<redirect>?token=` |
| GET | `/me` (JWT) | ข้อมูลผู้ใช้ `{ id, email, name, role, roles, provider }` |
| POST | `/logout` | 204 |

### Store Management — `/api`
| Method | Path | Auth | หน้าที่ |
|---|---|---|---|
| GET | `/store-types` | - | รายการประเภทร้าน |
| GET | `/stores` | - | ค้นหา/แสดงรายการร้าน (q, storeCategory, provinceId, page, limit) |
| GET | `/provinces`, `/provinces/:id/districts`, `/districts/:id/subdistricts` | - | ข้อมูลพื้นที่ |
| GET | `/stores/mine` | admin | ร้านของฉัน |
| GET | `/stores/:id` | - | รายละเอียดร้าน |
| POST | `/stores` | admin | สร้างร้าน |
| PATCH | `/stores/:id` | admin + เจ้าของ | แก้ไขร้าน |
| PUT | `/stores/:id/profile-image` | admin + เจ้าของ | อัปโหลดรูปร้าน |
| DELETE | `/stores/:id` | admin + เจ้าของ | ลบร้านแบบ soft delete (`status = INACTIVE`) |

รายละเอียด: `.claude/skills/docs/store-management/README.md`

### Menu — `/api`
| Method | Path | Auth | หน้าที่ |
|---|---|---|---|
| GET | `/menus` | login (`ACTIVE`) | เมนูตาม role ของผู้ใช้ |

รายละเอียด: `.claude/skills/docs/menu/README.md` — ไฟล์: `menuRoutes.js`, `menuController.js`, `menuModel.js`, `tests/menu.test.js`

## Database
- `menu`, `menu_role` — เมนูและ role ที่เห็นได้ · migration `005_menu.sql`
- `users` — email, name, password_hash, google_id, facebook_id (ต้องมีอย่างน้อยหนึ่งอย่าง)
- `role` — role_code (PK), name · `user_role` — user_id + role_code (1 user หลาย role) · migration `002_roles.sql`
- `store_types` — ประเภทร้าน (seed 6 ประเภท)
- `store` — ข้อมูลร้าน, เจ้าของ (`user_id` → users), ประเภท, พื้นที่, `status`, รูปร้าน
- `province` → `district` → `subdistrict` (zipcode) · `users.status`

## คำสั่ง
```
npm start   # รัน server
npm test    # รัน Jest
```
