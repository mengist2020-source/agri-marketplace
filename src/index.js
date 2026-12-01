import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

import { prisma } from './db.js';
import { auth, requireRole, requireVerified } from './middleware/auth.js';
import { upload } from './middleware/upload.js';

import * as authCtrl from './controllers/authController.js';
import * as postCtrl from './controllers/postController.js';
import * as dealCtrl from './controllers/dealController.js';
import * as escrowCtrl from './controllers/escrowController.js';
import * as adminCtrl from './controllers/adminController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ==========================================
// FORCE ADMIN CREATION ON STARTUP
// ==========================================
async function forceAdmin() {
  try {
    const existing = await prisma.user.findUnique({ where: { phone: '+251912139760' } });
    if (!existing) {
      const passwordHash = await bcrypt.hash('Password123!', 12);
      await prisma.user.create({
        data: {
          codedId: 'A-001', role: 'admin', fullName: 'Admin User', phone: '+251912139760',
          passwordHash, tradeLicenseNo: 'ADMIN', tradeLicenseFile: 'x', tinNo: 'ADMIN', tinFile: 'x',
          location: 'Adama', status: 'verified'
        }
      });
      console.log('✅ FORCED ADMIN CREATED!');
    } else {
      console.log('ℹ️ Admin account already exists in database.');
    }
  } catch (err) {
    console.log('Error ensuring admin exists:', err.message);
  }
}
forceAdmin();

// ==========================================
// ROUTES
// ==========================================
app.post('/api/auth/register', upload.fields([{ name: 'tradeLicenseFile', maxCount: 1 }, { name: 'tinFile', maxCount: 1 }]), authCtrl.register);
app.post('/api/auth/login', authCtrl.login);

app.get('/api/posts', auth, postCtrl.getAllPosts);
app.post('/api/posts', auth, requireRole('seller'), requireVerified, postCtrl.createPost);

app.post('/api/deals', auth, requireRole('buyer'), requireVerified, dealCtrl.createDeal);
app.get('/api/deals/my', auth, dealCtrl.getMyDeals);
app.post('/api/deals/:id/accept', auth, requireRole('seller'), dealCtrl.acceptDeal);
app.post('/api/deals/:id/confirm', auth, dealCtrl.confirmDeal);

app.post('/api/deals/:id/escrow/mark-paid', auth, requireRole('buyer'), upload.single('proof'), escrowCtrl.markDepositPaid);

app.get('/api/admin/users/pending', auth, requireRole('admin'), adminCtrl.getPendingUsers);
app.post('/api/admin/users/:id/verify', auth, requireRole('admin'), adminCtrl.verifyUser);
app.get('/api/admin/posts/pending', auth, requireRole('admin'), adminCtrl.getPendingPosts);
app.post('/api/admin/posts/:id/approve', auth, requireRole('admin'), adminCtrl.approvePost);

// Fallback to frontend
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(__dirname, '../public/index.html'));
  }
  next();
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: 'Server Error' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Secure Server on port ${PORT}`));
