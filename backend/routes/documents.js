const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const db      = require('../config/db');
const { authMiddleware, optionalAuth } = require('../middleware/auth');
const emailSvc = require('../services/email');
require('dotenv').config();

// ── Multer ───────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const p = process.env.UPLOAD_PATH || './uploads';
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive:true });
    cb(null, p);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + Math.round(Math.random()*1e9) + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE)||52428800 },
  fileFilter: (req, file, cb) => {
    const ok = ['.pdf','.doc','.docx','.ppt','.pptx','.xls','.xlsx','.txt','.zip'];
    if (ok.includes(path.extname(file.originalname).toLowerCase())) cb(null,true);
    else cb(new Error('File type not allowed'));
  }
});

// ── helpers ──────────────────────────────────────────────
function N(v) { return Number(v)||0; }

const FULL_DOC_SELECT = `
  SELECT d.id, d.title, d.description, d.file_name, d.file_size, d.file_type,
         d.page_count, d.user_id, d.university_id, d.college_id, d.course_id,
         d.module_id, d.academic_year_id, d.year_of_study, d.semester,
         d.document_type, d.language, d.downloads, d.views,
         d.is_approved, d.is_verified, d.created_at, d.updated_at,
         u.username, u.full_name, u.avatar,
         un.name AS university_name, un.short_name AS university_short,
         co.name AS college_name, co.short_name AS college_short,
         cr.name AS course_name, cr.code AS course_code,
         m.name AS module_name, m.code AS module_code,
         ay.label AS academic_year,
         COALESCE(AVG(r.rating),0) AS avg_rating,
         COUNT(DISTINCT r.id) AS rating_count
  FROM documents d
  LEFT JOIN users u ON d.user_id = u.id
  LEFT JOIN universities un ON d.university_id = un.id
  LEFT JOIN colleges co ON d.college_id = co.id
  LEFT JOIN courses cr ON d.course_id = cr.id
  LEFT JOIN modules m ON d.module_id = m.id
  LEFT JOIN academic_years ay ON d.academic_year_id = ay.id
  LEFT JOIN ratings r ON d.id = r.document_id`;

const FULL_DOC_GROUP = `
  GROUP BY d.id, d.title, d.description, d.file_name, d.file_size, d.file_type,
           d.page_count, d.user_id, d.university_id, d.college_id, d.course_id,
           d.module_id, d.academic_year_id, d.year_of_study, d.semester,
           d.document_type, d.language, d.downloads, d.views,
           d.is_approved, d.is_verified, d.created_at, d.updated_at,
           u.username, u.full_name, u.avatar,
           un.name, un.short_name, co.name, co.short_name,
           cr.name, cr.code, m.name, m.code, ay.label`;

