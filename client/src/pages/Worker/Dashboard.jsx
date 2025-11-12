import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../../config";
import { io } from "socket.io-client";

const socket = io(API_BASE_URL.replace("/api", "")); // 🔌 connect to backend socket

export default function WorkerDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState([]);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ skills: "", charge: "" });

  const [activeTab, setActiveTab] = useState("dashboard"); // "dashboard" | "bookings"

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login/worker");
      return;
    }

    // Load worker data
    fetch(`${API_BASE_URL}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.ok) {
          setUser(data.user);
          setAvailable(data.user.available);
          setEditForm({
            skills: data.user.skills?.join(", ") || "",
            charge: data.user.charge || "",
          });
          fetchBookings(token);
        } else navigate("/login/worker");
      })
      .catch(() => navigate("/login/worker"))
      .finally(() => setLoading(false));

    // ✅ Listen for live updates
    socket.on("bookingCreated", (newBooking) => {
      // Only add booking if it's for this worker
      if (newBooking.workerId === user?._id) {
        setBookings((prev) => [newBooking, ...prev]);
      }
    });

    socket.on("bookingUpdated", (update) => {
      setBookings((prev) =>
        prev.map((b) =>
          b._id === update.id
            ? { ...b, status: update.status, amount: update.amount ?? b.amount }
            : b
        )
      );
    });

    return () => {
      socket.off("bookingCreated");
      socket.off("bookingUpdated");
    };
  }, [navigate, user?._id]);

  async function fetchBookings(token) {
    try {
      const res = await fetch(`${API_BASE_URL}/bookings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.ok) setBookings(data.bookings);
    } catch (err) {
      console.error("Error loading bookings:", err);
    }
  }

  async function toggleAvailability() {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`${API_BASE_URL}/worker/toggle-availability`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ available: !available }),
      });

      const data = await res.json();
      if (data.ok) {
        setAvailable(data.available);

        // 🔌 Emit socket event to all dashboards (household side will listen)
        socket.emit("workerAvailabilityChanged", {
          workerId: user._id,
          available: data.available,
        });
      }
    } catch (err) {
      console.error("Error updating availability:", err);
    }
  }


  async function handleProfileSave(e) {
    e.preventDefault();
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`${API_BASE_URL}/me`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          skills: editForm.skills,
          charge: editForm.charge,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setUser(data.user);
        setEditing(false);
        alert("✅ Profile updated successfully!");
      }
    } catch (err) {
      console.error("Profile update failed:", err);
    }
  }

  async function handleAccept(id) {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`${API_BASE_URL}/bookings/${id}/accept`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.ok) {
        alert("✅ Booking accepted!");
        fetchBookings(token);
      } else alert("❌ " + data.error);
    } catch (err) {
      console.error(err);
      alert("⚠️ Error accepting booking");
    }
  }

  async function handleComplete(id) {
    const token = localStorage.getItem("token");
    const amount = prompt("Enter final payment amount (₹):", "500");
    if (!amount) return;

    try {
      const res = await fetch(`${API_BASE_URL}/bookings/${id}/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ paymentAmount: amount }),
      });
      const data = await res.json();
      if (data.ok) {
        alert("✅ Booking marked as completed!");
        fetchBookings(token);
      } else {
        alert("❌ Failed: " + data.error);
      }
    } catch (err) {
      console.error(err);
      alert("⚠️ Error completing booking");
    }
  }

  function handleLogout() {
    localStorage.removeItem("token");
    navigate("/");
  }

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f172a] text-white text-xl">
        Loading dashboard...
      </div>
    );

  return (
    <div className="min-h-screen w-screen flex bg-gradient-to-br from-[#0f172a] via-[#1e1b4b] to-[#312e81] text-white font-[Poppins] overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-white/10 backdrop-blur-md p-6 flex flex-col justify-between shadow-2xl border-r border-white/10">
        <div>
          <h2 className="text-2xl font-bold text-indigo-400 mb-8 text-center">
            🌹 RozKaam
          </h2>
          <nav className="space-y-4">
            <button
              onClick={() => setActiveTab("dashboard")}
              className={`block w-full text-left px-2 py-1 rounded ${
                activeTab === "dashboard"
                  ? "bg-indigo-600 text-white"
                  : "hover:text-indigo-400"
              }`}
            >
              🏠 Dashboard
            </button>
            <button
              onClick={() => setActiveTab("bookings")}
              className={`block w-full text-left px-2 py-1 rounded ${
                activeTab === "bookings"
                  ? "bg-indigo-600 text-white"
                  : "hover:text-indigo-400"
              }`}
            >
              📅 My Bookings
            </button>
            <button
              onClick={() => setEditing(true)}
              className="block w-full text-left hover:text-indigo-400 transition"
            >
              ⚙️ Edit Profile
            </button>
          </nav>
        </div>
        <button
          onClick={handleLogout}
          className="bg-red-500 hover:bg-red-400 py-2 rounded-lg mt-8 font-semibold"
        >
          Logout
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-10 overflow-y-auto min-h-screen w-full">
        <header className="flex justify-between items-center mb-10">
          <h1 className="text-3xl font-bold text-indigo-300">
            Welcome back, {user?.name || "Worker"} 👋
          </h1>
          <div className="flex items-center gap-3">
            <span
              className={`px-3 py-1 rounded-full text-sm ${
                available ? "bg-green-600" : "bg-gray-600"
              }`}
            >
              {available ? "Available" : "Unavailable"}
            </span>
            <button
              onClick={toggleAvailability}
              className={`px-4 py-2 rounded-lg font-semibold ${
                available
                  ? "bg-gray-700 hover:bg-gray-600"
                  : "bg-green-500 hover:bg-green-400 text-gray-900"
              }`}
            >
              {available ? "Set Unavailable" : "Go Online"}
            </button>
          </div>
        </header>

        {/* Conditional Views */}
        {activeTab === "dashboard" ? (
          // 🧾 Profile Section
          <section className="bg-white/10 p-6 rounded-xl backdrop-blur-md shadow-lg max-w-3xl mx-auto mb-10">
            <h2 className="text-2xl font-semibold mb-4 text-indigo-300">
              👷 Profile Details
            </h2>
            <div className="grid grid-cols-2 gap-4 text-gray-200">
              <p>
                <strong>Name:</strong> {user.name}
              </p>
              <p>
                <strong>Email:</strong> {user.email}
              </p>
              <p>
                <strong>Location:</strong> {user.location}
              </p>
              <p>
                <strong>Pincode:</strong> {user.pincode}
              </p>
              <p>
                <strong>Skills:</strong> {user.skills?.join(", ")}
              </p>
              <p>
                <strong>Charge:</strong> ₹{user.charge}/hour
              </p>
            </div>
          </section>
        ) : (
          // 📅 My Bookings Section
          <section className="bg-white/10 p-6 rounded-xl backdrop-blur-md shadow-lg max-w-3xl mx-auto">
            <h2 className="text-2xl font-semibold mb-4 text-indigo-300">
              📅 My Bookings
            </h2>
            {bookings.length === 0 ? (
              <p className="text-gray-300">
                No bookings yet. When households hire you, they’ll appear here.
              </p>
            ) : (
              <ul className="space-y-4">
                {bookings.map((b) => (
                  <li
                    key={b._id}
                    className="bg-gray-800/40 p-4 rounded-lg shadow flex justify-between items-center"
                  >
                    <div>
                      <p className="text-lg font-semibold text-indigo-300">
                        {b.skill}
                      </p>
                      <p className="text-sm text-gray-300">
                        👤 Household: {b.householdId?.name}
                      </p>
                      <p className="text-sm text-gray-300">
                        Status: <span className="capitalize">{b.status}</span>
                      </p>
                      <p className="text-sm text-gray-300">
                        Amount: ₹{b.amount}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {b.status === "requested" && (
                        <button
                          onClick={() => handleAccept(b._id)}
                          className="bg-green-600 hover:bg-green-500 px-3 py-1 rounded-lg font-semibold"
                        >
                          Accept
                        </button>
                      )}
                      {b.status === "hired" && (
                        <button
                          onClick={() => handleComplete(b._id)}
                          className="bg-blue-600 hover:bg-blue-500 px-3 py-1 rounded-lg font-semibold"
                        >
                          Mark Completed
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      {/* Edit Profile Modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-[#1e1b4b] p-8 rounded-xl shadow-2xl w-full max-w-md text-white">
            <h2 className="text-2xl font-semibold mb-4 text-indigo-300">
              ✏️ Edit Profile
            </h2>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div>
                <label className="block mb-1">Skills (comma separated)</label>
                <input
                  type="text"
                  value={editForm.skills}
                  onChange={(e) =>
                    setEditForm({ ...editForm, skills: e.target.value })
                  }
                  className="w-full p-2 rounded bg-gray-800 focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block mb-1">Hourly Charge (₹)</label>
                <input
                  type="number"
                  value={editForm.charge}
                  onChange={(e) =>
                    setEditForm({ ...editForm, charge: e.target.value })
                  }
                  className="w-full p-2 rounded bg-gray-800 focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-4 mt-4">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 bg-gray-600 rounded hover:bg-gray-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
