const PLATFORM_COMMISSION_RATE = 0.05;

const calculateBookingFinancials = (diagnosisFee, serviceFee) => {
    const safeDiagnosisFee = Number(diagnosisFee) || 0;
    const safeServiceFee = Number(serviceFee) || 0;

    const totalAmount = safeDiagnosisFee + safeServiceFee;
    const platformCommission = Number(
        (safeServiceFee * PLATFORM_COMMISSION_RATE).toFixed(2)
    );
    const providerEarnings = Number(
        (safeServiceFee - platformCommission).toFixed(2)
    );

    return {
        totalAmount,
        platformCommission,
        providerEarnings
    };
};

module.exports = {
    PLATFORM_COMMISSION_RATE,
    calculateBookingFinancials
};
