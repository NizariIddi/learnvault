const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const rateLimit  = require('express-rate-limit');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Rate limiting ────────────────────────────────────────
const generalLimiter = rateLimit({ windowMs:15*60*1000, max:300, message:{ success:false, message:'Too many requests' } });
const authLimiter    = rateLimit({ windowMs:15*60*1000, max:20,  message:{ success:false, message:'Too many auth attempts' } });
const uploadLimiter  = rateLimit({ windowMs:60*60*1000, max:15,  message:{ success:false, message:'Upload limit reached (15/hour)' } });

app.use(generalLimiter);

// ── Middleware ───────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended:true }));

// ── Static files ─────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '../frontend')));

// ── API Routes ───────────────────────────────────────────
app.use('/api/auth',      authLimiter,   require('./routes/auth'));
app.use('/api/documents', require('./routes/documents'));
app.use('/api',           require('./routes/hierarchy'));
app.use('/api',           require('./routes/misc'));
app.use('/api/admin',     require('./routes/admin'));

// ── Health check ─────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ success:true, version:'2.0', time:new Date() }));

// ── Fallback SPA ─────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/pages/index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 LearnVault V2 running → http://localhost:${PORT}`);
  console.log(`📡 API           → http://localhost:${PORT}/api`);
  console.log(`🔧 Admin panel   → http://localhost:${PORT}/pages/admin/index.html`);
  console.log(`\n📋 Setup steps:`);
  console.log(`   1. mysql -u root -p < config/schema.sql`);
  console.log(`   2. cp .env.example .env  (then edit credentials)`);
  console.log(`   3. npm install && npm run dev\n`);
  console.log(`🔑 Default admin: admin@learnvault.com / Admin@1234\n`);
});
