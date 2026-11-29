const { Item, User } = require('../models');

exports.getPendingItems = async (req, res, next) => {
  try {
    const items = await Item.findAll({ 
      where: { status: 'PENDING' },
      include: [{ model: User, attributes: ['registrationId'] }]
    });
    res.json(items);
  } catch (error) { next(error); }
};

exports.approveItem = async (req, res, next) => {
  try {
    const item = await Item.update(
      { status: 'APPROVED' },
      { where: { id: req.params.id } }
    );
    res.json({ message: "Approved" });
  } catch (error) { next(error); }
};
