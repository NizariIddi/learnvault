const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

// ── UNIVERSITIES ─────────────────────────────────────────
router.get('/universities', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT u.*, COUNT(DISTINCT c.id) AS college_count, COUNT(DISTINCT d.id) AS doc_count
       FROM universities u
       LEFT JOIN colleges c ON u.id = c.university_id AND c.is_active=1
       LEFT JOIN documents d ON u.id = d.university_id AND d.is_approved=1
       WHERE u.is_active=1 GROUP BY u.id ORDER BY u.name`
    );
    res.json({ success:true, universities: rows });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── COLLEGES by university ───────────────────────────────
router.get('/universities/:uniId/colleges', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT c.*, COUNT(DISTINCT cr.id) AS course_count, COUNT(DISTINCT d.id) AS doc_count
       FROM colleges c
       LEFT JOIN courses cr ON c.id = cr.college_id AND cr.is_active=1
       LEFT JOIN documents d ON c.id = d.college_id AND d.is_approved=1
       WHERE c.university_id=? AND c.is_active=1
       GROUP BY c.id ORDER BY c.name`,
      [Number(req.params.uniId)]
    );
    res.json({ success:true, colleges: rows });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── COURSES by college ───────────────────────────────────
router.get('/colleges/:colId/courses', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT cr.*, COUNT(DISTINCT m.id) AS module_count, COUNT(DISTINCT d.id) AS doc_count
       FROM courses cr
       LEFT JOIN modules m ON cr.id = m.course_id AND m.is_active=1
       LEFT JOIN documents d ON cr.id = d.course_id AND d.is_approved=1
       WHERE cr.college_id=? AND cr.is_active=1
       GROUP BY cr.id ORDER BY cr.name`,
      [Number(req.params.colId)]
    );
    res.json({ success:true, courses: rows });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── MODULES by course ────────────────────────────────────
router.get('/courses/:courseId/modules', async (req, res) => {
  try {
    const { year, semester } = req.query;
    let sql = `SELECT m.*, COUNT(DISTINCT d.id) AS doc_count
               FROM modules m
               LEFT JOIN documents d ON m.id = d.module_id AND d.is_approved=1
               WHERE m.course_id=? AND m.is_active=1`;
    const params = [Number(req.params.courseId)];
    if (year)     { sql += ' AND m.year_of_study=?'; params.push(Number(year)); }
    if (semester) { sql += ' AND m.semester=?'; params.push(Number(semester)); }
    sql += ' GROUP BY m.id ORDER BY m.year_of_study, m.semester, m.name';
    const [rows] = await db.execute(sql, params);
    res.json({ success:true, modules: rows });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── ACADEMIC YEARS ───────────────────────────────────────
router.get('/academic-years', async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM academic_years ORDER BY label DESC');
    res.json({ success:true, academic_years: rows });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── BREADCRUMB for a module ──────────────────────────────
router.get('/modules/:moduleId/breadcrumb', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT m.id AS module_id, m.name AS module_name, m.code AS module_code,
              m.year_of_study, m.semester,
              cr.id AS course_id, cr.name AS course_name, cr.code AS course_code,
              co.id AS college_id, co.name AS college_name, co.short_name AS college_short,
              un.id AS university_id, un.name AS university_name, un.short_name AS university_short
       FROM modules m
       JOIN courses cr ON m.course_id = cr.id
       JOIN colleges co ON cr.college_id = co.id
       JOIN universities un ON co.university_id = un.id
       WHERE m.id=?`,
      [Number(req.params.moduleId)]
    );
    if (!rows.length) return res.status(404).json({ success:false, message:'Module not found' });
    res.json({ success:true, breadcrumb: rows[0] });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// ═══════════════════════════════════════════════════════════
//  ADMIN CRUD ROUTES
// ═══════════════════════════════════════════════════════════

