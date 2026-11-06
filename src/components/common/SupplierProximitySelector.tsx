// ============================================================
// SmartSite AI – SupplierProximitySelector
// Displays active suppliers sorted by distance from a given site.
// Shows a Leaflet map with a dashed line between the selected
// supplier and the destination site.
// ============================================================
import { useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useEffect as _useEffect } from 'react-leaflet';
import { useEffect } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, CheckCircle2, Star, Clock, MapPin } from 'lucide-react';
import type { Supplier } from '@/types';
import { cn } from '@/lib/utils';

// ── Haversine distance (km) ─────────────────────────────────
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(km: number) {
  return km >= 1 ? `${km.toFixed(1)} km` : `${Math.round(km * 1000)} m`;
}

function formatDuration(km: number) {
  // Assume ~80 km/h average speed for delivery in Tunisia
  const min = Math.round((km / 80) * 60);
  if (min < 60) return `~${min} min`;
  return `~${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}min` : ''}`;
}

// ── Leaflet icon helpers ────────────────────────────────────
function supplierIcon(isSelected: boolean, isNearest: boolean): L.DivIcon {
  const color = isSelected ? '#10b981' : isNearest ? '#f59e0b' : '#94a3b8';
  const size = isSelected ? 34 : 26;
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:${size}px;height:${size}px">
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" style="filter:drop-shadow(0 2px 6px rgba(0,0,0,.5))">
        <path fill="${color}" d="M19 9.5C19 15 12 22 12 22S5 15 5 9.5C5 5.91 8.13 3 12 3s7 2.91 7 6.5z"/>
        <path fill="${isSelected ? '#064e3b' : '#0b1120'}" d="M12 7.5c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
      </svg>
      ${isSelected ? `<span style="position:absolute;top:-6px;right:-6px;width:16px;height:16px;background:#10b981;border-radius:50%;border:2px solid #064e3b;display:flex;align-items:center;justify-content:center;font-size:9px;color:#fff;font-weight:bold;">✓</span>` : ''}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -(size + 4)],
  });
}

function siteIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="width:40px;height:40px">
      <svg viewBox="0 0 64 64" width="40" height="40" style="filter:drop-shadow(0 2px 8px rgba(0,0,0,.6))">
        <rect x="8" y="28" width="48" height="28" rx="4" fill="#3b82f6" opacity=".9"/>
        <rect x="20" y="18" width="24" height="38" rx="3" fill="#1d4ed8"/>
        <rect x="26" y="40" width="12" height="14" rx="2" fill="#93c5fd"/>
        <rect x="22" y="22" width="6" height="6" rx="1" fill="#93c5fd"/>
        <rect x="36" y="22" width="6" height="6" rx="1" fill="#93c5fd"/>
        <rect x="22" y="32" width="6" height="6" rx="1" fill="#93c5fd"/>
        <rect x="36" y="32" width="6" height="6" rx="1" fill="#93c5fd"/>
        <line x1="32" y1="4" x2="32" y2="18" stroke="#f59e0b" stroke-width="3"/>
        <polygon points="32,4 28,14 36,14" fill="#f59e0b"/>
      </svg>
    </div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
    popupAnchor: [0, -44],
  });
}

// ── Auto-fit the map to the visible markers ─────────────────
function AutoFit({ positions }: { positions: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length === 0) return;
    if (positions.length === 1) { map.setView(positions[0], 11); return; }
    map.fitBounds(L.latLngBounds(positions).pad(0.3), { animate: false, maxZoom: 13 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions.map(p => p.join(',')).join('|')]);
  return null;
}

// ── Types ────────────────────────────────────────────────────
interface SupplierWithDistance extends Supplier {
  distanceKm: number;
}

interface Props {
  suppliers: Supplier[];
  /** Destination site coordinates */
  siteLat?: number;
  siteLng?: number;
  /** Name of the destination site shown in the summary */
  siteName?: string;
  selectedSupplierId?: string;
  onSelect: (supplierId: string) => void;
  /** Called when user confirms the order creation */
  onConfirm?: () => void;
  onCancel?: () => void;
  /** Show the confirm/cancel buttons (used standalone) */
  showActions?: boolean;
  quantity?: number;
}

export function SupplierProximitySelector({
  suppliers,
  siteLat,
  siteLng,
  siteName = 'Chantier',
  selectedSupplierId,
  onSelect,
  onConfirm,
  onCancel,
  showActions = false,
  quantity = 1,
}: Props) {
  // Sort suppliers by distance from site
  const sorted = useMemo<SupplierWithDistance[]>(() => {
    return suppliers
      .filter(s => s.status !== 'blacklisted')
      .map(s => ({
        ...s,
        distanceKm:
          s.latitude != null && s.longitude != null && siteLat != null && siteLng != null
            ? haversine(siteLat, siteLng, s.latitude, s.longitude)
            : Infinity,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [suppliers, siteLat, siteLng]);

  const nearest = sorted.find(s => s.distanceKm !== Infinity);
  const selected = sorted.find(s => s.id === selectedSupplierId) ?? nearest ?? sorted[0];

  // Map positions
  const sitePos: [number, number] | null = siteLat != null && siteLng != null ? [siteLat, siteLng] : null;
  const supplierPos: [number, number] | null =
    selected?.latitude != null && selected?.longitude != null ? [selected.latitude, selected.longitude] : null;

  const allPositions: [number, number][] = [
    ...(sitePos ? [sitePos] : []),
    ...sorted.filter(s => s.latitude && s.longitude).map(s => [s.latitude!, s.longitude!] as [number, number]),
  ];

  const defaultCenter: [number, number] = sitePos ?? [36.8065, 10.1815];

  return (
    <div className="space-y-4">
      {/* Supplier list */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Navigation className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold">Fournisseurs disponibles (triés par proximité)</span>
        </div>
        {nearest && (
          <p className="text-xs text-primary mb-2">
            Le système recommande le fournisseur le plus proche du chantier
          </p>
        )}
        <div className="max-h-56 overflow-y-auto rounded-xl border border-border divide-y divide-border/50">
          {sorted.map((sup, idx) => {
            const isSelected = selectedSupplierId === sup.id || (!selectedSupplierId && idx === 0);
            const isNearest = sup.id === nearest?.id;
            return (
              <button
                key={sup.id}
                type="button"
                onClick={() => onSelect(sup.id)}
                className={cn(
                  'w-full flex items-start justify-between gap-3 px-4 py-3 text-left transition-colors',
                  isSelected ? 'bg-primary/10' : 'bg-card hover:bg-muted/30',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold truncate">{sup.name.split('–')[0].trim()}</span>
                    {isNearest && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 font-medium whitespace-nowrap flex items-center gap-1">
                        <Star className="w-2.5 h-2.5" /> Plus proche
                      </span>
                    )}
                    {isSelected && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30 font-medium whitespace-nowrap flex items-center gap-1">
                        <CheckCircle2 className="w-2.5 h-2.5" /> Sélectionné
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5" />
                    {sup.address}, {sup.city}
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-[10px] text-muted-foreground">
                    <span className="flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />Délai livraison : {sup.deliveryTime}j</span>
                    <span className="flex items-center gap-0.5">
                      <Star className="w-2.5 h-2.5 fill-yellow-400 text-yellow-400" />{sup.rating.toFixed(1)}
                    </span>
                  </div>
                </div>
                <div className="flex-shrink-0 text-right">
                  {sup.distanceKm !== Infinity ? (
                    <>
                      <p className="text-sm font-bold text-primary">{formatDistance(sup.distanceKm)}</p>
                      <p className="text-[10px] text-muted-foreground">{formatDuration(sup.distanceKm)}</p>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">Non géolocalisé</p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Map */}
      <div>
        <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" />
          Suivi de livraison
        </p>
        <div className="rounded-xl overflow-hidden border border-border" style={{ height: 220 }}>
          <MapContainer
            center={defaultCenter}
            zoom={8}
            scrollWheelZoom
            className="h-full w-full"
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            />
            <AutoFit positions={allPositions} />

            {/* All supplier markers */}
            {sorted.map(sup => sup.latitude != null && sup.longitude != null ? (
              <Marker
                key={sup.id}
                position={[sup.latitude, sup.longitude]}
                icon={supplierIcon(
                  selectedSupplierId === sup.id || (!selectedSupplierId && sup.id === nearest?.id),
                  sup.id === nearest?.id,
                )}
                eventHandlers={{ click: () => onSelect(sup.id) }}
              >
                <Popup>
                  <div className="space-y-1 min-w-[150px]">
                    <p className="text-sm font-semibold">{sup.name.split('–')[0].trim()}</p>
                    <p className="text-xs text-gray-500">{sup.city}</p>
                    {sup.distanceKm !== Infinity && (
                      <p className="text-xs font-medium text-green-600">{formatDistance(sup.distanceKm)} du chantier</p>
                    )}
                  </div>
                </Popup>
              </Marker>
            ) : null)}

            {/* Destination site marker */}
            {sitePos && (
              <Marker position={sitePos} icon={siteIcon()}>
                <Popup>
                  <p className="text-sm font-semibold">{siteName}</p>
                  <p className="text-xs text-gray-500">Chantier de destination</p>
                </Popup>
              </Marker>
            )}

            {/* Dashed route line between selected supplier and site */}
            {sitePos && supplierPos && (
              <Polyline
                positions={[supplierPos, sitePos]}
                pathOptions={{ color: '#3b82f6', weight: 2.5, dashArray: '8 6', opacity: 0.85 }}
              />
            )}
          </MapContainer>
        </div>
        {!sitePos && (
          <p className="text-[10px] text-muted-foreground mt-1 text-center">
            Sélectionnez un projet avec coordonnées GPS pour afficher le tracé.
          </p>
        )}
        {sitePos && !supplierPos && (
          <p className="text-[10px] text-muted-foreground mt-1 text-center">
            Cliquez sur un fournisseur pour voir le tracé.
          </p>
        )}
        {!sitePos && !supplierPos && (
          <p className="text-[10px] text-muted-foreground mt-1 text-center">
            Cliquez "Créer commande" pour voir le suivi
          </p>
        )}
      </div>

      {/* Summary card */}
      {selected && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-1.5">
          <p className="text-xs font-bold text-primary mb-2">Récapitulatif</p>
          <p className="text-xs flex items-center gap-1.5">
            <span>🏭</span>
            <span className="text-muted-foreground">Fournisseur :</span>
            <span className="font-medium">{selected.name.split('–')[0].trim()}</span>
          </p>
          <p className="text-xs flex items-center gap-1.5">
            <span>🏗️</span>
            <span className="text-muted-foreground">Chantier :</span>
            <span className="font-medium">{siteName}</span>
          </p>
          {selected.distanceKm !== Infinity && (
            <>
              <p className="text-xs flex items-center gap-1.5">
                <span>📍</span>
                <span className="text-muted-foreground">Distance :</span>
                <span className="font-medium text-primary">{formatDistance(selected.distanceKm)}</span>
              </p>
              <p className="text-xs flex items-center gap-1.5">
                <span>⏱️</span>
                <span className="text-muted-foreground">Durée estimée :</span>
                <span className="font-medium text-primary">{formatDuration(selected.distanceKm)}</span>
              </p>
            </>
          )}
          <p className="text-xs flex items-center gap-1.5">
            <span>📦</span>
            <span className="text-muted-foreground">Quantité :</span>
            <span className="font-medium">{quantity}</span>
          </p>
        </div>
      )}

      {/* Action buttons */}
      {showActions && (
        <div className="flex gap-3 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 h-9 rounded-xl border border-border text-sm hover:bg-muted/50"
            >
              Annuler
            </button>
          )}
          {onConfirm && (
            <button
              type="button"
              onClick={onConfirm}
              className="flex-1 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              Créer commande
            </button>
          )}
        </div>
      )}
    </div>
  );
}
