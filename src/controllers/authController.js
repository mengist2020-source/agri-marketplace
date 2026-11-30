import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';

export async function login(req, res) {
  const { phone, password } = req.body;
  try {
    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ ok: false, error: { message: 'Invalid credentials' } });
    }
    if (user.status === 'pending') {
      return res.status(403).json({ ok: false, error: { message: 'Account pending Admin approval' } });
    }

    const token = jwt.sign(
      { sub: user.id, role: user.role, status: user.status, codedId: user.codedId },
      process.env.JWT_SECRET || 'secret123',
      { expiresIn: '7d' }
    );
    res.json({ ok: true, data: { token, user: { role: user.role, codedId: user.codedId, status: user.status } } });
  } catch (err) {
    res.status(500).json({ ok: false, error: { message: 'Server error' } });
  }
}

export async function register(req, res) {
  const { fullName, phone, password, role, tradeLicenseNo, tinNo, location } = req.body;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        fullName, phone, passwordHash, role, tradeLicenseNo, tinNo, location,
        tradeLicenseFile: req.files?.tradeLicenseFile?.[0]?.path || '',
        tinFile: req.files?.tinFile?.[0]?.path || '',
        codedId: 'PENDING',
        status: 'pending'
      }
    });
    res.json({ ok: true, data: { id: user.id } });
  } catch (err) {
    res.status(500).json({ ok: false, error: { message: 'Registration failed. Phone might exist.' } });
  }
}
