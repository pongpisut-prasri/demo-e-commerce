# ผลทดสอบ Menu (2026-11-29)

- Backend: ยิง `curl` เข้าแอปจริงที่ต่อฐานข้อมูลจริง ด้วยผู้ใช้ทดสอบชั่วคราว และลบข้อมูลทดสอบหลังรัน
- รายการเมนูที่คาดหวังกำหนดจากข้อมูลตั้งต้นใน `005_menu.sql` ก่อนรัน
- Jest: 48/48 ผ่าน

## Backend
| ลำดับ | endpoint | ประเภท | test case | request (header / query / body) | ผลที่คาดหวัง (status / response) | ผลที่ได้ (status / response) | สถานะ |
|---|---|---|---|---|---|---|---|
| BE-01 | GET /api/menus | required fields | ไม่ส่ง token | `ไม่มี token` | 401 token ไม่ถูกต้องหรือหมดอายุ | 401 token ไม่ถูกต้องหรือหมดอายุ | ผ่าน |
| BE-02 | GET /api/menus | business core | token ปลอม | `Authorization: Bearer *** (token ปลอม)` | 401 token ไม่ถูกต้องหรือหมดอายุ | 401 token ไม่ถูกต้องหรือหมดอายุ | ผ่าน |
| BE-03 | GET /api/menus | business core | admin ได้เมนูตาม role เรียงตาม sortOrder | `Authorization: Bearer *** (admin)` | 200 [products, dashboard, orders, store, settings] | 200 [products, dashboard, orders, store, settings] | ผ่าน |
| BE-04 | GET /api/menus | business core | customer ได้เมนูตาม role | `Authorization: Bearer *** (customer)` | 200 [products, myorders] | 200 [products, myorders] | ผ่าน |
| BE-05 | GET /api/menus | business core | สอง role: เมนูรวมกันและไม่ซ้ำ | `Authorization: Bearer *** (admin + customer)` | 200 [products, myorders, dashboard, orders, store, settings] | 200 [products, myorders, dashboard, orders, store, settings] | ผ่าน |
| BE-06 | GET /api/menus | business core | ไม่มี role ได้รายการว่าง | `Authorization: Bearer *** (ไม่มี role)` | 200 [] | 200 [] | ผ่าน |
| BE-07 | GET /api/menus | business core | client ส่ง role และ userId มาเอง ไม่มีผล | `Authorization: Bearer *** (customer); query: role=admin&userId=37` | 200 [products, myorders] | 200 [products, myorders] | ผ่าน |
| BE-08 | GET /api/menus | sql injection | query เป็น SQL ถูกละเว้น | `Authorization: Bearer *** (customer); query: roles=' OR '1'='1` | 200 [products, myorders] | 200 [products, myorders] | ผ่าน |
| BE-09 | GET /api/menus | sql injection | token เป็น SQL | `Authorization: Bearer *** (token ปลอม)` | 401 token ไม่ถูกต้องหรือหมดอายุ | 401 token ไม่ถูกต้องหรือหมดอายุ | ผ่าน |
| BE-10 | GET /api/menus | business core | โครงสร้าง response และภาษาไทย | `Authorization: Bearer *** (customer)` | 200 menuCode,menuName,menuNameEn,icon,sortOrder | 200 menuCode,menuName,menuNameEn,icon,sortOrder | ผ่าน |
| BE-11 | GET /api/menus | business core | ถอน role แล้วมีผลทันทีกับ token เดิม | `Authorization: Bearer *** (อดีต admin)` | 200 [] | 200 [] | ผ่าน |
| BE-12 | GET /api/menus | business core | บัญชี INACTIVE | `Authorization: Bearer *** (customer INACTIVE)` | 403 บัญชีผู้ใช้ถูกปิดการใช้งาน | 403 บัญชีผู้ใช้ถูกปิดการใช้งาน | ผ่าน |
| BE-13 | GET /api/menus | business core | ผู้ใช้ถูกลบแต่ token ยังไม่หมดอายุ | `Authorization: Bearer *** (ผู้ใช้ที่ถูกลบ)` | 401 ไม่พบผู้ใช้ | 401 ไม่พบผู้ใช้ | ผ่าน |

## Frontend

repo นี้ไม่มีโค้ด frontend และ API นี้ไม่มีช่องกรอกข้อมูล จึงไม่มีรายการ required fields

| ลำดับ | หน้า | field | test case | ขั้นตอนทดสอบ | ผลที่คาดหวัง | ผลที่ได้ | สถานะ |
|---|---|---|---|---|---|---|---|
| - | - | - | - | - | - | - | - |

## สรุปผล
| ส่วน | ทั้งหมด | ผ่าน | ไม่ผ่าน | ยังไม่ได้ทดสอบ |
|---|---|---|---|---|
| Backend | 13 | 13 | 0 | 0 |
| Frontend | 0 | 0 | 0 | 0 |
