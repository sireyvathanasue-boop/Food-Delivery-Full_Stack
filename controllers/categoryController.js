const Category = require('../models/categoryModel');

exports.list = async (req, res) => {
  try {
    res.json(await Category.getAll());
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};
