const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, location } = req.body;

    const userExists = await User.findOne({ where: { email } });
    if (userExists) return res.status(400).json({ error: 'User already exists' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const registrationId = `AGR-${role}-${Math.floor(1000 + Math.random() * 9000)}`;

    const user = await User.create({
      name, email, password: hashedPassword, role, location, registrationId
    });

    res.status(201).json({ message: 'Registered successfully', registrationId: user.registrationId });
  } catch (error) { next(error); }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ where: { email } });

    if (user && (await bcrypt.compare(password, user.password))) {
      res.json({
        token: generateToken(user.id, user.role),
        role: user.role,
        userId: user.id,
        registrationId: user.registrationId
      });
    } else {
      res.status(401).json({ error: 'Invalid email or password' });
    }
  } catch (error) { next(error); }
};
