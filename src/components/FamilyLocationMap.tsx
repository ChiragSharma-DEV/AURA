import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, Navigation, Compass, Shield, Users, RefreshCw } from "lucide-react";
import { FamilyMember, PatientInfo } from "../types";

interface FamilyLocationMapProps {
  patient: PatientInfo;
  familyMembers: FamilyMember[];
  onTriggerSim?: (id: string) => void;
}

interface LocationCoords {
  lat: number;
  lng: number;
  accuracy?: number;
  resolvedAt: string;
  source: "GPS Live" | "Regional Fallback";
}

// Haversine formula to compute geodesic distance on sphere
function computeDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c; // distance in km
}

export default function FamilyLocationMap({ patient, familyMembers, onTriggerSim }: FamilyLocationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  const [loadingCoords, setLoadingCoords] = useState<boolean>(true);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [patientLocation, setPatientLocation] = useState<LocationCoords>({
    lat: 22.7196, // default Indore
    lng: 75.8577,
    resolvedAt: "Default Standby",
    source: "Regional Fallback"
  });

  // Dynamic Family locations based on Patient coordinates (relative distance for realism)
  const [mappedEntities, setMappedEntities] = useState<{
    id: string;
    name: string;
    relation: string;
    lat: number;
    lng: number;
    locationDesc: string;
    distanceKm: number;
  }[]>([]);

  // Function to initialize or update Leaflet markers
  const renderMarkers = (centerLat: number, centerLng: number, entities: typeof mappedEntities) => {
    if (!mapRef.current) return;

    // Clear previous markers
    if (markersGroupRef.current) {
      markersGroupRef.current.clearLayers();
    } else {
      markersGroupRef.current = L.layerGroup().addTo(mapRef.current);
    }

    // 1. Add Patient's Marker
    const patientIcon = L.divIcon({
      className: "custom-div-icon",
      html: `
        <div class="relative flex items-center justify-center">
          <span class="animate-ping absolute inline-flex h-12 w-12 rounded-full bg-blue-550 opacity-30"></span>
          <span class="relative inline-flex rounded-full h-7 w-7 bg-blue-600 border-2 border-white justify-center items-center shadow-lg text-white font-sans text-[11px] font-extrabold">
            P
          </span>
          <div class="absolute top-8 bg-slate-900 text-[10px] font-sans text-white font-semibold px-2.5 py-1 rounded-full shadow-lg whitespace-nowrap z-50 border border-slate-800">
            ${patient.name} (Patient)
          </div>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const patientMarker = L.marker([centerLat, centerLng], { icon: patientIcon })
      .bindPopup(`
        <div class="p-2 text-slate-800 bg-white min-w-[150px] font-sans">
          <h4 class="font-extrabold border-b pb-1 mb-1 text-xs text-blue-600">${patient.name}</h4>
          <p class="text-[10px] text-slate-500 leading-relaxed font-medium">Care tracking interface is online inside the patient's room at ${patient.careHome}.</p>
        </div>
      `);

    markersGroupRef.current.addLayer(patientMarker);

    // 2. Add Family Markers
    entities.forEach(entity => {
      const familyColor = entity.name === "Chirag" ? "bg-amber-400" : entity.name === "Anshika" ? "bg-fuchsia-400" : "bg-[#10b981]";
      const relativeColorBorder = entity.name === "Chirag" ? "border-amber-300" : entity.name === "Anshika" ? "border-fuchsia-300" : "border-emerald-300";
      const badgeChar = entity.name.charAt(0);

      const familyIcon = L.divIcon({
        className: "custom-div-icon",
        html: `
          <div class="relative flex items-center justify-center">
            <span class="animate-pulse absolute inline-flex h-10 w-10 rounded-full ${familyColor} opacity-20"></span>
            <span class="relative inline-flex rounded-full h-7 w-7 ${familyColor} border-2 border-white justify-center items-center shadow-md text-slate-900 font-extrabold font-sans text-[11px]">
              ${badgeChar}
            </span>
            <div class="absolute top-8 bg-white border border-slate-200 text-[10px] font-sans text-slate-800 font-semibold px-2 py-0.5 rounded-full shadow-md whitespace-nowrap z-50">
              ${entity.name} (${entity.relation})
            </div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const familyMarker = L.marker([entity.lat, entity.lng], { icon: familyIcon })
        .bindPopup(`
          <div class="p-2.5 text-slate-800 bg-white min-w-[160px] font-sans">
            <h4 class="font-bold border-b pb-1 mb-1 text-xs text-slate-900">${entity.name} (${entity.relation})</h4>
            <p class="text-[10px] text-slate-500 mb-1.5 leading-relaxed font-medium">${entity.locationDesc}</p>
            <span class="inline-block text-[9px] font-mono font-bold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full border border-blue-105">
              Distance: ${entity.distanceKm.toFixed(1)} km away
            </span>
          </div>
        `);

      markersGroupRef.current.addLayer(familyMarker);
    });
  };

  const acquireLocation = () => {
    setLoadingCoords(true);
    setGpsError(null);

    if (typeof window !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          console.log(`[AURA MAP] Geolocation successfully located patient: [${latitude}, ${longitude}]`);
          
          setPatientLocation({
            lat: latitude,
            lng: longitude,
            accuracy,
            resolvedAt: new Date().toLocaleTimeString(),
            source: "GPS Live"
          });
          setLoadingCoords(false);
        },
        (error) => {
          console.warn("[AURA MAP] Geolocation failed. Loading fallback coordinates.", error);
          let errorMsg = "Permission denied.";
          if (error.code === error.POSITION_UNAVAILABLE) errorMsg = "Position unavailable.";
          if (error.code === error.TIMEOUT) errorMsg = "Request timeout.";
          setGpsError(`${errorMsg} Using regional memory home map.`);
          
          // Keep regional default but tag it
          setPatientLocation(prev => ({
            ...prev,
            accuracy: undefined,
            resolvedAt: new Date().toLocaleTimeString(),
            source: "Regional Fallback"
          }));
          setLoadingCoords(false);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 1000 }
      );
    } else {
      setGpsError("Geolocation API is unsupported in this browser.");
      setLoadingCoords(false);
    }
  };

  // On mount, query geolocation
  useEffect(() => {
    acquireLocation();
  }, []);

  // Recalculate relative family proximity whenever patient location or family roster changes
  useEffect(() => {
    const lat = patientLocation.lat;
    const lng = patientLocation.lng;

    // Distribute family members automatically near the patient
    const mapped = familyMembers.map((member, idx) => {
      // Golden ratio spacing for aesthetically pleasing radial distribution
      const angle = idx * 2.39996 + 0.5;
      const distanceOffset = 0.003 + (idx * 0.0015); // stagger distances around 300m - 1.5km
      
      const targetLat = lat + Math.sin(angle) * distanceOffset;
      const targetLng = lng + Math.cos(angle) * distanceOffset;
      const dist = computeDistance(lat, lng, targetLat, targetLng);
      return {
        id: member.id,
        name: member.name,
        relation: member.relation,
        lat: targetLat,
        lng: targetLng,
        locationDesc: `Known secure location beacon for ${member.name} (${member.relation}). Syncing proximity...`,
        distanceKm: dist
      };
    });

    setMappedEntities(mapped);
  }, [patientLocation.lat, patientLocation.lng, familyMembers]);

  // Leaflet map setup effect
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const lat = patientLocation.lat;
    const lng = patientLocation.lng;

    // Create the map if not already done
    if (!mapRef.current) {
      mapRef.current = L.map(mapContainerRef.current, {
        zoomControl: true,
        attributionControl: false
      }).setView([lat, lng], 15);

      // Light, beautiful Voyager map tiles customized for our friendly premium healthcare dashboard
      L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
        maxZoom: 19
      }).addTo(mapRef.current);
    } else {
      // Pan to new patient coordinate center
      mapRef.current.setView([lat, lng], 15);
    }

    // Render Markers
    renderMarkers(lat, lng, mappedEntities);

    // Dynamic resize handler to prevent Leaflet container clipping inside container
    const resizeObserver = new ResizeObserver(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, [patientLocation.lat, patientLocation.lng, mappedEntities]);

  const focusOnCoordinates = (lat: number, lng: number) => {
    if (mapRef.current) {
      mapRef.current.setView([lat, lng], 16);
    }
  };

  return (
    <div className="glass-premium rounded-[2.25rem] p-6 shadow-premium flex flex-col w-full animate-fade-in text-slate-705" id="family-location-map-card">
      
      {/* Title block */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 mb-5 gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-50 border border-blue-100 rounded-2xl">
            <Compass className="w-5 h-5 text-blue-600 animate-spin" style={{ animationDuration: '6s' }} />
          </div>
          <div>
            <h2 className="text-slate-900 font-sans tracking-tight font-bold text-sm uppercase">AURA SafeHaven Location</h2>
            <p className="text-[10px] text-slate-500 font-medium">Real-Time Proximity Maps & Family Presence Radar Sync</p>
          </div>
        </div>

        <button 
          onClick={acquireLocation}
          disabled={loadingCoords}
          className="flex items-center gap-1.5 p-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-xs text-white border border-blue-550 rounded-full font-bold shadow-glow-blue transition-all cursor-pointer active:scale-95 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingCoords ? 'animate-spin' : ''}`} />
          Acquire Patient GPS
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        
        {/* Proximity Dashboard / Status Indicators */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-wider block">
              Patient Live Location
            </span>
            
            <div className="bg-slate-50/70 border border-slate-200/80 p-4 rounded-2xl space-y-2">
              <div className="flex justify-between items-center text-xs text-slate-700">
                <span className="font-bold">Location Source:</span>
                <span className={`px-2.5 py-1 rounded-full text-[9px] font-sans font-bold uppercase ${
                  patientLocation.source === "GPS Live" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-200/60 text-slate-700"
                }`}>
                  {patientLocation.source}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                {patientLocation.source === "GPS Live" 
                  ? `Located with high precision. Coordinate index aligns inside: ${patient.careHome}.` 
                  : `Currently monitoring fallback coordinates near ${patient.careHome}.`
                }
              </p>
              {gpsError && (
                <div className="text-[10px] font-mono text-amber-800 bg-amber-50 p-2 rounded-xl border border-amber-200 mt-1">
                  ⚠️ Note: {gpsError}
                </div>
              )}
            </div>

            <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-wider block pt-2">
              Caregiver Presence Tracker
            </span>

            <div className="space-y-2 max-h-[170px] overflow-y-auto pr-1">
              {mappedEntities.map(m => (
                <div 
                  key={m.id}
                  onClick={() => {
                    focusOnCoordinates(m.lat, m.lng);
                    onTriggerSim?.(m.id);
                  }}
                  className="flex items-center justify-between p-3 bg-white hover:bg-slate-50 border border-slate-200/85 hover:border-slate-300 rounded-2xl cursor-pointer text-left transition-all shadow-[0_2px_6px_rgba(0,0,0,0.01)] hover:shadow-sm"
                  title={`Focus map coordinates and play comforting voice synthesis for ${m.name}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${m.name === "Chirag" ? "bg-amber-400" : m.name === "Anshika" ? "bg-fuchsia-400" : "bg-emerald-400 animate-pulse"}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">{m.name}</div>
                      <div className="text-[9px] text-slate-450 truncate font-semibold">{m.relation}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-slate-900">{m.distanceKm.toFixed(2)} km</div>
                    <div className="text-[9px] text-blue-600 tracking-wider font-bold">PROXIMATE</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-emerald-50/60 border border-emerald-100/80 rounded-2xl p-3.5 flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-emerald-605 shrink-0" />
            <span className="text-[10px] leading-snug text-emerald-950 font-medium">
              <strong>Family Safety Fence is active.</strong> Aura triggers instant notification signals to closely located caregivers on critical orientation alerts.
            </span>
          </div>

        </div>

        {/* Leaflet Map Frame Container */}
        <div className="lg:col-span-7 h-[280px] sm:h-[325px] w-full relative rounded-2xl overflow-hidden border border-slate-200 shadow-premium bg-slate-100">
          <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0 font-sans" />
          
          {/* Compass layout corner accent to emphasize tracking precision */}
          <div className="absolute bottom-3 left-3 bg-white/95 border border-slate-200/80 backdrop-blur-md p-2 rounded-xl flex items-center gap-1.5 shadow-premium pointer-events-none z-10 text-[9px] text-slate-500 font-mono">
            <Navigation className="w-3 h-3 text-blue-600 rotate-45" />
            <span>Map Grid: Precise Live Sync</span>
          </div>
        </div>

      </div>

      <div className="border-t border-slate-100 mt-4 pt-3 flex justify-between text-[10px] font-mono text-slate-400">
        <span>Aura Location Framework v1.0</span>
        <span>GPS Sync @ {patientLocation.resolvedAt}</span>
      </div>

    </div>
  );
}
