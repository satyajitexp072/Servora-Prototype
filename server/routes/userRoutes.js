const express = require("express");
const { createUser, getUserById, updateUserLocation } = require("../controllers/userController");
const validateObjectId = require("../middleware/validateObjectId");

const router = express.Router();

router.post("/", createUser);
router.get("/:userId", validateObjectId("userId"), getUserById);
router.patch("/:userId/location", validateObjectId("userId"), updateUserLocation);

module.exports = router;
