const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function makeToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });
}

exports.register = async (req, res) => {
  try {
    const { name, email, password, role, phone, address } = req.body;
    if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Name must be at least 2 characters.' });
    if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ message: 'Please enter a valid email.' });
    if (!password || password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    const userRole = ['seller', 'driver'].includes(role) ? role : 'customer';

    const cleanEmail = email.trim().toLowerCase();
    if (await User.findByEmail(cleanEmail)) {
      return res.status(409).json({ message: 'This email is already registered.' });
    }
    const hashed = await bcrypt.hash(password, 10);
    const id = await User.create({ name: name.trim(), email: cleanEmail, password: hashed, role: userRole, phone, address });
    const user = await User.findById(id);
    res.status(201).json({ message: 'Registration successful.', token: makeToken(user), user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error while registering.' });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });

    const found = await User.findByEmail(email.trim().toLowerCase());
    if (!found || !(await bcrypt.compare(password, found.password))) {
      return res.status(401).json({ message: 'Wrong email or password.' });
    }
    const user = await User.findById(found.id);
    res.json({ message: 'Login successful.', token: makeToken(user), user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error while logging in.' });
  }
};
