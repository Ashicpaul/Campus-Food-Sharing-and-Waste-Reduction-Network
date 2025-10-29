// server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');

const User = require('./models/User');
const Donation = require('./models/Donation');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// connect to MongoDB
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log('MongoDB connected'))
.catch(err => {
  console.error('MongoDB connection error:', err);
  process.exit(1);
});

// ensure images directory exists
const imagesDir = path.join(__dirname, 'images');
if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });

// serve images statically
app.use('/images', express.static(imagesDir));

// multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, imagesDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,8);
    cb(null, `${id}${ext}`);
  }
});
const upload = multer({ storage });

app.get('/', (req, res) => res.send('🍽️ FoodShare backend running successfully!'));

// Donor register
app.post('/api/donor/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ success: false, message: 'Username and password are required' });
    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ success: false, message: 'Username already exists' });
    const user = new User({ username, password, role: 'donor' });
    await user.save();
    return res.status(201).json({ success: true, message: 'Donor registered successfully', userId: user._id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Donor login
app.post('/api/donor/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const donor = await User.findOne({ username, password, role: 'donor' });
    if (!donor) return res.status(401).json({ success: false, message: 'Invalid donor credentials' });
    return res.json({ success: true, message: 'Donor login successful', userId: donor._id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Receiver register
app.post('/api/receiver/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ success: false, message: 'Username and password are required' });
    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ success: false, message: 'Username already exists' });
    const user = new User({ username, password, role: 'receiver' });
    await user.save();
    return res.status(201).json({ success: true, message: 'Receiver registered successfully', userId: user._id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Receiver login
app.post('/api/receiver/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const receiver = await User.findOne({ username, password, role: 'receiver' });
    if (!receiver) return res.status(401).json({ success: false, message: 'Invalid receiver credentials' });
    return res.json({ success: true, message: 'Receiver login successful', userId: receiver._id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Donor: Post new food item (requires image and price)
app.post('/api/donor/:userId/donate', upload.single('foodImage'), async (req, res) => {
  try {
    const { userId } = req.params;
    const { foodName, location, quantity, shortDescription, price } = req.body;

    if (!foodName || !location || !quantity || (price === undefined || price === '')) {
      return res.status(400).json({ success: false, message: 'Missing required fields (foodName, location, quantity, price)' });
    }

    const donor = await User.findById(userId);
    if (!donor) return res.status(404).json({ success: false, message: 'Donor not found' });

    // image is optional now
    const imageUrl = (req.file && req.file.filename) ? `/images/${req.file.filename}` : '';

    const donation = new Donation({
      donorId: donor._id,
      donorName: donor.username,
      foodName,
      location,
      quantity: Number(quantity),
      price: Number(price),
      shortDescription,
      imageUrl
    });

    await donation.save();
    donor.donations.push(donation._id);
    await donor.save();

    return res.status(201).json({ success: true, message: 'Food donation posted successfully', food: donation.toClient() });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Donor: Get all active donations for a donor
app.get('/api/donor/:userId/donations', async (req, res) => {
  try {
    const { userId } = req.params;
    const donor = await User.findById(userId);
    if (!donor) return res.status(404).json({ success: false, message: 'Donor not found' });
    const donations = await Donation.find({ donorId: donor._id }).sort({ createdAt: -1 }).lean();
    const result = donations.map(d => ({ ...d, id: d._id }));
    return res.json({ success: true, donations: result });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Receiver: Get all available food items
app.get('/api/foods/available', async (req, res) => {
  try {
    const foods = await Donation.find({ status: 'available' }).sort({ createdAt: -1 }).lean();
    const foodsWithId = foods.map(f => ({ ...f, id: f._id }));
    return res.json({ success: true, foods: foodsWithId });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Receiver: Claim food
app.post('/api/receiver/:userId/claim/:foodId', async (req, res) => {
  try {
    const { userId, foodId } = req.params;
    const receiver = await User.findById(userId);
    if (!receiver) return res.status(404).json({ success: false, message: 'Receiver not found' });

    const donation = await Donation.findOne({ _id: foodId, status: 'available' });
    if (!donation) return res.status(404).json({ success: false, message: 'Food not found or already claimed' });

    donation.status = 'claimed';
    await donation.save();

    receiver.claimedFoods.push(donation._id);
    await receiver.save();

    // delete image file from disk if present
    if (donation.imageUrl && typeof donation.imageUrl === 'string' && donation.imageUrl.startsWith('/images/')) {
      const rel = donation.imageUrl.replace(/^\//, '');
      const filePath = path.join(__dirname, rel);
      fs.unlink(filePath, (err) => {
        if (err) console.warn('Failed to delete image file:', filePath, err.message);
      });
    }

    return res.json({ success: true, message: `Food "${donation.foodName}" claimed successfully!`, food: donation.toClient() });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 FoodShare backend running on http://localhost:${PORT}`);
});