// Universities CRUD
router.post('/universities', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, short_name, location, website, description } = req.body;
    if (!name||!short_name) return res.status(400).json({ success:false, message:'Name and short name required' });
    const [r] = await db.execute('INSERT INTO universities (name,short_name,location,website,description) VALUES (?,?,?,?,?)',
      [name, short_name, location||null, website||null, description||null]);
    res.status(201).json({ success:true, id:r.insertId, message:'University created' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.put('/universities/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, short_name, location, website, description, is_active } = req.body;
    await db.execute('UPDATE universities SET name=?,short_name=?,location=?,website=?,description=?,is_active=? WHERE id=?',
      [name, short_name, location||null, website||null, description||null, is_active!==undefined?is_active:1, Number(req.params.id)]);
    res.json({ success:true, message:'University updated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.delete('/universities/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE universities SET is_active=0 WHERE id=?', [Number(req.params.id)]);
    res.json({ success:true, message:'University deactivated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// Colleges CRUD
router.post('/colleges', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { university_id, name, short_name, description } = req.body;
    if (!university_id||!name||!short_name) return res.status(400).json({ success:false, message:'university_id, name and short_name required' });
    const [r] = await db.execute('INSERT INTO colleges (university_id,name,short_name,description) VALUES (?,?,?,?)',
      [Number(university_id), name, short_name, description||null]);
    res.status(201).json({ success:true, id:r.insertId, message:'College created' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.put('/colleges/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, short_name, description, is_active } = req.body;
    await db.execute('UPDATE colleges SET name=?,short_name=?,description=?,is_active=? WHERE id=?',
      [name, short_name, description||null, is_active!==undefined?is_active:1, Number(req.params.id)]);
    res.json({ success:true, message:'College updated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.delete('/colleges/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE colleges SET is_active=0 WHERE id=?', [Number(req.params.id)]);
    res.json({ success:true, message:'College deactivated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// Courses CRUD
router.post('/courses', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { college_id, name, code, duration_years, description } = req.body;
    if (!college_id||!name) return res.status(400).json({ success:false, message:'college_id and name required' });
    const [r] = await db.execute('INSERT INTO courses (college_id,name,code,duration_years,description) VALUES (?,?,?,?,?)',
      [Number(college_id), name, code||null, duration_years||3, description||null]);
    res.status(201).json({ success:true, id:r.insertId, message:'Course created' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.put('/courses/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, code, duration_years, description, is_active } = req.body;
    await db.execute('UPDATE courses SET name=?,code=?,duration_years=?,description=?,is_active=? WHERE id=?',
      [name, code||null, duration_years||3, description||null, is_active!==undefined?is_active:1, Number(req.params.id)]);
    res.json({ success:true, message:'Course updated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.delete('/courses/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE courses SET is_active=0 WHERE id=?', [Number(req.params.id)]);
    res.json({ success:true, message:'Course deactivated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

// Modules CRUD
router.post('/modules', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { course_id, name, code, year_of_study, semester, description } = req.body;
    if (!course_id||!name||!year_of_study||!semester) return res.status(400).json({ success:false, message:'course_id, name, year_of_study and semester required' });
    const [r] = await db.execute('INSERT INTO modules (course_id,name,code,year_of_study,semester,description) VALUES (?,?,?,?,?,?)',
      [Number(course_id), name, code||null, Number(year_of_study), Number(semester), description||null]);
    res.status(201).json({ success:true, id:r.insertId, message:'Module created' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.put('/modules/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, code, year_of_study, semester, description, is_active } = req.body;
    await db.execute('UPDATE modules SET name=?,code=?,year_of_study=?,semester=?,description=?,is_active=? WHERE id=?',
      [name, code||null, Number(year_of_study), Number(semester), description||null, is_active!==undefined?is_active:1, Number(req.params.id)]);
    res.json({ success:true, message:'Module updated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

router.delete('/modules/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE modules SET is_active=0 WHERE id=?', [Number(req.params.id)]);
    res.json({ success:true, message:'Module deactivated' });
  } catch (err) { res.status(500).json({ success:false, message:err.message }); }
});

module.exports = router;
