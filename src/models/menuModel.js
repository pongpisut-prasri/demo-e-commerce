const db = require('../config/db');

// EXISTS (not JOIN) so a menu shared by several of the user's roles appears once.
exports.findByRoles = async (roles) =>
  (await db.query(
    `SELECT m.menu_code AS "menuCode", m.menu_name AS "menuName", m.menu_name_en AS "menuNameEn",
       m.icon, m.sort_order AS "sortOrder"
     FROM menu m
     WHERE m.status = 'ACTIVE'
       AND EXISTS (SELECT 1 FROM menu_role mr WHERE mr.menu_code = m.menu_code AND mr.role_code = ANY($1))
     ORDER BY m.sort_order, m.menu_code`,
    [roles]
  )).rows;
