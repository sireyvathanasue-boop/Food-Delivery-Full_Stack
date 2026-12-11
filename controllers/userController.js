const User = require('../models/userModel');

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const { name, phone, address } = req.body;
    if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Name must be at least 2 characters.' });
    await User.updateProfile(req.user.id, { name: name.trim(), phone, address });
    res.json({ message: 'Profile updated.', user: await User.findById(req.user.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};
