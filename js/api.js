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
      response = await fetch(url, { cache: "no-store" });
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
    return Array.isArray(data.results) ? data.results : [];
  }

  async function reverseGeocode(latitude, longitude) {
    const query = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      localityLanguage: "en"
    });
    const data = await fetchJson(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?${query.toString()}`
    );

    const name = data.city || data.locality || data.principalSubdivision || "";
    if (!name) {
      throw new WeatherApiError("Unable to resolve a city name for your coordinates.");
    }

    return {
      name,
      admin1: data.principalSubdivision || "",
      country: data.countryName || data.countryCode || "",
      latitude,
      longitude
    };
  }

  async function fetchWeather(latitude, longitude) {
    const latitudeNumber = Number(latitude);
    const longitudeNumber = Number(longitude);
    if (!Number.isFinite(latitudeNumber) ||
        !Number.isFinite(longitudeNumber) ||
        latitudeNumber < -90 ||
        latitudeNumber > 90 ||
        longitudeNumber < -180 ||
        longitudeNumber > 180) {
      throw new WeatherApiError("Invalid weather coordinates.");
    }

    const query = new URLSearchParams({
      latitude: String(latitudeNumber),
      longitude: String(longitudeNumber),
      current: [
        "temperature_2m",
        "relative_humidity_2m",
        "weather_code",
        "is_day",
        "wind_speed_10m",
        "wind_direction_10m",
        "pressure_msl",
        "visibility"
      ].join(","),
      hourly: ["temperature_2m", "weather_code", "is_day", "relative_humidity_2m", "visibility"].join(","),
      daily: ["weather_code", "temperature_2m_max", "temperature_2m_min", "sunrise", "sunset"].join(","),
      timezone: "auto",
      forecast_days: "7"
    });

    const data = await fetchJson(`${FORECAST_URL}?${query.toString()}`);
    const hasForecastArrays =
      data.hourly &&
      Array.isArray(data.hourly.time) &&
      Array.isArray(data.hourly.temperature_2m) &&
      Array.isArray(data.hourly.weather_code) &&
      data.hourly.time.length > 0 &&
      data.hourly.temperature_2m.length === data.hourly.time.length &&
      data.hourly.weather_code.length === data.hourly.time.length &&
      data.daily &&
      Array.isArray(data.daily.time) &&
      Array.isArray(data.daily.temperature_2m_max) &&
      Array.isArray(data.daily.temperature_2m_min) &&
      data.daily.time.length > 0 &&
      data.daily.temperature_2m_max.length === data.daily.time.length &&
      data.daily.temperature_2m_min.length === data.daily.time.length &&
      (!data.daily.weather_code || Array.isArray(data.daily.weather_code));

    const hasCoreCurrentValues =
      data.current &&
      typeof data.current === "object" &&
      typeof data.current.time === "string" &&
      data.current.temperature_2m !== null &&
      data.current.temperature_2m !== undefined &&
      data.current.temperature_2m !== "" &&
      data.current.weather_code !== null &&
      data.current.weather_code !== undefined &&
      data.current.weather_code !== "" &&
      data.current.is_day !== null &&
      data.current.is_day !== undefined &&
      data.current.is_day !== "" &&
      Number.isFinite(Number(data.current.temperature_2m)) &&
      Number.isFinite(Number(data.current.weather_code)) &&
      Number.isFinite(Number(data.current.is_day));

    if (!hasCoreCurrentValues || !hasForecastArrays) {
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
    reverseGeocode,
    fetchWeather,
    getWeatherCondition,
    WeatherApiError
  };
})();
