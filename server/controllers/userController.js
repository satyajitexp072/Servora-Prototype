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

module.exports = {
    createUser
};