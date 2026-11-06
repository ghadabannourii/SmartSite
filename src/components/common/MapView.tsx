// ============================================================
// SmartSite AI – MapView (Leaflet)
// Reusable site/warehouse map with markers, popups and an optional
// click-to-position editing mode. OpenStreetMap tiles, no API key.
// ============================================================
import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents, Circle } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, MapPinOff } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MapPoint {
  id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  address?: string;
  subtitle?: string;
  /** Marker colour, defaults to the brand primary. */
  tone?: 'primary' | 'success' | 'warning' | 'destructive' | 'muted';
  meta?: Array<{ label: string; value: string }>;
  onSelect?: () => void;
}

const TUNIS_CENTER: [number, number] = [36.8065, 10.1815];

const TONE_HEX: Record<NonNullable<MapPoint['tone']>, string> = {
  primary: '#10b981',
  success: '#22c55e',
  warning: '#f59e0b',
  destructive: '#ef4444',
  muted: '#94a3b8',
};

function pinIcon(color: string, active: boolean): L.DivIcon {
  return L.divIcon({
    className: 'smartsite-pin',
    html: `
      <span style="position:relative;display:block;width:26px;height:26px">
        <span style="position:absolute;inset:0;border-radius:9999px;background:${color}22;border:1px solid ${color}66;transform:scale(${active ? 1.5 : 1});transition:transform .2s"></span>
        <svg viewBox="0 0 24 24" width="26" height="26" style="position:absolute;inset:0;filter:drop-shadow(0 2px 4px rgba(0,0,0,.45))">
          <path fill="${color}" d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7z"/>
          <circle cx="12" cy="9" r="2.6" fill="#0b1120"/>
        </svg>
      </span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 24],
    popupAnchor: [0, -22],
  });
}

function hasCoords(point: MapPoint): boolean {
  return typeof point.latitude === 'number' && typeof point.longitude === 'number';
}

/** Keeps the viewport on the loaded points without refitting on every render. */
function AutoFit({ points, selected }: { points: MapPoint[]; selected?: string | null }) {
  const map = useMap();
  const signature = useMemo(
    () => points.filter(hasCoords).map(p => `${p.id}:${p.latitude},${p.longitude}`).join('|'),
    [points],
  );

  useEffect(() => {
    const coords = points.filter(hasCoords).map(p => [p.latitude!, p.longitude!] as [number, number]);
    if (coords.length === 0) {
      map.setView(TUNIS_CENTER, 7);
      return;
    }
    if (coords.length === 1) {
      map.setView(coords[0], 12);
      return;
    }
    map.fitBounds(L.latLngBounds(coords).pad(0.25), { animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, map]);

  useEffect(() => {
    if (!selected) return;
    const point = points.find(p => p.id === selected);
    if (point && hasCoords(point)) map.flyTo([point.latitude!, point.longitude!], Math.max(map.getZoom(), 11), { duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  return null;
}

function PositionPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) { onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))); },
  });
  return null;
}

interface MapViewProps {
  points: MapPoint[];
  height?: string;
  className?: string;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Adds a marker where the user clicks – used by the project form. */
  pickPosition?: boolean;
  picked?: { latitude: number; longitude: number } | null;
  onPick?: (latitude: number, longitude: number) => void;
  radiusOf?: (point: MapPoint) => number | undefined;
}

export function MapView({
  points, height = '380px', className, selectedId, onSelect, pickPosition, picked, onPick, radiusOf,
}: MapViewProps) {
  const located = points.filter(hasCoords);
  const unlocated = points.length - located.length;

  return (
    <div className={cn('relative rounded-xl overflow-hidden border border-border', className)} style={{ height }}>
      <MapContainer
        center={TUNIS_CENTER}
        zoom={7}
        scrollWheelZoom
        className="h-full w-full smartsite-map"
        preferCanvas={false}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · &copy; CARTO'
          maxZoom={19}
        />
        <AutoFit points={located} selected={selectedId} />
        {pickPosition && onPick && <PositionPicker onPick={onPick} />}

        {located.map(point => (
          <Marker
            key={point.id}
            position={[point.latitude!, point.longitude!]}
            icon={pinIcon(TONE_HEX[point.tone ?? 'primary'], selectedId === point.id)}
            eventHandlers={{ click: () => onSelect?.(point.id) }}
          >
            <Popup>
              <div className="space-y-1.5 min-w-[190px]">
                <p className="text-sm font-semibold text-foreground">{point.name}</p>
                {point.address && <p className="text-xs text-muted-foreground">{point.address}</p>}
                {point.subtitle && <p className="text-xs text-primary">{point.subtitle}</p>}
                {point.meta?.map(row => (
                  <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="font-medium text-foreground">{row.value}</span>
                  </div>
                ))}
                <div className="text-[10px] font-mono text-muted-foreground/70 pt-1 border-t border-border/60">
                  {point.latitude?.toFixed(4)}, {point.longitude?.toFixed(4)}
                </div>
                {point.onSelect && (
                  <button
                    onClick={point.onSelect}
                    className="w-full mt-1 h-8 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90"
                  >
                    Ouvrir la fiche
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

        {radiusOf && located.map(point => {
          const radius = radiusOf(point);
          if (!radius) return null;
          const color = TONE_HEX[point.tone ?? 'primary'];
          return (
            <Circle
              key={`r-${point.id}`}
              center={[point.latitude!, point.longitude!]}
              radius={radius}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.08, weight: 1 }}
            />
          );
        })}

        {picked && (
          <Marker position={[picked.latitude, picked.longitude]} icon={pinIcon(TONE_HEX.primary, true)} />
        )}
      </MapContainer>

      <div className="absolute left-3 top-3 z-[400] flex items-center gap-2 pointer-events-none">
        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-background/80 backdrop-blur border border-border text-[11px] text-muted-foreground">
          <MapPin className="w-3 h-3 text-primary" /> {located.length} positionnement{located.length > 1 ? 's' : ''}
        </span>
        {unlocated > 0 && (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-background/80 backdrop-blur border border-border text-[11px] text-muted-foreground">
            <MapPinOff className="w-3 h-3" /> {unlocated} sans coordonnées
          </span>
        )}
      </div>

      {pickPosition && (
        <div className="absolute right-3 top-3 z-[400] pointer-events-none">
          <span className="px-2.5 py-1 rounded-lg bg-primary/20 backdrop-blur border border-primary/30 text-[11px] text-primary">
            Cliquez sur la carte pour positionner le chantier
          </span>
        </div>
      )}

      {located.length === 0 && !picked && (
        <div className="absolute inset-0 z-[400] flex items-center justify-center bg-background/70 backdrop-blur-sm">
          <p className="text-sm text-muted-foreground">Aucun site géolocalisé à afficher.</p>
        </div>
      )}
    </div>
  );
}

export default MapView;
