const { DataTypes } = require('sequelize');
const sequelize = require('../config/database'); // We will create this next

const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  registrationId: { type: DataTypes.STRING, unique: true },
  name: DataTypes.STRING,
  email: { type: DataTypes.STRING, unique: true },
  password: DataTypes.STRING,
  role: DataTypes.STRING, 
  location: DataTypes.STRING
});

const Item = sequelize.define('Item', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  itemType: DataTypes.STRING,
  price: DataTypes.FLOAT,
  grade: DataTypes.STRING,
  localArea: DataTypes.STRING,
  status: { type: DataTypes.STRING, defaultValue: 'PENDING' }
});

const Deal = sequelize.define('Deal', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  offeredPrice: DataTypes.FLOAT,
  status: { type: DataTypes.STRING, defaultValue: 'PENDING' }
});

User.hasMany(Item, { foreignKey: 'sellerId' });
Item.belongsTo(User, { foreignKey: 'sellerId' });

User.hasMany(Deal, { foreignKey: 'buyerId' });
Deal.belongsTo(User, { foreignKey: 'buyerId' });

Item.hasMany(Deal, { foreignKey: 'itemId' });
Deal.belongsTo(Item, { foreignKey: 'itemId' });

module.exports = { User, Item, Deal };
