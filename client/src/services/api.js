import { offlineStorage } from './offlineStorage';

const API_BASE = '/api';

export function getAuthToken() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem('railmate_auth_token') : null;
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token) localStorage.setItem('railmate_auth_token', token);
    else localStorage.removeItem('railmate_auth_token');
  } catch {}
}

function authHeaders(extra = {}) {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export const api = {
  // System Health
  async getHealth() {
    try {
      const res = await fetch(`${API_BASE}/health`);
      return await res.json();
    } catch (e) {
      return { overallStatus: 'OFFLINE_MODE', error: e.message };
    }
  },

  // Auth
  async login(emailOrPhone, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrPhone, password })
    });
    return await res.json();
  },

  async sendOtp(phone) {
    const res = await fetch(`${API_BASE}/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone })
    });
    return await res.json();
  },

  async verifyOtp(phone, otp) {
    const res = await fetch(`${API_BASE}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp })
    });
    return await res.json();
  },

  async register(name, email, phone, password) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, phone, password })
    });
    return await res.json();
  },

  async getCurrentUser() {
    const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders() });
    return await res.json();
  },

  async updateProfile(userId, name) {
    const res = await fetch(`${API_BASE}/auth/profile/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ name }),
    });
    return await res.json();
  },

  async savePassenger(passenger) {
    const res = await fetch(`${API_BASE}/auth/passengers`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(passenger),
    });
    return await res.json();
  },

  async deletePassenger(passengerId) {
    const res = await fetch(`${API_BASE}/auth/passengers/${encodeURIComponent(passengerId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    return await res.json();
  },

  // Railway & Where Is My Train
  async getStations(query = '') {
    try {
      const res = await fetch(`${API_BASE}/railway/stations?q=${encodeURIComponent(query)}`);
      return await res.json();
    } catch (e) {
      return { stations: [] };
    }
  },

  async getStationDetails(code) {
    try {
      const res = await fetch(`${API_BASE}/railway/stations/${encodeURIComponent(code)}`);
      return await res.json();
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async searchTrains(from, to, date) {
    try {
      const res = await fetch(`${API_BASE}/railway/search-trains?from=${from}&to=${to}&date=${date || ''}`);
      return await res.json();
    } catch (e) {
      return { success: false, trains: [] };
    }
  },

  async getLiveTrainStatus(trainNumber) {
    try {
      const res = await fetch(`${API_BASE}/railway/live-status/${trainNumber}`);
      const data = await res.json();
      if (data.success) {
        await offlineStorage.cacheTrainSchedule(trainNumber, data);
      }
      return data;
    } catch (e) {
      // Offline fallback
      const cached = await offlineStorage.getCachedTrainSchedule(trainNumber);
      if (cached) return { ...cached, isOfflineData: true };
      throw e;
    }
  },

  async searchTrainsCatalog(query = '') {
    try {
      const res = await fetch(`${API_BASE}/railway/trains?q=${encodeURIComponent(query)}`);
      return await res.json();
    } catch (e) {
      return { success: false, trains: [] };
    }
  },

  async getTrainRoute(trainNumber) {
    try {
      const res = await fetch(`${API_BASE}/railway/train-route/${encodeURIComponent(trainNumber)}`);
      return await res.json();
    } catch (e) {
      return { success: false, route: [] };
    }
  },

  async getPnrStatus(pnrNumber) {
    try {
      const res = await fetch(`${API_BASE}/railway/pnr/${pnrNumber}`);
      const data = await res.json();
      if (data.success) {
        await offlineStorage.setCachedPnr(pnrNumber, data);
      }
      return data;
    } catch (e) {
      // Offline fallback from local SQLite cache
      const cached = await offlineStorage.getCachedPnr(pnrNumber);
      if (cached) return { ...cached, isOfflineData: true };
      throw e;
    }
  },

  // Booking & Probability
  async predictProbability(wlNumber, bookingClass, daysUntilJourney, quota) {
    const res = await fetch(`${API_BASE}/booking/predict-probability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wlNumber, bookingClass, daysUntilJourney, quota })
    });
    return await res.json();
  },

  async createBooking(bookingData) {
    const res = await fetch(`${API_BASE}/booking/create-booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bookingData)
    });
    return await res.json();
  },

  async verifyUpiPayment(bookingId, upiRefNo, paymentMethod) {
    const res = await fetch(`${API_BASE}/booking/upi/verify-payment`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ bookingId, upiRefNo, paymentMethod })
    });
    const data = await res.json();
    if (data.success && data.ticket) {
      await offlineStorage.saveOfflineTicket(data.ticket);
    }
    return data;
  },

  async getUserBookings(userId) {
    try {
      const res = await fetch(`${API_BASE}/booking/user-bookings/${encodeURIComponent(userId)}`, {
        headers: authHeaders(),
      });
      return await res.json();
    } catch (e) {
      return { success: false, bookings: [], error: e.message };
    }
  },

  async cancelBooking(bookingId) {
    const res = await fetch(`${API_BASE}/booking/cancel/${encodeURIComponent(bookingId)}`, {
      method: 'POST',
      headers: authHeaders(),
    });
    return await res.json();
  },

  // Food Ordering
  async getStationRestaurants(stationCode) {
    const res = await fetch(`${API_BASE}/food/restaurants?stationCode=${stationCode || 'KOTA'}`);
    return await res.json();
  },

  async placeFoodOrder(orderData) {
    const res = await fetch(`${API_BASE}/food/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData)
    });
    return await res.json();
  },

  async trackFoodOrder(orderId) {
    const res = await fetch(`${API_BASE}/food/order/${encodeURIComponent(orderId)}`);
    return await res.json();
  },

  async getFoodOrders(pnr = '') {
    try {
      const qs = pnr ? `?pnr=${encodeURIComponent(pnr)}` : '';
      const res = await fetch(`${API_BASE}/food/orders${qs}`);
      return await res.json();
    } catch (e) {
      return { success: false, orders: [] };
    }
  },

  // Destinations & Google Places
  async getFeaturedDestinations(query = '', category = '') {
    const params = new URLSearchParams();
    if (query) params.append('q', query);
    if (category && category !== 'all') params.append('category', category);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/destinations/featured-destinations${queryString}`);
    return await res.json();
  },

  async getDestination(id) {
    const res = await fetch(`${API_BASE}/destinations/destination/${id}`);
    return await res.json();
  },

  async searchGooglePlaces(query, stationCode) {
    const res = await fetch(`${API_BASE}/destinations/google-places-search?query=${encodeURIComponent(query)}&stationCode=${stationCode || 'NDLS'}`);
    return await res.json();
  },

  async getPlacesToVisit(query = '', destinationId = '', city = '') {
    const params = new URLSearchParams();
    if (query) params.append('q', query);
    if (destinationId && destinationId !== 'all') params.append('destination', destinationId);
    if (city) params.append('city', city);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/destinations/places-to-visit${queryString}`);
    return await res.json();
  },

  async getNearbyFamousPlaces(stationCode = '', maxDistanceKm = null, query = '', category = '', sortBy = 'distance') {
    const params = new URLSearchParams();
    if (stationCode && stationCode !== 'ALL') params.append('stationCode', stationCode);
    if (maxDistanceKm) params.append('maxDistanceKm', String(maxDistanceKm));
    if (query) params.append('q', query);
    if (category && category !== 'all') params.append('category', category);
    if (sortBy) params.append('sortBy', sortBy);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/destinations/nearby-places${queryString}`);
    return await res.json();
  },

  // Journey Sharing & Safety SOS
  async shareJourney(journeyData) {
    const res = await fetch(`${API_BASE}/journey/share-journey`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(journeyData)
    });
    return await res.json();
  },

  async getLiveJourney(token) {
    const res = await fetch(`${API_BASE}/journey/live/${token}`);
    return await res.json();
  },

  async triggerEmergencySos(shareToken, locationDesc) {
    const res = await fetch(`${API_BASE}/journey/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shareToken, locationDesc })
    });
    return await res.json();
  },

  async getEmergencyContacts() {
    try {
      const res = await fetch(`${API_BASE}/journey/emergency-contacts`);
      return await res.json();
    } catch {
      return { success: false, contacts: [] };
    }
  },

  // Voice AI, ChatGPT & Google Gemini API
  async processVoiceQuery(query, languageCode, preferredModel = 'chatgpt') {
    const res = await fetch(`${API_BASE}/voice-ai/process-query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, languageCode, preferredModel })
    });
    return await res.json();
  },

  async askAiChat(prompt, languageCode) {
    const res = await fetch(`${API_BASE}/voice-ai/chat-assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, languageCode })
    });
    return await res.json();
  },

  async askGeminiChat(prompt, languageCode) {
    return this.askAiChat(prompt, languageCode);
  },

  async getSupportedLanguages() {
    const res = await fetch(`${API_BASE}/voice-ai/supported-languages`);
    return await res.json();
  }
};
