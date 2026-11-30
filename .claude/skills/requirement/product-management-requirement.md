
# ระบบการจัดการสินค้า
สร้าง/แก้ไข/ดูรายละเอียดสินค้า

Table : store_product
column
    - id
    - store_id
    - product_name
    - product_name_en
    - description รายละเอียด
    - image สามารถเก็บได้ไม่เกิน 4 รูป มีลำดับการแสดงผล
    - price ราคาสินค้า
    - amount จำนวนสินค้าคงเหลือ

# Create/Update
ถ้ามี id มองเป็นการ update 
requirefield
    - store_id
    - product_name
    - price ราคาสินค้า

# Search pagination
ค้นหาได้ด้วยชื่อสินค้า และหมวดหมู่ ถ้าไม่มีการกรอกแปลว่า search all 
ในการค้นหาสินค้าทำเป็น pagination คือค้นหาข้อมูลทีละชุด default ที่ครั้งละ 10 Rows เมื่อเปลี่ยนหน้าทำการ fetch ใหม่ เรียงลำดับการแสดงผลจากชื่อสินค้า
default sql query 
    SELECT * FROM store_product sp 
    LEFT JOIN store_product_config spf ON sp.id = spf.product_id
    ORDER BY sp.product_name



