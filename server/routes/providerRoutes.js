const express = require("express");

const {
    createProviderProfile,
    getProviderProfile
} = require("../controllers/providerController");

const router = express.Router();

router.post("/", createProviderProfile);

router.get("/:userId", getProviderProfile);

module.exports = router;