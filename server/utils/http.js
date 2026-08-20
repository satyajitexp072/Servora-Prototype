const sendError = (res, status, message) => {
    return res.status(status).json({
        success: false,
        message
    });
};

const handleServerError = (res, error, message) => {
    console.error(message, error);
    return sendError(res, 500, message);
};

module.exports = {
    sendError,
    handleServerError
};
