const express = require("express");
const { createUser, updateUserLocation } = require("../controllers/userController");

const router = express.Router();

router.post("/", createUser);

router.patch("/:userId/location", updateUserLocation);

module.exports = router;