CREATE DATABASE IF NOT EXISTS auth_db;
CREATE DATABASE IF NOT EXISTS auth_db_test;
CREATE DATABASE IF NOT EXISTS employee_db;
CREATE DATABASE IF NOT EXISTS employee_db_test;
CREATE DATABASE IF NOT EXISTS attendance_db;
CREATE DATABASE IF NOT EXISTS attendance_db_test;

CREATE USER IF NOT EXISTS 'auth_svc'@'%' IDENTIFIED BY 'auth_pass';
CREATE USER IF NOT EXISTS 'employee_svc'@'%' IDENTIFIED BY 'employee_pass';
CREATE USER IF NOT EXISTS 'attendance_svc'@'%' IDENTIFIED BY 'attendance_pass';

GRANT ALL PRIVILEGES ON auth_db.* TO 'auth_svc'@'%';
GRANT ALL PRIVILEGES ON auth_db_test.* TO 'auth_svc'@'%';
GRANT ALL PRIVILEGES ON employee_db.* TO 'employee_svc'@'%';
GRANT ALL PRIVILEGES ON employee_db_test.* TO 'employee_svc'@'%';
GRANT ALL PRIVILEGES ON attendance_db.* TO 'attendance_svc'@'%';
GRANT ALL PRIVILEGES ON attendance_db_test.* TO 'attendance_svc'@'%';

FLUSH PRIVILEGES;
