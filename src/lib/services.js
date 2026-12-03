// Pure helpers for practical services (toilets, first aid, rental…) taken from OpenStreetMap.

/** Kinds in display order, with the label and the short mark drawn on the map marker. */
export const SERVICE_KINDS = [
  { id: 'rescue', label: 'Socorro', plural: 'Socorro', glyph: 'SOS' },
  { id: 'medical', label: 'Centro médico', plural: 'Médicos', glyph: '+' },
  { id: 'pharmacy', label: 'Farmacia', plural: 'Farmacias', glyph: 'F' },
  { id: 'toilets', label: 'Aseos', plural: 'Aseos', glyph: 'WC' },
  { id: 'tickets', label: 'Taquilla', plural: 'Taquillas', glyph: 'T' },
  { id: 'rental', label: 'Alquiler de material', plural: 'Alquiler', glyph: 'A' },
  { id: 'school', label: 'Escuela de esquí', plural: 'Escuelas', glyph: 'E' },
  { id: 'lockers', label: 'Consigna', plural: 'Consignas', glyph: 'C' },
  { id: 'info', label: 'Información', plural: 'Información', glyph: 'i' },
  { id: 'atm', label: 'Cajero', plural: 'Cajeros', glyph: '€' },
  { id: 'parking', label: 'Aparcamiento', plural: 'Aparcamientos', glyph: 'P' },
];

const BY_ID = new Map(SERVICE_KINDS.map((kind) => [kind.id, kind]));
const AMENITIES = {
  toilets: 'toilets',
  first_aid: 'rescue',
  doctors: 'medical',
  clinic: 'medical',
  hospital: 'medical',
  pharmacy: 'pharmacy',
  atm: 'atm',
  ski_rental: 'rental',
  ski_school: 'school',
  lockers: 'lockers',
  luggage_locker: 'lockers',
};
const EMERGENCIES = { mountain_rescue: 'rescue', ambulance_station: 'rescue' };
const SHOPS = { ski: 'rental', ticket: 'tickets' };
const PRIVATE_ACCESS = ['private', 'no', 'customers', 'permit'];
const MAX_HOURS_LENGTH = 80;

const lookup = (table, value) => (Object.hasOwn(table, value ?? '') ? table[value] : null);

/** @returns {string|null} id of one of SERVICE_KINDS, or null when the element is not a service. */
export function serviceKindOf(tags) {
  if (PRIVATE_ACCESS.includes(tags.access)) return null;
  // Only car parks with a name: the unnamed ones are mostly private driveways.
  if (tags.amenity === 'parking') return tags.name ? 'parking' : null;
  if (tags.amenity === 'bank') return tags.atm === 'yes' ? 'atm' : null;
  if (tags.tourism === 'information') return tags.information === 'office' ? 'info' : null;
  return lookup(AMENITIES, tags.amenity) ?? lookup(EMERGENCIES, tags.emergency) ?? lookup(SHOPS, tags.shop);
}

export const serviceLabel = (kind) => BY_ID.get(kind)?.label ?? 'Servicio';

/** Name to show: the one in OpenStreetMap, or the kind ("Aseos") when it has none. */
export const serviceName = (tags, kind) => tags.name?.trim() || serviceLabel(kind);

/** Opening hours as tagged, or null when missing or too long to be a simple timetable. */
export function serviceHours(tags) {
  const hours = tags.opening_hours?.trim();
  return hours && hours.length <= MAX_HOURS_LENGTH ? hours : null;
}
