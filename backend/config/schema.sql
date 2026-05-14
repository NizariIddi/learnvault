-- ═══════════════════════════════════════════════════════
--  LEARNVAULT V2 - FULL SCHEMA
-- ═══════════════════════════════════════════════════════
CREATE DATABASE IF NOT EXISTS learnvault CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE learnvault;

-- ── Users ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  full_name VARCHAR(100),
  avatar VARCHAR(255) DEFAULT NULL,
  bio TEXT DEFAULT NULL,
  role ENUM('user','admin') DEFAULT 'user',
  points INT DEFAULT 0,
  reputation ENUM('bronze','silver','gold','platinum') DEFAULT 'bronze',
  is_verified TINYINT DEFAULT 0,
  is_banned TINYINT DEFAULT 0,
  ban_reason VARCHAR(255) DEFAULT NULL,
  university_id INT DEFAULT NULL,
  college_id INT DEFAULT NULL,
  course_id INT DEFAULT NULL,
  year_of_study TINYINT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ── Email verification tokens ────────────────────────────
CREATE TABLE IF NOT EXISTS email_verifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Password reset tokens ────────────────────────────────
CREATE TABLE IF NOT EXISTS password_resets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used TINYINT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Universities ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS universities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  short_name VARCHAR(30) NOT NULL,
  location VARCHAR(150),
  website VARCHAR(200),
  logo VARCHAR(255),
  description TEXT,
  is_active TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ── Colleges ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS colleges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  university_id INT NOT NULL,
  name VARCHAR(200) NOT NULL,
  short_name VARCHAR(30) NOT NULL,
  description TEXT,
  is_active TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (university_id) REFERENCES universities(id) ON DELETE CASCADE
);

-- ── Courses ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS courses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  college_id INT NOT NULL,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(30),
  duration_years TINYINT DEFAULT 3,
  description TEXT,
  is_active TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (college_id) REFERENCES colleges(id) ON DELETE CASCADE
);

-- ── Academic Years ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS academic_years (
  id INT AUTO_INCREMENT PRIMARY KEY,
  label VARCHAR(20) NOT NULL,
  is_current TINYINT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ── Modules ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS modules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(30),
  year_of_study TINYINT NOT NULL DEFAULT 1,
  semester TINYINT NOT NULL DEFAULT 1,
  description TEXT,
  is_active TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
);

-- ── Documents ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  file_path VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size INT NOT NULL,
  file_type VARCHAR(20) NOT NULL,
  page_count INT DEFAULT 0,
  user_id INT NOT NULL,
  university_id INT,
  college_id INT,
  course_id INT,
  module_id INT,
  academic_year_id INT,
  year_of_study TINYINT,
  semester TINYINT,
  document_type ENUM('lecture_notes','exam','summary','assignment','thesis','lab_report','tutorial','other') DEFAULT 'other',
  language VARCHAR(50) DEFAULT 'English',
  downloads INT DEFAULT 0,
  views INT DEFAULT 0,
  is_approved TINYINT DEFAULT 0,
  is_verified TINYINT DEFAULT 0,
  rejection_reason VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (university_id) REFERENCES universities(id) ON DELETE SET NULL,
  FOREIGN KEY (college_id) REFERENCES colleges(id) ON DELETE SET NULL,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE SET NULL,
  FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE SET NULL
);

