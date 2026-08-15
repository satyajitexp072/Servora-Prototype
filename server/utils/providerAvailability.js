const getCurrentDay = () => {
    return new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        timeZone: "Asia/Kolkata"
    })
        .format(new Date())
        .toLowerCase();
};

const getCurrentTime = () => {
    return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Kolkata"
    }).format(new Date());
};

const isProviderCurrentlyAvailable = (availability) => {
    if (!availability) {
        return false;
    }

    // Provider must manually be marked as available
    if (availability.status !== "available") {
        return false;
    }

    // 24x7 providers are available at any time
    if (availability.is24x7 === true) {
        return true;
    }

    const currentDay = getCurrentDay();
    const currentTime = getCurrentTime();

    const todaySchedule = availability.workingHours.find(
        (schedule) =>
            schedule.day === currentDay &&
            schedule.isWorking === true
    );

    if (!todaySchedule) {
        return false;
    }

    return (
        currentTime >= todaySchedule.startTime &&
        currentTime <= todaySchedule.endTime
    );
};

module.exports = {
    isProviderCurrentlyAvailable
};