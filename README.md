# 📚 LearnVault V2 — Full Academic Document Platform

A complete, production-ready academic document sharing platform built for Tanzanian universities (UDOM, UDSM, ARU, SUA, MU and more).

---

## ✨ Features

### 📁 Academic Hierarchy
- **4-Level Structure**: University → College → Course → Module
- Pre-seeded with UDOM (CIVE, CNMS, CHSS) with real colleges, courses and modules
- Students browse and upload by exact module, year and semester
- Cascading dropdowns on all forms

### 📄 Documents
- Upload PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, ZIP (max 50MB)
- PDF viewer built-in (reads directly in browser)
- Text file viewer (dark-mode code style)
- Documents require admin approval before going live
- Admin can mark documents as **Verified** (trusted badge)
- Related documents shown based on same module/course
- Recently viewed tracking per user

### 🔐 Auth & Security
- JWT authentication (7-day sessions)
- Email verification on registration
- Forgot password / reset password via email (Nodemailer)
- Rate limiting (300 req/15min general, 20/15min auth, 15 uploads/hour)
- User banning with reason

### 👤 User Dashboard
- My Uploads (with delete, pending status indicator)
- Bookmarks (save for later)
- Download History
- Recently Viewed
- Profile editor (name, bio, university/college/course)
- Password change
- Points & reputation system (Bronze → Silver → Gold → Platinum)

### 🔔 Notifications
- In-app notification bell with unread count
- Triggered on: document approved/rejected, new upload (admin), report submitted
- Email notifications for approval/rejection

### 🔍 Browse & Search
- Filter by University, College, Course, Module
- Filter by Year of Study, Semester, Document Type
- Sort by Newest, Trending (this week), Most Downloaded, Top Rated, Most Viewed
- Full-text search

### 🔧 Admin Panel (`/pages/admin/index.html`)
- Dashboard with stats, upload trend chart, top uploaders, empty module gaps
- **Pending queue** — approve or reject with reason (email sent)
- All Documents — search, filter, verify badge, delete
- Reports — review, dismiss, remove document
- Users — search, ban/unban, promote/demote to admin
- **Full CRUD**: Universities, Colleges, Courses, Modules

### 🌙 Other
- Dark mode toggle (persisted)
- Report button on every document
- Mobile responsive
- Points system: +10 upload, +1 download

---

## 🛠️ Tech Stack

| Layer     | Technology                        |
|-----------|-----------------------------------|
| Frontend  | HTML5, Tailwind CSS, Vanilla JS   |
| Backend   | Node.js, Express.js               |
| Database  | MySQL 5.7+ / MariaDB 10.3+        |
| Auth      | JWT + bcryptjs                    |
| Email     | Nodemailer (Gmail / any SMTP)     |
| Files     | Multer                            |
| Security  | express-rate-limit                |

---

## 🚀 Setup Guide

### Prerequisites
- **Node.js** v16 or higher
- **MySQL** 5.7+ or MariaDB 10.3+
- (Optional) Gmail account for email features

---

### Step 1 — Create the Database

```bash
mysql -u root -p
```

Inside MySQL:

```sql
SOURCE /path/to/learnvault/backend/config/schema.sql;
```

Or directly:

```bash
mysql -u root -p < backend/config/schema.sql
```

---

### Step 2 — Configure Environment

```bash
cd backend
cp .env.example .env
```

Edit `.env`:

```env
PORT=3000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=learnvault

JWT_SECRET=replace_with_a_very_long_random_string

# Email (optional — set SKIP_EMAIL_VERIFICATION=true to skip)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your@gmail.com
MAIL_PASS=your_gmail_app_password
MAIL_FROM="LearnVault <your@gmail.com>"

SKIP_EMAIL_VERIFICATION=true
```

> **Gmail App Password**: Go to Google Account → Security → 2-Step Verification → App Passwords → Generate one for "Mail".

---

### Step 3 — Install & Run

```bash
cd backend
npm install
npm run dev        # development (auto-reload)
# or
npm start          # production
```

---

### Step 4 — Open in Browser

| Page             | URL                                              |
|------------------|--------------------------------------------------|
| Homepage         | http://localhost:3000/pages/index.html           |
| Browse           | http://localhost:3000/pages/browse.html          |
| Upload           | http://localhost:3000/pages/upload.html          |
| Dashboard        | http://localhost:3000/pages/dashboard.html       |
| **Admin Panel**  | http://localhost:3000/pages/admin/index.html     |

---

## 🔑 Default Admin Account

| Field    | Value                  |
|----------|------------------------|
| Email    | admin@learnvault.com      |
| Password | Admin@1234             |
| Role     | admin                  |

> Change this password immediately after first login!

---

## 📁 Project Structure

```
learnvault/
├── backend/
│   ├── config/
│   │   ├── db.js               Database pool
│   │   └── schema.sql          Full schema + seed data
│   ├── middleware/
│   │   └── auth.js             JWT middleware
│   ├── routes/
│   │   ├── auth.js             Register, login, verify, reset, profile, notifications
│   │   ├── documents.js        Upload, download, preview, rate, comment, report, delete
│   │   ├── hierarchy.js        Universities/Colleges/Courses/Modules CRUD + API
│   │   ├── admin.js            Admin dashboard, approval queue, user management
│   │   └── misc.js             Stats, bookmarks, my-uploads, history, recently-viewed
│   ├── services/
│   │   └── email.js            Nodemailer + email templates
│   ├── uploads/                Uploaded files (auto-created)
│   ├── server.js               Express app entry point
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── assets/
    │   ├── css/style.css       Global styles + dark mode
    │   └── js/app.js           API client, auth, navbar, modals, utilities
    └── pages/
        ├── index.html          Homepage
        ├── browse.html         Browse with hierarchy filters
        ├── document.html       Document detail + PDF viewer
        ├── upload.html         Upload with cascading dropdowns
        ├── dashboard.html      User dashboard (5 tabs)
        ├── forgot-password.html
        ├── reset-password.html
        ├── verify-email.html
        └── admin/
            └── index.html      Full admin panel
```

