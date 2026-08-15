const express = require("express");

const {
    createProviderProfile,
    getProviderProfile,
    getNearbyProviders,
    getProviderAvailabilityTest
} = require("../controllers/providerController");

const router = express.Router();

router.post("/", createProviderProfile);
router.get("/nearby", getNearbyProviders);
router.get("/:userId", getProviderProfile);

module.exports = router;