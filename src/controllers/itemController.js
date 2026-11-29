const { Item } = require('../models');

exports.createItem = async (req, res, next) => {
  try {
    const { itemType, price, grade, localArea } = req.body;
    const item = await Item.create({
      itemType, price: parseFloat(price), grade, localArea, sellerId: req.user.id
    });
    res.status(201).json(item);
  } catch (error) { next(error); }
};

exports.getApprovedItems = async (req, res, next) => {
  try {
    const items = await Item.findAll({ where: { status: 'APPROVED' } });
    res.json(items);
  } catch (error) { next(error); }
};
