<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Place search / reverse geocoding for site locations.
 * Proxies OpenStreetMap Nominatim (no API key) with caching and a generic User-Agent,
 * as required by its usage policy. Set GEOCODER_URL to use a self-hosted/commercial instance.
 */
class GeocodeController extends Controller
{
    private function client()
    {
        return Http::baseUrl(rtrim(config('services.geocoder.url'), '/'))
            ->withHeaders(['User-Agent' => 'Workforce360/1.0 (site geocoding)', 'Accept-Language' => 'en'])
            ->timeout(8)->retry(1, 300, throw: false);
    }

    public function search(Request $request)
    {
        $data = $request->validate([
            'q' => ['required', 'string', 'min:3', 'max:200'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
        ]);
        $q = trim(preg_replace('/\s+/', ' ', $data['q']));

        $results = Cache::remember('geo:s:'.md5(strtolower($q)), now()->addDay(), function () use ($q) {
            $res = $this->client()->get('/search', [
                'format' => 'jsonv2', 'q' => $q, 'limit' => 6, 'addressdetails' => 1,
            ]);

            return $res->successful() ? collect($res->json())->map(fn ($r) => [
                'name' => $r['name'] ?: strtok($r['display_name'], ','),
                'address' => $r['display_name'],
                'latitude' => number_format((float) $r['lat'], 7, '.', ''),
                'longitude' => number_format((float) $r['lon'], 7, '.', ''),
                'type' => str_replace('_', ' ', $r['type'] ?? ''),
            ])->values()->all() : null;
        });

        if ($results === null) {
            Cache::forget('geo:s:'.md5(strtolower($q)));

            return response()->json(['message' => __('Location search is temporarily unavailable. Enter coordinates or pick on the map.')], 503);
        }

        return response()->json(['data' => $results]);
    }

    public function reverse(Request $request)
    {
        $data = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
        ]);
        $lat = round($data['lat'], 5);
        $lng = round($data['lng'], 5);

        $result = Cache::remember("geo:r:$lat,$lng", now()->addDay(), function () use ($lat, $lng) {
            $res = $this->client()->get('/reverse', ['format' => 'jsonv2', 'lat' => $lat, 'lon' => $lng, 'zoom' => 18]);

            return $res->successful() && isset($res['display_name'])
                ? ['address' => $res['display_name'], 'name' => $res['name'] ?? null]
                : null;
        });

        return response()->json(['data' => $result]);
    }
}