---

## 📡 API Reference

### Auth
| Method | Endpoint                        | Auth | Description            |
|--------|---------------------------------|------|------------------------|
| POST   | /api/auth/register              | No   | Register               |
| POST   | /api/auth/login                 | No   | Login                  |
| POST   | /api/auth/verify-email          | No   | Verify email token     |
| POST   | /api/auth/forgot-password       | No   | Request reset link     |
| POST   | /api/auth/reset-password        | No   | Reset with token       |
| GET    | /api/auth/me                    | Yes  | Get current user       |
| PUT    | /api/auth/profile               | Yes  | Update profile         |
| PUT    | /api/auth/change-password       | Yes  | Change password        |
| GET    | /api/auth/notifications         | Yes  | Get notifications      |
| PUT    | /api/auth/notifications/read-all| Yes  | Mark all read          |

### Hierarchy
| Method | Endpoint                            | Auth  | Description            |
|--------|-------------------------------------|-------|------------------------|
| GET    | /api/universities                   | No    | List universities      |
| POST   | /api/universities                   | Admin | Create university      |
| PUT    | /api/universities/:id               | Admin | Update university      |
| DELETE | /api/universities/:id               | Admin | Deactivate university  |
| GET    | /api/universities/:id/colleges      | No    | Colleges by university |
| POST   | /api/colleges                       | Admin | Create college         |
| PUT    | /api/colleges/:id                   | Admin | Update college         |
| DELETE | /api/colleges/:id                   | Admin | Deactivate college     |
| GET    | /api/colleges/:id/courses           | No    | Courses by college     |
| POST   | /api/courses                        | Admin | Create course          |
| PUT    | /api/courses/:id                    | Admin | Update course          |
| DELETE | /api/courses/:id                    | Admin | Deactivate course      |
| GET    | /api/courses/:id/modules            | No    | Modules by course      |
| POST   | /api/modules                        | Admin | Create module          |
| PUT    | /api/modules/:id                    | Admin | Update module          |
| DELETE | /api/modules/:id                    | Admin | Deactivate module      |
| GET    | /api/academic-years                 | No    | List academic years    |

### Documents
| Method | Endpoint                          | Auth  | Description            |
|--------|-----------------------------------|-------|------------------------|
| GET    | /api/documents                    | No    | List (with filters)    |
| GET    | /api/documents/:id                | No    | Get document           |
| POST   | /api/documents                    | Yes   | Upload document        |
| GET    | /api/documents/:id/preview        | No    | Stream file (PDF/TXT)  |
| GET    | /api/documents/:id/download       | Yes   | Download file          |
| POST   | /api/documents/:id/rate           | Yes   | Rate 1-5               |
| GET    | /api/documents/:id/comments       | No    | Get comments           |
| POST   | /api/documents/:id/comments       | Yes   | Add comment            |
| POST   | /api/documents/:id/report         | Yes   | Report document        |
| DELETE | /api/documents/:id                | Yes   | Delete own document    |

### Admin
| Method | Endpoint                            | Auth  | Description            |
|--------|-------------------------------------|-------|------------------------|
| GET    | /api/admin/stats                    | Admin | Dashboard stats        |
| GET    | /api/admin/documents/pending        | Admin | Pending queue          |
| PUT    | /api/admin/documents/:id/approve    | Admin | Approve document       |
| PUT    | /api/admin/documents/:id/reject     | Admin | Reject document        |
| PUT    | /api/admin/documents/:id/verify     | Admin | Verify (trusted badge) |
| GET    | /api/admin/documents                | Admin | All documents          |
| DELETE | /api/admin/documents/:id            | Admin | Delete any document    |
| GET    | /api/admin/users                    | Admin | All users              |
| PUT    | /api/admin/users/:id/ban            | Admin | Ban user               |
| PUT    | /api/admin/users/:id/unban          | Admin | Unban user             |
| PUT    | /api/admin/users/:id/promote        | Admin | Promote to admin       |
| PUT    | /api/admin/users/:id/demote         | Admin | Demote to user         |
| GET    | /api/admin/reports                  | Admin | View reports           |
| PUT    | /api/admin/reports/:id/dismiss      | Admin | Dismiss report         |
| PUT    | /api/admin/reports/:id/action       | Admin | Remove reported doc    |

---

## 🔒 Security Checklist for Production

- [ ] Change `JWT_SECRET` to a 64+ character random string
- [ ] Change default admin password immediately
- [ ] Set `NODE_ENV=production`
- [ ] Use HTTPS (SSL/TLS)
- [ ] Set up proper SMTP credentials
- [ ] Set `SKIP_EMAIL_VERIFICATION=false`
- [ ] Configure firewall to only expose port 80/443
- [ ] Set up regular database backups
- [ ] Consider using PM2 or similar for process management

---

## 📝 License

Free for educational and personal use.
