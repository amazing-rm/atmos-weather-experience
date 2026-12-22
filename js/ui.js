(function () {
  "use strict";

  const elements = {};

  function cacheElements() {
    elements.form = document.querySelector("#search-form");
    elements.input = document.querySelector("#city-search");
    elements.button = elements.form ? elements.form.querySelector("button[type=\"submit\"]") : null;
    elements.cityName = document.querySelector("#city-name");
    elements.date = document.querySelector("#weather-date");
    elements.temperature = document.querySelector("#temperature");
    elements.condition = document.querySelector("#weather-condition");
    elements.hourlyList = document.querySelector("#hourly-list");
    elements.weeklyList = document.querySelector("#weekly-list");
    elements.highlightsGrid = document.querySelector("#highlights-grid");
  }

  function ensureStatusElement() {
    if (!elements.form) return null;
    let status = document.querySelector("#weather-status");
    if (!status) {
      status = document.createElement("p");
      status.id = "weather-status";
      status.setAttribute("role", "status");
      status.hidden = true;
      elements.form.after(status);
    }
    return status;
  }

  function setLoading(isLoading, message = "Loading weather...") {
    if (elements.button) {
      elements.button.disabled = isLoading;
      elements.button.textContent = isLoading ? "Loading..." : "Search";
    }
    const status = ensureStatusElement();
    if (status && isLoading) {
      status.textContent = isLoading ? message : "";
      status.hidden = false;
      status.className = "weather-status weather-status--loading";
    }
  }

  function showError(message) {
    const status = ensureStatusElement();
    if (status) {
      status.textContent = message;
      status.hidden = false;
      status.className = "weather-status weather-status--error";
    }
  }

  function clearError() {
    const status = ensureStatusElement();
    if (status) {
      status.textContent = "";
      status.hidden = true;
    }
  }

  function formatDate(dateString, options) {
    const date = new Date(dateString);
    return Number.isNaN(date.getTime())
      ? "--"
      : new Intl.DateTimeFormat("en", options).format(date);
  }

  function formatTime(dateString) {
    const date = new Date(dateString);
    return Number.isNaN(date.getTime())
      ? "--"
      : new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(date);
  }

  function getCardTitle(text) {
    const title = document.createElement("strong");
    title.textContent = text;
    return title;
  }

  function getHourlyIndex(hourly, currentTime) {
    if (!Array.isArray(hourly.time) || hourly.time.length === 0) return 0;
    const current = new Date(currentTime).getTime();
    if (Number.isNaN(current)) return 0;

    let closestIndex = 0;
    let closestDifference = Infinity;
    hourly.time.forEach((time, index) => {
      const difference = Math.abs(new Date(time).getTime() - current);
      if (difference < closestDifference) {
        closestDifference = difference;
        closestIndex = index;
      }
    });
    return closestIndex;
  }

  function windDirection(degrees) {
    if (!Number.isFinite(Number(degrees))) return "--";
    const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return directions[Math.round(Number(degrees) / 45) % 8];
  }

  function formatVisibility(meters) {
    if (!Number.isFinite(Number(meters))) return "--";
    const kilometers = Number(meters) / 1000;
    return `${kilometers.toFixed(kilometers >= 10 ? 0 : 1)} km`;
  }

  function renderCurrent(location, forecast) {
    const region = [location.admin1, location.country].filter(Boolean).join(", ");
    if (elements.cityName) {
      elements.cityName.textContent = region ? `${location.name}, ${region}` : location.name;
    }
    if (elements.date) {
      elements.date.textContent = formatDate(
        forecast.current.time,
        { weekday: "long", month: "long", day: "numeric", year: "numeric" }
      );
    }
    if (elements.temperature) {
      elements.temperature.textContent = `${Math.round(forecast.current.temperature_2m)}°`;
    }
    if (elements.condition) {
      elements.condition.textContent = window.WeatherAPI
        ? window.WeatherAPI.getWeatherCondition(forecast.current.weather_code)
        : "Weather condition";
    }
  }

  function renderHourly(forecast) {
    if (!elements.hourlyList) return;
    elements.hourlyList.replaceChildren();
    const startIndex = getHourlyIndex(forecast.hourly, forecast.current.time);
    const endIndex = Math.min(startIndex + 24, forecast.hourly.time.length);

    for (let index = startIndex; index < endIndex; index += 1) {
      const card = document.createElement("article");
      card.className = "hourly-card";
      card.append(getCardTitle(formatTime(forecast.hourly.time[index])));

      const temperature = document.createElement("p");
      temperature.textContent = `${Math.round(forecast.hourly.temperature_2m[index])}°`;
      card.appendChild(temperature);

      const condition = document.createElement("span");
      condition.textContent = window.WeatherAPI
        ? window.WeatherAPI.getWeatherCondition(forecast.hourly.weather_code[index])
        : "Weather";
      card.appendChild(condition);
      elements.hourlyList.appendChild(card);
    }
  }

  function renderWeekly(forecast) {
    if (!elements.weeklyList) return;
    elements.weeklyList.replaceChildren();
    const count = Math.min(7, forecast.daily.time.length);

    for (let index = 0; index < count; index += 1) {
      const card = document.createElement("article");
      card.className = "weekly-card";
      card.append(getCardTitle(
        formatDate(forecast.daily.time[index], { weekday: "short", month: "short", day: "numeric" })
      ));

      const range = document.createElement("p");
      range.textContent =
        `${Math.round(forecast.daily.temperature_2m_max[index])}° / ` +
        `${Math.round(forecast.daily.temperature_2m_min[index])}°`;
      card.appendChild(range);

      const condition = document.createElement("span");
      condition.textContent = window.WeatherAPI
        ? window.WeatherAPI.getWeatherCondition(forecast.daily.weather_code[index])
        : "Weather";
      card.appendChild(condition);
      elements.weeklyList.appendChild(card);
    }
  }

  function renderHighlights(forecast) {
    if (!elements.highlightsGrid) return;
    elements.highlightsGrid.replaceChildren();
    const hourlyIndex = getHourlyIndex(forecast.hourly, forecast.current.time);
    const hourlyVisibility = forecast.hourly.visibility
      ? forecast.hourly.visibility[hourlyIndex]
      : null;

    const highlights = [
      ["Humidity", `${Math.round(forecast.current.relative_humidity_2m)}%`],
      ["Wind", `${Math.round(forecast.current.wind_speed_10m)} km/h ${windDirection(forecast.current.wind_direction_10m)}`],
      ["Visibility", formatVisibility(forecast.current.visibility ?? hourlyVisibility)],
      ["Pressure", `${Math.round(forecast.current.pressure_msl)} hPa`]
    ];

    highlights.forEach(([label, value]) => {
      const card = document.createElement("article");
      card.className = "highlight-card";
      const title = document.createElement("span");
      title.textContent = label;
      const reading = document.createElement("strong");
      reading.textContent = value;
      card.append(title, reading);
      elements.highlightsGrid.appendChild(card);
    });
  }

  cacheElements();

  window.WeatherUI = {
    setLoading,
    showError,
    clearError,
    renderCurrent,
    renderHourly,
    renderWeekly,
    renderHighlights
  };
})();
