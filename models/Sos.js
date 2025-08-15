// // server/models/Sos.js
const mongoose = require("mongoose");
const sosSchema = new mongoose.Schema({
    name: { type: String },
    phone: { type: String },
    message: { type: String },
    userProvidedAddress: { type: String }, // User's input address
    latitude: { type: Number, required: true }, // Raw latitude from user's location (KEPT for map)
    longitude: { type: Number, required: true }, // Raw longitude from user's location (KEPT for map)
    // Removed geocodedAddress and location (GeoJSON Point) as per request.
    status: { type: String, enum: ["Pending", "Accepted", "In Progress", "Completed", "Cancelled"], default: "Pending" },
    assignedVolunteer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Volunteer",
        default: null,
    },
    chat: [{ // Array to store chat messages
        sender: { type: String, required: true },
        message: { type: String, required: true },
        timestamp: { type: Date, default: Date.now }
    }]
}, { timestamps: true });

// Removed geospatial index as the 'location' field is no longer present.

module.exports = mongoose.model("Sos", sosSchema);
