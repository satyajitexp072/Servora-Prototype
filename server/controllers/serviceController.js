const Service = require("../models/Service");
const { sendError, handleServerError } = require("../utils/http");

const createService = async (req, res) => {
    try {
        const body = req.body || {};
        const { name, category, description, icon } = body;

        if (!name || !category) {
            return sendError(res, 400, "Service name and category are required");
        }

        const existingService = await Service.findOne({
            name: name.trim(),
            category: category.trim()
        });

        if (existingService) {
            return sendError(res, 409, "Service already exists");
        }

        const service = await Service.create({
            name,
            category,
            description,
            icon
        });

        res.status(201).json({
            success: true,
            message: "Service created successfully",
            service
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to create service");
    }
};

const getServices = async (req, res) => {
    try {
        const services = await Service.find({
            isActive: true
        }).sort({ category: 1, name: 1 });

        res.status(200).json({
            success: true,
            count: services.length,
            services
        });
    } catch (error) {
        return handleServerError(res, error, "Failed to fetch services");
    }
};

module.exports = {
    createService,
    getServices
};
