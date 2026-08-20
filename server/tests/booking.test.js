const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const request = require("supertest");
const app = require("../app");
const { seedCore, fromIST } = require("./helpers");
const ProviderProfile = require("../models/ProviderProfile");

let mongoServer;

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
}, 180000);

afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
        await mongoServer.stop();
    }
});

beforeEach(async () => {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

const createDirectBooking = async (overrides = {}) => {
    const seeded = await seedCore({
        is24x7: true,
        availabilityStatus: "available",
        extraService: true,
        ...overrides.seed
    });

    const payload = {
        customerId: seeded.customer._id.toString(),
        providerId: seeded.provider._id.toString(),
        serviceId: seeded.service._id.toString(),
        bookingType: "direct_service",
        customerNote: "Please come soon",
        ...overrides.body
    };

    const response = await request(app).post("/api/bookings").send(payload);
    return { seeded, response, payload };
};

describe("Booking creation", () => {
    test("1. valid immediate direct-service booking", async () => {
        const { response } = await createDirectBooking();

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.booking.bookingType).toBe("direct_service");
        expect(response.body.booking.diagnosisFee).toBe(0);
        expect(response.body.booking.serviceFee).toBe(800);
        expect(response.body.booking.totalAmount).toBe(800);
        expect(response.body.booking.platformCommission).toBe(40);
        expect(response.body.booking.providerEarnings).toBe(760);
        expect(response.body.booking.scheduledAt).toBeNull();
        expect(response.body.booking.status).toBe("pending");
    });

    test("2. immediate booking when provider unavailable", async () => {
        const { response } = await createDirectBooking({
            seed: { is24x7: true, availabilityStatus: "offline" }
        });

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/not currently available/i);
    });

    test("3. valid scheduled booking", async () => {
        const seeded = await seedCore({
            is24x7: false,
            availabilityStatus: "offline"
        });

        const scheduledAt = fromIST(2099, 1, 7, 10, 0);

        const response = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service",
            scheduledAt: scheduledAt.toISOString()
        });

        expect(response.status).toBe(201);
        expect(response.body.booking.scheduledAt).toBeTruthy();
    });

    test("4. scheduled booking outside working hours", async () => {
        const seeded = await seedCore({ availabilityStatus: "available" });
        const scheduledAt = fromIST(2099, 1, 7, 2, 0);

        const response = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service",
            scheduledAt: scheduledAt.toISOString()
        });

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/not available at the requested scheduled time/i);
    });

    test("5. scheduled booking on non-working day", async () => {
        const seeded = await seedCore({ availabilityStatus: "busy" });
        const scheduledAt = fromIST(2099, 1, 4, 10, 0);

        const response = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service",
            scheduledAt: scheduledAt.toISOString()
        });

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/not available at the requested scheduled time/i);
    });

    test("6. scheduled booking in the past", async () => {
        const seeded = await seedCore({ is24x7: true, availabilityStatus: "available" });
        const scheduledAt = fromIST(2020, 1, 8, 10, 0);

        const response = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service",
            scheduledAt: scheduledAt.toISOString()
        });

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/future/i);
    });

    test("7. invalid provider", async () => {
        const seeded = await seedCore({ is24x7: true });
        const response = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: new mongoose.Types.ObjectId().toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service"
        });

        expect(response.status).toBe(404);
        expect(response.body.message).toBe("Provider not found");
    });

    test("8. invalid customer", async () => {
        const seeded = await seedCore({ is24x7: true });
        const response = await request(app).post("/api/bookings").send({
            customerId: new mongoose.Types.ObjectId().toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service"
        });

        expect(response.status).toBe(404);
        expect(response.body.message).toBe("Customer not found");
    });

    test("9. provider does not offer service", async () => {
        const seeded = await seedCore({ is24x7: true, extraService: true });
        const unusedService = await mongoose.model("Service").create({
            name: "Plumbing",
            category: "Home",
            isActive: true
        });

        const response = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: unusedService._id.toString(),
            bookingType: "direct_service"
        });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("Provider does not offer this service");
    });

    test("10. diagnosis booking", async () => {
        const seeded = await seedCore({ is24x7: true });
        const response = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "diagnosis"
        });

        expect(response.status).toBe(201);
        expect(response.body.booking.diagnosisFee).toBe(100);
        expect(response.body.booking.serviceFee).toBe(0);
        expect(response.body.booking.totalAmount).toBe(100);
        expect(response.body.booking.platformCommission).toBe(0);
        expect(response.body.booking.providerEarnings).toBe(0);
    });
});

