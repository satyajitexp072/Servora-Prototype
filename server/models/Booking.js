const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
    {
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        provider: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        service: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Service",
            required: true
        },

        bookingType: {
            type: String,
            enum: ["diagnosis", "direct_service"],
            required: true
        },

        status: {
            type: String,
            enum: [
                "pending",
                "accepted",
                "rejected",
                "diagnosis_completed",
                "service_proposed",
                "customer_accepted",
                "customer_rejected",
                "completed",
                "cancelled"
            ],
            default: "pending"
        },

        diagnosisFee: {
            type: Number,
            required: true,
            min: 0
        },

        proposedService: {
            service: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Service",
                default: null
            },

            price: {
                type: Number,
                default: null,
                min: 0
            }
        },

        serviceFee: {
            type: Number,
            default: 0,
            min: 0
        },

        totalAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        platformCommission: {
            type: Number,
            default: 0,
            min: 0
        },

        providerEarnings: {
            type: Number,
            default: 0,
            min: 0
        },

        paymentStatus: {
            type: String,
            enum: [
                "pending",
                "paid",
                "failed",
                "refunded"
            ],
            default: "pending"
        },

        customerNote: {
            type: String,
            default: ""
        },

        providerNote: {
            type: String,
            default: ""
        },

        scheduledAt: {
            type: Date,
            default: null
        },

        completedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Booking", bookingSchema);