const mongoose = require("mongoose");
const User = require("../models/User");
const { sendError, handleServerError } = require("../utils/http");

const createUser = async (req, res) => {
    try {
        const body = req.body || {};
        const { name, phone, email, role, profileImage, location } = body;

        if (!name || !phone) {
            return sendError(res, 400, "Name and phone are required");
        }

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
        if (error.code === 11000) {
            return sendError(res, 409, "A user with this phone already exists");
        }

        return handleServerError(res, error, "Failed to create user");
    }
};

const getUserById = async (req, res) => {
    try {
        const { userId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return sendError(res, 400, "Invalid userId");
        }

        const user = await User.findById(userId);

        if (!user) {
            return sendError(res, 404, "User not found");
        }

        res.status(200).json({
            success: true,
            user
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to fetch user");
    }
};

const updateUserLocation = async (req, res) => {
    try {
        const { userId } = req.params;
        const body = req.body || {};
        const { longitude, latitude } = body;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return sendError(res, 400, "Invalid userId");
        }

        if (typeof longitude !== "number" || typeof latitude !== "number") {
            return sendError(res, 400, "Longitude and latitude must be numbers");
        }

        if (
            longitude < -180 ||
            longitude > 180 ||
            latitude < -90 ||
            latitude > 90
        ) {
            return sendError(res, 400, "Invalid coordinates");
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
            return sendError(res, 404, "User not found");
        }

        res.status(200).json({
            success: true,
            message: "Location updated successfully",
            location: user.location
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to update location");
    }
};

module.exports = {
    createUser,
    getUserById,
    updateUserLocation
};
