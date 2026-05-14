const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const path    = require('path');
const fs      = require('fs');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const emailSvc = require('../services/email');

function N(v) { return Number(v)||0; }

// ── DASHBOARD STATS ──────────────────────────────────────
router.get('/stats', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const [[docs]]      = await db.execute('SELECT COUNT(*) AS c FROM documents');
    const [[approved]]  = await db.execute('SELECT COUNT(*) AS c FROM documents WHERE is_approved=1');
    const [[pending]]   = await db.execute('SELECT COUNT(*) AS c FROM documents WHERE is_approved=0');
    const [[users]]     = await db.execute('SELECT COUNT(*) AS c FROM users');
    const [[downloads]] = await db.execute('SELECT COALESCE(SUM(downloads),0) AS c FROM documents');
    const [[reports]]   = await db.execute('SELECT COUNT(*) AS c FROM reports WHERE status="pending"');
    const [[unis]]      = await db.execute('SELECT COUNT(*) AS c FROM universities WHERE is_active=1');
    const [[colleges]]  = await db.execute('SELECT COUNT(*) AS c FROM colleges WHERE is_active=1');
    const [[courses]]   = await db.execute('SELECT COUNT(*) AS c FROM courses WHERE is_active=1');
    const [[modules]]   = await db.execute('SELECT COUNT(*) AS c FROM modules WHERE is_active=1');

    // Uploads per day last 7 days
    const [uploadTrend] = await db.execute(
      `SELECT DATE(created_at) AS day, COUNT(*) AS count
       FROM documents WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY DATE(created_at) ORDER BY day ASC`
    );

    // Top uploaders
    const [topUploaders] = await db.execute(
      `SELECT u.id, u.username, u.full_name, COUNT(d.id) AS uploads, u.points
       FROM users u LEFT JOIN documents d ON u.id=d.user_id
       GROUP BY u.id, u.username, u.full_name, u.points
       ORDER BY uploads DESC LIMIT 5`
    );

    // Modules with no documents
    const [emptyModules] = await db.execute(
      `SELECT m.name, m.code, cr.name AS course_name, co.name AS college_name, un.short_name AS university
       FROM modules m
       JOIN courses cr ON m.course_id=cr.id
       JOIN colleges co ON cr.college_id=co.id
       JOIN universities un ON co.university_id=un.id
       LEFT JOIN documents d ON m.id=d.module_id AND d.is_approved=1
       WHERE d.id IS NULL AND m.is_active=1
       LIMIT 10`
    );

    res.json({
      success:true,
      stats: {
        total_docs: docs.c, approved: approved.c, pending: pending.c,
        users: users.c, downloads: downloads.c, reports: reports.c,
        universities: unis.c, colleges: colleges.c, courses: courses.c, modules: modules.c
      },
      upload_trend: uploadTrend,
      top_uploaders: topUploaders,
      empty_modules: emptyModules
    });
  } catch(err) {
    console.error('admin stats:', err.message);
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── PENDING DOCUMENTS ────────────────────────────────────
router.get('/documents/pending', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const page   = Math.max(1, N(req.query.page)||1);
    const limit  = 20;
    const offset = (page-1)*limit;

    const [[{ total }]] = await db.execute('SELECT COUNT(*) AS total FROM documents WHERE is_approved=0');

    const [docs] = await db.execute(
      `SELECT d.id, d.title, d.file_name, d.file_type, d.file_size, d.document_type,
              d.year_of_study, d.semester, d.created_at,
              u.username, u.full_name,
              un.short_name AS university_short,
              co.short_name AS college_short,
              cr.name AS course_name,
              m.name AS module_name
       FROM documents d
       LEFT JOIN users u ON d.user_id=u.id
       LEFT JOIN universities un ON d.university_id=un.id
       LEFT JOIN colleges co ON d.college_id=co.id
       LEFT JOIN courses cr ON d.course_id=cr.id
       LEFT JOIN modules m ON d.module_id=m.id
       WHERE d.is_approved=0
       ORDER BY d.created_at ASC
       LIMIT ${limit} OFFSET ${offset}`
    );
    res.json({ success:true, documents:docs, total:N(total), pages:Math.ceil(N(total)/limit), page });
  } catch(err) {
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── APPROVE DOCUMENT ─────────────────────────────────────
router.put('/documents/:id/approve', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT d.*,u.email,u.full_name FROM documents d JOIN users u ON d.user_id=u.id WHERE d.id=?',[N(req.params.id)]);
    if (!rows.length) return res.status(404).json({ success:false, message:'Document not found' });
    const doc = rows[0];

    await db.execute('UPDATE documents SET is_approved=1, rejection_reason=NULL WHERE id=?',[N(req.params.id)]);
    await db.execute('UPDATE users SET points=points+10 WHERE id=?',[doc.user_id]);

    // Notify uploader
    await db.execute('INSERT INTO notifications (user_id,type,title,message,link) VALUES (?,?,?,?,?)',
      [doc.user_id,'approved','Document Approved ✓',`Your document "${doc.title}" is now live!`,`/pages/document.html?id=${doc.id}`]);

    await emailSvc.sendMail(doc.email,'Your document was approved!', emailSvc.documentApprovedTemplate(doc.full_name, doc.title));

    res.json({ success:true, message:'Document approved' });
  } catch(err) {
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── REJECT DOCUMENT ──────────────────────────────────────
router.put('/documents/:id/reject', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ success:false, message:'Rejection reason required' });

    const [rows] = await db.execute('SELECT d.*,u.email,u.full_name FROM documents d JOIN users u ON d.user_id=u.id WHERE d.id=?',[N(req.params.id)]);
    if (!rows.length) return res.status(404).json({ success:false, message:'Document not found' });
    const doc = rows[0];

    // Delete file
    const fp = path.resolve(doc.file_path);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);

    await db.execute('DELETE FROM documents WHERE id=?',[N(req.params.id)]);

    await db.execute('INSERT INTO notifications (user_id,type,title,message) VALUES (?,?,?,?)',
      [doc.user_id,'rejected','Document Not Approved',`Your document "${doc.title}" was rejected: ${reason}`]);

    await emailSvc.sendMail(doc.email,'Document not approved', emailSvc.documentRejectedTemplate(doc.full_name, doc.title, reason));

    res.json({ success:true, message:'Document rejected and removed' });
  } catch(err) {
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── VERIFY DOCUMENT (trusted badge) ─────────────────────
router.put('/documents/:id/verify', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE documents SET is_verified=1 WHERE id=?',[N(req.params.id)]);
    res.json({ success:true, message:'Document verified' });
  } catch(err) {
    res.status(500).json({ success:false, message:err.message }); }
});

