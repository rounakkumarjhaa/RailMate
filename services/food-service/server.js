import express from 'express';
import cors from 'cors';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile, SERVICE_PORTS } from '../shared/config.js';
import { createLogger, requestLogger } from '../shared/logger.js';
import { attachRequestId, securityHeaders, buildCorsOptions } from '../shared/security.js';
import { notFoundHandler, errorHandler } from '../shared/errors.js';
import { buildHealthPayload } from '../shared/response.js';
import { cleanString, parseNonNegativeNumber } from '../shared/validate.js';

loadEnvFile();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logger = createLogger('food-service');

const app = express();
const PORT = process.env.PORT || SERVICE_PORTS.food;

app.use(attachRequestId);
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '512kb' }));
app.use(requestLogger(logger));

// Initialize SQLite database for food ordering
const dbPath = process.env.FOOD_DB_PATH || path.join(__dirname, 'food.sqlite');
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS food_orders (
    id TEXT PRIMARY KEY,
    pnr TEXT NOT NULL,
    train_number TEXT NOT NULL,
    station_code TEXT NOT NULL,
    station_name TEXT NOT NULL,
    restaurant_name TEXT NOT NULL,
    items_json TEXT NOT NULL,
    total_amount REAL NOT NULL,
    delivery_status TEXT NOT NULL,
    coach_berth TEXT NOT NULL,
    customer_phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_food_orders_pnr ON food_orders(pnr);
  CREATE INDEX IF NOT EXISTS idx_food_orders_station ON food_orders(station_code);
`);

// Station restaurant partners & menus (Zomato / IRCTC e-Catering verified)
const RESTAURANT_CATALOG = [
  {
    id: 'rest_haldiram_kota',
    stationCode: 'KOTA',
    stationName: 'Kota Junction',
    name: "Haldiram's Sweets & Thali",
    rating: 4.6,
    deliveryTimeMins: 25,
    minOrder: 150,
    cuisine: 'North Indian, Pure Veg, Sweets',
    image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
    badge: 'IRCTC Approved',
    menu: [
      { id: 'm1', name: 'Executive Maharaja Veg Thali', price: 280, veg: true, desc: 'Paneer Butter Masala, Dal Makhani, Jeera Rice, 3 Butter Rotis, Gulab Jamun, Raita & Pickle' },
      { id: 'm2', name: 'Chole Bhature Platter (2 Pcs)', price: 160, veg: true, desc: 'Puffed bhature with Amritsari spicy chole, onion salad & pickle' },
      { id: 'm3', name: 'Dal Khichdi & Dahi Combo', price: 180, veg: true, desc: 'Homestyle comforting moong dal khichdi served with spiced curd & papad' },
      { id: 'm4', name: 'Jain Special Dal Tadka & Jeera Rice', price: 210, veg: true, desc: 'Prepared strictly without onion or garlic as per Jain culinary standards' },
      { id: 'm5', name: 'Gulab Jamun (2 pcs in hot syrup)', price: 70, veg: true, desc: 'Soft khoya dumplings soaked in fragrant cardamom sugar syrup' },
      { id: 'm6', name: 'Masala Chaas / Lassi Bottle (300ml)', price: 50, veg: true, desc: 'Chilled spiced buttermilk with roasted cumin and mint' }
    ]
  },
  {
    id: 'rest_dominos_kota',
    stationCode: 'KOTA',
    stationName: 'Kota Junction',
    name: "Domino's Train Express",
    rating: 4.4,
    deliveryTimeMins: 20,
    minOrder: 200,
    cuisine: 'Pizza, Fast Food, Italian',
    image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80',
    badge: 'Hot at Coach Door',
    menu: [
      { id: 'm7', name: 'Peppy Paneer Medium Pizza', price: 349, veg: true, desc: 'Crisp capsicum, red paprika, spiced paneer chunks with liquid cheese' },
      { id: 'm8', name: 'Chicken Golden Delight Medium', price: 429, veg: false, desc: 'Double barbecue chicken, golden corn, extra cheese' },
      { id: 'm9', name: 'Garlic Breadsticks with Cheesy Dip', price: 139, veg: true, desc: 'Freshly baked buttery garlic loaf with creamy jalapeno dip' }
    ]
  },
  {
    id: 'rest_behrouz_rtm',
    stationCode: 'RTM',
    stationName: 'Ratlam Junction',
    name: 'Behrouz Royal Biryani',
    rating: 4.7,
    deliveryTimeMins: 30,
    minOrder: 250,
    cuisine: 'Mughlai, Dum Biryani, Kebabs',
    image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
    badge: 'Zomato Gold Partner',
    menu: [
      { id: 'm10', name: 'Dum Gosht Mutton Biryani (Boneless)', price: 480, veg: false, desc: 'Tender marinated lamb slow-cooked with aged basmati rice and saffron' },
      { id: 'm11', name: 'Subz-e-Biryani Royal Veg', price: 320, veg: true, desc: 'Exotic vegetables and paneer infused with whole royal spices' },
      { id: 'm12', name: 'Murgh Tikka Kebab (6 pcs)', price: 310, veg: false, desc: 'Smoky tandoori chicken skewers with mint dip and lachha onion' }
    ]
  },
  {
    id: 'rest_saravana_mas',
    stationCode: 'MAS',
    stationName: 'Chennai Central',
    name: 'Saravana Bhavan Grand',
    rating: 4.8,
    deliveryTimeMins: 15,
    minOrder: 120,
    cuisine: 'South Indian, Filter Coffee',
    image: 'https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?auto=format&fit=crop&w=600&q=80',
    badge: 'Legendary Station Outlet',
    menu: [
      { id: 'm13', name: 'Special Ghee Masala Dosa', price: 140, veg: true, desc: 'Crispy fermented crepe roasted with pure desi ghee & potato filling' },
      { id: 'm14', name: 'Idli Vada Combo (2 Idli + 1 Medu Vada)', price: 95, veg: true, desc: 'Steamed fluffy rice cakes with crunchy lentil donut & 3 varieties of chutneys' },
      { id: 'm15', name: 'Traditional Filter Kaapi (Flask)', price: 45, veg: true, desc: 'Authentic chicory blend frothy South Indian filter coffee in thermos cup' }
    ]
  }
];

// Routes
app.get('/health', (_req, res) => {
  res.json(
    buildHealthPayload('food-service', PORT, {
      catalogRestaurants: RESTAURANT_CATALOG.length,
      mode: 'curated_test_orders',
    })
  );
});

// List restaurants for a station
app.get('/restaurants', (req, res) => {
  const stationCode = cleanString(String(req.query.stationCode || 'KOTA'), 10).toUpperCase();
  const filtered = RESTAURANT_CATALOG.filter((r) => r.stationCode === stationCode);
  res.json({
    success: true,
    source: 'curated_catalog',
    stationCode,
    exactStationMatch: filtered.length > 0,
    restaurants: filtered.length > 0 ? filtered : RESTAURANT_CATALOG,
  });
});

// Single restaurant details and menu
app.get('/restaurant/:id', (req, res) => {
  const rest = RESTAURANT_CATALOG.find((r) => r.id === req.params.id);
  if (!rest) {
    return res.status(404).json({ success: false, error: 'Restaurant not found.', code: 'RESTAURANT_NOT_FOUND' });
  }
  res.json({ success: true, source: 'curated_catalog', restaurant: rest });
});

// List recent food orders (optionally filtered by PNR)
app.get('/orders', (req, res) => {
  const pnr = cleanString(String(req.query.pnr || ''), 12);
  const rows = pnr
    ? db.prepare('SELECT * FROM food_orders WHERE pnr = ? ORDER BY created_at DESC LIMIT 30').all(pnr)
    : db.prepare('SELECT * FROM food_orders ORDER BY created_at DESC LIMIT 30').all();
  res.json({
    success: true,
    testMode: true,
    orders: rows.map((row) => ({
      ...row,
      items: JSON.parse(row.items_json),
    })),
  });
});

// Place order (safe test mode)
app.post('/order', (req, res) => {
  try {
    const body = req.body || {};
    const pnr = cleanString(String(body.pnr || ''), 12);
    const trainNumber = cleanString(String(body.trainNumber || ''), 10);
    const stationCode = cleanString(String(body.stationCode || 'KOTA'), 10).toUpperCase();
    const stationName = cleanString(String(body.stationName || stationCode), 80);
    const restaurantName = cleanString(String(body.restaurantName || ''), 100);
    const items = Array.isArray(body.items) ? body.items : [];
    const totalAmount = parseNonNegativeNumber(body.totalAmount, 0, { min: 1, max: 50000 });
    const coachBerth = cleanString(String(body.coachBerth || ''), 60);
    const customerPhone = cleanString(String(body.customerPhone || ''), 24);

    if (!pnr || !trainNumber || !restaurantName || items.length === 0 || !coachBerth) {
      return res.status(400).json({
        success: false,
        error: 'pnr, trainNumber, restaurantName, non-empty items, and coachBerth are required.',
        code: 'INVALID_FOOD_ORDER',
      });
    }

    const orderId = 'ORD_' + crypto.randomInt(100000, 1000000);

    db.prepare(`
      INSERT INTO food_orders (
        id, pnr, train_number, station_code, station_name,
        restaurant_name, items_json, total_amount, delivery_status,
        coach_berth, customer_phone
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      pnr,
      trainNumber,
      stationCode,
      stationName,
      restaurantName,
      JSON.stringify(items),
      totalAmount,
      'TEST_ORDER_PLACED',
      coachBerth,
      customerPhone
    );

    res.status(201).json({
      success: true,
      testMode: true,
      message: `Test food order recorded for ${stationName} (${coachBerth}). No real restaurant order was sent.`,
      order: {
        orderId,
        pnr,
        trainNumber,
        stationCode,
        stationName,
        restaurantName,
        coachBerth,
        totalAmount,
        items,
        status: 'TEST_ORDER_PLACED',
        deliveryCode: crypto.randomInt(1000, 10000),
      },
    });
  } catch (err) {
    logger.error('food_order_failed', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to place food order', code: 'FOOD_ORDER_ERROR' });
  }
});

// Track Order status (returns real 404 if order does not exist)
app.get('/order/:orderId', (req, res) => {
  try {
    const order = db.prepare('SELECT * FROM food_orders WHERE id = ?').get(req.params.orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: `Food order ${req.params.orderId} not found.`,
        code: 'ORDER_NOT_FOUND',
      });
    }

    res.json({
      success: true,
      testMode: true,
      order: {
        ...order,
        items: JSON.parse(order.items_json),
        statusStages: [
          { title: 'Test Order Recorded', time: 'Created', done: true },
          { title: 'Kitchen Prep (Simulated)', time: 'Pending', done: false },
          { title: 'Platform Handover (Simulated)', time: 'Pending', done: false },
        ],
      },
    });
  } catch (err) {
    logger.error('track_food_order_failed', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to fetch order status', code: 'FOOD_LOOKUP_ERROR' });
  }
});

app.use(notFoundHandler);
app.use(errorHandler(logger));

app.listen(PORT, () => {
  logger.info('service_started', { port: PORT });
});
