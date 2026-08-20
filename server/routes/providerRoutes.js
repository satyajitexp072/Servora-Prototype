const express = require("express");
const validateObjectId = require("../middleware/validateObjectId");

const {
    createProviderProfile,
    getProviderProfile,
    getNearbyProviders,
    updateProviderAvailability
} = require("../controllers/providerController");

const router = express.Router();

router.post("/", createProviderProfile);
router.get("/nearby", getNearbyProviders);
router.patch("/:userId/availability", validateObjectId("userId"), updateProviderAvailability);
router.get("/:userId", validateObjectId("userId"), getProviderProfile);

module.exports = router;