-- ── Tags ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tags (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS document_tags (
  document_id INT NOT NULL,
  tag_id INT NOT NULL,
  PRIMARY KEY (document_id, tag_id),
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

-- ── Ratings ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ratings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  document_id INT NOT NULL,
  user_id INT NOT NULL,
  rating TINYINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rating (document_id, user_id),
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Comments ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS comments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  document_id INT NOT NULL,
  user_id INT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Bookmarks ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bookmarks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  document_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bookmark (user_id, document_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

-- ── Download History ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS download_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  document_id INT NOT NULL,
  downloaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

-- ── Recently Viewed ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS recently_viewed (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  document_id INT NOT NULL,
  viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_viewed (user_id, document_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

-- ── Reports ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  document_id INT NOT NULL,
  user_id INT NOT NULL,
  reason ENUM('wrong_content','duplicate','copyright','inappropriate','other') NOT NULL,
  details TEXT,
  status ENUM('pending','reviewed','dismissed') DEFAULT 'pending',
  reviewed_by INT DEFAULT NULL,
  reviewed_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_report (document_id, user_id),
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Notifications ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT,
  link VARCHAR(300),
  is_read TINYINT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Document Views (for trending) ────────────────────────
CREATE TABLE IF NOT EXISTS document_views (
  id INT AUTO_INCREMENT PRIMARY KEY,
  document_id INT NOT NULL,
  viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

-- ════════════════════════════════════════════════════════
--  SEED DATA
-- ════════════════════════════════════════════════════════

-- Academic years
INSERT IGNORE INTO academic_years (label, is_current) VALUES
('2021/2022', 0), ('2022/2023', 0), ('2023/2024', 1), ('2024/2025', 0);

-- Universities
INSERT IGNORE INTO universities (id, name, short_name, location) VALUES
(1, 'University of Dodoma', 'UDOM', 'Dodoma, Tanzania'),
(2, 'University of Dar es Salaam', 'UDSM', 'Dar es Salaam, Tanzania'),
(3, 'Ardhi University', 'ARU', 'Dar es Salaam, Tanzania'),
(4, 'Sokoine University of Agriculture', 'SUA', 'Morogoro, Tanzania'),
(5, 'Mzumbe University', 'MU', 'Morogoro, Tanzania');

-- UDOM Colleges
INSERT IGNORE INTO colleges (id, university_id, name, short_name) VALUES
(1,  1, 'College of Informatics and Virtual Education', 'CIVE'),
(2,  1, 'College of Natural and Mathematical Sciences', 'CNMS'),
(3,  1, 'College of Humanities and Social Sciences', 'CHSS'),
(4,  1, 'College of Education', 'CoED'),
(5,  1, 'College of Health Sciences', 'CHS'),
(6,  1, 'College of Earth Sciences', 'CES'),
(7,  1, 'College of Business Studies and Economics', 'CBSE'),
(8,  1, 'School of Law', 'SoL');

-- UDOM CIVE Courses
INSERT IGNORE INTO courses (id, college_id, name, code, duration_years) VALUES
(1,  1, 'Bachelor of Science in Computer Science', 'BSc CS', 3),
(2,  1, 'Bachelor of Science in Software Engineering', 'BSc SE', 3),
(3,  1, 'Bachelor of Science in Cyber Security', 'BSc CySec', 3),
(4,  1, 'Bachelor of Science in Information Technology', 'BSc IT', 3),
(5,  1, 'Bachelor of Science in Computer Networks', 'BSc CN', 3),
(6,  1, 'Bachelor of Science in Data Science', 'BSc DS', 3);

-- UDOM CNMS Courses
INSERT IGNORE INTO courses (id, college_id, name, code, duration_years) VALUES
(7,  2, 'Bachelor of Science in Mathematics', 'BSc Math', 3),
(8,  2, 'Bachelor of Science in Physics', 'BSc Phys', 3),
(9,  2, 'Bachelor of Science in Chemistry', 'BSc Chem', 3),
(10, 2, 'Bachelor of Science in Statistics', 'BSc Stat', 3);

-- UDOM CHSS Courses
INSERT IGNORE INTO courses (id, college_id, name, code, duration_years) VALUES
(11, 3, 'Bachelor of Arts in Sociology', 'BA Soc', 3),
(12, 3, 'Bachelor of Arts in Political Science', 'BA PolSci', 3),
(13, 3, 'Bachelor of Arts in Geography', 'BA Geog', 3);

-- Modules for BSc CS (Year 1 Sem 1)
INSERT IGNORE INTO modules (course_id, name, code, year_of_study, semester) VALUES
(1, 'Introduction to Computer Science', 'CS 101', 1, 1),
(1, 'Calculus I', 'MATH 101', 1, 1),
(1, 'Communication Skills', 'GS 101', 1, 1),
(1, 'Introduction to Programming', 'CS 102', 1, 2),
(1, 'Discrete Mathematics', 'MATH 102', 1, 2),
-- Year 2
(1, 'Data Structures and Algorithms', 'CS 201', 2, 1),
(1, 'Database Systems', 'CS 202', 2, 1),
(1, 'Operating Systems', 'CS 203', 2, 2),
(1, 'Computer Networks', 'CS 204', 2, 2),
-- Year 3
(1, 'Software Engineering', 'CS 301', 3, 1),
(1, 'Artificial Intelligence', 'CS 302', 3, 1),
(1, 'Research Project', 'CS 399', 3, 2);

-- Modules for BSc SE (Year 1)
INSERT IGNORE INTO modules (course_id, name, code, year_of_study, semester) VALUES
(2, 'Introduction to Software Development', 'SE 101', 1, 1),
(2, 'Programming Fundamentals', 'SE 102', 1, 1),
(2, 'Web Technologies', 'SE 201', 2, 1),
(2, 'Software Design Patterns', 'SE 202', 2, 2),
(2, 'Mobile Application Development', 'SE 301', 3, 1),
(2, 'Software Testing', 'SE 302', 3, 1);

-- Modules for BSc Cyber Security
INSERT IGNORE INTO modules (course_id, name, code, year_of_study, semester) VALUES
(3, 'Introduction to Cyber Security', 'CYS 101', 1, 1),
(3, 'Network Security Fundamentals', 'CYS 102', 1, 2),
(3, 'Cryptography', 'CYS 201', 2, 1),
(3, 'Ethical Hacking', 'CYS 202', 2, 2),
(3, 'Digital Forensics', 'CYS 301', 3, 1),
(3, 'Penetration Testing', 'CYS 302', 3, 2);

-- Admin user (password: Admin@1234)
INSERT IGNORE INTO users (id, username, email, password, full_name, role, is_verified, points)
VALUES (1, 'admin', 'admin@learnvault.com',
  '$2a$10$xVBqAqO.0DsP2f7R9JoTkuN3qOcCeZ5kT4QjfGIjmMzTm4RIjNGGq',
  'System Admin', 'admin', 1, 9999);
