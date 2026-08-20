const TIMEZONE = "Asia/Kolkata";

const getZonedDateParts = (date, timeZone = TIMEZONE) => {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        weekday: "long",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(date);

    const get = (type) => parts.find((part) => part.type === type)?.value || "";

    return {
        day: get("weekday").toLowerCase(),
        time: `${get("hour")}:${get("minute")}`
    };
};

const isWithinWorkingHours = (availability, date) => {
    if (!availability) {
        return false;
    }

    if (availability.is24x7 === true) {
        return true;
    }

    const { day, time } = getZonedDateParts(date);
    const workingHours = Array.isArray(availability.workingHours)
        ? availability.workingHours
        : [];

    const schedule = workingHours.find(
        (item) => item.day === day && item.isWorking === true
    );

    if (!schedule || !schedule.startTime || !schedule.endTime) {
        return false;
    }

    return time >= schedule.startTime && time <= schedule.endTime;
};

const isProviderCurrentlyAvailable = (availability) => {
    if (!availability) {
        return false;
    }

    if (availability.status !== "available") {
        return false;
    }

    return isWithinWorkingHours(availability, new Date());
};

const parseScheduledAt = (scheduledAt) => {
    if (scheduledAt === null || scheduledAt === undefined || scheduledAt === "") {
        return { value: null };
    }

    const date = new Date(scheduledAt);

    if (Number.isNaN(date.getTime())) {
        return { error: "scheduledAt must be a valid date" };
    }

    return { value: date };
};

const isProviderAvailableAt = (availability, scheduledAt) => {
    if (!availability || !scheduledAt) {
        return false;
    }

    const date = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt);

    if (Number.isNaN(date.getTime())) {
        return false;
    }

    return isWithinWorkingHours(availability, date);
};

module.exports = {
    TIMEZONE,
    getZonedDateParts,
    isWithinWorkingHours,
    isProviderCurrentlyAvailable,
    isProviderAvailableAt,
    parseScheduledAt
};
