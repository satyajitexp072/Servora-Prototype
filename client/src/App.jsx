import { useState } from "react";
import { api } from "./api";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";

// Fix Leaflet marker icons in Vite
delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png"
});

const STORAGE_KEY = "servora-session";

const DEFAULT_LOCATION = {
  longitude: 77.5946,
  latitude: 12.9716,
  radius: 10
};

const loadSession = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
};

const saveSession = (session) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
};

const formatMoney = (value) => `₹${Number(value || 0).toFixed(2)}`;

const toDateTimeLocalValue = (iso) => {
  if (!iso) return "";

  const date = new Date(iso);

  const pad = (n) => String(n).padStart(2, "0");

  return `${date.getFullYear()}-${pad(
    date.getMonth() + 1
  )}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
};

/*
  Tries to extract latitude/longitude from the different
  possible MongoDB location structures.
*/
const getProviderCoordinates = (provider) => {
  const location =
    provider?.location ||
    provider?.providerProfile?.location ||
    provider?.providerProfile?.address?.location ||
    provider?.providerProfile?.geoLocation;

  if (!location) return null;

  // GeoJSON: { type: "Point", coordinates: [longitude, latitude] }
  if (
    Array.isArray(location.coordinates) &&
    location.coordinates.length >= 2
  ) {
    const longitude = Number(location.coordinates[0]);
    const latitude = Number(location.coordinates[1]);

    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
    ) {
      return { latitude, longitude };
    }
  }

  // { latitude, longitude }
  const latitude = Number(
    location.latitude ?? location.lat
  );

  const longitude = Number(
    location.longitude ?? location.lng ?? location.lon
  );

  if (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude)
  ) {
    return { latitude, longitude };
  }

  return null;
};

/*
  Automatically moves the map to the provider area
  when providers are loaded.
*/
function MapController({ providers }) {
  const map = useMap();

  if (providers.length > 0) {
    const coordinates = providers
      .map(getProviderCoordinates)
      .filter(Boolean);

    if (coordinates.length > 0) {
      const bounds = L.latLngBounds(
        coordinates.map((item) => [
          item.latitude,
          item.longitude
        ])
      );

      map.fitBounds(bounds, {
        padding: [40, 40],
        maxZoom: 14
      });
    }
  }

  return null;
}

function App() {
  const [session, setSession] = useState(loadSession);
  const [role, setRole] = useState(
    session.role || "customer"
  );

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] =
    useState("");

  const [providers, setProviders] = useState([]);
  const [providerProfile, setProviderProfile] =
    useState(null);

  const [reviews, setReviews] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [selectedBooking, setSelectedBooking] =
    useState(null);

  const [view, setView] = useState("setup");

  const [bookingType, setBookingType] =
    useState("diagnosis");

  const [scheduledLocal, setScheduledLocal] =
    useState("");

  const [customerNote, setCustomerNote] =
    useState("");

  const [proposal, setProposal] = useState({
    serviceId: "",
    price: "",
    providerNote: ""
  });

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const [availabilityStatus, setAvailabilityStatus] =
    useState("available");

  const customerId = session.customerId || "";
  const providerId = session.providerId || "";

  const activeUserId =
    role === "customer"
      ? customerId
      : providerId;

  const updateSession = (next) => {
    const merged = {
      ...session,
      ...next
    };

    setSession(merged);
    saveSession(merged);
  };

  const run = async (fn, successMessage) => {
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const result = await fn();

      if (successMessage) {
        setNotice(successMessage);
      }

      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const loadServices = async () => {
    const data = await run(() =>
      api.getServices()
    );

    if (data) {
      setServices(data.services || []);

      if (
        !selectedServiceId &&
        data.services?.[0]
      ) {
        setSelectedServiceId(
          data.services[0]._id
        );
      }
    }
  };

  const loadBookings = async (
    nextRole = role,
    nextUserId
  ) => {
    const userId =
      nextUserId ||
      (nextRole === "customer"
        ? customerId
        : providerId);

    if (!userId) return;

    const data = await run(() =>
      nextRole === "customer"
        ? api.getCustomerBookings(userId)
        : api.getProviderBookings(userId)
    );

    if (data) {
      setBookings(data.bookings || []);
    }
  };

  /*
    Search nearby providers.
  */
  const searchProviders = async () => {
    if (!selectedServiceId) {
      setError("Choose a service first");
      return;
    }

    const data = await run(() =>
      api.getNearbyProviders({
        ...DEFAULT_LOCATION,
        serviceId: selectedServiceId
      })
    );

    if (data) {
      setProviders(data.providers || []);
      setView("browse");
    }
  };

  const openProvider = async (id) => {
    const data = await run(() =>
      api.getProvider(id)
    );

    const reviewData =
      await api
        .getProviderReviews(id)
        .catch(() => ({
          reviews: []
        }));

    if (data) {
      setProviderProfile(
        data.providerProfile
      );

      setReviews(
        reviewData.reviews || []
      );

      setProposal((current) => ({
        ...current,
        serviceId:
          data.providerProfile.services?.[0]
            ?.service?._id || ""
      }));

      setView("provider");
    }
  };

  const createBooking = async () => {
    if (!customerId) {
      setError(
        "Set a customer ID in Setup first"
      );
      return;
    }

    if (!providerProfile) {
      setError("Provider profile not found");
      return;
    }

    const providerUserId =
      providerProfile.user?._id ||
      providerProfile.user;

    const serviceId =
      selectedServiceId ||
      providerProfile.services?.[0]?.service?._id;

    if (!providerUserId || !serviceId) {
      setError(
        "Provider or service information is missing"
      );
      return;
    }

    const body = {
      customerId,
      providerId: providerUserId,
      serviceId,
      bookingType,
      customerNote
    };

    if (scheduledLocal) {
      body.scheduledAt = new Date(
        scheduledLocal
      ).toISOString();
    }

    const data = await run(
      () => api.createBooking(body),
      "Booking created"
    );

    if (data) {
      setSelectedBooking(data.booking);
      setView("booking");
      loadBookings();
    }
  };

  const refreshBooking = async (bookingId) => {
    const data = await run(() =>
      api.getBooking(bookingId)
    );

    if (data) {
      setSelectedBooking(data.booking);
    }

    loadBookings();
  };

  const workingHours =
    providerProfile?.availability
      ?.workingHours || [];

  const bookingActions = (() => {
    if (!selectedBooking) return [];

    const id = selectedBooking._id;
    const status = selectedBooking.status;
    const paymentStatus =
      selectedBooking.paymentStatus;

    if (role === "provider") {
      return [
        status === "pending" && {
          label: "Accept booking",

          onClick: async () => {
            await run(
              () => api.acceptBooking(id),
              "Booking accepted"
            );

            refreshBooking(id);
          }
        },

        status === "pending" && {
          label: "Reject booking",

          onClick: async () => {
            await run(
              () => api.rejectBooking(id),
              "Booking rejected"
            );

            refreshBooking(id);
          }
        },

        selectedBooking.bookingType ===
          "diagnosis" &&
          status === "accepted" && {
            label: "Submit proposal",

            onClick: async () => {
              await run(
                () =>
                  api.proposeService(id, {
                    serviceId:
                      proposal.serviceId,
                    price: Number(
                      proposal.price
                    ),
                    providerNote:
                      proposal.providerNote
                  }),
                "Proposal sent"
              );

              refreshBooking(id);
            }
          },

        [
          "accepted",
          "customer_accepted"
        ].includes(status) &&
          paymentStatus === "paid" && {
            label: "Complete booking",

            onClick: async () => {
              await run(
                () =>
                  api.completeBooking(id),
                "Booking completed"
              );

              refreshBooking(id);
            }
          }
      ].filter(Boolean);
    }

    return [
      status === "service_proposed" && {
        label: "Accept proposal",

        onClick: async () => {
          await run(
            () => api.acceptProposal(id),
            "Proposal accepted"
          );

          refreshBooking(id);
        }
      },

      status === "service_proposed" && {
        label: "Reject proposal",

        onClick: async () => {
          await run(
            () => api.rejectProposal(id),
            "Proposal rejected"
          );

          refreshBooking(id);
        }
      },

      (
        (
          selectedBooking.bookingType ===
            "direct_service" &&
          status === "accepted"
        ) ||
        (
          selectedBooking.bookingType ===
            "diagnosis" &&
          status === "customer_accepted"
        )
      ) &&
        paymentStatus !== "paid" && {
          label: "Pay now",

          onClick: async () => {
            await run(
              () => api.payBooking(id),
              "Payment recorded"
            );

            refreshBooking(id);
          }
        },

      ![
        "completed",
        "rejected",
        "cancelled",
        "customer_rejected"
      ].includes(status) && {
        label: "Cancel booking",

        onClick: async () => {
          await run(
            () => api.cancelBooking(id),
            "Booking cancelled"
          );

          refreshBooking(id);
        }
      },

      status === "completed" && {
        label: "Submit review",

        onClick: async () => {
          await run(
            () =>
              api.createReview(id, {
                customerId,
                rating: Number(rating),
                comment
              }),
            "Review submitted"
          );

          refreshBooking(id);
        }
      }
    ].filter(Boolean);
  })();

  return (
    <div className="app-shell">

      {/* HEADER */}

      <header className="topbar">
        <div>
          <p className="eyebrow">
            Local services
          </p>

          <h1>Servora</h1>
        </div>

        <nav>
          <button
            className={
              role === "customer"
                ? "active"
                : ""
            }
            onClick={() => {
              setRole("customer");
              setView("browse");
              loadServices();
            }}
          >
            Customer
          </button>

          <button
            className={
              role === "provider"
                ? "active"
                : ""
            }
            onClick={() => {
              setRole("provider");
              setView("bookings");
              loadBookings(
                "provider",
                providerId
              );
            }}
          >
            Provider
          </button>

          <button
            onClick={() =>
              setView("setup")
            }
          >
            Setup
          </button>

          <button
            onClick={() => {
              setView("bookings");
              loadBookings(role);
            }}
          >
            Bookings
          </button>
        </nav>
      </header>

      {/* STATUS */}

      {(error || notice || loading) && (
        <div
          className={`banner ${
            error ? "error" : "ok"
          }`}
        >
          {loading
            ? "Working..."
            : error || notice}
        </div>
      )}

      {/* SETUP */}

      {view === "setup" && (
        <section className="panel">

          <h2>Session setup</h2>

          <p>
            Paste IDs from your database or from
            <code> npm run seed:demo </code>
            in the server folder.
          </p>

          <label>
            Customer ID

            <input
              value={customerId}
              onChange={(e) =>
                updateSession({
                  customerId:
                    e.target.value,
                  role: "customer"
                })
              }
            />
          </label>

          <label>
            Provider ID

            <input
              value={providerId}
              onChange={(e) =>
                updateSession({
                  providerId:
                    e.target.value,
                  role: "provider"
                })
              }
            />
          </label>

        </section>
      )}

      {/* CUSTOMER BROWSE */}

      {role === "customer" &&
        view === "browse" && (
          <section className="panel">

            <h2>Find nearby providers</h2>

            <div className="row">

              <select
                value={selectedServiceId}
                onChange={(e) =>
                  setSelectedServiceId(
                    e.target.value
                  )
                }
              >
                <option value="">
                  Select a service
                </option>

                {services.map(
                  (service) => (
                    <option
                      key={service._id}
                      value={service._id}
                    >
                      {service.category} —{" "}
                      {service.name}
                    </option>
                  )
                )}
              </select>

              <button
                onClick={searchProviders}
              >
                Find nearby providers
              </button>

            </div>

            {/* MAP */}

            {providers.length > 0 && (
              <div
                className="provider-map-section"
                style={{
                  marginTop: "24px"
                }}
              >

                <div
                  style={{
                    display: "flex",
                    justifyContent:
                      "space-between",
                    alignItems: "center",
                    marginBottom: "12px"
                  }}
                >
                  <div>
                    <h3
                      style={{
                        marginBottom: "4px"
                      }}
                    >
                      Providers near you
                    </h3>

                    <p
                      style={{
                        margin: 0,
                        opacity: 0.7
                      }}
                    >
                      Select a provider from
                      the map or list below.
                    </p>
                  </div>

                  <span>
                    {providers.length} provider
                    {providers.length !== 1
                      ? "s"
                      : ""}{" "}
                    found
                  </span>
                </div>

                <div
                  style={{
                    width: "100%",
                    height: "420px",
                    borderRadius: "14px",
                    overflow: "hidden",
                    border:
                      "1px solid #ddd"
                  }}
                >

                  <MapContainer
                    center={[
                      DEFAULT_LOCATION.latitude,
                      DEFAULT_LOCATION.longitude
                    ]}
                    zoom={12}
                    scrollWheelZoom={true}
                    style={{
                      width: "100%",
                      height: "100%"
                    }}
                  >

                    <TileLayer
                      attribution='&copy; OpenStreetMap contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    <MapController
                      providers={providers}
                    />

                    {/* CUSTOMER LOCATION */}

                    <Marker
                      position={[
                        DEFAULT_LOCATION.latitude,
                        DEFAULT_LOCATION.longitude
                      ]}
                    >
                      <Popup>
                        <strong>
                          Your location
                        </strong>
                        <br />
                        Search area:{" "}
                        {DEFAULT_LOCATION.radius}
                        km
                      </Popup>
                    </Marker>

                    {/* PROVIDER MARKERS */}

                    {providers.map(
                      (provider) => {
                        const coordinates =
                          getProviderCoordinates(
                            provider
                          );

                        if (!coordinates) {
                          return null;
                        }

                        const profile =
                          provider.providerProfile ||
                          {};

                        const businessName =
                          profile.businessName ||
                          provider.name ||
                          "Provider";

                        const ratingValue =
                          profile.rating
                            ?.average || 0;

                        const diagnosisFee =
                          profile.diagnosisFee;

                        return (
                          <Marker
                            key={
                              provider._id
                            }
                            position={[
                              coordinates.latitude,
                              coordinates.longitude
                            ]}
                          >

                            <Popup>

                              <div
                                style={{
                                  minWidth:
                                    "180px"
                                }}
                              >

                                <strong>
                                  {businessName}
                                </strong>

                                <p
                                  style={{
                                    margin:
                                      "6px 0"
                                  }}
                                >
                                  {provider.name}
                                </p>

                                <p
                                  style={{
                                    margin:
                                      "4px 0"
                                  }}
                                >
                                  ⭐{" "}
                                  {ratingValue}
                                </p>

                                <p
                                  style={{
                                    margin:
                                      "4px 0"
                                  }}
                                >
                                  Diagnosis:{" "}
                                  {formatMoney(
                                    diagnosisFee
                                  )}
                                </p>

                                <p
                                  style={{
                                    margin:
                                      "4px 0"
                                  }}
                                >
                                  {provider.isCurrentlyAvailable
                                    ? "🟢 Available now"
                                    : "🔴 Not available"}
                                </p>

                                <button
                                  onClick={() =>
                                    openProvider(
                                      provider._id
                                    )
                                  }
                                  style={{
                                    marginTop:
                                      "8px",
                                    width:
                                      "100%"
                                  }}
                                >
                                  View profile
                                </button>

                              </div>

                            </Popup>

                          </Marker>
                        );
                      }
                    )}

                  </MapContainer>

                </div>
              </div>
            )}

            {/* PROVIDER CARDS */}

            <div className="cards">

              {providers.map(
                (provider) => {

                  const profile =
                    provider.providerProfile ||
                    {};

                  return (
                    <article
                      key={provider._id}
                      className="card"
                    >

                      <h3>
                        {profile.businessName}
                      </h3>

                      <p>
                        {provider.name}
                      </p>

                      <p>
                        Rating{" "}
                        {profile.rating
                          ?.average || 0}{" "}
                        (
                        {profile.rating
                          ?.totalReviews || 0}
                        )
                      </p>

                      <p>
                        Diagnosis fee{" "}
                        {formatMoney(
                          profile.diagnosisFee
                        )}
                      </p>

                      <p>
                        {provider.isCurrentlyAvailable
                          ? "Available now"
                          : "Not available right now"}
                      </p>

                      <button
                        onClick={() =>
                          openProvider(
                            provider._id
                          )
                        }
                      >
                        View profile
                      </button>

                    </article>
                  );
                }
              )}

            </div>

            {providers.length === 0 && (
              <p>
                No nearby providers found.
                Try another service.
              </p>
            )}

          </section>
        )}

      {/* PROVIDER PROFILE */}

      {role === "customer" &&
        view === "provider" &&
        providerProfile && (
          <section className="panel">

            <button
              className="link"
              onClick={() =>
                setView("browse")
              }
            >
              Back to providers
            </button>

            <h2>
              {providerProfile.businessName}
            </h2>

            <p>
              {providerProfile.description}
            </p>

            <p>
              Experience:{" "}
              {providerProfile.experience} years
            </p>

            <p>
              Rating{" "}
              {providerProfile.rating
                ?.average || 0}{" "}
              (
              {providerProfile.rating
                ?.totalReviews || 0}{" "}
              reviews)
            </p>

            <p>
              Diagnosis fee{" "}
              {formatMoney(
                providerProfile.diagnosisFee
              )}
            </p>

            <p>
              Status:{" "}
              {providerProfile.availability
                ?.status}
            </p>

            <h3>Services</h3>

            <ul>
              {providerProfile.services.map(
                (item) => (
                  <li key={item._id}>
                    {item.service?.name}:{" "}
                    {formatMoney(item.price)}{" "}
                    ({item.priceType})
                  </li>
                )
              )}
            </ul>

            <h3>
              Working hours (Asia/Kolkata)
            </h3>

            <ul>
              {workingHours.map(
                (day) => (
                  <li key={day.day}>
                    {day.day}:{" "}
                    {day.isWorking
                      ? `${day.startTime}–${day.endTime}`
                      : "Off"}
                  </li>
                )
              )}
            </ul>

            <h3>
              Book this provider
            </h3>

            <div className="row">

              <select
                value={bookingType}
                onChange={(e) =>
                  setBookingType(
                    e.target.value
                  )
                }
              >
                <option value="diagnosis">
                  Book diagnosis
                </option>

                <option value="direct_service">
                  Direct service
                </option>
              </select>

              <select
                value={selectedServiceId}
                onChange={(e) =>
                  setSelectedServiceId(
                    e.target.value
                  )
                }
              >
                {providerProfile.services.map(
                  (item) => (
                    <option
                      key={
                        item.service._id
                      }
                      value={
                        item.service._id
                      }
                    >
                      {item.service.name}
                    </option>
                  )
                )}
              </select>

            </div>

            <label>
              Scheduled time
              (leave empty for immediate)

              <input
                type="datetime-local"
                value={scheduledLocal}
                onChange={(e) =>
                  setScheduledLocal(
                    e.target.value
                  )
                }
              />
            </label>

            <label>
              Note

              <textarea
                value={customerNote}
                onChange={(e) =>
                  setCustomerNote(
                    e.target.value
                  )
                }
              />
            </label>

            <button
              onClick={createBooking}
            >
              Create booking
            </button>

            <h3>Reviews</h3>

            {reviews.length === 0 && (
              <p>No reviews yet.</p>
            )}

            {reviews.map(
              (review) => (
                <p key={review._id}>
                  {review.rating}/5 —{" "}
                  {review.comment ||
                    "No comment"}
                </p>
              )
            )}

          </section>
        )}

      {/* BOOKINGS */}

      {view === "bookings" && (
        <section className="panel">

          <h2>
            {role === "customer"
              ? "My bookings"
              : "Incoming bookings"}
          </h2>

          {!activeUserId && (
            <p>
              Add your user ID in Setup.
            </p>
          )}

          <div className="cards">

            {bookings.map(
              (booking) => (
                <article
                  key={booking._id}
                  className="card"
                >

                  <h3>
                    {booking.service?.name ||
                      "Service"}
                  </h3>

                  <p>
                    Type:{" "}
                    {booking.bookingType}
                  </p>

                  <p>
                    Status:{" "}
                    {booking.status}
                  </p>

                  <p>
                    Payment:{" "}
                    {booking.paymentStatus}
                  </p>

                  <p>
                    Total:{" "}
                    {formatMoney(
                      booking.totalAmount
                    )}
                  </p>

                  <button
                    onClick={() => {
                      setSelectedBooking(
                        booking
                      );

                      setView("booking");

                      refreshBooking(
                        booking._id
                      );
                    }}
                  >
                    Open
                  </button>

                </article>
              )
            )}

          </div>

        </section>
      )}

      {/* BOOKING DETAIL */}

      {view === "booking" &&
        selectedBooking && (
          <section className="panel">

            <button
              className="link"
              onClick={() =>
                setView("bookings")
              }
            >
              Back to bookings
            </button>

            <h2>
              Booking detail
            </h2>

            <p>
              Type:{" "}
              {selectedBooking.bookingType}
            </p>

            <p>
              Status:{" "}
              {selectedBooking.status}
            </p>

            <p>
              Payment:{" "}
              {selectedBooking.paymentStatus}
            </p>

            <p>
              Diagnosis fee:{" "}
              {formatMoney(
                selectedBooking.diagnosisFee
              )}
            </p>

            <p>
              Service fee:{" "}
              {formatMoney(
                selectedBooking.serviceFee
              )}
            </p>

            <p>
              Total:{" "}
              {formatMoney(
                selectedBooking.totalAmount
              )}
            </p>

            <p>
              Commission:{" "}
              {formatMoney(
                selectedBooking.platformCommission
              )}
            </p>

            <p>
              Provider earnings:{" "}
              {formatMoney(
                selectedBooking.providerEarnings
              )}
            </p>

            {selectedBooking.scheduledAt && (
              <p>
                Scheduled:{" "}
                {toDateTimeLocalValue(
                  selectedBooking.scheduledAt
                )}
              </p>
            )}

            {selectedBooking.proposedService
              ?.service && (
              <p>
                Proposed:{" "}
                {selectedBooking
                  .proposedService.service
                  .name ||
                  selectedBooking
                    .proposedService.service}{" "}
                at{" "}
                {formatMoney(
                  selectedBooking
                    .proposedService.price
                )}
              </p>
            )}

            {selectedBooking.providerNote && (
              <p>
                Provider note:{" "}
                {selectedBooking.providerNote}
              </p>
            )}

            {role === "provider" &&
              selectedBooking.bookingType ===
                "diagnosis" &&
              selectedBooking.status ===
                "accepted" && (
                <div className="proposal-box">

                  <h3>
                    Submit diagnosis /
                    service proposal
                  </h3>

                  <input
                    placeholder="Service ID"
                    value={
                      proposal.serviceId
                    }
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        serviceId:
                          e.target.value
                      })
                    }
                  />

                  <input
                    placeholder="Price"
                    type="number"
                    value={
                      proposal.price
                    }
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        price:
                          e.target.value
                      })
                    }
                  />

                  <textarea
                    placeholder="Note"
                    value={
                      proposal.providerNote
                    }
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        providerNote:
                          e.target.value
                      })
                    }
                  />

                </div>
              )}

            {role === "customer" &&
              selectedBooking.status ===
                "completed" && (
                <div className="proposal-box">

                  <h3>Review</h3>

                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={rating}
                    onChange={(e) =>
                      setRating(
                        e.target.value
                      )
                    }
                  />

                  <textarea
                    value={comment}
                    onChange={(e) =>
                      setComment(
                        e.target.value
                      )
                    }
                  />

                </div>
              )}

            <div className="row wrap">

              {bookingActions.map(
                (action) => (
                  <button
                    key={action.label}
                    onClick={
                      action.onClick
                    }
                  >
                    {action.label}
                  </button>
                )
              )}

            </div>

          </section>
        )}

      {/* PROVIDER AVAILABILITY */}

      {role === "provider" &&
        view !== "setup" &&
        view !== "booking" && (
          <section className="panel">

            <h2>
              Availability
            </h2>

            <div className="row">

              <select
                value={
                  availabilityStatus
                }
                onChange={(e) =>
                  setAvailabilityStatus(
                    e.target.value
                  )
                }
              >
                <option value="available">
                  available
                </option>

                <option value="busy">
                  busy
                </option>

                <option value="offline">
                  offline
                </option>
              </select>

              <button
                onClick={async () => {
                  if (!providerId) {
                    setError(
                      "Set a provider ID in Setup first"
                    );
                    return;
                  }

                  await run(
                    () =>
                      api.updateAvailability(
                        providerId,
                        {
                          status:
                            availabilityStatus
                        }
                      ),
                    "Availability updated"
                  );
                }}
              >
                Update status
              </button>

              <button
                onClick={() =>
                  setView("bookings")
                }
              >
                View bookings
              </button>

            </div>

          </section>
        )}

    </div>
  );
}

export default App;