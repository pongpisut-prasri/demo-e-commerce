## Controller

Controller คือชั้นที่รับ HTTP request จาก route แล้วควบคุมลำดับการทำงานของ 1 request จนส่ง response กลับ (ตัว "C" ใน MVC)

### หน้าที่
1. **รับและตรวจสอบ input** — อ่านค่าจาก `req.body` / `req.params` แล้วตรวจชนิดและรูปแบบ (เช่น email, ความยาว password) ก่อนทำอย่างอื่น
2. **ตัดสินใจตาม business logic** — เช่น email ซ้ำหรือไม่, password ถูกต้องหรือไม่, ต้องสมัครผู้ใช้ใหม่หรือ login
3. **เรียก Model** — ให้ Model เป็นคนติดต่อ database เท่านั้น Controller ไม่เขียน SQL เอง
4. **สร้าง response** — เลือก HTTP status และ body ให้ถูกต้อง
5. **จัดการ error** — จับ error แล้วตอบด้วยรูปแบบ `{ status, httpCode, description }` โดยไม่เปิดเผยรายละเอียดภายในระบบ

### สิ่งที่ Controller ไม่ทำ
- ไม่เขียน SQL หรือเชื่อมต่อ database โดยตรง (หน้าที่ของ Model)
- ไม่กำหนด URL หรือ middleware ของ route (หน้าที่ของ Routes)
- ไม่ render UI (หน้าที่ของ Frontend ซึ่งต้องเรียกผ่าน API เท่านั้น)

### ตัวอย่างในโปรเจกต์
ไฟล์ `src/controllers/authController.js`

| Function | หน้าที่ |
|---|---|
| `register` | ตรวจ email/password → เช็ก email ซ้ำ → hash password ด้วย bcrypt → สร้างผู้ใช้ → ออก JWT |
| `login` | หาผู้ใช้จาก email → เทียบ password กับ hash → ออก JWT (ตอบข้อความเดียวกันทั้งกรณี email ไม่มีและ password ผิด) |
| `google` | ตรวจ Google ID token ที่ฝั่ง backend → หาหรือสร้างผู้ใช้ → ออก JWT |

### ลำดับการไหลของ request
```
Route → Controller → Model → Database
                ↓
            Response
```
