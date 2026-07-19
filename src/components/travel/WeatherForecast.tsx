"use client";

import { useEffect, useState } from "react";
import { CloudSun, Droplets } from "lucide-react";
import { tripWeatherStops } from "@/content/trip";

type ForecastResponse = {
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
  };
};

type DayWeatherBadgeProps = {
  cityId: string;
  date: string;
};

const weatherSymbol = (code: number) => {
  if (code === 0) return "☀️";
  if (code <= 2) return "🌤️";
  if (code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 51 && code <= 67) return "🌧️";
  if (code >= 71 && code <= 77) return "🌨️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code >= 85 && code <= 86) return "🌨️";
  if (code >= 95) return "⛈️";
  return "🌥️";
};

export function DayWeatherBadge({ cityId, date }: DayWeatherBadgeProps) {
  const stop = tripWeatherStops.find((item) => item.id === cityId);
  const [weather, setWeather] = useState<{
    code: number;
    max: number;
    min: number;
    rainRisk: number;
  }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!stop) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      latitude: String(stop.latitude),
      longitude: String(stop.longitude),
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: "Europe/Stockholm",
      start_date: date,
      end_date: date
    });

    async function loadForecast() {
      try {
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
          cache: "no-store",
          signal: controller.signal
        });
        if (!response.ok) throw new Error(`Vädertjänsten svarade ${response.status}`);

        const payload = (await response.json()) as ForecastResponse;
        if (!payload.daily || payload.daily.time[0] !== date) throw new Error("Prognosdata saknas");

        setWeather({
          code: payload.daily.weather_code[0],
          max: Math.round(payload.daily.temperature_2m_max[0]),
          min: Math.round(payload.daily.temperature_2m_min[0]),
          rainRisk: Math.round(payload.daily.precipitation_probability_max[0])
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setFailed(true);
      }
    }

    void loadForecast();
    return () => controller.abort();
  }, [date, stop]);

  if (!stop) return null;

  return (
    <span
      className="travel-day__weather"
      data-testid={`weather-${date}`}
      title={weather ? `${stop.city}: ${weather.max} grader, ${weather.rainRisk} procents regnrisk` : undefined}
    >
      {weather ? (
        <>
          <span className="travel-day__weather-icon" aria-hidden="true">{weatherSymbol(weather.code)}</span>
          <span className="travel-day__weather-reading">
            <strong>{weather.max}°</strong>
            <small>{stop.city} · {weather.min}°</small>
          </span>
          <span className="travel-day__weather-rain"><Droplets aria-hidden="true" size={13} /> {weather.rainRisk}%</span>
        </>
      ) : (
        <>
          <CloudSun aria-hidden="true" size={20} />
          <span className="travel-day__weather-reading">
            <strong>{failed ? "Ej tillgängligt" : "Hämtar…"}</strong>
            <small>{stop.city}</small>
          </span>
        </>
      )}
    </span>
  );
}
