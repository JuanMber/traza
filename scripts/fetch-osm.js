// Downloads pistes, lifts, peaks, places and restaurants from OpenStreetMap.
import fs from 'node:fs/promises';
import path from 'node:path';
import { AREA, RAW_DIR, fetchWithRetry, requireResort } from './config.js';

requireResort();

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const bbox = `${AREA.south},${AREA.west},${AREA.north},${AREA.east}`;
/** One raw file per query, so services can be refreshed without touching pistes and lifts. */
const QUERIES = {
  osm: `
[out:json][timeout:180];
(
  way["piste:type"="downhill"](${bbox});
  way["aerialway"](${bbox});
  node["natural"="peak"]["name"](${bbox});
  node["place"~"^(town|village|hamlet)$"]["name"](${bbox});
  nwr["amenity"~"^(restaurant|cafe|bar|fast_food)$"]["name"](${bbox});
  nwr["tourism"="alpine_hut"]["name"](${bbox});
);
out tags geom;
`,
  services: `
[out:json][timeout:180];
(
  nwr["amenity"~"^(toilets|first_aid|doctors|clinic|hospital|pharmacy|atm|ski_rental|ski_school|lockers|luggage_locker)$"](${bbox});
  nwr["amenity"="bank"]["atm"="yes"](${bbox});
  nwr["amenity"="parking"]["name"](${bbox});
  nwr["emergency"~"^(mountain_rescue|ambulance_station)$"](${bbox});
  nwr["shop"~"^(ski|ticket)$"](${bbox});
  nwr["tourism"="information"]["information"="office"](${bbox});
);
out tags bb;
`,
};

async function download(name, query) {
  let lastError;
  for (const endpoint of ENDPOINTS) {
    try {
      const json = await fetchWithRetry(
        endpoint,
        (res) => res.json(),
        { method: 'POST', body: new URLSearchParams({ data: query }) },
        2,
      );
      // Overpass answers 200 with a "remark" when the query timed out or ran out of memory.
      if (json.remark) throw new Error(`Overpass: ${json.remark}`);
      if (!Array.isArray(json.elements) || json.elements.length === 0) {
        throw new Error(`Empty Overpass response from ${endpoint}`);
      }
      await fs.mkdir(RAW_DIR, { recursive: true });
      await fs.writeFile(path.join(RAW_DIR, `${name}.json`), JSON.stringify(json));
      console.log(`OSM ${name}: ${json.elements.length} elements from ${endpoint}`);
      return;
    } catch (error) {
      lastError = error;
      console.warn(`Overpass endpoint failed: ${endpoint}: ${error.message}`);
    }
  }
  throw lastError;
}

/** Downloads every query, or only the one named after the resort: `fetch-osm.js baqueira services`. */
async function main() {
  const only = process.argv[3];
  if (only && !Object.hasOwn(QUERIES, only)) throw new Error(`Consulta desconocida: ${only}`);
  for (const [name, query] of Object.entries(QUERIES)) {
    if (!only || only === name) await download(name, query);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
