const mongoose = require("mongoose");

const providerProfileSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true
        },

        businessName: {
            type: String,
            required: true,
            trim: true
        },

        logo: {
            type: String,
            default: ""
        },

        description: {
            type: String,
            default: "",
            trim: true
        },

        experience: {
            type: Number,
            required: true,
            min: 0
        },

        services: [
            {
                service: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Service",
                    required: true
                },

                price: {
                    type: Number,
                    required: true,
                    min: 0
                },

                priceType: {
                    type: String,
                    enum: ["fixed", "starting_from", "variable"],
                    default: "fixed"
                }
            }
        ],

        diagnosisFee: {
            type: Number,
            required: true,
            min: 0
        },

        verification: {
            status: {
                type: String,
                enum: ["pending", "verified", "rejected"],
                default: "pending"
            },

            documents: [
                {
                    documentType: {
                        type: String,
                        required: true
                    },

                    documentUrl: {
                        type: String,
                        required: true
                    }
                }
            ]
        },

        availability: {
            status: {
                type: String,
                enum: ["available", "busy", "offline"],
                default: "offline"
            },

            is24x7: {
                type: Boolean,
                default: false
            },

            workingHours: [
                {
                    day: {
                        type: String,
                        enum: [
                            "monday",
                            "tuesday",
                            "wednesday",
                            "thursday",
                            "friday",
                            "saturday",
                            "sunday"
                        ]
                    },

                    isWorking: {
                        type: Boolean,
                        default: true
                    },

                    startTime: {
                        type: String
                    },

                    endTime: {
                        type: String
                    }
                }
            ]
        },

        rating: {
            average: {
                type: Number,
                default: 0,
                min: 0,
                max: 5
            },

            totalReviews: {
                type: Number,
                default: 0,
                min: 0
            }
        }
    },
    {
        timestamps: true
    }
);

const ProviderProfile = mongoose.model(
    "ProviderProfile",
    providerProfileSchema
);

module.exports = ProviderProfile;