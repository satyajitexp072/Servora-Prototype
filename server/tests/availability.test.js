const { isProviderAvailableAt, isProviderCurrentlyAvailable } = require("../utils/providerAvailability");
const { weekdayHours, fromIST } = require("./helpers");

const availability = {
    status: "offline",
    is24x7: false,
    workingHours: weekdayHours
};

describe("provider availability helper", () => {
    test("allows scheduled weekday hours even if currently offline", () => {
        expect(isProviderAvailableAt(availability, fromIST(2099, 1, 7, 10, 0))).toBe(true);
    });

    test("rejects scheduled time outside working hours", () => {
        expect(isProviderAvailableAt(availability, fromIST(2099, 1, 7, 2, 0))).toBe(false);
    });

    test("rejects Sunday when marked non-working", () => {
        expect(isProviderAvailableAt(availability, fromIST(2099, 1, 4, 10, 0))).toBe(false);
    });

    test("24x7 skips working-hour restriction for scheduled bookings", () => {
        expect(
            isProviderAvailableAt(
                { ...availability, is24x7: true },
                fromIST(2099, 1, 4, 2, 0)
            )
        ).toBe(true);
    });

    test("immediate availability requires status available", () => {
        expect(isProviderCurrentlyAvailable(availability)).toBe(false);
        expect(
            isProviderCurrentlyAvailable({
                ...availability,
                status: "available",
                is24x7: true
            })
        ).toBe(true);
    });
});
