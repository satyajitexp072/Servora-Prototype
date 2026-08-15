const User = require("../models/User");
const ProviderProfile = require("../models/ProviderProfile");
const Service = require("../models/Service");
const mongoose = require("mongoose");
const { isProviderCurrentlyAvailable } = require("../utils/providerAvailability");

const createProviderProfile = async (req, res) => {
    try {
        const {
            userId,
            businessName,
            logo,
            description,
            experience,
            services,
            diagnosisFee,
            availability
        } = req.body;

        // Check whether the user exists
        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        // Only providers can create a provider profile
        if (user.role !== "provider") {
            return res.status(403).json({
                success: false,
                message: "Only provider users can create a provider profile"
            });
        }

        // Prevent duplicate provider profiles
        const existingProfile = await ProviderProfile.findOne({
            user: userId
        });

        if (existingProfile) {
            return res.status(409).json({
                success: false,
                message: "Provider profile already exists"
            });
        }

        // Validate the services
        if (!Array.isArray(services) || services.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one service is required"
            });
        }

        for (const item of services) {
            const service = await Service.findById(item.service);

            if (!service || !service.isActive) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid service: ${item.service}`
                });
            }

            if (
                typeof item.price !== "number" ||
                item.price < 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Service price must be a valid non-negative number"
                });
            }
        }

        // Create provider profile
        const providerProfile = await ProviderProfile.create({
            user: userId,
            businessName,
            logo,
            description,
            experience,
            services,
            diagnosisFee,
            availability
        });

        res.status(201).json({
            success: true,
            message: "Provider profile created successfully",
            providerProfile
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to create provider profile",
            error: error.message
        });
    }
};

const getProviderProfile = async (req, res) => {
    try {
        const { userId } = req.params;

        const providerProfile = await ProviderProfile.findOne({
            user: userId
        })
            .populate("user", "name phone email profileImage location")
            .populate("services.service", "name category description");

        if (!providerProfile) {
            return res.status(404).json({
                success: false,
                message: "Provider profile not found"
            });
        }

        res.status(200).json({
            success: true,
            providerProfile
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch provider profile",
            error: error.message
        });
    }
};

const getNearbyProviders = async (req, res) => {
    try {
        const {
            longitude,
            latitude,
            radius = 5,
            serviceId
        } = req.query;

        if (!serviceId) {
            return res.status(400).json({
                success: false,
                message: "serviceId is required"
            });
        }

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid serviceId"
            });
        }

        const serviceObjectId = new mongoose.Types.ObjectId(serviceId);

        const longitudeNumber = Number(longitude);
        const latitudeNumber = Number(latitude);
        const radiusNumber = Number(radius);

        if (
            Number.isNaN(longitudeNumber) ||
            Number.isNaN(latitudeNumber) ||
            Number.isNaN(radiusNumber)
        ) {
            return res.status(400).json({
                success: false,
                message: "Longitude, latitude and radius must be valid numbers"
            });
        }

        if (
            longitudeNumber < -180 ||
            longitudeNumber > 180 ||
            latitudeNumber < -90 ||
            latitudeNumber > 90
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid coordinates"
            });
        }

        if (radiusNumber <= 0) {
            return res.status(400).json({
                success: false,
                message: "Radius must be greater than 0"
            });
        }

        const nearbyUsers = await User.aggregate([
            {
                $geoNear: {
                    near: {
                        type: "Point",
                        coordinates: [
                            longitudeNumber,
                            latitudeNumber
                        ]
                    },
                    key: "location",
                    distanceField: "distanceInMeters",
                    maxDistance: radiusNumber * 1000,
                    spherical: true
                }
            },
            {
                $match: {
                    role: "provider",
                    isActive: true
                }
            },
            {
                $lookup: {
                    from: "providerprofiles",
                    localField: "_id",
                    foreignField: "user",
                    as: "providerProfile"
                }
            },
            {
                $unwind: "$providerProfile"
            },
            {
                $match: {
                    "providerProfile.services.service": serviceObjectId
                }
            }
        ]);

        const availableProviders = nearbyUsers.filter((provider) => {
            return isProviderCurrentlyAvailable(
                provider.providerProfile.availability
            );
        });

        res.status(200).json({
            success: true,
            count: availableProviders.length,
            radiusInKm: radiusNumber,
            providers: availableProviders
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to find nearby providers",
            error: error.message
        });
    }
};



module.exports = {
    createProviderProfile,
    getProviderProfile,
    getNearbyProviders
};