// ── GET ALL ──────────────────────────────────────────────
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { search, university_id, college_id, course_id, module_id,
            document_type, year_of_study, semester, academic_year_id,
            sort='newest', page=1, limit=12 } = req.query;

    const pageNum   = Math.max(1, N(page));
    const limitNum  = Math.min(50, Math.max(1, N(limit)||12));
    const offsetNum = (pageNum-1)*limitNum;

    const where = ['d.is_approved=1'];
    const params = [];

    if (search) {
      where.push('(d.title LIKE ? OR d.description LIKE ? OR cr.name LIKE ? OR m.name LIKE ? OR un.name LIKE ? OR un.short_name LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s, s, s, s);
    }
    if (university_id)   { where.push('d.university_id=?');   params.push(N(university_id)); }
    if (college_id)      { where.push('d.college_id=?');      params.push(N(college_id)); }
    if (course_id)       { where.push('d.course_id=?');       params.push(N(course_id)); }
    if (module_id)       { where.push('d.module_id=?');       params.push(N(module_id)); }
    if (document_type)   { where.push('d.document_type=?');   params.push(document_type); }
    if (year_of_study)   { where.push('d.year_of_study=?');   params.push(N(year_of_study)); }
    if (semester)        { where.push('d.semester=?');        params.push(N(semester)); }
    if (academic_year_id){ where.push('d.academic_year_id=?');params.push(N(academic_year_id)); }

    const whereSQL = where.join(' AND ');

    // Build ORDER BY — trending uses a subquery alias so needs special handling
    let orderSQL = 'd.created_at DESC';
    if (sort==='popular')  orderSQL = 'd.downloads DESC';
    if (sort==='rating')   orderSQL = 'avg_rating DESC';
    if (sort==='views')    orderSQL = 'd.views DESC';
    if (sort==='trending') orderSQL = 'week_views DESC, d.downloads DESC';

    // Count total matching rows
    const [[{ total }]] = await db.execute(
      `SELECT COUNT(DISTINCT d.id) AS total FROM documents d
       LEFT JOIN universities un ON d.university_id = un.id
       LEFT JOIN courses cr ON d.course_id = cr.id
       LEFT JOIN modules m  ON d.module_id  = m.id
       WHERE ${whereSQL}`, [...params]);

    // Get paginated IDs with sort applied
    // For trending we compute week_views as a subquery so it can be used in ORDER BY
    let idSQL;
    if (sort === 'trending') {
      idSQL = `SELECT d.id,
        (SELECT COUNT(*) FROM document_views dv
         WHERE dv.document_id=d.id
         AND dv.viewed_at > DATE_SUB(NOW(), INTERVAL 7 DAY)) AS week_views,
        COALESCE(AVG(r.rating),0) AS avg_rating
       FROM documents d
       LEFT JOIN ratings r ON d.id=r.document_id
       LEFT JOIN universities un ON d.university_id = un.id
       LEFT JOIN courses cr ON d.course_id = cr.id
       LEFT JOIN modules m  ON d.module_id  = m.id
       WHERE ${whereSQL}
       GROUP BY d.id
       ORDER BY week_views DESC, d.downloads DESC
       LIMIT ${limitNum} OFFSET ${offsetNum}`;
    } else {
      idSQL = `SELECT d.id, COALESCE(AVG(r.rating),0) AS avg_rating
       FROM documents d
       LEFT JOIN ratings r ON d.id=r.document_id
       LEFT JOIN universities un ON d.university_id = un.id
       LEFT JOIN courses cr ON d.course_id = cr.id
       LEFT JOIN modules m  ON d.module_id  = m.id
       WHERE ${whereSQL}
       GROUP BY d.id
       ORDER BY ${orderSQL}
       LIMIT ${limitNum} OFFSET ${offsetNum}`;
    }

    const [idRows] = await db.execute(idSQL, [...params]);
    if (!idRows.length) return res.json({ success:true, documents:[], total:N(total), page:pageNum, pages:Math.ceil(N(total)/limitNum) });

    const ids = idRows.map(r=>r.id);
    const ph  = ids.map(()=>'?').join(',');

    // Fetch full doc data for those IDs, preserving the sort order
    const idOrder = ids.join(',');
    const [docs] = await db.execute(
      `${FULL_DOC_SELECT} WHERE d.id IN (${ph}) ${FULL_DOC_GROUP} ORDER BY FIELD(d.id,${idOrder})`, ids);

    res.json({ success:true, documents:docs, total:N(total), page:pageNum, pages:Math.ceil(N(total)/limitNum) });
  } catch(err) {
    console.error('GET /documents:', err.message);
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── GET ONE ──────────────────────────────────────────────
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const docId = N(req.params.id);
    const [docs] = await db.execute(
      `${FULL_DOC_SELECT},
       COUNT(DISTINCT cm.id) AS comment_count,
       d.file_path
       FROM documents d
       LEFT JOIN users u ON d.user_id=u.id
       LEFT JOIN universities un ON d.university_id=un.id
       LEFT JOIN colleges co ON d.college_id=co.id
       LEFT JOIN courses cr ON d.course_id=cr.id
       LEFT JOIN modules m ON d.module_id=m.id
       LEFT JOIN academic_years ay ON d.academic_year_id=ay.id
       LEFT JOIN ratings r ON d.id=r.document_id
       LEFT JOIN comments cm ON d.id=cm.document_id
       WHERE d.id=? AND d.is_approved=1
       ${FULL_DOC_GROUP}, d.file_path, COUNT(DISTINCT cm.id)`,
      [docId]
    ).catch(()=>[[]]); // fallback if GROUP BY quirk

    // Simpler fallback query if above fails
    let doc;
    if (!docs || !docs.length) {
      const [rows] = await db.execute(
        `SELECT d.*, u.username, u.full_name, u.avatar,
                un.name AS university_name, un.short_name AS university_short,
                co.name AS college_name, co.short_name AS college_short,
                cr.name AS course_name, cr.code AS course_code,
                m.name AS module_name, m.code AS module_code,
                ay.label AS academic_year,
                COALESCE((SELECT AVG(rating) FROM ratings WHERE document_id=d.id),0) AS avg_rating,
                (SELECT COUNT(*) FROM ratings WHERE document_id=d.id) AS rating_count,
                (SELECT COUNT(*) FROM comments WHERE document_id=d.id) AS comment_count
         FROM documents d
         LEFT JOIN users u ON d.user_id=u.id
         LEFT JOIN universities un ON d.university_id=un.id
         LEFT JOIN colleges co ON d.college_id=co.id
         LEFT JOIN courses cr ON d.course_id=cr.id
         LEFT JOIN modules m ON d.module_id=m.id
         LEFT JOIN academic_years ay ON d.academic_year_id=ay.id
         WHERE d.id=? AND d.is_approved=1`, [docId]);
      if (!rows.length) return res.status(404).json({ success:false, message:'Document not found' });
      doc = rows[0];
    } else {
      doc = docs[0];
    }

    // Async side effects
    db.execute('UPDATE documents SET views=views+1 WHERE id=?',[docId]).catch(()=>{});
    db.execute('INSERT INTO document_views (document_id) VALUES (?)',[docId]).catch(()=>{});
    if (req.user) {
      db.execute('INSERT INTO recently_viewed (user_id,document_id,viewed_at) VALUES (?,?,NOW()) ON DUPLICATE KEY UPDATE viewed_at=NOW()',[req.user.id,docId]).catch(()=>{});
    }

    const [tags] = await db.execute('SELECT t.name FROM tags t JOIN document_tags dt ON t.id=dt.tag_id WHERE dt.document_id=?',[docId]);

    let userRating=null, isBookmarked=false;
    if (req.user) {
      const [rt] = await db.execute('SELECT rating FROM ratings WHERE document_id=? AND user_id=?',[docId,req.user.id]);
      userRating = rt.length ? rt[0].rating : null;
      const [bm] = await db.execute('SELECT id FROM bookmarks WHERE document_id=? AND user_id=?',[docId,req.user.id]);
      isBookmarked = bm.length>0;
    }

    // Related documents (same module or course)
    const [related] = await db.execute(
      `SELECT d.id, d.title, d.file_type, d.document_type, d.downloads,
              COALESCE(AVG(r.rating),0) AS avg_rating
       FROM documents d LEFT JOIN ratings r ON d.id=r.document_id
       WHERE d.is_approved=1 AND d.id!=?
         AND (d.module_id=? OR d.course_id=?)
       GROUP BY d.id, d.title, d.file_type, d.document_type, d.downloads
       ORDER BY d.downloads DESC LIMIT 5`,
      [docId, doc.module_id||0, doc.course_id||0]
    );

    res.json({ success:true, document:{ ...doc, tags:tags.map(t=>t.name), userRating, isBookmarked }, related });
  } catch(err) {
    console.error('GET /documents/:id:', err.message);
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── PREVIEW ──────────────────────────────────────────────
router.get('/:id/preview', optionalAuth, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT file_path,file_type,file_name FROM documents WHERE id=? AND is_approved=1',[N(req.params.id)]);
    if (!rows.length) return res.status(404).send('Not found');
    const filePath = path.resolve(rows[0].file_path);
    if (!fs.existsSync(filePath)) return res.status(404).send('File missing');
    const mime = { PDF:'application/pdf', TXT:'text/plain; charset=utf-8' }[rows[0].file_type?.toUpperCase()] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `inline; filename="${rows[0].file_name}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch(err) { res.status(500).send('Server error'); }
});

// ── UPLOAD ───────────────────────────────────────────────
router.post('/', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success:false, message:'File is required' });
    const { title, description, university_id, college_id, course_id, module_id,
            academic_year_id, year_of_study, semester, document_type, language, tags } = req.body;
    if (!title) return res.status(400).json({ success:false, message:'Title is required' });

    const [r] = await db.execute(
      `INSERT INTO documents (title,description,file_path,file_name,file_size,file_type,
        user_id,university_id,college_id,course_id,module_id,academic_year_id,
        year_of_study,semester,document_type,language,is_approved)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      [title, description||null, req.file.path, req.file.originalname, req.file.size,
       path.extname(req.file.originalname).replace('.','').toUpperCase(),
       req.user.id,
       university_id?N(university_id):null, college_id?N(college_id):null,
       course_id?N(course_id):null, module_id?N(module_id):null,
       academic_year_id?N(academic_year_id):null,
       year_of_study?N(year_of_study):null, semester?N(semester):null,
       document_type||'other', language||'English']
    );

    if (tags) {
      for (const tagName of tags.split(',').map(t=>t.trim()).filter(Boolean)) {
        const [ex] = await db.execute('SELECT id FROM tags WHERE name=?',[tagName]);
        let tagId = ex.length ? ex[0].id : (await db.execute('INSERT INTO tags (name) VALUES (?)',[tagName]))[0].insertId;
        await db.execute('INSERT IGNORE INTO document_tags (document_id,tag_id) VALUES (?,?)',[r.insertId,tagId]);
      }
    }

    // Notify admin
    const [admins] = await db.execute('SELECT id FROM users WHERE role=?',['admin']);
    for (const admin of admins) {
      await db.execute('INSERT INTO notifications (user_id,type,title,message,link) VALUES (?,?,?,?,?)',
        [admin.id,'new_upload','New Document Pending Approval',`"${title}" was uploaded and needs review.`,`/pages/admin/index.html#pending`]);
    }

    res.status(201).json({ success:true, message:'Document uploaded! It will be visible after admin approval.', id:r.insertId });
  } catch(err) {
    console.error('POST /documents:', err.message);
    if (err.message==='File type not allowed') return res.status(400).json({ success:false, message:err.message });
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── DOWNLOAD ─────────────────────────────────────────────
router.get('/:id/download', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM documents WHERE id=? AND is_approved=1',[N(req.params.id)]);
    if (!rows.length) return res.status(404).json({ success:false, message:'Document not found' });
    const doc = rows[0];
    const filePath = path.resolve(doc.file_path);
    if (!fs.existsSync(filePath)) return res.status(404).json({ success:false, message:'File not found on server' });
    db.execute('UPDATE documents SET downloads=downloads+1 WHERE id=?',[doc.id]).catch(()=>{});
    db.execute('INSERT INTO download_history (user_id,document_id) VALUES (?,?)',[req.user.id,doc.id]).catch(()=>{});
    db.execute('UPDATE users SET points=points+1 WHERE id=?',[req.user.id]).catch(()=>{});
    res.download(filePath, doc.file_name);
  } catch(err) {
    console.error('download error:', err.message);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── RATE ─────────────────────────────────────────────────
router.post('/:id/rate', authMiddleware, async (req, res) => {
  try {
    const rating = N(req.body.rating);
    if (rating<1||rating>5) return res.status(400).json({ success:false, message:'Rating must be 1-5' });
    await db.execute('INSERT INTO ratings (document_id,user_id,rating) VALUES (?,?,?) ON DUPLICATE KEY UPDATE rating=?',
      [N(req.params.id),req.user.id,rating,rating]);
    const [[avg]] = await db.execute('SELECT COALESCE(AVG(rating),0) AS avg_rating, COUNT(*) AS rating_count FROM ratings WHERE document_id=?',[N(req.params.id)]);
    res.json({ success:true, avg_rating:avg.avg_rating, rating_count:avg.rating_count });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

// ── COMMENTS ─────────────────────────────────────────────
router.get('/:id/comments', async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT c.id,c.content,c.created_at,u.username,u.full_name,u.avatar FROM comments c JOIN users u ON c.user_id=u.id WHERE c.document_id=? ORDER BY c.created_at DESC',
      [N(req.params.id)]);
    res.json({ success:true, comments:rows });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

router.post('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ success:false, message:'Comment cannot be empty' });
    const [r] = await db.execute('INSERT INTO comments (document_id,user_id,content) VALUES (?,?,?)',[N(req.params.id),req.user.id,content.trim()]);
    const [[c]] = await db.execute('SELECT c.id,c.content,c.created_at,u.username,u.full_name,u.avatar FROM comments c JOIN users u ON c.user_id=u.id WHERE c.id=?',[r.insertId]);
    res.status(201).json({ success:true, comment:c });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

// ── REPORT ───────────────────────────────────────────────
router.post('/:id/report', authMiddleware, async (req, res) => {
  try {
    const { reason, details } = req.body;
    if (!reason) return res.status(400).json({ success:false, message:'Reason required' });
    await db.execute('INSERT INTO reports (document_id,user_id,reason,details) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE reason=?,details=?,status=?',
      [N(req.params.id),req.user.id,reason,details||null,reason,details||null,'pending']);
    // Notify admins
    const [admins] = await db.execute('SELECT id FROM users WHERE role=?',['admin']);
    for (const a of admins) {
      await db.execute('INSERT INTO notifications (user_id,type,title,message,link) VALUES (?,?,?,?,?)',
        [a.id,'report','Document Reported',`A document was reported for: ${reason}`,`/pages/admin/index.html#reports`]);
    }
    res.json({ success:true, message:'Report submitted. Thank you!' });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

// ── DELETE ───────────────────────────────────────────────
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM documents WHERE id=? AND user_id=?',[N(req.params.id),req.user.id]);
    if (!rows.length) return res.status(404).json({ success:false, message:'Not found or unauthorized' });
    const fp = path.resolve(rows[0].file_path);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    await db.execute('DELETE FROM documents WHERE id=?',[N(req.params.id)]);
    res.json({ success:true, message:'Document deleted' });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

module.exports = router;
