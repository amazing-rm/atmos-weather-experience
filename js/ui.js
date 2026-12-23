(function () {
  "use strict";

  const elements = {};
  let temperatureUnit = "C";
  let cachedLocation = null;
  let cachedForecast = null;

  function formatTemperature(celsius) {
    if (!Number.isFinite(Number(celsius))) return "--°";
    const value = temperatureUnit === "F"
      ? (Number(celsius) * 9 / 5) + 32
      : Number(celsius);
    return `${Math.round(value)}°`;
  }

  function setupTemperatureToggle(initialUnit, onChange) {
    const actions = document.querySelector(".header__actions");
    if (!actions) return null;

    let toggle = actions.querySelector(".temperature-toggle");
    if (!toggle) {
      toggle = document.createElement("div");
      toggle.className = "temperature-toggle";
      toggle.setAttribute("role", "group");
      toggle.setAttribute("aria-label", "Temperature unit");
      toggle.innerHTML =
        '<button type="button" class="temperature-toggle__option" data-unit="C" aria-label="Use Celsius">°C</button>' +
        '<button type="button" class="temperature-toggle__option" data-unit="F" aria-label="Use Fahrenheit">°F</button>';
      actions.insertBefore(toggle, actions.firstChild);
    }

    temperatureUnit = initialUnit === "F" ? "F" : "C";
    toggle.querySelectorAll(".temperature-toggle__option").forEach((button) => {
      const isSelected = button.dataset.unit === temperatureUnit;
      button.classList.toggle("is-active", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
      button.onclick = () => {
        if (temperatureUnit === button.dataset.unit) return;
        temperatureUnit = button.dataset.unit;
        toggle.querySelectorAll(".temperature-toggle__option").forEach((option) => {
          const isActive = option.dataset.unit === temperatureUnit;
          option.classList.toggle("is-active", isActive);
          option.setAttribute("aria-pressed", String(isActive));
        });
        if (typeof onChange === "function") onChange(temperatureUnit);
        rerenderCachedWeather();
      };
    });
    return toggle;
  }

  function setupRefreshControl(onRefresh, initialTimestamp = "") {
    if (!elements.location) return null;

    let button = elements.location.querySelector(".refresh-weather");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "refresh-weather";
      button.setAttribute("aria-label", "Refresh weather");
      button.textContent = "Refresh";
      elements.location.appendChild(button);
    }
    button.onclick = () => onRefresh(button);

    let updated = elements.location.querySelector("#weather-updated");
    if (!updated) {
      updated = document.createElement("p");
      updated.id = "weather-updated";
      updated.className = "weather-updated";
      updated.setAttribute("role", "status");
      elements.location.appendChild(updated);
    }

    if (initialTimestamp) setLastUpdated(initialTimestamp);
    else updated.textContent = "";
    return button;
  }

  function setRefreshLoading(isLoading) {
    const button = elements.location
      ? elements.location.querySelector(".refresh-weather")
      : null;
    if (button) {
      button.disabled = isLoading;
      button.classList.toggle("is-refreshing", isLoading);
      button.textContent = isLoading ? "Refreshing..." : "Refresh";
      button.setAttribute("aria-busy", String(isLoading));
      button.setAttribute(
        "aria-label",
        isLoading ? "Refreshing weather" : "Refresh weather"
      );
    }
  }

  function setLastUpdated(timestamp) {
    const updated = elements.location
      ? elements.location.querySelector("#weather-updated")
      : null;
    if (!updated) return;
    const date = new Date(timestamp);
    updated.textContent = Number.isNaN(date.getTime())
      ? ""
      : `Last updated ${new Intl.DateTimeFormat("en", {
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit"
        }).format(date)}`;
  }

  function rerenderCachedWeather() {
    if (cachedForecast) {
      if (cachedLocation) renderCurrent(cachedLocation, cachedForecast);
      renderHourly(cachedForecast);
      renderWeekly(cachedForecast);
    }
  }

  function cacheElements() {
    elements.form = document.querySelector("#search-form");
    elements.input = document.querySelector("#city-search");
    elements.button = elements.form ? elements.form.querySelector("button[type=\"submit\"]") : null;
    elements.cityName = document.querySelector("#city-name");
    elements.date = document.querySelector("#weather-date");
    elements.temperature = document.querySelector("#temperature");
    elements.condition = document.querySelector("#weather-condition");
    elements.currentWeather = document.querySelector(".current-weather");
    elements.location = document.querySelector(".current-weather__location");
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

  function showRetryError(message, retryCallback) {
    const status = ensureStatusElement();
    if (!status) return;
    status.replaceChildren();
    status.hidden = false;
    status.className = "weather-status weather-status--error";

    const messageText = document.createElement("span");
    messageText.textContent = message;
    status.appendChild(messageText);

    if (typeof retryCallback === "function") {
      const retryButton = document.createElement("button");
      retryButton.type = "button";
      retryButton.className = "weather-status__retry";
      retryButton.textContent = "Retry";
      retryButton.addEventListener("click", retryCallback);
      status.appendChild(retryButton);
    }
  }

  function setupSearchControls(onClear, onLocate) {
    if (!elements.form) return null;

    if (elements.input) {
      elements.input.setAttribute("role", "combobox");
      elements.input.setAttribute("aria-autocomplete", "list");
      elements.input.setAttribute("aria-expanded", "false");
      elements.input.setAttribute("aria-controls", "city-search-suggestions");
    }

    let field = elements.form.querySelector(".search-form__field");
    if (!field) {
      field = document.createElement("div");
      field.className = "search-form__field";
      if (elements.input) {
        elements.form.insertBefore(field, elements.input);
        field.appendChild(elements.input);
      }
    }

    let panel = document.querySelector(".search-suggestions");
    if (!panel) {
      panel = document.createElement("div");
      panel.className = "search-suggestions";
      panel.id = "city-search-suggestions";
      panel.hidden = true;
      panel.setAttribute("role", "listbox");
      panel.setAttribute("aria-label", "City search suggestions");
      field.appendChild(panel);
    } else {
      panel.id = "city-search-suggestions";
      panel.setAttribute("role", "listbox");
      field.appendChild(panel);
    }
    elements.suggestions = panel;

    if (elements.input) {
      elements.input.addEventListener("keydown", (event) => {
        if (!elements.suggestions || elements.suggestions.hidden) return;
        const options = Array.from(elements.suggestions.querySelectorAll(".search-suggestion"));
        if (options.length === 0) {
          if (event.key === "Escape") hideSuggestions();
          return;
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          const current = Number(elements.suggestions.dataset.activeIndex || "-1");
          setActiveSuggestion(current + 1);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          const current = Number(elements.suggestions.dataset.activeIndex || "0");
          setActiveSuggestion(current - 1);
        } else if (event.key === "Enter") {
          event.preventDefault();
          const current = Number(elements.suggestions.dataset.activeIndex || "0");
          const option = options[Math.min(Math.max(current, 0), options.length - 1)];
          option?.click();
        } else if (event.key === "Escape") {
          event.preventDefault();
          hideSuggestions();
          elements.input.blur();
        }
      });
    }

    let clearButton = elements.form.querySelector(".search-form__clear");
    if (!clearButton) {
      clearButton = document.createElement("button");
      clearButton.type = "button";
      clearButton.className = "search-form__clear";
      clearButton.textContent = "Clear";
      clearButton.setAttribute("aria-label", "Clear city search");
      elements.form.appendChild(clearButton);
    }
    clearButton.onclick = () => {
      if (elements.input) elements.input.value = "";
      if (typeof onClear === "function") onClear();
      if (elements.input) elements.input.focus();
    };

    let locationButton = elements.form.querySelector(".search-form__location");
    if (!locationButton) {
      locationButton = document.createElement("button");
      locationButton.type = "button";
      locationButton.className = "search-form__location";
      locationButton.textContent = "Use My Location";
      locationButton.setAttribute("aria-label", "Use my current location");
      elements.form.insertBefore(locationButton, clearButton);
    }
    locationButton.onclick = () => {
      if (typeof onLocate === "function") onLocate(locationButton);
    };

    return panel;
  }

  function hideSuggestions() {
    if (elements.suggestions) {
      elements.suggestions.hidden = true;
      elements.suggestions.replaceChildren();
      elements.suggestions.removeAttribute("data-active-index");
    }
    if (elements.input) {
      elements.input.setAttribute("aria-expanded", "false");
      elements.input.removeAttribute("aria-activedescendant");
    }
  }

  function setActiveSuggestion(index) {
    if (!elements.suggestions) return;
    const options = Array.from(elements.suggestions.querySelectorAll(".search-suggestion"));
    if (options.length === 0) {
      hideSuggestions();
      return;
    }
    const normalizedIndex = ((index % options.length) + options.length) % options.length;
    options.forEach((option, optionIndex) => {
      const isActive = optionIndex === normalizedIndex;
      option.classList.toggle("is-active", isActive);
      option.setAttribute("aria-selected", String(isActive));
      if (isActive) {
        option.scrollIntoView({ block: "nearest" });
        elements.input?.setAttribute("aria-activedescendant", option.id);
      }
    });
    elements.suggestions.dataset.activeIndex = String(normalizedIndex);
  }

  function appendMatchText(container, text, query) {
    const value = String(text || "");
    const normalizedQuery = String(query || "").trim();
    if (!normalizedQuery) {
      container.textContent = value;
      return;
    }
    const matchIndex = value.toLowerCase().indexOf(normalizedQuery.toLowerCase());
    if (matchIndex < 0) {
      container.textContent = value;
      return;
    }
    container.append(
      document.createTextNode(value.slice(0, matchIndex)),
      Object.assign(document.createElement("mark"), {
        textContent: value.slice(matchIndex, matchIndex + normalizedQuery.length)
      }),
      document.createTextNode(value.slice(matchIndex + normalizedQuery.length))
    );
  }

  function renderSearchResults(results, onSelect, query = "") {
    if (!elements.suggestions) return;
    elements.suggestions.replaceChildren();

    if (!Array.isArray(results) || results.length === 0) {
      const empty = document.createElement("p");
      empty.className = "search-suggestions__empty";
      empty.textContent = "No matching cities found.";
      elements.suggestions.appendChild(empty);
      elements.suggestions.hidden = false;
      elements.input?.setAttribute("aria-expanded", "true");
      elements.suggestions.removeAttribute("data-active-index");
      return;
    }

    results.slice(0, 5).forEach((location, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "search-suggestion";
      button.id = `city-suggestion-${index + 1}`;
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", "false");

      const icon = document.createElement("span");
      icon.className = "search-suggestion__icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "\u2315";

      const copy = document.createElement("span");
      copy.className = "search-suggestion__copy";
      const city = document.createElement("strong");
      appendMatchText(city, location.name, query);
      const region = [location.admin1, location.country].filter(Boolean).join(", ");
      const secondary = document.createElement("span");
      secondary.textContent = region;
      copy.append(city, secondary);
      button.append(icon, copy);
      button.addEventListener("click", () => onSelect(location));
      elements.suggestions.appendChild(button);
    });
    elements.suggestions.hidden = false;
    elements.input?.setAttribute("aria-expanded", "true");
    setActiveSuggestion(0);
  }

  function renderRecentSearches(recent, onSelect, onClear) {
    if (!elements.suggestions) return;
    elements.suggestions.replaceChildren();

    if (!Array.isArray(recent) || recent.length === 0) {
      elements.suggestions.hidden = true;
      return;
    }

    const heading = document.createElement("div");
    heading.className = "search-suggestions__heading";
    const title = document.createElement("span");
    title.textContent = "Recent searches";
    const clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.textContent = "Clear history";
    clearButton.addEventListener("click", onClear);
    heading.append(title, clearButton);
    elements.suggestions.appendChild(heading);

    recent.forEach((location, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "search-suggestion";
      button.id = `recent-suggestion-${index + 1}`;
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", "false");

      const icon = document.createElement("span");
      icon.className = "search-suggestion__icon search-suggestion__icon--recent";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "\u21BA";

      const copy = document.createElement("span");
      copy.className = "search-suggestion__copy";
      const city = document.createElement("strong");
      city.textContent = location.name;
      const secondary = document.createElement("span");
      secondary.textContent = [location.admin1, location.country].filter(Boolean).join(", ");
      copy.append(city, secondary);
      button.append(icon, copy);
      button.addEventListener("click", () => onSelect(location));
      elements.suggestions.appendChild(button);
    });
    elements.suggestions.hidden = false;
    elements.input?.setAttribute("aria-expanded", "true");
    setActiveSuggestion(0);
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
    if (meters === null || meters === undefined || meters === "") return "--";
    if (!Number.isFinite(Number(meters))) return "--";
    const kilometers = Number(meters) / 1000;
    return `${kilometers.toFixed(kilometers >= 10 ? 0 : 1)} km`;
  }

  function getFiniteNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function getWeatherIcon(code, isDay = 1) {
    const weatherCode = Number(code);
    const night = Number(isDay) === 0;

    if (weatherCode === 0) return night ? "☾" : "☀";
    if (weatherCode === 1) return night ? "☾" : "🌤";
    if (weatherCode === 2) return night ? "☁" : "🌤";
    if (weatherCode === 3) return "☁";
    if ([45, 48].includes(weatherCode)) return "🌫";
    if (weatherCode >= 51 && weatherCode <= 57) return "🌦";
    if (weatherCode >= 61 && weatherCode <= 67) return "🌧";
    if (weatherCode >= 71 && weatherCode <= 77) return "❄";
    if (weatherCode >= 80 && weatherCode <= 82) return "🌦";
    if (weatherCode >= 85 && weatherCode <= 86) return "🌨";
    if (weatherCode >= 95) return "⛈";
    return "•";
  }

  function getWeatherTheme(code) {
    const weatherCode = Number(code);
    if ([0, 1].includes(weatherCode)) return "clear";
    if ([2, 3].includes(weatherCode)) return "cloudy";
    if ((weatherCode >= 51 && weatherCode <= 57) ||
        (weatherCode >= 61 && weatherCode <= 67) ||
        (weatherCode >= 80 && weatherCode <= 82)) return "rain";
    if ((weatherCode >= 71 && weatherCode <= 77) ||
        (weatherCode >= 85 && weatherCode <= 86)) return "snow";
    if (weatherCode >= 95) return "storm";
    if ([45, 48].includes(weatherCode)) return "fog";
    return "cloudy";
  }

  function applyWeatherTheme(code, isDay = 1) {
    const theme = getWeatherTheme(code);
    const time = Number(isDay) === 0 ? "night" : "day";
    document.body.dataset.weather = theme;
    document.body.dataset.time = time;
  }

  function getWeatherEffect(code, isDay = 1) {
    const weatherCode = Number(code);
    if (weatherCode >= 95) return "storm";
    if ((weatherCode >= 51 && weatherCode <= 57) ||
        (weatherCode >= 61 && weatherCode <= 67) ||
        (weatherCode >= 80 && weatherCode <= 82)) return "rain";
    if ((weatherCode >= 71 && weatherCode <= 77) ||
        (weatherCode >= 85 && weatherCode <= 86)) return "snow";
    if ([45, 48].includes(weatherCode)) return "fog";
    if ([2, 3].includes(weatherCode)) return "cloudy";
    if ([0, 1].includes(weatherCode)) {
      return Number(isDay) === 0 ? "night" : "clear";
    }
    return "cloudy";
  }

  function getTemperatureCategory(celsius) {
    const temperature = Number(celsius);
    if (!Number.isFinite(temperature)) return "temperature-unknown";
    if (temperature > 35) return "temperature-hot";
    if (temperature >= 28) return "temperature-warm";
    if (temperature >= 18) return "temperature-comfort";
    if (temperature >= 10) return "temperature-cool";
    return "temperature-icy";
  }

  function applyCardAtmosphere(card, code, celsius, isDay = 1) {
    card.classList.add(
      `weather-effect-${getWeatherEffect(code, isDay)}`,
      getTemperatureCategory(celsius)
    );
  }

  function ensureWeatherScene() {
    const container = elements.currentWeather
      || document.querySelector(".current-weather");
    if (!container) return null;
    let scene = container.querySelector(".weather-scene");
    if (!scene) {
      scene = document.createElement("div");
      scene.className = "weather-scene";
      scene.setAttribute("aria-hidden", "true");

      const sun = document.createElement("div");
      sun.className = "weather-sun";
      sun.innerHTML =
        '<span class="weather-sun__rays"></span>' +
        '<span class="weather-sun__core"></span>' +
        '<span class="weather-sun__glow"></span>';

      const moon = document.createElement("div");
      moon.className = "weather-moon";

      const clouds = document.createElement("div");
      clouds.className = "weather-clouds";
      for (let index = 0; index < 4; index += 1) {
        const cloud = document.createElement("span");
        cloud.className = "weather-cloud";
        clouds.appendChild(cloud);
      }

      const rain = document.createElement("div");
      rain.className = "weather-rain";
      for (let index = 0; index < 16; index += 1) {
        const streak = document.createElement("span");
        streak.style.setProperty("--rain-delay", `${-(index % 8) * 0.17}s`);
        streak.style.setProperty("--rain-left", `${(index * 6.7) % 100}%`);
        streak.style.setProperty("--rain-speed", `${0.72 + (index % 5) * 0.13}s`);
        rain.appendChild(streak);
      }

      const snow = document.createElement("div");
      snow.className = "weather-snow";
      for (let index = 0; index < 20; index += 1) {
        const flake = document.createElement("span");
        flake.style.setProperty("--snow-delay", `${-(index % 10) * 0.31}s`);
        flake.style.setProperty("--snow-left", `${(index * 5.3) % 100}%`);
        flake.style.setProperty("--snow-size", `${4 + (index % 5) * 2}px`);
        flake.style.setProperty("--snow-speed", `${5.2 + (index % 7) * 0.55}s`);
        snow.appendChild(flake);
      }

      const mist = document.createElement("div");
      mist.className = "weather-mist";
      mist.innerHTML =
        '<span></span><span></span><span></span>';

      const stars = document.createElement("div");
      stars.className = "weather-stars";
      for (let index = 0; index < 12; index += 1) {
        const star = document.createElement("span");
        star.style.setProperty("--star-left", `${8 + (index * 7.8) % 88}%`);
        star.style.setProperty("--star-top", `${8 + (index * 13) % 58}%`);
        star.style.setProperty("--star-delay", `${-(index % 6) * 0.4}s`);
        stars.appendChild(star);
      }

      const lightning = document.createElement("div");
      lightning.className = "weather-lightning";

      scene.append(sun, moon, clouds, rain, snow, mist, stars, lightning);
      container.prepend(scene);
    }
    return scene;
  }

  function getSolarPhase(forecast) {
    if (!forecast?.daily?.sunrise || !forecast?.daily?.sunset ||
        !forecast?.current?.time) return "";
    const current = new Date(forecast.current.time);
    const sunrise = new Date(forecast.daily.sunrise[0]);
    const sunset = new Date(forecast.daily.sunset[0]);
    if (Number.isNaN(current.getTime()) ||
        Number.isNaN(sunrise.getTime()) ||
        Number.isNaN(sunset.getTime())) return "";

    const toMinutes = (date) => date.getHours() * 60 + date.getMinutes();
    const now = toMinutes(current);
    if (Math.abs(now - toMinutes(sunrise)) <= 75) return "sunrise";
    if (Math.abs(now - toMinutes(sunset)) <= 75) return "sunset";
    return "";
  }

  function updateWeatherScene(forecast) {
    const scene = ensureWeatherScene();
    if (!scene) return;
    const effect = getWeatherEffect(
      forecast.current.weather_code,
      forecast.current.is_day
    );
    const solarPhase = effect === "clear"
      ? getSolarPhase(forecast)
      : "";
    const sceneEffect = solarPhase || effect;
    ["clear", "sunrise", "sunset", "night", "cloudy", "rain", "storm", "snow", "fog"]
      .forEach((name) => scene.classList.remove(`weather-scene--${name}`));
    scene.classList.add(`weather-scene--${sceneEffect}`);
  }

  function renderCurrent(location, forecast) {
    cachedLocation = location;
    cachedForecast = forecast;
    applyWeatherTheme(forecast.current.weather_code, forecast.current.is_day);
    updateWeatherScene(forecast);
    const currentWeather = document.querySelector(".current-weather");
    if (currentWeather) {
      const effects = ["clear", "cloudy", "rain", "storm", "snow", "fog", "night"];
      const temperatures = [
        "temperature-hot", "temperature-warm", "temperature-comfort",
        "temperature-cool", "temperature-icy", "temperature-unknown"
      ];
      [...effects, ...temperatures].forEach((name) => {
        currentWeather.classList.remove(`weather-effect-${name}`, name);
      });
      currentWeather.classList.add(
        `weather-effect-${getWeatherEffect(
          forecast.current.weather_code,
          forecast.current.is_day
        )}`,
        getTemperatureCategory(forecast.current.temperature_2m)
      );
    }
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
      elements.temperature.textContent = formatTemperature(forecast.current.temperature_2m);
    }
    if (elements.condition) {
      elements.condition.textContent = window.WeatherAPI
        ? window.WeatherAPI.getWeatherCondition(forecast.current.weather_code)
        : "Weather condition";
    }
  }

  function renderHourly(forecast) {
    if (!elements.hourlyList) return;
    cachedForecast = forecast;
    elements.hourlyList.replaceChildren();
    const startIndex = getHourlyIndex(forecast.hourly, forecast.current.time);
    const endIndex = Math.min(startIndex + 24, forecast.hourly.time.length);

    for (let index = startIndex; index < endIndex; index += 1) {
      const card = document.createElement("article");
      card.className = "hourly-card";
      if (index === startIndex) card.classList.add("hourly-card--current");
      card.append(getCardTitle(formatTime(forecast.hourly.time[index])));

      const temperature = document.createElement("p");
      const hourlyTemperature = forecast.hourly.temperature_2m[index];
      applyCardAtmosphere(
        card,
        forecast.hourly.weather_code[index],
        hourlyTemperature,
        forecast.hourly.is_day ? forecast.hourly.is_day[index] : 1
      );
      temperature.textContent = formatTemperature(hourlyTemperature);
      card.appendChild(temperature);

      const icon = document.createElement("span");
      icon.className = "weather-icon";
      icon.setAttribute("aria-label", "Weather icon");
      icon.textContent = getWeatherIcon(
        forecast.hourly.weather_code[index],
        forecast.hourly.is_day ? forecast.hourly.is_day[index] : 1
      );
      card.appendChild(icon);

      const condition = document.createElement("span");
      condition.className = "forecast-condition";
      condition.textContent = window.WeatherAPI
        ? window.WeatherAPI.getWeatherCondition(forecast.hourly.weather_code[index])
        : "Weather";
      card.appendChild(condition);
      elements.hourlyList.appendChild(card);
    }
  }

  function renderWeekly(forecast) {
    if (!elements.weeklyList) return;
    cachedForecast = forecast;
    elements.weeklyList.replaceChildren();
    const count = Math.min(7, forecast.daily.time.length);

    for (let index = 0; index < count; index += 1) {
      const card = document.createElement("article");
      card.className = "weekly-card";
      const title = document.createElement("strong");
      title.className = "weekly-card__title";
      title.textContent = formatDate(
        forecast.daily.time[index],
        { weekday: "short", month: "short", day: "numeric" }
      );
      card.appendChild(title);

      const icon = document.createElement("span");
      icon.className = "weather-icon weather-icon--weekly";
      icon.setAttribute("aria-label", "Weather icon");
      icon.textContent = getWeatherIcon(forecast.daily.weather_code[index], 1);
      card.appendChild(icon);

      const range = document.createElement("p");
      range.className = "weekly-card__range";
      const high = forecast.daily.temperature_2m_max[index];
      const low = forecast.daily.temperature_2m_min[index];
      applyCardAtmosphere(
        card,
        forecast.daily.weather_code[index],
        high,
        1
      );
      range.textContent =
        `${formatTemperature(high)} / ${formatTemperature(low)}`;
      card.appendChild(range);

      const condition = document.createElement("span");
      condition.className = "forecast-condition";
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
    const humidity = getFiniteNumber(forecast.current.relative_humidity_2m);
    const windSpeed = getFiniteNumber(forecast.current.wind_speed_10m);
    const windDegrees = getFiniteNumber(forecast.current.wind_direction_10m);
    const pressure = getFiniteNumber(forecast.current.pressure_msl);
    const visibility = getFiniteNumber(
      forecast.current.visibility !== null &&
      forecast.current.visibility !== undefined
        ? forecast.current.visibility
        : hourlyVisibility
    );

    const highlights = [
      ["Humidity", "humidity", "\u25C9", Number.isFinite(humidity) ? `${Math.round(humidity)}%` : "--"],
      ["Wind speed", "wind", "\u21D7", Number.isFinite(windSpeed)
        ? `${Math.round(windSpeed)} km/h ${windDirection(windDegrees)}`
        : "--"],
      ["Visibility", "visibility", "\u25CE", formatVisibility(visibility)],
      ["Atmospheric pressure", "pressure", "\u25CF", Number.isFinite(pressure) ? `${Math.round(pressure)} hPa` : "-- hPa"]
    ];

    highlights.forEach(([label, type, iconText, value]) => {
      const card = document.createElement("article");
      card.className = `highlight-card highlight-card--${type}`;

      const header = document.createElement("div");
      header.className = "highlight-card__header";

      const title = document.createElement("span");
      title.className = "highlight-card__title";
      title.textContent = label;

      const icon = document.createElement("span");
      icon.className = "highlight-card__icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = iconText;

      header.append(title, icon);

      const reading = document.createElement("strong");
      reading.className = "highlight-card__reading";
      reading.textContent = value;

      card.append(header, reading);
      elements.highlightsGrid.appendChild(card);
    });
  }

  cacheElements();

  window.WeatherUI = {
    setLoading,
    showError,
    showRetryError,
    clearError,
    setupSearchControls,
    setupTemperatureToggle,
    setupRefreshControl,
    setRefreshLoading,
    setLastUpdated,
    renderSearchResults,
    renderRecentSearches,
    hideSuggestions,
    renderCurrent,
    renderHourly,
    renderWeekly,
    renderHighlights,
    applyWeatherTheme,
    getWeatherTheme
  };
})();
