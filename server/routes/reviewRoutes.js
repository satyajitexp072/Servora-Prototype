const express = require("express");
const router = express.Router();
const validateObjectId = require("../middleware/validateObjectId");

const {
    createReview,
    getProviderReviews
} = require("../controllers/reviewController");

router.get("/provider/:providerId", validateObjectId("providerId"), getProviderReviews);
router.post("/:bookingId", validateObjectId("bookingId"), createReview);

module.exports = router;
