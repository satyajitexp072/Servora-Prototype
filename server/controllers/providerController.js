const mongoose = require("mongoose");
const User = require("../models/User");
const ProviderProfile = require("../models/ProviderProfile");
const Service = require("../models/Service");
const { isProviderCurrentlyAvailable } = require("../utils/providerAvailability");
const { sendError, handleServerError } = require("../utils/http");

const createProviderProfile = async (req, res) => {
    try {
        const body = req.body || {};
        const {
            userId,
            businessName,
            logo,
            description,
            experience,
            services,
            diagnosisFee,
            availability
        } = body;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return sendError(res, 400, "Invalid userId");
        }

        const user = await User.findById(userId);

        if (!user) {
            return sendError(res, 404, "User not found");
        }

        if (user.role !== "provider") {
            return sendError(res, 403, "Only provider users can create a provider profile");
        }

        const existingProfile = await ProviderProfile.findOne({
            user: userId
        });

        if (existingProfile) {
            return sendError(res, 409, "Provider profile already exists");
        }

        if (!Array.isArray(services) || services.length === 0) {
            return sendError(res, 400, "At least one service is required");
        }

        for (const item of services) {
            const service = await Service.findById(item.service);

            if (!service || !service.isActive) {
                return sendError(res, 400, `Invalid service: ${item.service}`);
            }

            if (typeof item.price !== "number" || item.price < 0) {
                return sendError(res, 400, "Service price must be a valid non-negative number");
            }
        }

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
        return handleServerError(res, error, "Failed to create provider profile");
    }
};

const getProviderProfile = async (req, res) => {
    try {
        const { userId } = req.params;

        const providerProfile = await ProviderProfile.findOne({
            user: userId
        })
            .populate("user", "name phone email profileImage location isActive")
            .populate("services.service", "name category description");

        if (!providerProfile) {
            return sendError(res, 404, "Provider profile not found");
        }

        res.status(200).json({
            success: true,
            providerProfile,
            isCurrentlyAvailable: isProviderCurrentlyAvailable(
                providerProfile.availability
            )
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to fetch provider profile");
    }
};

const updateProviderAvailability = async (req, res) => {
    try {
        const { userId } = req.params;
        const body = req.body || {};
        const { status, is24x7, workingHours } = body;

        const providerProfile = await ProviderProfile.findOne({ user: userId });

        if (!providerProfile) {
            return sendError(res, 404, "Provider profile not found");
        }

        if (status !== undefined) {
            if (!["available", "busy", "offline"].includes(status)) {
                return sendError(res, 400, "Invalid availability status");
            }
            providerProfile.availability.status = status;
        }

        if (is24x7 !== undefined) {
            providerProfile.availability.is24x7 = Boolean(is24x7);
        }

        if (workingHours !== undefined) {
            if (!Array.isArray(workingHours)) {
                return sendError(res, 400, "workingHours must be an array");
            }
            providerProfile.availability.workingHours = workingHours;
        }

        await providerProfile.save();

        res.status(200).json({
            success: true,
            message: "Availability updated successfully",
            availability: providerProfile.availability,
            isCurrentlyAvailable: isProviderCurrentlyAvailable(
                providerProfile.availability
            )
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to update availability");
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
            return sendError(res, 400, "serviceId is required");
        }

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return sendError(res, 400, "Invalid serviceId");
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
            return sendError(res, 400, "Longitude, latitude and radius must be valid numbers");
        }

        if (
            longitudeNumber < -180 ||
            longitudeNumber > 180 ||
            latitudeNumber < -90 ||
            latitudeNumber > 90
        ) {
            return sendError(res, 400, "Invalid coordinates");
        }

        if (radiusNumber <= 0) {
            return sendError(res, 400, "Radius must be greater than 0");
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

        const providers = nearbyUsers.map((provider) => {
            const isCurrentlyAvailable = isProviderCurrentlyAvailable(
                provider.providerProfile.availability
            );

            return {
                ...provider,
                isCurrentlyAvailable
            };
        });

        res.status(200).json({
            success: true,
            count: providers.length,
            radiusInKm: radiusNumber,
            providers
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to find nearby providers");
    }
};

module.exports = {
    createProviderProfile,
    getProviderProfile,
    getNearbyProviders,
    updateProviderAvailability
};
