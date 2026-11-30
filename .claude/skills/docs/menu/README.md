# Menu

คืนรายการเมนูของหน้าเว็บตาม role ของผู้ใช้ที่ login อยู่
ผลทดสอบ: [test-report.md](test-report.md)

## โครงสร้างไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `src/routes/menuRoutes.js` | route และสิทธิ์ (`isAuthenticated`) |
| `src/controllers/menuController.js` | ส่ง role ของผู้ใช้ให้ model และตอบ response |
| `src/models/menuModel.js` | query เมนู |
| `migrations/005_menu.sql` | ตาราง `menu`, `menu_role` และข้อมูลตั้งต้น |
| `tests/menu.test.js` | test |

## API: GET /api/menus

**Auth:** `Authorization: Bearer <token>` บัญชีต้องเป็น `ACTIVE` ([การตรวจสิทธิ์](../authentication/README.md#การตรวจสิทธิ์-preauthorize))

**Request:** ไม่มี body และ query ถ้าส่ง `role` หรือ `userId` มาจะถูกละเว้น

**การทำงาน:** `preAuthorize` ถอด JWT ได้ user id แล้วอ่าน role ปัจจุบันจากฐานข้อมูล จากนั้น query เมนูด้วย role เหล่านั้น การเปลี่ยน role จึงมีผลในคำขอถัดไป

**Response 200** เรียงตาม `sortOrder`
```json
{
  "data": [
    { "menuCode": "products", "menuName": "สินค้า", "menuNameEn": "Products", "icon": "box", "sortOrder": 10 },
    { "menuCode": "myorders", "menuName": "ติดตามคำสั่งซื้อ", "menuNameEn": "My Orders", "icon": "truck", "sortOrder": 20 }
  ]
}
```

| Field | Type | หมายเหตุ |
|---|---|---|
| menuCode | string | รหัสเมนู ใช้จับคู่กับหน้าใน frontend |
| menuName | string | ชื่อภาษาไทย |
| menuNameEn | string | ชื่อภาษาอังกฤษ |
| icon | string หรือ null | ชื่อ icon |
| sortOrder | number | ลำดับการแสดง |

- ผู้ใช้หลาย role ได้เมนูรวมกันโดยไม่ซ้ำ
- ผู้ใช้ที่ไม่มี role ได้ `{ "data": [] }`
- แสดงเฉพาะเมนูที่ `status = 'ACTIVE'`

| Error | description |
|---|---|
| 401 | `token ไม่ถูกต้องหรือหมดอายุ` หรือ `ไม่พบผู้ใช้` |
| 403 | `บัญชีผู้ใช้ถูกปิดการใช้งาน` |
| 500 | `เกิดข้อผิดพลาดภายในระบบ` |

รูปแบบ error: `{ "status", "httpCode", "description", "message" }`

### SQL

```sql
SELECT m.menu_code AS "menuCode", m.menu_name AS "menuName", m.menu_name_en AS "menuNameEn",
       m.icon, m.sort_order AS "sortOrder"
FROM menu m
WHERE m.status = 'ACTIVE'
  AND EXISTS (SELECT 1 FROM menu_role mr WHERE mr.menu_code = m.menu_code AND mr.role_code = ANY($1))
ORDER BY m.sort_order, m.menu_code;
```

`$1` คือ role ของผู้ใช้ที่อ่านจาก `user_role`

## Database

| ตาราง | Column |
|---|---|
| `menu` | `menu_code` (PK), `menu_name`, `menu_name_en`, `icon`, `sort_order`, `status` |
| `menu_role` | `menu_code` (FK), `role_code` (FK) โดย PK คือทั้งสองคอลัมน์ |

ข้อมูลตั้งต้นตาม `005_menu.sql` (แก้ในฐานข้อมูลได้ จึงอาจต่างจากตารางนี้ภายหลัง)

| menuCode | sortOrder | customer | admin |
|---|---|---|---|
| products | 10 | ✔ | ✔ |
| myorders | 20 | ✔ | |
| dashboard | 30 | | ✔ |
| orders | 40 | | ✔ |
| store | 50 | | ✔ |
| settings | 60 | | ✔ |

## ข้อควรระวัง

- **การซ่อนเมนูไม่ใช่การกันสิทธิ์** ทุก API ต้องประกาศ `preAuthorize` ของตัวเอง เช่น API จัดการร้านใช้ `hasRole('admin')`
- ยังไม่มี API สำหรับจัดการเมนูหรือกำหนด role ของเมนู
- ไม่มีเมนูซ้อน (sub menu)
- `005_menu.sql` อ้างคอลัมน์ `role.role_name` และ `role_name_en` ซึ่ง `002_roles.sql` ไม่ได้สร้างไว้ การสร้างฐานข้อมูลใหม่จาก migration ใน repo จึงอาจไม่ผ่านที่ไฟล์นี้
