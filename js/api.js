(function () {
  "use strict";

  const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
  const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

  class WeatherApiError extends Error {
    constructor(message, status = null) {
      super(message);
      this.name = "WeatherApiError";
      this.status = status;
    }
  }

  async function fetchJson(url) {
    let response;
    try {
      response = await fetch(url);
    } catch (error) {
      throw new WeatherApiError("Unable to connect to the weather service.");
    }

    if (!response.ok) {
      throw new WeatherApiError("The weather service returned an error.", response.status);
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new WeatherApiError("The weather service returned invalid data.");
    }

    if (data.error) {
      throw new WeatherApiError(data.reason || "The weather service could not complete the request.");
    }
    return data;
  }

  async function geocodeCity(cityName) {
    const query = new URLSearchParams({
      name: cityName,
      count: "5",
      language: "en",
      format: "json"
    });
    const data = await fetchJson(`${GEOCODING_URL}?${query.toString()}`);
    return Array.isArray(data.results) && data.results.length ? data.results[0] : null;
  }

  async function fetchWeather(latitude, longitude) {
    const query = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: [
        "temperature_2m",
        "relative_humidity_2m",
        "weather_code",
        "wind_speed_10m",
        "wind_direction_10m",
        "pressure_msl",
        "visibility"
      ].join(","),
      hourly: ["temperature_2m", "weather_code", "relative_humidity_2m", "visibility"].join(","),
      daily: ["weather_code", "temperature_2m_max", "temperature_2m_min"].join(","),
      timezone: "auto",
      forecast_days: "7"
    });

    const data = await fetchJson(`${FORECAST_URL}?${query.toString()}`);
    if (!data.current || !data.hourly || !data.daily) {
      throw new WeatherApiError("The weather response is missing forecast data.");
    }
    return data;
  }

  function getWeatherCondition(code) {
    const conditions = {
      0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
      45: "Fog", 48: "Rime fog", 51: "Light drizzle", 53: "Drizzle",
      55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Heavy freezing drizzle",
      61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain",
      67: "Heavy freezing rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow",
      77: "Snow grains", 80: "Light showers", 81: "Showers", 82: "Heavy showers",
      85: "Snow showers", 86: "Heavy snow showers", 95: "Thunderstorm",
      96: "Thunderstorm with hail", 99: "Severe thunderstorm"
    };
    return conditions[Number(code)] || "Unknown conditions";
  }

  window.WeatherAPI = {
    geocodeCity,
    fetchWeather,
    getWeatherCondition,
    WeatherApiError
  };
})();
