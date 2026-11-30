# ผลทดสอบ Store Management และการตรวจสิทธิ์ (2026-11-29)

- Backend: ยิง `curl` เข้าแอปจริงที่ต่อฐานข้อมูลจริง ด้วยผู้ใช้ทดสอบชั่วคราว (admin 2, customer 1, ไม่มี role 1) และลบข้อมูลทดสอบหลังรัน
- คอลัมน์ "ผลที่คาดหวัง" แสดง status code ส่วนเงื่อนไขของ response อยู่ในคอลัมน์ test case และสคริปต์ตรวจก่อนตัดสินว่าผ่าน
- path traversal: รอบก่อน (2026-11-28) คาดหวัง 403 แต่ได้ 404 โดยไฟล์ไม่หลุด รอบนี้จึงกำหนดไว้ก่อนรันว่าคาดหวัง 404 และต้องไม่มีเนื้อหาไฟล์
- Jest: 45/45 ผ่าน

## Backend
| ลำดับ | endpoint | ประเภท | test case | request (header / query / body) | ผลที่คาดหวัง (status / response) | ผลที่ได้ (status / response) | สถานะ |
|---|---|---|---|---|---|---|---|
| BE-01 | POST /api/stores | required fields | ไม่ส่ง storeName | `Authorization: Bearer *** (admin A); body: {"storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 400 | 400 storeName ต้องระบุ | ผ่าน |
| BE-02 | POST /api/stores | required fields | ไม่ส่ง storeCategory | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 400 | 400 storeCategory ต้องระบุ | ผ่าน |
| BE-03 | POST /api/stores | required fields | ไม่ส่ง provinceId | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 400 | 400 provinceId ต้องระบุ | ผ่าน |
| BE-04 | POST /api/stores | required fields | ไม่ส่ง districtId | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"subdistrictId":100101,"zipcode":"10200"}` | 400 | 400 districtId ต้องระบุ | ผ่าน |
| BE-05 | POST /api/stores | required fields | ไม่ส่ง subdistrictId | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"zipcode":"10200"}` | 400 | 400 subdistrictId ต้องระบุ | ผ่าน |
| BE-06 | POST /api/stores | required fields | ไม่ส่ง zipcode | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101}` | 400 | 400 zipcode ต้องระบุ | ผ่าน |
| BE-07 | POST /api/stores | required fields | storeName มีแต่ช่องว่าง | `Authorization: Bearer *** (admin A); body: {"storeName":"   ","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 400 | 400 storeName ต้องยาว 1-150 ตัวอักษร | ผ่าน |
| BE-08 | POST /api/stores | business core | ไม่มี token | `ไม่มี token; body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 401 | 401 token ไม่ถูกต้องหรือหมดอายุ | ผ่าน |
| BE-09 | GET /api/stores/mine | business core | token ปลอม | `Authorization: Bearer *** (token ปลอม)` | 401 | 401 token ไม่ถูกต้องหรือหมดอายุ | ผ่าน |
| BE-10 | POST /api/stores | business core | userId ใน body ไม่ตรง token | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200","userId":34}` | 400 | 400 ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้ | ผ่าน |
| BE-11 | POST /api/auth/logout | business core | permitAll: logout ไม่ต้องมี token | `ไม่มี token` | 204 | 204  | ผ่าน |
| BE-12 | POST /api/auth/login | business core | permitAll: login ไม่ถูกบังคับ token | `ไม่มี token; body: {}` | 400 | 400 ต้องระบุ email | ผ่าน |
| BE-13 | POST /api/stores | business core | ตำบลไม่อยู่ในอำเภอ | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1002,"subdistrictId":100101,"zipcode":"10200"}` | 400 | 400 จังหวัด อำเภอ ตำบล หรือรหัสไปรษณีย์ไม่สัมพันธ์กัน | ผ่าน |
| BE-14 | POST /api/stores | business core | zipcode ไม่ตรงตำบล | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10300"}` | 400 | 400 จังหวัด อำเภอ ตำบล หรือรหัสไปรษณีย์ไม่สัมพันธ์กัน | ผ่าน |
| BE-15 | POST /api/stores | business core | ไม่พบประเภทร้าน | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":999,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 404 | 404 ไม่พบประเภทร้าน | ผ่าน |
| BE-16 | POST /api/stores | business core | สร้างสำเร็จ: ภาษาไทยถูกต้อง, ACTIVE, ไม่มีข้อมูลลับ | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":"Test Shop 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 201 | 201 ร้านทดสอบ 1795885817922 | ผ่าน |
| BE-17 | POST /api/stores | business core | storeName ซ้ำ (user อื่น) | `Authorization: Bearer *** (admin B); body: {"storeName":"ร้านทดสอบ 1795885817922","storeNameEn":null,"storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 409 | 409 ชื่อร้านนี้มีอยู่ในระบบแล้ว | ผ่าน |
| BE-18 | POST /api/stores | business core | storeNameEn ซ้ำ ต่างตัวพิมพ์ | `Authorization: Bearer *** (admin B); body: {"storeName":"ร้านทดสอบ 1795885817922 B","storeNameEn":"TEST SHOP 1795885817922","storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 409 | 409 ชื่อร้านภาษาอังกฤษนี้มีอยู่ในระบบแล้ว | ผ่าน |
| BE-19 | POST /api/stores | business core | ชื่อซ้ำโดยเพิ่มช่องว่าง | `Authorization: Bearer *** (admin B); body: {"storeName":"  ร้านทดสอบ    1795885817922 ","storeNameEn":null,"storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 409 | 409 ชื่อร้านนี้มีอยู่ในระบบแล้ว | ผ่าน |
| BE-20 | POST /api/stores x2 | business core | ชื่อเดียวกันยิงพร้อมกัน | `2 request พร้อมกัน, admin A, storeName เดียวกัน` | 201,409 | 201,409  | ผ่าน |
| BE-21 | GET /api/stores/34 | business core | ดูรายละเอียด | `ไม่มี token` | 200 | 200 ร้านทดสอบ 1795885817922 | ผ่าน |
| BE-22 | GET /api/stores/999999999 | business core | ไม่พบร้าน | `ไม่มี token` | 404 | 404 ไม่พบร้านค้า | ผ่าน |
| BE-23 | GET /api/stores/mine | business core | ร้านของฉัน: เจ้าของเห็น 2 ร้าน | `Authorization: Bearer *** (admin A)` | 200 | 200 data=2 | ผ่าน |
| BE-24 | GET /api/stores/mine | business core | ร้านของฉัน: user อื่นไม่เห็น | `Authorization: Bearer *** (admin B)` | 200 | 200 data=0 | ผ่าน |
| BE-25 | PATCH /api/stores/34 | business core | user อื่นแก้ไข | `Authorization: Bearer *** (admin B); body: {"description":"x"}` | 403 | 403 ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้ | ผ่าน |
| BE-26 | PATCH /api/stores/34 | required fields | PATCH body ว่าง | `Authorization: Bearer *** (admin A); body: {}` | 400 | 400 ไม่มีข้อมูลที่ต้องการแก้ไข | ผ่าน |
| BE-27 | PATCH /api/stores/34 | required fields | PATCH storeName = null | `Authorization: Bearer *** (admin A); body: {"storeName":null}` | 400 | 400 storeName ต้องระบุ | ผ่าน |
| BE-28 | PATCH /api/stores/34 | business core | เจ้าของแก้ไขและล้าง storeNameEn | `Authorization: Bearer *** (admin A); body: {"description":"ใหม่","storeNameEn":null}` | 200 | 200 ใหม่ | ผ่าน |
| BE-29 | PATCH /api/stores/34 | required fields | แก้ที่อยู่ไม่ครบ 4 ฟิลด์ | `Authorization: Bearer *** (admin A); body: {"zipcode":"10300"}` | 400 | 400 การแก้ที่อยู่ต้องส่ง provinceId, districtId, subdistrictId, zipcode ครบทุกค่า | ผ่าน |
| BE-30 | PATCH /api/stores/34 | business core | ย้ายที่อยู่ครบ 4 ฟิลด์ | `Authorization: Bearer *** (admin A); body: {"provinceId":1,"districtId":1002,"subdistrictId":100201,"zipcode":"10300"}` | 200 | 200 ใหม่ | ผ่าน |
| BE-31 | PATCH /api/stores/34 | business core | แก้ชื่อเป็นชื่อที่มีอยู่ | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922 race"}` | 409 | 409 ชื่อร้านนี้มีอยู่ในระบบแล้ว | ผ่าน |
| BE-32 | PUT /api/stores/34/profile-image | business core | upload โดย user อื่น | `Authorization: Bearer *** (admin B); body: ไฟล์ image/png 70 bytes` | 403 | 403 ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้ | ผ่าน |
| BE-33 | PUT /api/stores/34/profile-image | business core | upload ไฟล์ HTML อ้างว่าเป็นรูป | `Authorization: Bearer *** (admin A); body: <html>x</html>` | 400 | 400 ต้องเป็นไฟล์ภาพ JPEG, PNG หรือ WEBP | ผ่าน |
| BE-34 | PUT /api/stores/34/profile-image | business core | upload เกิน 2MB | `Authorization: Bearer *** (admin A); body: ไฟล์ image/png 2097222 bytes` | 400 | 400 request body ไม่ถูกต้อง | ผ่าน |
| BE-35 | PUT /api/stores/34/profile-image | required fields | upload ไม่มีไฟล์ | `Authorization: Bearer *** (admin A)` | 400 | 400 ต้องเป็นไฟล์ภาพ JPEG, PNG หรือ WEBP | ผ่าน |
| BE-36 | PUT /api/stores/34/profile-image | business core | upload PNG สำเร็จ | `Authorization: Bearer *** (admin A); body: ไฟล์ image/png 70 bytes` | 200 | 200 ใหม่ | ผ่าน |
| BE-37 | GET /uploads/stores/0ba8c254-f529-44f4-a475-dc1efefcc077.png | business core | เปิดรูปที่อัปโหลด | `ไม่มี token` | 200 | 200  | ผ่าน |
| BE-38 | GET /uploads/..%2f..%2f.env | business core | path traversal ที่ /uploads | `ไม่มี token` | 404 | 404  | ผ่าน |
| BE-39 | GET /api/stores/1%20OR%201%3D1 | sql injection | id = 1 OR 1=1 | `ไม่มี token` | 400 | 400 id ไม่ถูกต้อง | ผ่าน |
| BE-40 | GET /api/stores | sql injection | q = ' OR '1'='1 | `ไม่มี token; query: q=' OR '1'='1` | 200 | 200 data=0 total=0 | ผ่าน |
| BE-41 | GET /api/stores | sql injection | q = % (wildcard) | `ไม่มี token; query: q=%` | 200 | 200 data=0 total=0 | ผ่าน |
| BE-42 | GET /api/stores | sql injection | provinceId = 1;DROP TABLE store | `ไม่มี token; query: provinceId=1;DROP TABLE store` | 400 | 400 query ไม่ถูกต้อง | ผ่าน |
| BE-43 | GET /api/provinces/1'%20OR%20'1'%3D'1/districts | sql injection | province id ใน path | `ไม่มี token` | 400 | 400 id ไม่ถูกต้อง | ผ่าน |
| BE-44 | POST /api/stores | sql injection | storeName เป็น SQL ถูกเก็บเป็นข้อความ | `Authorization: Bearer *** (admin A); body: {"storeName":"x'); DROP TABLE store; -- 1795885817922","storeNameEn":null,"storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 201 | 201 x'); DROP TABLE store; -- 1795885817922 | ผ่าน |
| BE-45 | PATCH /api/stores/34 | sql injection | description injection ตอน PATCH | `Authorization: Bearer *** (admin A); body: {"description":"', user_id = 1 --"}` | 200 | 200 ', user_id = 1 -- | ผ่าน |
| BE-46 | PATCH /api/stores/34 | sql injection | ชื่อ key เป็น SQL ใน PATCH | `Authorization: Bearer *** (admin A); body: {"user_id = 1 --":1}` | 400 | 400 ไม่มีข้อมูลที่ต้องการแก้ไข | ผ่าน |
| BE-47 | POST /api/stores | sql injection | zipcode injection | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922 B","storeNameEn":null,"storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"1' OR 1=1"}` | 400 | 400 zipcode ต้องเป็นตัวเลข 5 หลัก | ผ่าน |
| BE-48 | GET /api/stores | business core | ค้นหาตามชื่อ+ประเภท+จังหวัด | `ไม่มี token; query: q=ร้านทดสอบ 1795885817922&storeCategory=2&provinceId=1` | 200 | 200 data=2 total=2 | ผ่าน |
| BE-49 | GET /api/provinces | business core | รายการจังหวัด | `ไม่มี token` | 200 | 200 data=1 | ผ่าน |
| BE-50 | GET /api/provinces/1/districts | business core | เขตของกรุงเทพ 50 เขต | `ไม่มี token` | 200 | 200 data=50 | ผ่าน |
| BE-51 | GET /api/districts/1001/subdistricts | business core | แขวงเขตพระนคร 12 แขวง มี zipcode | `ไม่มี token` | 200 | 200 data=12 | ผ่าน |
| BE-52 | GET /api/store-types | business core | ประเภทร้าน | `ไม่มี token` | 200 | 200 data=6 | ผ่าน |
| BE-53 | GET /api/stores/mine | business core | สิทธิ์: customer ถูกปฏิเสธ | `Authorization: Bearer *** (customer)` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-54 | POST /api/stores | business core | สิทธิ์: customer ถูกปฏิเสธ | `Authorization: Bearer *** (customer); body: {"storeName":"ร้านทดสอบ 1795885817922 B","storeNameEn":null,"storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-55 | PATCH /api/stores/34 | business core | สิทธิ์: customer ถูกปฏิเสธ | `Authorization: Bearer *** (customer); body: {"description":"x"}` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-56 | PUT /api/stores/34/profile-image | business core | สิทธิ์: customer ถูกปฏิเสธ | `Authorization: Bearer *** (customer); body: ไฟล์ image/png 70 bytes` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-57 | DELETE /api/stores/34 | business core | สิทธิ์: customer ถูกปฏิเสธ | `Authorization: Bearer *** (customer)` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-58 | GET /api/stores/mine | business core | สิทธิ์: ผู้ใช้ไม่มี role ถูกปฏิเสธ | `Authorization: Bearer *** (ไม่มี role)` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-59 | POST /api/stores | business core | สิทธิ์: ผู้ใช้ไม่มี role ถูกปฏิเสธ | `Authorization: Bearer *** (ไม่มี role); body: {"storeName":"ร้านทดสอบ 1795885817922 B","storeNameEn":null,"storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-60 | PATCH /api/stores/34 | business core | สิทธิ์: ผู้ใช้ไม่มี role ถูกปฏิเสธ | `Authorization: Bearer *** (ไม่มี role); body: {"description":"x"}` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-61 | PUT /api/stores/34/profile-image | business core | สิทธิ์: ผู้ใช้ไม่มี role ถูกปฏิเสธ | `Authorization: Bearer *** (ไม่มี role); body: ไฟล์ image/png 70 bytes` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-62 | DELETE /api/stores/34 | business core | สิทธิ์: ผู้ใช้ไม่มี role ถูกปฏิเสธ | `Authorization: Bearer *** (ไม่มี role)` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-63 | GET /api/auth/me | business core | customer ใช้ /auth/me ได้ | `Authorization: Bearer *** (customer)` | 200 | 200  | ผ่าน |
| BE-64 | GET /api/auth/me | business core | admin ใช้ /auth/me ได้ | `Authorization: Bearer *** (admin A)` | 200 | 200  | ผ่าน |
| BE-65 | GET /api/stores/mine | business core | ถอน admin แล้วมีผลทันทีกับ token เดิม | `Authorization: Bearer *** (admin B)` | 403 | 403 ไม่มีสิทธิ์เข้าถึง | ผ่าน |
| BE-66 | GET /api/stores/34 | business core | เจ้าของ INACTIVE: ร้านไม่ถูกแสดง | `ไม่มี token` | 404 | 404 ไม่พบร้านค้า | ผ่าน |
| BE-67 | GET /api/stores/mine | business core | admin INACTIVE: ดูร้านของฉันไม่ได้ | `Authorization: Bearer *** (admin A)` | 403 | 403 บัญชีผู้ใช้ถูกปิดการใช้งาน | ผ่าน |
| BE-68 | PATCH /api/stores/34 | business core | admin INACTIVE: แก้ไขร้านตัวเองไม่ได้ | `Authorization: Bearer *** (admin A); body: {"description":"x"}` | 403 | 403 บัญชีผู้ใช้ถูกปิดการใช้งาน | ผ่าน |
| BE-69 | GET /api/auth/me | business core | INACTIVE: /auth/me ถูกปฏิเสธ | `Authorization: Bearer *** (admin A)` | 403 | 403 บัญชีผู้ใช้ถูกปิดการใช้งาน | ผ่าน |
| BE-70 | POST /api/stores | business core | user INACTIVE สร้างร้านไม่ได้ | `Authorization: Bearer *** (admin A); body: {"storeName":"ร้านทดสอบ 1795885817922 C","storeNameEn":null,"storeCategory":2,"provinceId":1,"districtId":1001,"subdistrictId":100101,"zipcode":"10200"}` | 403 | 403 บัญชีผู้ใช้ถูกปิดการใช้งาน | ผ่าน |
| BE-71 | DELETE /api/stores/34 | business core | admin ที่ไม่ใช่เจ้าของลบร้านไม่ได้ | `Authorization: Bearer *** (admin B)` | 403 | 403 ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้ | ผ่าน |
| BE-72 | DELETE /api/stores/34 | business core | เจ้าของลบ (soft delete) | `Authorization: Bearer *** (admin A)` | 204 | 204  | ผ่าน |
| BE-73 | GET /api/stores/34 | business core | ดูร้านที่ลบแล้ว | `ไม่มี token` | 404 | 404 ไม่พบร้านค้า | ผ่าน |

## Frontend

repo นี้ไม่มีโค้ด frontend จึงไม่ได้ทดสอบ

| ลำดับ | หน้า | field | test case | ขั้นตอนทดสอบ | ผลที่คาดหวัง | ผลที่ได้ | สถานะ |
|---|---|---|---|---|---|---|---|
| FE-01 | สร้างร้าน | storeName | required | เว้นว่างแล้วกดบันทึก | แจ้งว่าต้องระบุ และไม่ส่งข้อมูล | - | ยังไม่ได้ทดสอบ |
| FE-02 | สร้างร้าน | storeCategory | required | เว้นว่างแล้วกดบันทึก | แจ้งว่าต้องระบุ และไม่ส่งข้อมูล | - | ยังไม่ได้ทดสอบ |
| FE-03 | สร้างร้าน | provinceId | required | เว้นว่างแล้วกดบันทึก | แจ้งว่าต้องระบุ และไม่ส่งข้อมูล | - | ยังไม่ได้ทดสอบ |
| FE-04 | สร้างร้าน | districtId | required | เว้นว่างแล้วกดบันทึก | แจ้งว่าต้องระบุ และไม่ส่งข้อมูล | - | ยังไม่ได้ทดสอบ |
| FE-05 | สร้างร้าน | subdistrictId | required | เว้นว่างแล้วกดบันทึก | แจ้งว่าต้องระบุ และไม่ส่งข้อมูล | - | ยังไม่ได้ทดสอบ |
| FE-06 | สร้างร้าน | zipcode | required | เว้นว่างแล้วกดบันทึก | แจ้งว่าต้องระบุ และไม่ส่งข้อมูล | - | ยังไม่ได้ทดสอบ |

## สรุปผล
| ส่วน | ทั้งหมด | ผ่าน | ไม่ผ่าน | ยังไม่ได้ทดสอบ |
|---|---|---|---|---|
| Backend | 73 | 73 | 0 | 0 |
| Frontend | 6 | 0 | 0 | 6 |
