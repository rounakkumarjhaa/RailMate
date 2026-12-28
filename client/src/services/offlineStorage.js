// Offline Data Caching Engine (IndexedDB schema with localStorage fallback)
const DB_NAME = 'RailMate_Offline_SQLite_DB';
const DB_VERSION = 2;

class OfflineStorageEngine {
  constructor() {
    this.db = null;
    this.isReady = false;
    this.init();
  }

  init() {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        this.fallbackMemory = {};
        resolve(null);
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('pnr_cache')) {
          db.createObjectStore('pnr_cache', { keyPath: 'pnr' });
        }
        if (!db.objectStoreNames.contains('tickets_cache')) {
          db.createObjectStore('tickets_cache', { keyPath: 'pnr' });
        }
        if (!db.objectStoreNames.contains('schedules_cache')) {
          db.createObjectStore('schedules_cache', { keyPath: 'trainNumber' });
        }
        if (!db.objectStoreNames.contains('checklist_cache')) {
          db.createObjectStore('checklist_cache', { keyPath: 'destinationId' });
        }
        if (!db.objectStoreNames.contains('settings_cache')) {
          db.createObjectStore('settings_cache', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('saved_journeys')) {
          db.createObjectStore('saved_journeys', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('notifications_cache')) {
          db.createObjectStore('notifications_cache', { keyPath: 'id' });
        }
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        this.isReady = true;
        this.seedInitialOfflineDefaults();
        resolve(this.db);
      };

      request.onerror = () => {
        console.warn('IndexedDB unavailable, falling back to localStorage');
        resolve(null);
      };
    });
  }

  seedInitialOfflineDefaults() {
    this.setCachedPnr('2849102941', {
      pnr: '2849102941',
      trainNumber: '12952',
      trainName: 'New Delhi - Mumbai Central Tejas Rajdhani Express',
      fromStation: { code: 'NDLS', name: 'New Delhi' },
      toStation: { code: 'MMCT', name: 'Mumbai Central' },
      dateOfJourney: 'Sample Preview',
      journeyClass: '3A',
      quota: 'GN',
      chartingStatus: 'SAMPLE PREVIEW',
      platformNumber: '1',
      confirmationProbability: 100,
      isDemoMode: true,
      cachedAt: new Date().toISOString(),
      passengers: [
        { number: 1, name: 'Sample Passenger 1', bookingStatus: 'CNF/B4/21', currentStatus: 'CNF/B4/21', coach: 'B4', berthNumber: 21, berthType: 'Lower' },
      ],
    });
  }

  async set(storeName, data) {
    const fallbackKey = `${storeName}_${data.pnr || data.trainNumber || data.destinationId || data.id || data.key || 'item'}`;
    if (!this.db) {
      try {
        localStorage.setItem(fallbackKey, JSON.stringify(data));
      } catch {}
      return true;
    }
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction([storeName], 'readwrite');
        tx.objectStore(storeName).put(data);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async get(storeName, key) {
    if (!this.db) {
      try {
        const val = localStorage.getItem(`${storeName}_${key}`);
        return val ? JSON.parse(val) : null;
      } catch {
        return null;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction([storeName], 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async delete(storeName, key) {
    if (!this.db) {
      try {
        localStorage.removeItem(`${storeName}_${key}`);
      } catch {}
      return true;
    }
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction([storeName], 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async getAll(storeName) {
    if (!this.db) {
      try {
        const prefix = `${storeName}_`;
        const items = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) {
            items.push(JSON.parse(localStorage.getItem(k)));
          }
        }
        return items;
      } catch {
        return [];
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction([storeName], 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  // PNR cache
  async setCachedPnr(pnr, data) {
    return this.set('pnr_cache', { ...data, pnr, cachedAt: new Date().toISOString() });
  }

  async getCachedPnr(pnr) {
    return this.get('pnr_cache', pnr);
  }

  // Offline test tickets
  async saveOfflineTicket(ticket) {
    return this.set('tickets_cache', { ...ticket, savedAt: new Date().toISOString() });
  }

  async getOfflineTickets() {
    return this.getAll('tickets_cache');
  }

  // Train schedules
  async cacheTrainSchedule(trainNumber, scheduleData) {
    return this.set('schedules_cache', { trainNumber, ...scheduleData, cachedAt: new Date().toISOString() });
  }

  async getCachedTrainSchedule(trainNumber) {
    return this.get('schedules_cache', trainNumber);
  }

  // Travel checklists
  async saveChecklist(destinationId, checkedItems) {
    return this.set('checklist_cache', { destinationId, checkedItems, updatedAt: new Date().toISOString() });
  }

  async getChecklist(destinationId) {
    const res = await this.get('checklist_cache', destinationId);
    return res ? res.checkedItems : [];
  }

  // Saved journeys
  async saveJourney(journey) {
    const id = journey.id || `jrn_${journey.trainNumber}_${Date.now()}`;
    return this.set('saved_journeys', { ...journey, id, savedAt: journey.savedAt || new Date().toISOString() });
  }

  async getSavedJourneys() {
    const list = await this.getAll('saved_journeys');
    return list.sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0));
  }

  async removeSavedJourney(id) {
    return this.delete('saved_journeys', id);
  }

  // Notifications
  async saveNotification(notification) {
    const id = notification.id || `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    return this.set('notifications_cache', { ...notification, id, createdAt: notification.createdAt || new Date().toISOString() });
  }

  async getNotifications() {
    const list = await this.getAll('notifications_cache');
    return list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  async deleteNotification(id) {
    return this.delete('notifications_cache', id);
  }

  async getCacheStats() {
    const [pnrs, tickets, schedules, journeys, notifications] = await Promise.all([
      this.getAll('pnr_cache'),
      this.getAll('tickets_cache'),
      this.getAll('schedules_cache'),
      this.getAll('saved_journeys'),
      this.getAll('notifications_cache'),
    ]);
    return {
      pnrs: pnrs.length,
      tickets: tickets.length,
      schedules: schedules.length,
      journeys: journeys.length,
      notifications: notifications.length,
    };
  }
}

export const offlineStorage = new OfflineStorageEngine();