describe("Diagnosis proposal flow", () => {
    const createAcceptedDiagnosis = async () => {
        const seeded = await seedCore({ is24x7: true, extraService: true });
        const created = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "diagnosis"
        });

        const bookingId = created.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);
        return { seeded, bookingId };
    };

    test("11. service proposal", async () => {
        const { seeded, bookingId } = await createAcceptedDiagnosis();

        const response = await request(app)
            .patch(`/api/bookings/${bookingId}/propose-service`)
            .send({
                serviceId: seeded.service._id.toString(),
                price: 1500,
                providerNote: "Compressor replacement needed"
            });

        expect(response.status).toBe(200);
        expect(response.body.booking.status).toBe("service_proposed");
        expect(response.body.booking.serviceFee).toBe(1500);
        expect(response.body.booking.totalAmount).toBe(1600);
        expect(response.body.booking.platformCommission).toBe(75);
        expect(response.body.booking.providerEarnings).toBe(1425);
        expect(response.body.booking.paymentStatus).toBe("pending");
    });

    test("12. proposal acceptance", async () => {
        const { seeded, bookingId } = await createAcceptedDiagnosis();
        await request(app).patch(`/api/bookings/${bookingId}/propose-service`).send({
            serviceId: seeded.service._id.toString(),
            price: 1500
        });

        const response = await request(app).patch(`/api/bookings/${bookingId}/accept-proposal`);

        expect(response.status).toBe(200);
        expect(response.body.booking.status).toBe("customer_accepted");
        expect(response.body.booking.paymentStatus).toBe("pending");
        expect(response.body.booking.totalAmount).toBe(1600);
    });

    test("13. proposal rejection", async () => {
        const { seeded, bookingId } = await createAcceptedDiagnosis();
        await request(app).patch(`/api/bookings/${bookingId}/propose-service`).send({
            serviceId: seeded.service._id.toString(),
            price: 1500
        });

        const response = await request(app).patch(`/api/bookings/${bookingId}/reject-proposal`);

        expect(response.status).toBe(200);
        expect(response.body.booking.status).toBe("customer_rejected");
    });
});

describe("Provider accept/reject, payment, completion, cancellation", () => {
    test("14. provider acceptance", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;

        const accepted = await request(app).patch(`/api/bookings/${bookingId}/accept`);
        expect(accepted.status).toBe(200);
        expect(accepted.body.booking.status).toBe("accepted");
    });

    test("15. provider rejection", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;

        const rejected = await request(app).patch(`/api/bookings/${bookingId}/reject`);
        expect(rejected.status).toBe(200);
        expect(rejected.body.booking.status).toBe("rejected");
    });

    test("16. payment", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);

        const paid = await request(app).patch(`/api/bookings/${bookingId}/pay`);
        expect(paid.status).toBe(200);
        expect(paid.body.booking.paymentStatus).toBe("paid");
        expect(paid.body.booking.status).toBe("accepted");
    });

    test("17. duplicate payment rejection", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);
        await request(app).patch(`/api/bookings/${bookingId}/pay`);

        const duplicate = await request(app).patch(`/api/bookings/${bookingId}/pay`);
        expect(duplicate.status).toBe(400);
        expect(duplicate.body.message).toMatch(/already paid/i);
    });

    test("18. completion before payment rejection", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);

        const complete = await request(app).patch(`/api/bookings/${bookingId}/complete`);
        expect(complete.status).toBe(400);
        expect(complete.body.message).toMatch(/payment/i);
    });

    test("19. completion after payment", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);
        await request(app).patch(`/api/bookings/${bookingId}/pay`);

        const complete = await request(app).patch(`/api/bookings/${bookingId}/complete`);
        expect(complete.status).toBe(200);
        expect(complete.body.booking.status).toBe("completed");
        expect(complete.body.booking.completedAt).toBeTruthy();
    });

    test("20. duplicate completion rejection", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);
        await request(app).patch(`/api/bookings/${bookingId}/pay`);
        await request(app).patch(`/api/bookings/${bookingId}/complete`);

        const duplicate = await request(app).patch(`/api/bookings/${bookingId}/complete`);
        expect(duplicate.status).toBe(400);
        expect(duplicate.body.message).toMatch(/already completed/i);
    });

    test("21. cancellation", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;

        const cancelled = await request(app).patch(`/api/bookings/${bookingId}/cancel`);
        expect(cancelled.status).toBe(200);
        expect(cancelled.body.booking.status).toBe("cancelled");
    });

    test("22. invalid cancellation", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/reject`);

        const cancelled = await request(app).patch(`/api/bookings/${bookingId}/cancel`);
        expect(cancelled.status).toBe(400);
        expect(cancelled.body.message).toMatch(/cannot be cancelled/i);
    });

    test("cancelled booking cannot be paid or completed", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/cancel`);

        const pay = await request(app).patch(`/api/bookings/${bookingId}/pay`);
        const complete = await request(app).patch(`/api/bookings/${bookingId}/complete`);

        expect(pay.status).toBe(400);
        expect(complete.status).toBe(400);
    });

    test("paid cancellation marks payment as refunded", async () => {
        const { response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);
        await request(app).patch(`/api/bookings/${bookingId}/pay`);

        const cancelled = await request(app).patch(`/api/bookings/${bookingId}/cancel`);
        expect(cancelled.body.booking.status).toBe("cancelled");
        expect(cancelled.body.booking.paymentStatus).toBe("refunded");
    });

    test("scheduled booking conflict at the same time", async () => {
        const seeded = await seedCore({ availabilityStatus: "offline" });
        const scheduledAt = fromIST(2099, 1, 8, 10, 0).toISOString();

        const first = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service",
            scheduledAt
        });

        const second = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service",
            scheduledAt
        });

        expect(first.status).toBe(201);
        expect(second.status).toBe(400);
        expect(second.body.message).toMatch(/already has a booking/i);
    });
});

