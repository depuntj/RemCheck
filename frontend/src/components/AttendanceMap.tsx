import 'leaflet/dist/leaflet.css';
import { Circle, CircleMarker, MapContainer, TileLayer } from 'react-leaflet';
import { cn } from 'cn';

const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Where a check-in happened, with the reported accuracy drawn as a circle. */
export function AttendanceMap({
  lat,
  lng,
  accuracyM,
  label,
  className,
}: {
  lat: number;
  lng: number;
  accuracyM: number | null;
  label: string;
  className?: string;
}) {
  const center: [number, number] = [lat, lng];
  return (
    <figure className={cn('overflow-hidden rounded-xl border', className)}>
      <MapContainer
        center={center}
        zoom={16}
        scrollWheelZoom={false}
        className="h-full min-h-56 w-full"
        aria-label={label}
      >
        <TileLayer url={OSM_TILES} attribution={OSM_CREDIT} />
        {accuracyM !== null && (
          <Circle
            center={center}
            radius={accuracyM}
            pathOptions={{ color: '#7c3aed', weight: 1, fillOpacity: 0.12 }}
          />
        )}
        <CircleMarker
          center={center}
          radius={6}
          pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#7c3aed', fillOpacity: 1 }}
        />
      </MapContainer>
    </figure>
  );
}
