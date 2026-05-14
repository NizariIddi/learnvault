const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { authMiddleware } = require('../middleware/auth');

function N(v) { return Number(v)||0; }

// ── PLATFORM STATS ───────────────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const [[docs]]      = await db.execute('SELECT COUNT(*) AS c FROM documents WHERE is_approved=1');
    const [[users]]     = await db.execute('SELECT COUNT(*) AS c FROM users');
    const [[downloads]] = await db.execute('SELECT COALESCE(SUM(downloads),0) AS c FROM documents');
    const [[unis]]      = await db.execute('SELECT COUNT(*) AS c FROM universities WHERE is_active=1');
    res.json({ success:true, stats:{ documents:docs.c, users:users.c, downloads:downloads.c, universities:unis.c } });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

// ── BOOKMARKS ────────────────────────────────────────────
router.get('/bookmarks', authMiddleware, async (req, res) => {
  try {
    const [docs] = await db.execute(
      `SELECT d.id, d.title, d.file_type, d.document_type, d.downloads, d.created_at,
              u.username, u.full_name,
              un.short_name AS university_short,
              m.name AS module_name,
              COALESCE(AVG(r.rating),0) AS avg_rating,
              MAX(b.created_at) AS bookmarked_at
       FROM bookmarks b
       JOIN documents d ON b.document_id=d.id
       LEFT JOIN users u ON d.user_id=u.id
       LEFT JOIN universities un ON d.university_id=un.id
       LEFT JOIN modules m ON d.module_id=m.id
       LEFT JOIN ratings r ON d.id=r.document_id
       WHERE b.user_id=? AND d.is_approved=1
       GROUP BY d.id, d.title, d.file_type, d.document_type, d.downloads, d.created_at,
                u.username, u.full_name, un.short_name, m.name
       ORDER BY bookmarked_at DESC`,
      [req.user.id]
    );
    res.json({ success:true, documents:docs });
  } catch(err) {
    console.error('bookmarks:', err.message);
    res.status(500).json({ success:false, message:err.message });
  }
});

router.post('/bookmarks/:docId', authMiddleware, async (req, res) => {
  try {
    const [ex] = await db.execute('SELECT id FROM bookmarks WHERE user_id=? AND document_id=?',[req.user.id,N(req.params.docId)]);
    if (ex.length) {
      await db.execute('DELETE FROM bookmarks WHERE user_id=? AND document_id=?',[req.user.id,N(req.params.docId)]);
      return res.json({ success:true, bookmarked:false, message:'Bookmark removed' });
    }
    await db.execute('INSERT INTO bookmarks (user_id,document_id) VALUES (?,?)',[req.user.id,N(req.params.docId)]);
    res.json({ success:true, bookmarked:true, message:'Bookmark added' });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

// ── MY UPLOADS ───────────────────────────────────────────
router.get('/my-uploads', authMiddleware, async (req, res) => {
  try {
    const [docs] = await db.execute(
      `SELECT d.id, d.title, d.file_type, d.file_size, d.document_type,
              d.downloads, d.views, d.is_approved, d.is_verified, d.created_at,
              m.name AS module_name, cr.name AS course_name,
              COALESCE(AVG(r.rating),0) AS avg_rating,
              COUNT(DISTINCT r.id) AS rating_count,
              COUNT(DISTINCT c.id) AS comment_count
       FROM documents d
       LEFT JOIN modules m ON d.module_id=m.id
       LEFT JOIN courses cr ON d.course_id=cr.id
       LEFT JOIN ratings r ON d.id=r.document_id
       LEFT JOIN comments c ON d.id=c.document_id
       WHERE d.user_id=?
       GROUP BY d.id, d.title, d.file_type, d.file_size, d.document_type,
                d.downloads, d.views, d.is_approved, d.is_verified, d.created_at,
                m.name, cr.name
       ORDER BY d.created_at DESC`,
      [req.user.id]
    );
    res.json({ success:true, documents:docs });
  } catch(err) {
    console.error('my-uploads:', err.message);
    res.status(500).json({ success:false, message:err.message });
  }
});

// ── DOWNLOAD HISTORY ─────────────────────────────────────
router.get('/download-history', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT d.id, d.title, d.file_type, d.document_type, dh.downloaded_at,
              m.name AS module_name, un.short_name AS university_short
       FROM download_history dh
       JOIN documents d ON dh.document_id=d.id
       LEFT JOIN modules m ON d.module_id=m.id
       LEFT JOIN universities un ON d.university_id=un.id
       WHERE dh.user_id=?
       ORDER BY dh.downloaded_at DESC LIMIT 50`,
      [req.user.id]
    );
    res.json({ success:true, history:rows });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

// ── RECENTLY VIEWED ──────────────────────────────────────
router.get('/recently-viewed', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT d.id, d.title, d.file_type, d.document_type, rv.viewed_at,
              m.name AS module_name, un.short_name AS university_short
       FROM recently_viewed rv
       JOIN documents d ON rv.document_id=d.id AND d.is_approved=1
       LEFT JOIN modules m ON d.module_id=m.id
       LEFT JOIN universities un ON d.university_id=un.id
       WHERE rv.user_id=?
       ORDER BY rv.viewed_at DESC LIMIT 20`,
      [req.user.id]
    );
    res.json({ success:true, documents:rows });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

// ── USER PUBLIC PROFILE ──────────────────────────────────
router.get('/users/:username', async (req, res) => {
  try {
    const [users] = await db.execute(
      `SELECT u.id, u.username, u.full_name, u.bio, u.avatar, u.points,
              u.reputation, u.created_at,
              un.name AS university_name, un.short_name AS university_short,
              co.name AS college_name, cr.name AS course_name
       FROM users u
       LEFT JOIN universities un ON u.university_id=un.id
       LEFT JOIN colleges co ON u.college_id=co.id
       LEFT JOIN courses cr ON u.course_id=cr.id
       WHERE u.username=? AND u.is_banned=0`,
      [req.params.username]
    );
    if (!users.length) return res.status(404).json({ success:false, message:'User not found' });

    const [docs] = await db.execute(
      `SELECT d.id, d.title, d.file_type, d.document_type, d.downloads, d.views,
              d.is_verified, d.created_at,
              m.name AS module_name, cr.name AS course_name,
              COALESCE(AVG(r.rating),0) AS avg_rating
       FROM documents d
       LEFT JOIN modules m ON d.module_id=m.id
       LEFT JOIN courses cr ON d.course_id=cr.id
       LEFT JOIN ratings r ON d.id=r.document_id
       WHERE d.user_id=? AND d.is_approved=1
       GROUP BY d.id, d.title, d.file_type, d.document_type, d.downloads, d.views,
                d.is_verified, d.created_at, m.name, cr.name
       ORDER BY d.created_at DESC`,
      [users[0].id]
    );
    res.json({ success:true, user:users[0], documents:docs });
  } catch(err) { res.status(500).json({ success:false, message:'Server error' }); }
});

module.exports = router;
