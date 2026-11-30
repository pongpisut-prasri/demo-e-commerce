-- เมนูของหน้าเว็บ + สิทธิ์การมองเห็นต่อ role (1 เมนูมีได้หลาย role) รันซ้ำได้ และไม่ทับค่าที่แก้ไว้แล้ว
BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_role_role_code ON role (role_code);

INSERT INTO role (role_code, role_name, role_name_en)
VALUES ('customer', 'ลูกค้า', 'Customer'), ('admin', 'แอดมิน', 'Admin')
ON CONFLICT (role_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS menu (
  menu_code    VARCHAR(50)  PRIMARY KEY,
  menu_name    VARCHAR(100) NOT NULL,
  menu_name_en VARCHAR(100) NOT NULL,
  icon         VARCHAR(50),
  sort_order   INT          NOT NULL,
  status       VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

CREATE TABLE IF NOT EXISTS menu_role (
  menu_code VARCHAR(50) NOT NULL REFERENCES menu(menu_code) ON UPDATE CASCADE ON DELETE CASCADE,
  role_code VARCHAR     NOT NULL REFERENCES role(role_code) ON UPDATE CASCADE ON DELETE CASCADE,
  PRIMARY KEY (menu_code, role_code)
);
CREATE INDEX IF NOT EXISTS idx_menu_role_role ON menu_role (role_code);

-- Supabase: RLS ที่ไม่มี policy กันการเข้าตรงด้วย anon/authenticated ส่วนหลังบ้านใช้งานได้ตามปกติ
ALTER TABLE menu      ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_role ENABLE ROW LEVEL SECURITY;

-- sort_order เว้นช่วงทีละ 10 ให้แทรกเมนูใหม่ได้โดยไม่ต้องเรียงใหม่
-- สิทธิ์ตั้งต้นใส่เฉพาะเมนูที่เพิ่งสร้างในรอบนี้ รันซ้ำจึงไม่คืนสิทธิ์ที่ถูกถอนไปแล้ว
WITH seed (menu_code, menu_name, menu_name_en, icon, sort_order, roles) AS (
  VALUES
    ('products',  'สินค้า',           'Products',         'box',      10, ARRAY['customer', 'admin']),
    ('myorders',  'ติดตามคำสั่งซื้อ',  'My Orders',        'truck',    20, ARRAY['customer']),
    ('dashboard', 'แดชบอร์ด',        'Dashboard',        'chart',    30, ARRAY['admin']),
    ('orders',    'จัดการคำสั่งซื้อ',   'Orders',           'receipt',  40, ARRAY['admin']),
    ('store',     'ข้อมูลร้านค้า',      'Store Profile',    'store',    50, ARRAY['admin']),
    ('settings',  'ตั้งค่าสินค้า',       'Product Settings', 'settings', 60, ARRAY['admin'])
), added AS (
  INSERT INTO menu (menu_code, menu_name, menu_name_en, icon, sort_order)
  SELECT menu_code, menu_name, menu_name_en, icon, sort_order FROM seed
  ON CONFLICT (menu_code) DO NOTHING
  RETURNING menu_code
)
INSERT INTO menu_role (menu_code, role_code)
SELECT s.menu_code, unnest(s.roles) FROM seed s JOIN added a USING (menu_code);

COMMIT;
