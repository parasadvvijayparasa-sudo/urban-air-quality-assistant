import { NextResponse } from 'next/server';

const NOMINATIM_HEADERS = {
  'User-Agent': 'UrbanAirQualityAssistant/1.0 (contact@urban-air-quality.local)',
  Accept: 'application/json',
};

function formatShortName(address = {}, fallbackDisplay = '') {
  const local =
    address.village ||
    address.town ||
    address.city ||
    address.suburb ||
    address.hamlet ||
    address.county;
  const state = address.state || address.state_district;
  const country = address.country;
  const parts = [local, state, country].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : fallbackDisplay;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');

  const googleKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();

  // Reverse Geocoding (GPS -> village/city name)
  if (lat != null && lon != null) {
    const numLat = Number(lat);
    const numLon = Number(lon);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) {
      return NextResponse.json({ error: 'Invalid lat/lon coordinates.' }, { status: 400 });
    }

    try {
      if (googleKey) {
        const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${numLat},${numLon}&key=${encodeURIComponent(
          googleKey
        )}`;
        const gRes = await fetch(gUrl);
        const gData = await gRes.json();
        const first = gData?.results?.[0];
        if (first) {
          return NextResponse.json({
            provider: 'google',
            result: {
              label: first.formatted_address,
              shortName: first.formatted_address,
              lat: numLat,
              lon: numLon,
            },
          });
        }
      }

      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${numLat}&lon=${numLon}`;
      const nomRes = await fetch(nomUrl, { headers: NOMINATIM_HEADERS });
      if (!nomRes.ok) {
        throw new Error(`Nominatim reverse returned ${nomRes.status}`);
      }
      const nomData = await nomRes.json();
      const shortName = formatShortName(nomData?.address, nomData?.display_name || `${numLat.toFixed(4)}, ${numLon.toFixed(4)}`);

      return NextResponse.json({
        provider: 'nominatim',
        result: {
          label: nomData?.display_name || shortName,
          shortName,
          lat: numLat,
          lon: numLon,
        },
      });
    } catch (err) {
      return NextResponse.json(
        { error: err?.message || 'Reverse geocoding failed.' },
        { status: 502 }
      );
    }
  }

  // Forward Search (Autocomplete for any village, town, or city)
  if (!q || q.length < 2) {
    return NextResponse.json({ results: [], provider: googleKey ? 'google' : 'nominatim' });
  }

  try {
    if (googleKey) {
      const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        q
      )}&key=${encodeURIComponent(googleKey)}`;
      const gRes = await fetch(gUrl);
      const gData = await gRes.json();
      if (Array.isArray(gData?.results) && gData.results.length > 0) {
        const results = gData.results.slice(0, 5).map((item) => ({
          label: item.formatted_address,
          shortName: item.formatted_address,
          lat: item.geometry?.location?.lat,
          lon: item.geometry?.location?.lng,
        }));
        return NextResponse.json({ results, provider: 'google' });
      }
    }

    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(
      q
    )}`;
    const nomRes = await fetch(nomUrl, { headers: NOMINATIM_HEADERS });
    if (!nomRes.ok) {
      throw new Error(`Nominatim search returned ${nomRes.status}`);
    }
    const nomData = await nomRes.json();

    const results = (Array.isArray(nomData) ? nomData : []).map((item) => {
      const shortName = formatShortName(item.address, item.display_name);
      return {
        label: item.display_name,
        shortName,
        lat: Number(item.lat),
        lon: Number(item.lon),
      };
    });

    return NextResponse.json({ results, provider: 'nominatim' });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || 'Location search failed.', results: [] },
      { status: 502 }
    );
  }
}
