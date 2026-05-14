const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const crypto  = require('crypto');
const db      = require('../config/db');
const { authMiddleware } = require('../middleware/auth');
const emailSvc = require('../services/email');
require('dotenv').config();

const SECRET   = process.env.JWT_SECRET || 'dev_secret_change_in_prod';
const SKIP_VER = process.env.SKIP_EMAIL_VERIFICATION === 'true';

function makeToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email, role: user.role },
    SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

// ── REGISTER ────────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, full_name, university_id, college_id, course_id, year_of_study } = req.body;
    if (!username || !email || !password) return res.status(400).json({ success:false, message:'Username, email and password required' });
    if (password.length < 6) return res.status(400).json({ success:false, message:'Password must be at least 6 characters' });

    const [ex] = await db.execute('SELECT id FROM users WHERE email=? OR username=?', [email, username]);
    if (ex.length) return res.status(409).json({ success:false, message:'Email or username already taken' });

    const hash = await bcrypt.hash(password, 10);
    const isVerified = SKIP_VER ? 1 : 0;

    const [r] = await db.execute(
      'INSERT INTO users (username,email,password,full_name,university_id,college_id,course_id,year_of_study,is_verified) VALUES (?,?,?,?,?,?,?,?,?)',
      [username, email, hash, full_name||username, university_id||null, college_id||null, course_id||null, year_of_study||null, isVerified]
    );

    if (!SKIP_VER) {
      const token = crypto.randomBytes(32).toString('hex');
      const exp   = new Date(Date.now() + 86400000);
      await db.execute('INSERT INTO email_verifications (user_id,token,expires_at) VALUES (?,?,?)', [r.insertId, token, exp]);
      await emailSvc.sendMail(email, 'Verify your LearnVault account', emailSvc.emailVerificationTemplate(full_name||username, token));
    }

    const [users] = await db.execute('SELECT * FROM users WHERE id=?', [r.insertId]);
    const user = users[0];

    res.status(201).json({
      success: true,
      message: SKIP_VER ? 'Registration successful' : 'Registration successful! Please check your email to verify your account.',
      token: makeToken(user),
      user: safeUser(user)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── LOGIN ───────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email||!password) return res.status(400).json({ success:false, message:'Email and password required' });

    const [rows] = await db.execute('SELECT * FROM users WHERE email=?', [email]);
    if (!rows.length) return res.status(401).json({ success:false, message:'Invalid email or password' });

    const user = rows[0];
    if (user.is_banned) return res.status(403).json({ success:false, message:'Your account has been banned: ' + (user.ban_reason||'') });
    if (!await bcrypt.compare(password, user.password)) return res.status(401).json({ success:false, message:'Invalid email or password' });

    res.json({ success:true, message:'Login successful', token: makeToken(user), user: safeUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── VERIFY EMAIL ────────────────────────────────────────
router.post('/verify-email', async (req, res) => {
  try {
    const { token } = req.body;
    const [rows] = await db.execute('SELECT * FROM email_verifications WHERE token=?', [token]);
    if (!rows.length) return res.status(400).json({ success:false, message:'Invalid verification token' });
    if (new Date(rows[0].expires_at) < new Date()) return res.status(400).json({ success:false, message:'Token expired. Please request a new one.' });

    await db.execute('UPDATE users SET is_verified=1 WHERE id=?', [rows[0].user_id]);
    await db.execute('DELETE FROM email_verifications WHERE token=?', [token]);

    // Send notification
    await db.execute('INSERT INTO notifications (user_id,type,title,message) VALUES (?,?,?,?)',
      [rows[0].user_id, 'system', 'Email Verified ✓', 'Your email has been verified. Welcome to LearnVault!']);

    res.json({ success:true, message:'Email verified successfully! You can now login.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── RESEND VERIFICATION ─────────────────────────────────
router.post('/resend-verification', async (req, res) => {
  try {
    const { email } = req.body;
    const [users] = await db.execute('SELECT * FROM users WHERE email=?', [email]);
    if (!users.length) return res.status(404).json({ success:false, message:'Email not found' });
    if (users[0].is_verified) return res.status(400).json({ success:false, message:'Email already verified' });

    await db.execute('DELETE FROM email_verifications WHERE user_id=?', [users[0].id]);
    const token = crypto.randomBytes(32).toString('hex');
    const exp   = new Date(Date.now() + 86400000);
    await db.execute('INSERT INTO email_verifications (user_id,token,expires_at) VALUES (?,?,?)', [users[0].id, token, exp]);
    await emailSvc.sendMail(email, 'Verify your LearnVault account', emailSvc.emailVerificationTemplate(users[0].full_name, token));

    res.json({ success:true, message:'Verification email sent' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── FORGOT PASSWORD ─────────────────────────────────────
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    const [users] = await db.execute('SELECT * FROM users WHERE email=?', [email]);
    // Always respond success to prevent email enumeration
    if (!users.length) return res.json({ success:true, message:'If that email exists, a reset link has been sent.' });

    await db.execute('DELETE FROM password_resets WHERE user_id=?', [users[0].id]);
    const token = crypto.randomBytes(32).toString('hex');
    const exp   = new Date(Date.now() + 3600000); // 1 hour
    await db.execute('INSERT INTO password_resets (user_id,token,expires_at) VALUES (?,?,?)', [users[0].id, token, exp]);
    await emailSvc.sendMail(email, 'Reset your LearnVault password', emailSvc.passwordResetTemplate(users[0].full_name, token));

    res.json({ success:true, message:'If that email exists, a reset link has been sent.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── RESET PASSWORD ──────────────────────────────────────
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!password || password.length < 6) return res.status(400).json({ success:false, message:'Password must be at least 6 characters' });

    const [rows] = await db.execute('SELECT * FROM password_resets WHERE token=? AND used=0', [token]);
    if (!rows.length) return res.status(400).json({ success:false, message:'Invalid or expired reset token' });
    if (new Date(rows[0].expires_at) < new Date()) return res.status(400).json({ success:false, message:'Reset token expired' });

    const hash = await bcrypt.hash(password, 10);
    await db.execute('UPDATE users SET password=? WHERE id=?', [hash, rows[0].user_id]);
    await db.execute('UPDATE password_resets SET used=1 WHERE token=?', [token]);

    res.json({ success:true, message:'Password reset successfully. You can now login.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── GET ME ──────────────────────────────────────────────
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT u.*, un.name AS university_name, un.short_name AS university_short,
              co.name AS college_name, cr.name AS course_name
       FROM users u
       LEFT JOIN universities un ON u.university_id = un.id
       LEFT JOIN colleges co ON u.college_id = co.id
       LEFT JOIN courses cr ON u.course_id = cr.id
       WHERE u.id=?`, [req.user.id]);
    if (!rows.length) return res.status(404).json({ success:false, message:'User not found' });
    res.json({ success:true, user: safeUser(rows[0]) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── UPDATE PROFILE ──────────────────────────────────────
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { full_name, bio, university_id, college_id, course_id, year_of_study } = req.body;
    await db.execute(
      'UPDATE users SET full_name=?,bio=?,university_id=?,college_id=?,course_id=?,year_of_study=? WHERE id=?',
      [full_name, bio, university_id||null, college_id||null, course_id||null, year_of_study||null, req.user.id]
    );
    res.json({ success:true, message:'Profile updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── CHANGE PASSWORD ─────────────────────────────────────
router.put('/change-password', authMiddleware, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!new_password || new_password.length < 6) return res.status(400).json({ success:false, message:'New password too short' });

    const [rows] = await db.execute('SELECT password FROM users WHERE id=?', [req.user.id]);
    if (!await bcrypt.compare(current_password, rows[0].password))
      return res.status(401).json({ success:false, message:'Current password is incorrect' });

    await db.execute('UPDATE users SET password=? WHERE id=?', [await bcrypt.hash(new_password,10), req.user.id]);
    res.json({ success:true, message:'Password changed' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success:false, message:'Server error' });
  }
});

// ── NOTIFICATIONS ───────────────────────────────────────
router.get('/notifications', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 30', [req.user.id]);
    const [[{ count }]] = await db.execute('SELECT COUNT(*) as count FROM notifications WHERE user_id=? AND is_read=0', [req.user.id]);
    res.json({ success:true, notifications: rows, unread: count });
  } catch (err) {
    res.status(500).json({ success:false, message:'Server error' });
  }
});

router.put('/notifications/read-all', authMiddleware, async (req, res) => {
  try {
    await db.execute('UPDATE notifications SET is_read=1 WHERE user_id=?', [req.user.id]);
    res.json({ success:true });
  } catch (err) {
    res.status(500).json({ success:false, message:'Server error' });
  }
});

function safeUser(u) {
  const { password, ...safe } = u;
  return safe;
}

module.exports = router;
