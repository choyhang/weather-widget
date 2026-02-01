import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Units = "metric" | "imperial";

export type WeatherWidgetProps = {
  latitude: number;
  longitude: number;
  locationLabel?: string;
  units?: Units;
  /** Auto-refresh interval in ms (default 10 minutes). Set to 0 to disable. */
  refreshMs?: number;
};

type OpenMeteoResponse = {
  latitude: number;
  longitude: number;
  timezone?: string;
  current?: {
    time: string;
    temperature_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  current_units?: {
    temperature_2m?: string;
    wind_speed_10m?: string;
  };
};

type WeatherState =
  | { status: "idle" | "loading" }
  | { status: "error"; message: string }
  | {
      status: "success";
      temperature?: number;
      temperatureUnit?: string;
      windSpeed?: number;
      windSpeedUnit?: string;
      weatherCode?: number;
      observedAt?: Date;
    };

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function isFiniteNumber(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function formatTime(d: Date) {
  return d.toLocaleString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function weatherCodeToLabel(code?: number): string {
  // Source: Open-Meteo weathercode table
  if (!isFiniteNumber(code)) return "Unknown";

  const map: Record<number, string> = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow fall",
    73: "Moderate snow fall",
    75: "Heavy snow fall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
  };

  return map[code] ?? `Weather code ${code}`;
}

function unitsToQuery(units: Units) {
  if (units === "imperial") {
    return {
      temperature_unit: "fahrenheit",
      wind_speed_unit: "mph",
    } as const;
  }

  // metric (Open-Meteo defaults are fine, but keep explicit for clarity)
  return {
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
  } as const;
}

function buildOpenMeteoUrl(opts: {
  latitude: number;
  longitude: number;
  units: Units;
}) {
  const { latitude, longitude, units } = opts;
  const clampedLat = clamp(latitude, -90, 90);
  const clampedLon = clamp(longitude, -180, 180);

  const u = unitsToQuery(units);
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(clampedLat));
  url.searchParams.set("longitude", String(clampedLon));
  url.searchParams.set("timezone", "auto");
  url.searchParams.set(
    "current",
    "temperature_2m,wind_speed_10m,weather_code"
  );
  url.searchParams.set("temperature_unit", u.temperature_unit);
  url.searchParams.set("wind_speed_unit", u.wind_speed_unit);

  return url.toString();
}

export function WeatherWidget({
  latitude,
  longitude,
  locationLabel,
  units = "metric",
  refreshMs = 10 * 60 * 1000,
}: WeatherWidgetProps) {
  const [state, setState] = useState<WeatherState>({ status: "idle" });
  const [refreshKey, setRefreshKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const url = useMemo(
    () => buildOpenMeteoUrl({ latitude, longitude, units }),
    [latitude, longitude, units]
  );

  const fetchWeather = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState({ status: "loading" });

    try {
      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`Request failed: ${res.status} ${res.statusText}`);
      }

      const json = (await res.json()) as OpenMeteoResponse;
      const current = json.current;

      const observedAt = current?.time ? new Date(current.time) : undefined;

      setState({
        status: "success",
        temperature: current?.temperature_2m,
        temperatureUnit: json.current_units?.temperature_2m,
        windSpeed: current?.wind_speed_10m,
        windSpeedUnit: json.current_units?.wind_speed_10m,
        weatherCode: current?.weather_code,
        observedAt,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        // Ignore aborts.
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      setState({ status: "error", message });
    }
  }, [url]);

  // Fetch on mount + whenever inputs change.
  useEffect(() => {
    void fetchWeather();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchWeather, refreshKey]);

  // Interval refresh.
  useEffect(() => {
    if (!refreshMs || refreshMs <= 0) return;
    const id = window.setInterval(() => {
      void fetchWeather();
    }, refreshMs);
    return () => window.clearInterval(id);
  }, [fetchWeather, refreshMs]);

  const title = locationLabel ?? `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;

  return (
    <section aria-label="Weather" style={styles.card}>
      <header style={styles.header}>
        <div>
          <div style={styles.kicker}>Weather</div>
          <div style={styles.title}>{title}</div>
        </div>
        <div style={styles.actions}>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            style={styles.button}
          >
            Refresh
          </button>
        </div>
      </header>

      {state.status === "idle" || state.status === "loading" ? (
        <div style={styles.body}>
          <div style={styles.muted}>Loading…</div>
        </div>
      ) : state.status === "error" ? (
        <div style={styles.body}>
          <div style={styles.errorTitle}>Couldn’t load weather</div>
          <div style={styles.muted}>{state.message}</div>
          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              style={styles.button}
            >
              Retry
            </button>
          </div>
        </div>
      ) : (
        <div style={styles.body}>
          <div style={styles.grid}>
            <div style={styles.metric}>
              <div style={styles.metricLabel}>Condition</div>
              <div style={styles.metricValue}>
                {weatherCodeToLabel(state.weatherCode)}
              </div>
            </div>

            <div style={styles.metric}>
              <div style={styles.metricLabel}>Temperature</div>
              <div style={styles.metricValue}>
                {isFiniteNumber(state.temperature) ? state.temperature.toFixed(1) : "—"}
                {state.temperatureUnit ? ` ${state.temperatureUnit}` : ""}
              </div>
            </div>

            <div style={styles.metric}>
              <div style={styles.metricLabel}>Wind</div>
              <div style={styles.metricValue}>
                {isFiniteNumber(state.windSpeed) ? state.windSpeed.toFixed(1) : "—"}
                {state.windSpeedUnit ? ` ${state.windSpeedUnit}` : ""}
              </div>
            </div>
          </div>

          <footer style={styles.footer}>
            <div style={styles.muted}>
              Last updated:{" "}
              {state.observedAt ? formatTime(state.observedAt) : "—"}
            </div>
          </footer>
        </div>
      )}
    </section>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    fontFamily:
      "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, Apple Color Emoji, Segoe UI Emoji",
    border: "1px solid rgba(0,0,0,0.12)",
    borderRadius: 12,
    padding: 14,
    maxWidth: 420,
    background: "white",
    color: "#111",
  },
  header: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  kicker: { fontSize: 12, color: "rgba(0,0,0,0.55)", marginBottom: 2 },
  title: { fontSize: 16, fontWeight: 700, lineHeight: 1.2 },
  actions: { display: "flex", gap: 8 },
  button: {
    fontSize: 13,
    padding: "8px 10px",
    borderRadius: 10,
    border: "1px solid rgba(0,0,0,0.18)",
    background: "#f7f7f8",
    cursor: "pointer",
  },
  body: { paddingTop: 4 },
  grid: {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: 10,
  },
  metric: {
    padding: 10,
    borderRadius: 10,
    border: "1px solid rgba(0,0,0,0.08)",
    background: "rgba(0,0,0,0.02)",
  },
  metricLabel: { fontSize: 12, color: "rgba(0,0,0,0.55)", marginBottom: 4 },
  metricValue: { fontSize: 14, fontWeight: 650 },
  footer: { marginTop: 10 },
  muted: { fontSize: 12, color: "rgba(0,0,0,0.55)" },
  errorTitle: { fontSize: 13, fontWeight: 700, marginBottom: 6 },
};