// ── ALL DOCUMENTS (admin view) ───────────────────────────
router.get('/documents', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { search, status } = req.query;
    const page   = Math.max(1, N(req.query.page)||1);
    const limit  = 20;
    const offset = (page-1)*limit;

    const where = [];
    const params = [];
    if (search) { where.push('(d.title LIKE ? OR u.username LIKE ?)'); params.push(`%${search}%`,`%${search}%`); }
    if (status==='approved')  { where.push('d.is_approved=1'); }
    if (status==='pending')   { where.push('d.is_approved=0'); }

    const whereSQL = where.length ? 'WHERE '+where.join(' AND ') : '';

    const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total FROM documents d LEFT JOIN users u ON d.user_id=u.id ${whereSQL}`,[...params]);

    const [docs] = await db.execute(
      `SELECT d.id, d.title, d.file_type, d.downloads, d.views, d.is_approved, d.is_verified,
              d.document_type, d.created_at, u.username, u.full_name,
              un.short_name AS university_short, m.name AS module_name
       FROM documents d
       LEFT JOIN users u ON d.user_id=u.id
       LEFT JOIN universities un ON d.university_id=un.id
       LEFT JOIN modules m ON d.module_id=m.id
       ${whereSQL}
       ORDER BY d.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [...params]
    );
    res.json({ success:true, documents:docs, total:N(total), pages:Math.ceil(N(total)/limit), page });
  } catch(err) {
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── ADMIN DELETE DOCUMENT ────────────────────────────────
router.delete('/documents/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM documents WHERE id=?',[N(req.params.id)]);
    if (!rows.length) return res.status(404).json({ success:false, message:'Not found' });
    const fp = path.resolve(rows[0].file_path);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    await db.execute('DELETE FROM documents WHERE id=?',[N(req.params.id)]);
    res.json({ success:true, message:'Document deleted' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── USERS ────────────────────────────────────────────────
router.get('/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { search } = req.query;
    const page   = Math.max(1, N(req.query.page)||1);
    const limit  = 20;
    const offset = (page-1)*limit;

    const where = search ? `WHERE (u.username LIKE ? OR u.email LIKE ? OR u.full_name LIKE ?)` : '';
    const params = search ? [`%${search}%`,`%${search}%`,`%${search}%`] : [];

    const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total FROM users u ${where}`,[...params]);

    const [users] = await db.execute(
      `SELECT u.id, u.username, u.email, u.full_name, u.role, u.points,
              u.is_verified, u.is_banned, u.reputation, u.created_at,
              COUNT(d.id) AS uploads,
              un.short_name AS university_short
       FROM users u
       LEFT JOIN documents d ON u.id=d.user_id
       LEFT JOIN universities un ON u.university_id=un.id
       ${where}
       GROUP BY u.id, u.username, u.email, u.full_name, u.role, u.points,
                u.is_verified, u.is_banned, u.reputation, u.created_at, un.short_name
       ORDER BY u.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [...params]
    );
    res.json({ success:true, users, total:N(total), pages:Math.ceil(N(total)/limit), page });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── BAN USER ─────────────────────────────────────────────
router.put('/users/:id/ban', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { reason } = req.body;
    await db.execute('UPDATE users SET is_banned=1, ban_reason=? WHERE id=?',[reason||'Policy violation', N(req.params.id)]);
    res.json({ success:true, message:'User banned' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── UNBAN USER ───────────────────────────────────────────
router.put('/users/:id/unban', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE users SET is_banned=0, ban_reason=NULL WHERE id=?',[N(req.params.id)]);
    res.json({ success:true, message:'User unbanned' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── PROMOTE TO ADMIN ─────────────────────────────────────
router.put('/users/:id/promote', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE users SET role="admin" WHERE id=?',[N(req.params.id)]);
    res.json({ success:true, message:'User promoted to admin' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── DEMOTE TO USER ───────────────────────────────────────
router.put('/users/:id/demote', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    if (N(req.params.id)===req.user.id) return res.status(400).json({ success:false, message:'Cannot demote yourself' });
    await db.execute('UPDATE users SET role="user" WHERE id=?',[N(req.params.id)]);
    res.json({ success:true, message:'User demoted' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

// ── REPORTS ──────────────────────────────────────────────
router.get('/reports', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { status='pending' } = req.query;
    const [rows] = await db.execute(
      `SELECT r.*, d.title AS doc_title, d.id AS doc_id,
              u.username AS reporter, u.email AS reporter_email
       FROM reports r
       JOIN documents d ON r.document_id=d.id
       JOIN users u ON r.user_id=u.id
       WHERE r.status=?
       ORDER BY r.created_at DESC LIMIT 50`,
      [status]
    );
    res.json({ success:true, reports:rows });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

router.put('/reports/:id/dismiss', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE reports SET status="dismissed", reviewed_by=?, reviewed_at=NOW() WHERE id=?',[req.user.id, N(req.params.id)]);
    res.json({ success:true, message:'Report dismissed' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

router.put('/reports/:id/action', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM reports WHERE id=?',[N(req.params.id)]);
    if (!rows.length) return res.status(404).json({ success:false, message:'Report not found' });
    const doc = rows[0];
    // Delete the document
    const [docRows] = await db.execute('SELECT * FROM documents WHERE id=?',[doc.document_id]);
    if (docRows.length) {
      const fp = path.resolve(docRows[0].file_path);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      await db.execute('DELETE FROM documents WHERE id=?',[doc.document_id]);
    }
    await db.execute('UPDATE reports SET status="reviewed", reviewed_by=?, reviewed_at=NOW() WHERE id=?',[req.user.id, N(req.params.id)]);
    res.json({ success:true, message:'Document removed and report resolved' });
  } catch(err) { res.status(500).json({ success:false, message:err.message }); }
});

module.exports = router;
