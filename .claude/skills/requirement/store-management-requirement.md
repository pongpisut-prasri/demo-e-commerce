
# ระบบการข้อมูลร้านค้า
สร้าง/แก้ไข/ดูรายละเอียด ร้านค้า

Table : store
column
    - id
    - store_name
    - store_name_en
    - description
    - store_category
    - province_id
    - district_id 
    - description_store_location
    - subdistrict_id
    - zipcode
    - status default value = "ACTIVE"
    - user_id
    - store_profile_image
    - create_date
    - create_by
    - update_date
    - update_by
    - expire_date

default sql query :
    SELECT * FROM store s 
    RIGHT JOIN user u ON u.id = s.user_id and u.status != "INACTIVE"
    WHERE s.user_id = {params}





