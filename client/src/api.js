const API_BASE = import.meta.env.VITE_API_URL || "/api";

const request = async (path, options = {}) => {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Request failed");
  }

  return data;
};

export const api = {
  getServices: () => request("/services"),
  getUser: (userId) => request(`/users/${userId}`),
  createUser: (body) => request("/users", { method: "POST", body: JSON.stringify(body) }),
  getNearbyProviders: ({ longitude, latitude, radius, serviceId }) =>
    request(
      `/providers/nearby?longitude=${longitude}&latitude=${latitude}&radius=${radius}&serviceId=${serviceId}`
    ),
  getProvider: (userId) => request(`/providers/${userId}`),
  updateAvailability: (userId, body) =>
    request(`/providers/${userId}/availability`, {
      method: "PATCH",
      body: JSON.stringify(body)
    }),
  createBooking: (body) => request("/bookings", { method: "POST", body: JSON.stringify(body) }),
  getBooking: (bookingId) => request(`/bookings/${bookingId}`),
  getCustomerBookings: (customerId) => request(`/bookings/customer/${customerId}`),
  getProviderBookings: (providerId) => request(`/bookings/provider/${providerId}`),
  acceptBooking: (bookingId) => request(`/bookings/${bookingId}/accept`, { method: "PATCH" }),
  rejectBooking: (bookingId) => request(`/bookings/${bookingId}/reject`, { method: "PATCH" }),
  proposeService: (bookingId, body) =>
    request(`/bookings/${bookingId}/propose-service`, {
      method: "PATCH",
      body: JSON.stringify(body)
    }),
  acceptProposal: (bookingId) =>
    request(`/bookings/${bookingId}/accept-proposal`, { method: "PATCH" }),
  rejectProposal: (bookingId) =>
    request(`/bookings/${bookingId}/reject-proposal`, { method: "PATCH" }),
  payBooking: (bookingId) => request(`/bookings/${bookingId}/pay`, { method: "PATCH" }),
  completeBooking: (bookingId) => request(`/bookings/${bookingId}/complete`, { method: "PATCH" }),
  cancelBooking: (bookingId) => request(`/bookings/${bookingId}/cancel`, { method: "PATCH" }),
  createReview: (bookingId, body) =>
    request(`/reviews/${bookingId}`, { method: "POST", body: JSON.stringify(body) }),
  getProviderReviews: (providerId) => request(`/reviews/provider/${providerId}`)
};
