const Service = require("../models/Service");

const createService = async (req, res) => {
    try {
        const { name, category, description, icon } = req.body;

        if (!name || !category) {
            return res.status(400).json({
                success: false,
                message: "Service name and category are required"
            });
        }

        const existingService = await Service.findOne({
            name: name.trim(),
            category: category.trim()
        });

        if (existingService) {
            return res.status(409).json({
                success: false,
                message: "Service already exists"
            });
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
        res.status(500).json({
            success: false,
            message: "Failed to create service",
            error: error.message
        });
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
        res.status(500).json({
            success: false,
            message: "Failed to fetch services",
            error: error.message
        });
    }
};

module.exports = {
    createService,
    getServices
};