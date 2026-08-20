const mongoose = require("mongoose");
require("dotenv").config();

const User = require("../models/User");
const ProviderProfile = require("../models/ProviderProfile");
const Service = require("../models/Service");
const { weekdayHours } = require("../tests/helpers");

const BANGALORE = {
    type: "Point",
    coordinates: [77.5946, 12.9716]
};

const upsertUser = async (data) => {
    return User.findOneAndUpdate(
        { phone: data.phone },
        data,
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );
};

const run = async () => {
    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is required");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    const acRepair = await Service.findOneAndUpdate(
        { name: "AC Repair", category: "Appliance" },
        {
            name: "AC Repair",
            category: "Appliance",
            description: "Air conditioner diagnosis and repair",
            isActive: true
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const plumbing = await Service.findOneAndUpdate(
        { name: "Plumbing Repair", category: "Plumbing" },
        {
            name: "Plumbing Repair",
            category: "Plumbing",
            description: "Leak repair and pipe work",
            isActive: true
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const customer = await upsertUser({
        name: "Asha Customer",
        phone: "9000000001",
        email: "asha@servora.local",
        role: "customer",
        location: BANGALORE,
        isActive: true
    });

    const provider = await upsertUser({
        name: "Ravi Provider",
        phone: "9000000002",
        email: "ravi@servora.local",
        role: "provider",
        location: BANGALORE,
        isActive: true
    });

    await ProviderProfile.findOneAndUpdate(
        { user: provider._id },
        {
            user: provider._id,
            businessName: "Ravi Home Services",
            description: "Local appliance and plumbing repairs",
            experience: 8,
            diagnosisFee: 100,
            services: [
                { service: acRepair._id, price: 800, priceType: "fixed" },
                { service: plumbing._id, price: 600, priceType: "fixed" }
            ],
            availability: {
                status: "available",
                is24x7: false,
                workingHours: weekdayHours
            }
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    console.log("Demo data ready. Existing users were upserted, not deleted.");
    console.log(JSON.stringify({
        customerId: customer._id.toString(),
        providerId: provider._id.toString(),
        serviceIds: {
            acRepair: acRepair._id.toString(),
            plumbing: plumbing._id.toString()
        }
    }, null, 2));

    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error(error.message);
    await mongoose.disconnect();
    process.exit(1);
});
