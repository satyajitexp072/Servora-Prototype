const mongoose = require("mongoose");
const User = require("../models/User");
const ProviderProfile = require("../models/ProviderProfile");
const Service = require("../models/Service");
const Booking = require("../models/Booking");
const { calculateBookingFinancials } = require("../utils/bookingFinancials");
const { sendError, handleServerError } = require("../utils/http");
const {
    isProviderCurrentlyAvailable,
    isProviderAvailableAt,
    parseScheduledAt
} = require("../utils/providerAvailability");

const TERMINAL_STATUSES = [
    "completed",
    "rejected",
    "cancelled",
    "customer_rejected"
];

const ACTIVE_SCHEDULED_STATUSES = [
    "pending",
    "accepted",
    "diagnosis_completed",
    "service_proposed",
    "customer_accepted"
];

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const hasConflictingScheduledBooking = async (providerId, scheduledAt, excludeBookingId) => {
    if (!scheduledAt) {
        return false;
    }

    const query = {
        provider: providerId,
        scheduledAt,
        status: { $in: ACTIVE_SCHEDULED_STATUSES }
    };

    if (excludeBookingId) {
        query._id = { $ne: excludeBookingId };
    }

    const conflict = await Booking.findOne(query);
    return Boolean(conflict);
};

const createBooking = async (req, res) => {
    try {
        const body = req.body || {};
        const {
            customerId,
            providerId,
            serviceId,
            bookingType,
            customerNote,
            scheduledAt
        } = body;

        if (!["diagnosis", "direct_service"].includes(bookingType)) {
            return sendError(res, 400, "Invalid booking type");
        }

        if (!isValidObjectId(customerId)) {
            return sendError(res, 400, "Invalid customerId");
        }

        if (!isValidObjectId(providerId)) {
            return sendError(res, 400, "Invalid providerId");
        }

        if (!isValidObjectId(serviceId)) {
            return sendError(res, 400, "Invalid serviceId");
        }

        const customer = await User.findById(customerId);

        if (!customer) {
            return sendError(res, 404, "Customer not found");
        }

        if (customer.role !== "customer") {
            return sendError(res, 403, "Only customers can create bookings");
        }

        const provider = await User.findById(providerId);

        if (!provider) {
            return sendError(res, 404, "Provider not found");
        }

        if (provider.role !== "provider") {
            return sendError(res, 400, "Selected user is not a provider");
        }

        if (!provider.isActive) {
            return sendError(res, 400, "Provider is not active");
        }

        const providerProfile = await ProviderProfile.findOne({
            user: providerId
        });

        if (!providerProfile) {
            return sendError(res, 404, "Provider profile not found");
        }

        const parsedSchedule = parseScheduledAt(scheduledAt);

        if (parsedSchedule.error) {
            return sendError(res, 400, parsedSchedule.error);
        }

        const scheduledDate = parsedSchedule.value;

        if (!scheduledDate) {
            const isAvailable = isProviderCurrentlyAvailable(
                providerProfile.availability
            );

            if (!isAvailable) {
                return sendError(res, 400, "Provider is not currently available");
            }
        } else {
            if (scheduledDate <= new Date()) {
                return sendError(res, 400, "scheduledAt must be in the future");
            }

            const isAvailableAtTime = isProviderAvailableAt(
                providerProfile.availability,
                scheduledDate
            );

            if (!isAvailableAtTime) {
                return sendError(
                    res,
                    400,
                    "Provider is not available at the requested scheduled time"
                );
            }

            const hasConflict = await hasConflictingScheduledBooking(
                providerId,
                scheduledDate
            );

            if (hasConflict) {
                return sendError(
                    res,
                    400,
                    "Provider already has a booking at this scheduled time"
                );
            }
        }

        const service = await Service.findById(serviceId);

        if (!service || !service.isActive) {
            return sendError(res, 400, "Invalid or inactive service");
        }

        const providerService = providerProfile.services.find(
            (item) => item.service.toString() === serviceId.toString()
        );

        if (!providerService) {
            return sendError(res, 400, "Provider does not offer this service");
        }

        const diagnosisFee =
            bookingType === "diagnosis"
                ? providerProfile.diagnosisFee
                : 0;

        const proposedService =
            bookingType === "direct_service"
                ? {
                    service: serviceId,
                    price: providerService.price
                }
                : {
                    service: null,
                    price: null
                };

        const serviceFee =
            bookingType === "direct_service"
                ? providerService.price
                : 0;

        const {
            totalAmount,
            platformCommission,
            providerEarnings
        } = calculateBookingFinancials(
            diagnosisFee,
            serviceFee
        );

        const booking = await Booking.create({
            customer: customerId,
            provider: providerId,
            service: serviceId,
            bookingType,
            diagnosisFee,
            proposedService,
            serviceFee,
            totalAmount,
            platformCommission,
            providerEarnings,
            paymentStatus: "pending",
            customerNote: customerNote || "",
            scheduledAt: scheduledDate
        });

        res.status(201).json({
            success: true,
            message: "Booking created successfully",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to create booking");
    }
};

const proposeService = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const body = req.body || {};
        const { serviceId, price, providerNote } = body;

        if (!isValidObjectId(serviceId)) {
            return sendError(res, 400, "Invalid serviceId");
        }

        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (TERMINAL_STATUSES.includes(booking.status)) {
            return sendError(res, 400, "This booking cannot receive a service proposal");
        }

        if (booking.bookingType !== "diagnosis") {
            return sendError(res, 400, "Service proposal is only allowed for diagnosis bookings");
        }

        if (booking.status !== "accepted") {
            return sendError(
                res,
                400,
                "Service can only be proposed after the provider has accepted the booking"
            );
        }

        const service = await Service.findById(serviceId);

        if (!service || !service.isActive) {
            return sendError(res, 400, "Invalid service");
        }

        if (typeof price !== "number" || price < 0) {
            return sendError(res, 400, "Price must be a valid non-negative number");
        }

        const providerProfile = await ProviderProfile.findOne({
            user: booking.provider
        });

        if (!providerProfile) {
            return sendError(res, 404, "Provider profile not found");
        }

        const offeredService = providerProfile.services.find(
            (item) => item.service.toString() === serviceId
        );

        if (!offeredService) {
            return sendError(res, 400, "Provider does not offer this service");
        }

        booking.proposedService = {
            service: serviceId,
            price
        };

        booking.serviceFee = price;

        const {
            totalAmount,
            platformCommission,
            providerEarnings
        } = calculateBookingFinancials(
            booking.diagnosisFee,
            booking.serviceFee
        );

        booking.totalAmount = totalAmount;
        booking.platformCommission = platformCommission;
        booking.providerEarnings = providerEarnings;
        booking.status = "service_proposed";

        if (providerNote) {
            booking.providerNote = providerNote;
        }

        await booking.save();

        res.status(200).json({
            success: true,
            message: "Service proposed successfully",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to propose service");
    }
};

const acceptProposal = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (TERMINAL_STATUSES.includes(booking.status)) {
            return sendError(res, 400, "This booking can no longer accept a proposal");
        }

        if (booking.bookingType !== "diagnosis") {
            return sendError(res, 400, "Proposal acceptance is only allowed for diagnosis bookings");
        }

        if (
            !booking.proposedService ||
            !booking.proposedService.service ||
            booking.proposedService.price === null
        ) {
            return sendError(res, 400, "No service proposal exists for this booking");
        }

        if (booking.status !== "service_proposed") {
            return sendError(res, 400, "This booking is not awaiting customer response");
        }

        booking.status = "customer_accepted";
        await booking.save();

        res.status(200).json({
            success: true,
            message: "Service proposal accepted successfully",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to accept service proposal");
    }
};

const rejectProposal = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (TERMINAL_STATUSES.includes(booking.status)) {
            return sendError(res, 400, "This booking can no longer reject a proposal");
        }

        if (
            !booking.proposedService ||
            !booking.proposedService.service ||
            booking.proposedService.price === null
        ) {
            return sendError(res, 400, "No service proposal exists for this booking");
        }

        if (booking.status !== "service_proposed") {
            return sendError(res, 400, "This booking is not awaiting customer response");
        }

        booking.status = "customer_rejected";
        await booking.save();

        res.status(200).json({
            success: true,
            message: "Service proposal rejected",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to reject service proposal");
    }
};

const acceptBooking = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (TERMINAL_STATUSES.includes(booking.status)) {
            return sendError(res, 400, "This booking cannot be accepted");
        }

        if (booking.status !== "pending") {
            return sendError(res, 400, "Only pending bookings can be accepted");
        }

        booking.status = "accepted";
        await booking.save();

        res.status(200).json({
            success: true,
            message: "Booking accepted successfully",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to accept booking");
    }
};

const rejectBooking = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (booking.status !== "pending") {
            return sendError(res, 400, "Only pending bookings can be rejected");
        }

        booking.status = "rejected";
        await booking.save();

        res.status(200).json({
            success: true,
            message: "Booking rejected successfully",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to reject booking");
    }
};

const completeBooking = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (booking.status === "completed") {
            return sendError(res, 400, "Booking is already completed");
        }

        if (TERMINAL_STATUSES.includes(booking.status)) {
            return sendError(res, 400, "This booking cannot be completed");
        }

        const canComplete =
            (booking.bookingType === "direct_service" && booking.status === "accepted") ||
            (booking.bookingType === "diagnosis" && booking.status === "customer_accepted");

        if (!canComplete) {
            return sendError(res, 400, "Booking is not in an appropriate accepted state");
        }

        if (booking.paymentStatus !== "paid") {
            return sendError(res, 400, "Booking cannot be completed until payment is successful");
        }

        booking.status = "completed";
        booking.completedAt = new Date();
        await booking.save();

        res.status(200).json({
            success: true,
            message: "Booking completed successfully",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to complete booking");
    }
};

const getBookingById = async (req, res) => {
    try {
        const { bookingId } = req.params;

        const booking = await Booking.findById(bookingId)
            .populate("customer", "name phone email profileImage")
            .populate("provider", "name phone email profileImage")
            .populate("service", "name category description")
            .populate("proposedService.service", "name category description");

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        res.status(200).json({
            success: true,
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to fetch booking");
    }
};

const getCustomerBookings = async (req, res) => {
    try {
        const { customerId } = req.params;

        if (!isValidObjectId(customerId)) {
            return sendError(res, 400, "Invalid customerId");
        }

        const customer = await User.findById(customerId);

        if (!customer) {
            return sendError(res, 404, "Customer not found");
        }

        if (customer.role !== "customer") {
            return sendError(res, 400, "Selected user is not a customer");
        }

        const bookings = await Booking.find({
            customer: customerId
        })
            .populate("provider", "name phone email profileImage")
            .populate("service", "name category description")
            .populate("proposedService.service", "name category description")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: bookings.length,
            bookings
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to fetch customer bookings");
    }
};

const getProviderBookings = async (req, res) => {
    try {
        const { providerId } = req.params;

        if (!isValidObjectId(providerId)) {
            return sendError(res, 400, "Invalid providerId");
        }

        const provider = await User.findById(providerId);

        if (!provider) {
            return sendError(res, 404, "Provider not found");
        }

        if (provider.role !== "provider") {
            return sendError(res, 400, "Selected user is not a provider");
        }

        const bookings = await Booking.find({
            provider: providerId
        })
            .populate("customer", "name phone email profileImage")
            .populate("service", "name category description")
            .populate("proposedService.service", "name category description")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: bookings.length,
            bookings
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to fetch provider bookings");
    }
};

const cancelBooking = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (
            booking.status === "completed" ||
            booking.status === "rejected" ||
            booking.status === "cancelled" ||
            booking.status === "customer_rejected"
        ) {
            return sendError(res, 400, "This booking cannot be cancelled");
        }

        booking.status = "cancelled";

        if (booking.paymentStatus === "paid") {
            booking.paymentStatus = "refunded";
        }

        await booking.save();

        res.status(200).json({
            success: true,
            message: "Booking cancelled successfully",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to cancel booking");
    }
};

const markPaymentPaid = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return sendError(res, 404, "Booking not found");
        }

        if (
            booking.status === "cancelled" ||
            booking.status === "rejected" ||
            booking.status === "customer_rejected" ||
            booking.status === "completed"
        ) {
            return sendError(res, 400, "Payment cannot be made for this booking");
        }

        const readyForPayment =
            (booking.bookingType === "direct_service" && booking.status === "accepted") ||
            (booking.bookingType === "diagnosis" && booking.status === "customer_accepted");

        if (!readyForPayment) {
            return sendError(res, 400, "Booking is not ready for payment");
        }

        if (booking.paymentStatus === "paid") {
            return sendError(res, 400, "Booking is already paid");
        }

        if (booking.totalAmount <= 0) {
            return sendError(res, 400, "Invalid booking amount");
        }

        booking.paymentStatus = "paid";
        await booking.save();

        res.status(200).json({
            success: true,
            message: "Payment marked as successful",
            booking
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to update payment status");
    }
};

module.exports = {
    createBooking,
    proposeService,
    acceptProposal,
    rejectProposal,
    acceptBooking,
    rejectBooking,
    completeBooking,
    getBookingById,
    getCustomerBookings,
    getProviderBookings,
    cancelBooking,
    markPaymentPaid
};
