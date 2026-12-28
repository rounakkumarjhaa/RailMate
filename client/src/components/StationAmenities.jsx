import React, { useState, useEffect } from 'react';
import { Building, MapPin, Search, Star, Train, Wifi, Coffee, Luggage, Accessibility, ShieldCheck, ExternalLink } from 'lucide-react';
import { api } from '../services/api';
import DataSourceBadge from './ui/DataSourceBadge';
import SkeletonCard from './ui/SkeletonCard';

const FEATURED_STATIONS = [
  { code: 'NDLS', label: 'New Delhi' },
  { code: 'MMCT', label: 'Mumbai Central' },
  { code: 'HWH', label: 'Howrah Jn' },
  { code: 'MAS', label: 'Chennai Central' },
  { code: 'SBC', label: 'KSR Bengaluru' },
  { code: 'BSB', label: 'Varanasi Jn' },
  { code: 'JP', label: 'Jaipur Jn' },
  { code: 'KOTA', label: 'Kota Jn' },
  { code: 'PNBE', label: 'Patna Jn' },
];

export default function StationAmenities() {
  const [query, setQuery] = useState('');
  const [stationCode, setStationCode] = useState('NDLS');
  const [stationDetails, setStationDetails] = useState(null);
  const [amenities, setAmenities] = useState([]);
  const [amenitiesSource, setAmenitiesSource] = useState('curated');
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadStation = async (code) => {
    const clean = (code || '').trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setStationCode(clean);
    try {
      const [detailRes, placesRes] = await Promise.all([
        api.getStationDetails(clean),
        api.searchGooglePlaces('lounge', clean),
      ]);
      if (detailRes?.success) {
        setStationDetails(detailRes);
      } else {
        setStationDetails(null);
      }
      if (placesRes?.results) {
        setAmenities(placesRes.results);
        setAmenitiesSource(placesRes.source === 'google-places-live' ? 'live' : 'curated');
      }
    } catch (err) {
      console.error('Failed to load station info:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStation('NDLS');
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setMatches([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      const res = await api.getStations(q);
      setMatches((res?.stations || []).slice(0, 6));
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const stn = stationDetails?.station;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header & Search */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <Building className="w-6 h-6 text-orange-400" />
              Station Information & Amenities
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Explore station zones, coordinates, featured trains, waiting lounges, cloakrooms, and food courts.
            </p>
          </div>
          <DataSourceBadge
            mode={amenitiesSource}
            label={amenitiesSource === 'live' ? 'Live Google Places' : 'Curated Amenities Directory'}
          />
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any Indian Railway station by code or name (e.g. BRC, Pune, Howrah)..."
            aria-label="Search railway station"
            className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
          />
          {matches.length > 0 && (
            <div className="absolute left-0 right-0 mt-2 z-30 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
              {matches.map((m) => (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setMatches([]);
                    loadStation(m.code);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-slate-800 flex items-center justify-between border-b border-slate-800/60 last:border-b-0"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{m.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {m.city ? `${m.city}, ` : ''}{m.state} • Zone: {m.zone || 'IR'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-400 font-mono text-xs font-bold">
                    {m.code}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs text-slate-400 font-medium">Major Hubs:</span>
          {FEATURED_STATIONS.map((s) => (
            <button
              key={s.code}
              type="button"
              onClick={() => loadStation(s.code)}
              className={`px-3 py-1 rounded-xl text-xs font-medium transition-all ${
                stationCode === s.code
                  ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 border border-slate-700/40'
              }`}
            >
              {s.code} · {s.label}
            </button>
          ))}
        </div>
      </div>

      {loading && <SkeletonCard lines={4} />}

      {!loading && stn && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Station Profile Card */}
          <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-lg bg-orange-500/20 text-orange-400 font-mono text-xs font-bold border border-orange-500/30">
                  {stn.code}
                </span>
                <h3 className="text-xl font-bold text-white mt-2">{stn.name}</h3>
                <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-orange-400" />
                  {stn.city ? `${stn.city}, ` : ''}{stn.state}
                </p>
              </div>
              {stn.lat && stn.lng && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${stn.lat},${stn.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold flex items-center gap-1 border border-slate-700"
                >
                  Map <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase">Railway Zone</div>
                <div className="font-bold text-white mt-0.5 font-mono">{stn.zone || 'IR'}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase">Coordinates</div>
                <div className="font-bold text-white mt-0.5 font-mono">
                  {stn.lat && stn.lng ? `${Number(stn.lat).toFixed(3)}, ${Number(stn.lng).toFixed(3)}` : 'N/A'}
                </div>
              </div>
            </div>

            {/* Standard Facilities */}
            <div>
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Key Traveler Facilities (General)
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { icon: Wifi, label: 'RailWire Wi-Fi' },
                  { icon: Coffee, label: 'Refreshment Stall' },
                  { icon: Luggage, label: 'Cloakroom / Locker' },
                  { icon: Accessibility, label: 'Wheelchair Access' },
                  { icon: ShieldCheck, label: 'RPF Assistance' },
                  { icon: Train, label: 'ATVM Kiosks' },
                ].map(({ icon: Icon, label }) => (
                  <div key={label} className="p-2.5 rounded-xl bg-slate-900/50 border border-slate-800 flex items-center gap-2 text-slate-300">
                    <Icon className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Featured Trains Serving Station */}
            {stationDetails?.servingFeaturedTrains?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Featured Trains Stopping Here
                </h4>
                <div className="space-y-2">
                  {stationDetails.servingFeaturedTrains.map((t) => (
                    <div key={t.number} className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          <span className="font-mono text-orange-400 mr-1.5">{t.number}</span>
                          {t.name}
                        </div>
                        <div className="text-[11px] text-slate-400">{t.from} → {t.to}</div>
                      </div>
                      <span className="font-mono text-emerald-400 shrink-0">{t.departure}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Amenities Grid */}
          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-base font-bold text-white px-1">
              Lounges, Dining & Services at {stn.code}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {amenities.map((place) => (
                <div key={place.placeId} className="glass-card glass-card-hover rounded-3xl overflow-hidden flex flex-col">
                  {place.photos?.[0] && (
                    <div className="h-36 relative overflow-hidden">
                      <img
                        src={place.photos[0]}
                        alt={place.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-slate-950/85 text-amber-400 text-[11px] font-bold flex items-center gap-1 border border-amber-500/30">
                        <Star className="w-3 h-3 fill-amber-400" /> {place.rating}
                      </div>
                    </div>
                  )}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{place.name}</h4>
                      <p className="text-xs text-slate-400 mt-1">{place.vicinity}</p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-800/80">
                      <span className="text-slate-400">
                        {place.userRatingsTotal?.toLocaleString() || 'N/A'} ratings (sample)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 capitalize">
                        {place.types?.[0]?.replace(/_/g, ' ') || 'amenity'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
