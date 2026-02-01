# WeatherWidget (React + TS)

A small, dependency-free React component that fetches **current weather** from **Open-Meteo** (no API key).

## Files

- `WeatherWidget.tsx` – component

## Install / copy

Just copy `WeatherWidget.tsx` into your project and import it.

## Usage

```tsx
import React from "react";
import { WeatherWidget } from "./WeatherWidget";

export default function Page() {
  return (
    <div style={{ padding: 24 }}>
      <WeatherWidget
        latitude={22.3193}
        longitude={114.1694}
        locationLabel="Hong Kong"
        units="metric"
        refreshMs={10 * 60 * 1000}
      />
    </div>
  );
}
```

## Notes

- Uses `AbortController` to cancel in-flight requests on unmount / refresh.
- Pass `refreshMs={0}` to disable auto-refresh.
- Weather condition is derived from Open-Meteo `weather_code`.

API docs: https://open-meteo.com/
