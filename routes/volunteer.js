
const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const Volunteer = require("../models/Volunteer");

module.exports = (io) => {
    // Volunteer Registration
    router.post("/register", async (req, res) => {
        try {
            const { name, email, password, phone } = req.body;

            let volunteer = await Volunteer.findOne({ email });
            if (volunteer) {
                return res.status(400).json({ msg: 'Volunteer with this email already exists.' });
            }

            // Hash password before saving
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(password, salt);

            volunteer = new Volunteer({ name, email, password: hashedPassword, phone, status: "Pending" });
            await volunteer.save();

            res.status(201).json({ message: "Volunteer registered successfully. Awaiting admin approval." });
        } catch (err) {
            console.error("Error during volunteer registration:", err.message);
            res.status(500).json({ error: "Server error during registration." });
        }
    });

    // Volunteer Login
    router.post("/login", async (req, res) => {
        const { email, password } = req.body;
        console.log("\n--- Volunteer Login Attempt ---");
        console.log(`Received login request for email: ${email}`);
        // console.log(`Received password: ${password}`); // CAUTION: Remove in production!

        try {
            const volunteer = await Volunteer.findOne({ email });
            console.log(`Volunteer found in DB: ${!!volunteer}`); // true if found, false otherwise

            if (!volunteer) {
                console.log("Login failed: Volunteer not found.");
                return res.status(401).json({ error: "Invalid credentials." });
            }

            console.log(`Volunteer status: ${volunteer.status}`);
            if (volunteer.status !== "Approved") {
                console.log("Login failed: Account not approved.");
                return res.status(401).json({ error: "Account not approved yet. Please wait for admin review." });
            }

            const isMatch = await bcrypt.compare(password, volunteer.password);
            console.log(`Password match: ${isMatch}`); // true or false

            if (!isMatch) {
                console.log("Login failed: Password mismatch.");
                return res.status(401).json({ error: "Invalid credentials." });
            }

            const payload = {
                id: volunteer._id,
                role: 'volunteer',
                name: volunteer.name
            };

            // Ensure process.env.JWT_SECRET is accessible here
            jwt.sign(
                payload,
                process.env.JWT_SECRET, // Make sure JWT_SECRET is available here
                { expiresIn: '1h' },
                (err, token) => {
                    if (err) {
                        console.error("Error signing JWT:", err);
                        return res.status(500).send('Server Error: Token generation failed');
                    }
                    console.log("Login successful! Token generated for volunteer:", volunteer.name);
                    res.json({ token, volunteer: { name: volunteer.name, id: volunteer._id } });
                }
            );
        } catch (err) {
            console.error("Critical error during volunteer login:", err.message);
            res.status(500).json({ error: "Server error during login." });
        }
        console.log("--- End Volunteer Login Attempt ---");
    });

    return router; // Return the configured router
};
