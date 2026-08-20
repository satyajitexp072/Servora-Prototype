const express = require("express");
const router = express.Router();
const validateObjectId = require("../middleware/validateObjectId");

const {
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
} = require("../controllers/bookingController");

router.post("/", createBooking);

router.get("/provider/:providerId", validateObjectId("providerId"), getProviderBookings);
router.get("/customer/:customerId", validateObjectId("customerId"), getCustomerBookings);
router.get("/:bookingId", validateObjectId("bookingId"), getBookingById);

router.patch("/:bookingId/propose-service", validateObjectId("bookingId"), proposeService);
router.patch("/:bookingId/accept-proposal", validateObjectId("bookingId"), acceptProposal);
router.patch("/:bookingId/reject-proposal", validateObjectId("bookingId"), rejectProposal);
router.patch("/:bookingId/accept", validateObjectId("bookingId"), acceptBooking);
router.patch("/:bookingId/reject", validateObjectId("bookingId"), rejectBooking);
router.patch("/:bookingId/complete", validateObjectId("bookingId"), completeBooking);
router.patch("/:bookingId/cancel", validateObjectId("bookingId"), cancelBooking);
router.patch("/:bookingId/pay", validateObjectId("bookingId"), markPaymentPaid);

module.exports = router;
