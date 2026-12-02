const prisma = require('../db');

exports.getAllPosts = async (req, res) => {
    try {
        const posts = await prisma.post.findMany({
            where: { status: 'live' },
            include: { seller: { select: { name: true } } }
        });
        res.json({ ok: true, data: posts });
    } catch (error) {
        res.status(500).json({ error: "Failed to load posts." });
    }
};

exports.createPost = async (req, res) => {
    try {
        const post = await prisma.post.create({
            data: {
                product: req.body.product,
                grade: req.body.grade,
                price: Number(req.body.price),
                onHandStock: Number(req.body.onHandStock),
                pricingModel: req.body.pricingModel,
                location: req.body.location,
                sellerId: req.user.userId,
                status: 'live' // Set to 'live' for now so buyers can see it immediately
            }
        });
        res.json({ ok: true, data: post });
    } catch (error) {
        res.status(500).json({ error: "Failed to create post." });
    }
};
