import { prisma } from '../db.js';

export async function getAllPosts(req, res) {
  const posts = await prisma.post.findMany({
    where: { status: 'live' },
    include: { seller: { select: { codedId: true } } }
  });
  res.json({ ok: true, data: posts });
}

export async function createPost(req, res) {
  const post = await prisma.post.create({
    data: {
      product: req.body.product,
      grade: req.body.grade,
      price: Number(req.body.price),
      onHandStock: Number(req.body.onHandStock),
      pricingModel: req.body.pricingModel,
      location: req.body.location,
      sellerId: req.user.sub,
      status: 'pending'
    }
  });
  res.json({ ok: true, data: post });
}
