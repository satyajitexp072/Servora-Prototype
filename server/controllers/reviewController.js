const mongoose = require("mongoose");
const Review = require("../models/Review");
const Booking = require("../models/Booking");
const ProviderProfile = require("../models/ProviderProfile");
const { sendError, handleServerError } = require("../utils/http");

const createReview = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const body = req.body || {};
        const { rating, comment, customerId } = body;

        if (!mongoose.Types.ObjectId.isValid(bookingId)) {
            return sendError(res, 400, "Invalid bookingId");
        }

        if (typeof rating !== "number" || rating < 1 || rating > 5) {
            return sendError(res, 400, "Rating must be a number between 1 and 5");
        }

        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (booking.status !== "completed") {
            return sendError(res, 400, "Only completed bookings can be reviewed");
        }

        if (!customerId) {
            return sendError(res, 400, "customerId is required");
        }

        if (booking.customer.toString() !== customerId.toString()) {
            return sendError(res, 403, "You are not allowed to review this booking");
        }

        const existingReview = await Review.findOne({
            booking: bookingId
        });

        if (existingReview) {
            return sendError(res, 400, "This booking has already been reviewed");
        }

        const review = await Review.create({
            booking: booking._id,
            customer: booking.customer,
            provider: booking.provider,
            rating,
            comment: comment || ""
        });

        const providerProfile = await ProviderProfile.findOne({
            user: booking.provider
        });

        if (!providerProfile) {
            return sendError(res, 404, "Provider profile not found");
        }

        const oldTotalReviews = providerProfile.rating.totalReviews;
        const oldAverage = providerProfile.rating.average;
        const newTotalReviews = oldTotalReviews + 1;
        const newAverage =
            ((oldAverage * oldTotalReviews) + rating) / newTotalReviews;

        providerProfile.rating.totalReviews = newTotalReviews;
        providerProfile.rating.average = Number(newAverage.toFixed(2));

        await providerProfile.save();

        res.status(201).json({
            success: true,
            message: "Review created successfully",
            review,
            providerRating: providerProfile.rating
        });
    } catch (error) {
        if (error.code === 11000) {
            return sendError(res, 400, "This booking has already been reviewed");
        }

        return handleServerError(res, error, "Failed to create review");
    }
};

const getProviderReviews = async (req, res) => {
    try {
        const { providerId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(providerId)) {
            return sendError(res, 400, "Invalid providerId");
        }

        const reviews = await Review.find({ provider: providerId })
            .populate("customer", "name profileImage")
            .populate("booking", "bookingType status")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: reviews.length,
            reviews
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to fetch reviews");
    }
};

module.exports = {
    createReview,
    getProviderReviews
};
