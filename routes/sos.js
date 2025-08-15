
const express = require('express');
const router = express.Router();
const Sos = require('../models/Sos');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken'); // needed for DELETE route
const { verifyVolunteer, verifyAdmin } = require('../middleware/auth');

module.exports = (io) => {

    // PUBLIC: Create new SOS
    router.post('/', async (req, res) => {
        try {
            const { name, phone, message, userProvidedAddress, latitude, longitude } = req.body;

            if (latitude == null || longitude == null) {
                return res.status(400).json({ message: 'Latitude and Longitude are required.' });
            }

            const newSos = new Sos({
                name: name?.trim() || 'Anonymous',
                phone: phone?.trim() || 'Not provided',
                message: message?.trim() || 'No message provided',
                userProvidedAddress: userProvidedAddress?.trim() || 'Address not provided',
                latitude: Number(latitude),
                longitude: Number(longitude),
                status: 'Pending',
                userId: req.user ? req.user.id : null
            });

            await newSos.save();
            console.log("✅ New SOS created:", newSos._id);

            if (io) io.emit('newSOS', newSos);

            res.status(201).json(newSos);
        } catch (err) {
            console.error('Error creating SOS:', err);
            res.status(500).json({ message: 'Server error: Could not create SOS. ' + err.message });
        }
    });

    // VOLUNTEER/ADMIN: Get all SOS
    router.get('/', verifyVolunteer, async (req, res) => {
        try {
            const sosRequests = await Sos.find()
                .sort({ createdAt: -1 })
                .populate('assignedVolunteer', 'name');

            res.json(sosRequests);
        } catch (err) {
            console.error('Error fetching SOS:', err);
            res.status(500).send('Server Error: Could not fetch SOS requests.');
        }
    });

    // ADMIN ONLY: Get all SOS
    router.get('/admin', verifyAdmin, async (req, res) => {
        try {
            const sosRequests = await Sos.find()
                .sort({ createdAt: -1 })
                .populate('assignedVolunteer', 'name');

            res.json(sosRequests);
        } catch (err) {
            console.error('Error fetching SOS for admin:', err);
            res.status(500).send('Server Error: Could not fetch SOS requests.');
        }
    });

    // VOLUNTEER/ADMIN: Update SOS
    router.put('/:id', verifyVolunteer, async (req, res) => {
        try {
            const { status, volunteerId } = req.body;

            if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
                return res.status(400).json({ message: 'Invalid SOS ID format.' });
            }

            const updatedSos = await Sos.findByIdAndUpdate(
                req.params.id,
                { status, assignedVolunteer: volunteerId },
                { new: true }
            ).populate('assignedVolunteer', 'name');

            if (!updatedSos) return res.status(404).json({ message: 'SOS not found.' });

            if (io) {
                io.emit('sosStatusUpdated', updatedSos);
                if (volunteerId) io.to(volunteerId).emit('sosAssigned', { sosId: updatedSos._id, volunteerId });
            }

            res.json(updatedSos);
        } catch (err) {
            console.error('Error updating SOS:', err);
            res.status(500).send('Server Error: Could not update SOS.');
        }
    });

    // VOLUNTEER/ADMIN: Get single SOS
    router.get('/:id', verifyVolunteer, async (req, res) => {
        try {
            if (!mongoose.Types.ObjectId.isValid(req.params.id))
                return res.status(400).json({ message: 'Invalid SOS ID format.' });

            const sos = await Sos.findById(req.params.id).populate('assignedVolunteer', 'name');
            if (!sos) return res.status(404).json({ message: 'SOS not found.' });

            res.json(sos);
        } catch (err) {
            console.error('Error fetching SOS:', err);
            res.status(500).send('Server Error: Could not fetch SOS details.');
        }
    });

    // VOLUNTEER/ADMIN: Add chat message
    router.post('/:id/chat', verifyVolunteer, async (req, res) => {
        try {
            const { sender, message } = req.body;
            if (!mongoose.Types.ObjectId.isValid(req.params.id))
                return res.status(400).json({ message: 'Invalid SOS ID format.' });

            const sos = await Sos.findById(req.params.id);
            if (!sos) return res.status(404).json({ message: 'SOS not found.' });

            const chatMessage = { sender, message, timestamp: new Date() };
            sos.chat = sos.chat || [];
            sos.chat.push(chatMessage);
            await sos.save();

            if (io) io.to(req.params.id).emit('chatMessage', { sosId: req.params.id, ...chatMessage });

            res.status(201).json(chatMessage);
        } catch (err) {
            console.error('Error adding chat message:', err);
            res.status(500).send('Server Error: Could not add chat message.');
        }
    });

    // PUBLIC: Delete SOS (guest or registered user)
    router.delete('/:id', async (req, res) => {
        try {
            if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
                return res.status(400).json({ message: 'Invalid SOS ID.' });
            }

            const sos = await Sos.findById(req.params.id);
            if (!sos) return res.status(404).json({ message: 'SOS not found.' });

            const isGuestSOS = !sos.userId;

            let isAdmin = false;
            let isVolunteer = false;
            let isCreator = false;

            if (!isGuestSOS) {
                const authHeader = req.headers.authorization;
                if (!authHeader) {
                    return res.status(401).json({ message: 'No token, authorization denied.' });
                }

                const token = authHeader.split(' ')[1];
                if (!token) return res.status(401).json({ message: 'Token not found in header.' });

                try {
                    const decoded = jwt.verify(token, process.env.JWT_SECRET);
                    req.user = decoded;

                    isAdmin = req.user.role === 'admin';
                    isVolunteer = req.user.role === 'volunteer';
                    isCreator = req.user.id.toString() === sos.userId.toString();

                } catch (err) {
                    return res.status(401).json({ message: 'Token is not valid.' });
                }
            }

            if (!(isGuestSOS || isAdmin || isVolunteer || isCreator)) {
                return res.status(403).json({ message: 'Not authorized to cancel this SOS.' });
            }

            await Sos.findByIdAndDelete(req.params.id);
            if (io) io.emit('sosDeleted', req.params.id);

            res.json({ message: 'SOS removed successfully.' });
        } catch (err) {
            console.error('Error deleting SOS:', err);
            res.status(500).send('Server Error: Could not delete SOS.');
        }
    });

    return router;
};
