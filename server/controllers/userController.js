const User = require("../models/User");

const createUser = async (req, res) => {
    try {
        const { name, phone, email, role, profileImage, location } = req.body;

        const user = await User.create({
            name,
            phone,
            email,
            role,
            profileImage,
            location
        });

        res.status(201).json({
            success: true,
            message: "User created successfully",
            user
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to create user",
            error: error.message
        });
    }
};

const updateUserLocation = async (req, res) => {
    try {
        const { userId } = req.params;
        const { longitude, latitude } = req.body;

        if (
            typeof longitude !== "number" ||
            typeof latitude !== "number"
        ) {
            return res.status(400).json({
                success: false,
                message: "Longitude and latitude must be numbers"
            });
        }

        if (
            longitude < -180 ||
            longitude > 180 ||
            latitude < -90 ||
            latitude > 90
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid coordinates"
            });
        }

        const user = await User.findByIdAndUpdate(
            userId,
            {
                location: {
                    type: "Point",
                    coordinates: [longitude, latitude]
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Location updated successfully",
            location: user.location
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to update location",
            error: error.message
        });
    }
};

module.exports = {
    createUser,
    updateUserLocation
};