const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const userRoutes = require("./routes/userRoutes");
const providerRoutes = require("./routes/providerRoutes");
const serviceRoutes = require("./routes/serviceRoutes");

const app = express();

const PORT = process.env.PORT || 5000;

connectDB();

// Middleware
app.use(cors());
app.use(express.json());

app.use("/api/users", userRoutes);
app.use("/api/providers", providerRoutes);
app.use("/api/services", serviceRoutes);

// Test route
app.get("/", (req, res) => {
    res.json({
        message: "Servora API is running 🚀"
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Servora server running on http://localhost:${PORT}`);
});