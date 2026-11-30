
import { prisma } from '../db.js';

export async function getPendingUsers(req, res) {
  const users = await prisma.user.findMany({ 
    where: { status: 'pending' },
    select: { id: true, fullName: true, phone: true, role: true, tradeLicenseNo: true }
  });
  res.json({ ok: true, data: users });
}

export async function verifyUser(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  const prefix = user.role === 'seller' ? 'S' : 'B';
  const count = await prisma.user.count({ where: { role: user.role, status: 'verified' } });
  const codedId = `${prefix}-${String(count + 1).padStart(3, '0')}`;

  const updated = await prisma.user.update({
    where: { id: req.params.id },
    data: { status: 'verified', codedId }
  });
  res.json({ ok: true, data: updated });
}

export async function getPendingPosts(req, res) {
  const posts = await prisma.post.findMany({ 
    where: { status: 'pending' }, 
    include: { seller: { select: { codedId: true, fullName: true } } } 
  });
  res.json({ ok: true, data: posts });
}

export async function approvePost(req, res) {
  const post = await prisma.post.update({
    where: { id: req.params.id },
    data: { status: 'live' }
  });
  res.json({ ok: true, data: post });
}
