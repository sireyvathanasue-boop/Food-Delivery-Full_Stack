const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Food = require('../models/foodModel');
const Category = require('../models/categoryModel');

async function validateFood(body) {
  const name = (body.name || '').trim();
  const price = Number(body.price);
  const categoryId = Number(body.category_id);
  const image = (body.image_url || '').trim();
  if (image && !/^(https?:\/\/\S+|\/uploads\/[a-f0-9]+\.(jpg|png|webp))$/i.test(image)) return { error: 'Invalid image.' };
  if (image.length > 500) return { error: 'Image link is too long.' };
  if (name.length < 2 || name.length > 100) return { error: 'Food name must be 2 to 100 characters.' };
  if (!(price > 0) || price > 9999) return { error: 'Price must be a number greater than 0.' };
  if (!Number.isInteger(categoryId) || !(await Category.findById(categoryId))) return { error: 'Please choose a valid category.' };
  return {
    data: {
      name,
      price: price.toFixed(2),
      category_id: categoryId,
      description: (body.description || '').trim() || null,
      image_url: image || null,
      is_available: body.is_available === false || body.is_available === 0 ? 0 : 1
    }
  };
}

exports.list = async (req, res) => {
  try {
    const categoryId = Number(req.query.category_id) || null;
    const search = (req.query.search || '').trim();
    const popular = req.query.sort === 'popular';
    res.json(await Food.getAll({ categoryId, search, popular }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.mine = async (req, res) => {
  try {
    res.json(await Food.getBySeller(req.user.id));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.create = async (req, res) => {
  try {
    const { error, data } = await validateFood(req.body);
    if (error) return res.status(400).json({ message: error });
    const id = await Food.create(req.user.id, data);
    res.status(201).json({ message: 'Food added.', food: await Food.getById(id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

async function findOwnFood(req, res) {
  const food = await Food.getById(Number(req.params.id));
  if (!food) { res.status(404).json({ message: 'Food not found.' }); return null; }
  if (food.seller_id !== req.user.id) {
    res.status(403).json({ message: 'You can only change your own food listings.' });
    return null;
  }
  return food;
}

exports.update = async (req, res) => {
  try {
    const food = await findOwnFood(req, res);
    if (!food) return;
    const { error, data } = await validateFood(req.body);
    if (error) return res.status(400).json({ message: error });
    await Food.update(food.id, data);
    res.json({ message: 'Food updated.', food: await Food.getById(food.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.remove = async (req, res) => {
  try {
    const food = await findOwnFood(req, res);
    if (!food) return;
    await Food.remove(food.id);
    res.json({ message: 'Food deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

exports.uploadImage = async (req, res) => {
  try {
    const match = /^data:image\/(?:jpeg|png|webp);base64,(.+)$/.exec(req.body.image || '');
    if (!match) return res.status(400).json({ message: 'Please choose a JPG, PNG or WEBP image.' });

    const buffer = Buffer.from(match[1], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
      return res.status(400).json({ message: 'The image must be smaller than 2 MB.' });
    }

    let ext = null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ext = 'jpg';
    else if (buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ext = 'png';
    else if (buffer.slice(0, 4).toString() === 'RIFF' && buffer.slice(8, 12).toString() === 'WEBP') ext = 'webp';
    if (!ext) return res.status(400).json({ message: 'This file is not a valid JPG, PNG or WEBP image.' });

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const filename = crypto.randomBytes(12).toString('hex') + '.' + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
    res.status(201).json({ message: 'Image uploaded.', image_url: '/uploads/' + filename });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error while uploading the image.' });
  }
};
