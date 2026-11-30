ALTER TABLE users ADD COLUMN facebook_id VARCHAR(255) UNIQUE;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_check;
ALTER TABLE users ADD CONSTRAINT users_login_method_check
  CHECK (password_hash IS NOT NULL OR google_id IS NOT NULL OR facebook_id IS NOT NULL);

CREATE TABLE role (
  role_code VARCHAR(30) PRIMARY KEY,
  name      VARCHAR(100) NOT NULL
);

CREATE TABLE user_role (
  user_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_code VARCHAR(30) NOT NULL REFERENCES role(role_code),
  PRIMARY KEY (user_id, role_code)
);
CREATE INDEX idx_user_role_role ON user_role(role_code);

INSERT INTO role (role_code, name) VALUES ('customer', 'ลูกค้า'), ('admin', 'ผู้ดูแลระบบ');
INSERT INTO user_role (user_id, role_code) SELECT id, 'customer' FROM users;
