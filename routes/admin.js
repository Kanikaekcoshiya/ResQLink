
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const Admin = require('../models/Admin');
const Sos = require('../models/Sos');
const Volunteer = require('../models/Volunteer');
const { verifyAdmin } = require('../middleware/auth');

const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret';

// ------------------- Admin Login -------------------
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email });
    if (!admin) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // ✅ Include role in token so verifyAdmin works
    const token = jwt.sign(
      { admin: { id: admin._id, name: admin.name, role: 'admin' } },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({ token, admin: { name: admin.name, email: admin.email } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ------------------- Get all SOS requests -------------------
router.get('/sos', verifyAdmin, async (req, res) => {
  try {
    const sosRequests = await Sos.find()
      .sort({ createdAt: -1 })
      .populate('assignedVolunteer', 'name');
    res.json(sosRequests);
  } catch (err) {
    console.error('Error fetching SOS:', err);
    res.status(500).json({ message: 'Could not fetch SOS requests' });
  }
});

// ------------------- Get all volunteers -------------------
router.get('/volunteers', verifyAdmin, async (req, res) => {
  try {
    const volunteers = await Volunteer.find();
    res.json(volunteers);
  } catch (err) {
    console.error('Error fetching volunteers:', err);
    res.status(500).json({ message: 'Could not fetch volunteers' });
  }
});

// ------------------- Analytics -------------------
router.get('/analytics', verifyAdmin, async (req, res) => {
  try {
    const totalSOS = await Sos.countDocuments();
    const pendingSOS = await Sos.countDocuments({ status: 'Pending' });
    const acceptedSOS = await Sos.countDocuments({ status: 'Accepted' });
    const completedSOS = await Sos.countDocuments({ status: 'Completed' });

    const totalVolunteers = await Volunteer.countDocuments();
    const approvedVolunteers = await Volunteer.countDocuments({ status: 'Approved' });
    const pendingVolunteers = await Volunteer.countDocuments({ status: 'Pending' });

    res.json({
      totalSOS,
      pendingSOS,
      acceptedSOS,
      completedSOS,
      totalVolunteers,
      approvedVolunteers,
      pendingVolunteers
    });
  } catch (err) {
    console.error('Error fetching analytics:', err);
    res.status(500).json({ message: 'Could not fetch analytics' });
  }
});

// ------------------- System Health -------------------
router.get('/health', verifyAdmin, async (req, res) => {
  try {
    const dbState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    res.json({ status: dbState === 'connected' ? 'ok' : 'down', db: dbState });
  } catch (err) {
    console.error('Error fetching system health:', err);
    res.status(500).json({ status: 'error', db: 'disconnected' });
  }
});

module.exports = router;