describe("Reviews", () => {
    const completeDirectBooking = async () => {
        const { seeded, response } = await createDirectBooking();
        const bookingId = response.body.booking._id;
        await request(app).patch(`/api/bookings/${bookingId}/accept`);
        await request(app).patch(`/api/bookings/${bookingId}/pay`);
        await request(app).patch(`/api/bookings/${bookingId}/complete`);
        return { seeded, bookingId };
    };

    test("23. review", async () => {
        const { seeded, bookingId } = await completeDirectBooking();

        const response = await request(app).post(`/api/reviews/${bookingId}`).send({
            customerId: seeded.customer._id.toString(),
            rating: 5,
            comment: "Excellent work"
        });

        expect(response.status).toBe(201);
        expect(response.body.review.rating).toBe(5);
        expect(response.body.providerRating.average).toBe(5);
        expect(response.body.providerRating.totalReviews).toBe(1);
    });

    test("24. duplicate review", async () => {
        const { seeded, bookingId } = await completeDirectBooking();
        await request(app).post(`/api/reviews/${bookingId}`).send({
            customerId: seeded.customer._id.toString(),
            rating: 4
        });

        const duplicate = await request(app).post(`/api/reviews/${bookingId}`).send({
            customerId: seeded.customer._id.toString(),
            rating: 5
        });

        expect(duplicate.status).toBe(400);
        expect(duplicate.body.message).toMatch(/already been reviewed/i);
    });

    test("25. invalid rating", async () => {
        const { seeded, bookingId } = await completeDirectBooking();

        const response = await request(app).post(`/api/reviews/${bookingId}`).send({
            customerId: seeded.customer._id.toString(),
            rating: 6
        });

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/between 1 and 5/i);
    });

    test("26. provider rating aggregation", async () => {
        const { seeded, bookingId } = await completeDirectBooking();
        await request(app).post(`/api/reviews/${bookingId}`).send({
            customerId: seeded.customer._id.toString(),
            rating: 5
        });

        const second = await request(app).post("/api/bookings").send({
            customerId: seeded.customer._id.toString(),
            providerId: seeded.provider._id.toString(),
            serviceId: seeded.service._id.toString(),
            bookingType: "direct_service"
        });
        const secondId = second.body.booking._id;
        await request(app).patch(`/api/bookings/${secondId}/accept`);
        await request(app).patch(`/api/bookings/${secondId}/pay`);
        await request(app).patch(`/api/bookings/${secondId}/complete`);

        const secondReview = await request(app).post(`/api/reviews/${secondId}`).send({
            customerId: seeded.customer._id.toString(),
            rating: 3
        });

        expect(secondReview.status).toBe(201);
        expect(secondReview.body.providerRating.totalReviews).toBe(2);
        expect(secondReview.body.providerRating.average).toBe(4);

        const profile = await ProviderProfile.findOne({ user: seeded.provider._id });
        expect(profile.rating.average).toBe(4);
        expect(profile.rating.totalReviews).toBe(2);
    });
});

describe("Customer and provider booking lists", () => {
    test("lists customer bookings at /customer/:customerId", async () => {
        const { seeded, response } = await createDirectBooking();

        const list = await request(app).get(
            `/api/bookings/customer/${seeded.customer._id.toString()}`
        );

        expect(list.status).toBe(200);
        expect(list.body.count).toBe(1);
        expect(list.body.bookings[0]._id).toBe(response.body.booking._id);
    });

    test("lists provider bookings at /provider/:providerId", async () => {
        const { seeded } = await createDirectBooking();

        const list = await request(app).get(
            `/api/bookings/provider/${seeded.provider._id.toString()}`
        );

        expect(list.status).toBe(200);
        expect(list.body.count).toBe(1);
    });
});
