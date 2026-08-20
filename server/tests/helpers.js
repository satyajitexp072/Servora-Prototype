const User = require("../models/User");
const ProviderProfile = require("../models/ProviderProfile");
const Service = require("../models/Service");

const BANGALORE = {
    type: "Point",
    coordinates: [77.5946, 12.9716]
};

const weekdayHours = [
    { day: "monday", isWorking: true, startTime: "09:00", endTime: "19:00" },
    { day: "tuesday", isWorking: true, startTime: "09:00", endTime: "19:00" },
    { day: "wednesday", isWorking: true, startTime: "09:00", endTime: "19:00" },
    { day: "thursday", isWorking: true, startTime: "09:00", endTime: "19:00" },
    { day: "friday", isWorking: true, startTime: "09:00", endTime: "19:00" },
    { day: "saturday", isWorking: true, startTime: "09:00", endTime: "23:59" },
    { day: "sunday", isWorking: false, startTime: "09:00", endTime: "19:00" }
];

const fromIST = (year, month, day, hour, minute) => {
    const utcMs = Date.UTC(year, month - 1, day, hour, minute) - (5.5 * 60 * 60 * 1000);
    return new Date(utcMs);
};

const seedCore = async ({
    providerActive = true,
    availabilityStatus = "available",
    is24x7 = false,
    extraService = false
} = {}) => {
    const customer = await User.create({
        name: "Test Customer",
        phone: `9${Date.now().toString().slice(-9)}`,
        email: "customer@test.com",
        role: "customer",
        location: BANGALORE
    });

    const provider = await User.create({
        name: "Test Provider",
        phone: `8${Date.now().toString().slice(-9)}`,
        email: "provider@test.com",
        role: "provider",
        isActive: providerActive,
        location: BANGALORE
    });

    const service = await Service.create({
        name: "AC Repair",
        category: "Appliance",
        description: "Air conditioner repair",
        isActive: true
    });

    let otherService = null;
    const services = [{ service: service._id, price: 800, priceType: "fixed" }];

    if (extraService) {
        otherService = await Service.create({
            name: "Fan Repair",
            category: "Appliance",
            description: "Ceiling fan repair",
            isActive: true
        });
        services.push({ service: otherService._id, price: 400, priceType: "fixed" });
    }

    const providerProfile = await ProviderProfile.create({
        user: provider._id,
        businessName: "Local Fixers",
        description: "Home appliance repairs",
        experience: 5,
        services,
        diagnosisFee: 100,
        availability: {
            status: availabilityStatus,
            is24x7,
            workingHours: weekdayHours
        }
    });

    return {
        customer,
        provider,
        service,
        otherService,
        providerProfile
    };
};

module.exports = {
    BANGALORE,
    weekdayHours,
    fromIST,
    seedCore
};
