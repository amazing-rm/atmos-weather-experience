(function () {
  "use strict";

  const LAST_CITY_KEY = "atmos.lastCity";
  const LAST_LOCATION_KEY = "atmos.lastLocation";
  const RECENT_SEARCHES_KEY = "atmos.recentSearches";
  const TEMPERATURE_UNIT_KEY = "atmos.temperatureUnit";
  const LAST_UPDATE_KEY = "atmos.lastUpdate";

  function getLastCity() {
    try {
      return localStorage.getItem(LAST_CITY_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  function isValidLocation(location) {
    if (!location || typeof location !== "object") return false;
    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);
    return typeof location.name === "string" &&
      location.name.trim().length > 0 &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180;
  }

  function saveLocation(city, location) {
    try {
      if (!isValidLocation(location)) return;
      localStorage.setItem(LAST_CITY_KEY, city);
      localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(location));
      const recent = getRecentSearches();
      const cityKey = `${location.latitude},${location.longitude}`.toLowerCase();
      const next = [
        location,
        ...recent.filter((item) => {
          if (!isValidLocation(item)) return false;
          const key = `${item.latitude},${item.longitude}`.toLowerCase();
          return key !== cityKey;
        })
      ].slice(0, 5);
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch (error) {
      // Storage can be unavailable in private browsing or restricted contexts.
    }
  }

  function getRecentSearches() {
    try {
      const value = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || "[]");
      return Array.isArray(value) ? value.filter(isValidLocation) : [];
    } catch (error) {
      return [];
    }
  }

  function getLastLocation() {
    try {
      const value = JSON.parse(localStorage.getItem(LAST_LOCATION_KEY) || "null");
      return isValidLocation(value) ? value : null;
    } catch (error) {
      return null;
    }
  }

  function clearRecentSearches() {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch (error) {
      // Storage can be unavailable in private browsing or restricted contexts.
    }
  }

  function getTemperatureUnit() {
    try {
      const unit = localStorage.getItem(TEMPERATURE_UNIT_KEY);
      return unit === "F" ? "F" : "C";
    } catch (error) {
      return "C";
    }
  }

  function saveTemperatureUnit(unit) {
    try {
      localStorage.setItem(TEMPERATURE_UNIT_KEY, unit === "F" ? "F" : "C");
    } catch (error) {
      // Storage can be unavailable in private browsing or restricted contexts.
    }
  }

  function getLastUpdate() {
    try {
      return localStorage.getItem(LAST_UPDATE_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  function saveLastUpdate(timestamp) {
    try {
      localStorage.setItem(LAST_UPDATE_KEY, String(timestamp));
    } catch (error) {
      // Storage can be unavailable in private browsing or restricted contexts.
    }
  }

  window.WeatherStorage = {
    getLastCity,
    saveLocation,
    getRecentSearches,
    getLastLocation,
    clearRecentSearches,
    getTemperatureUnit,
    saveTemperatureUnit,
    getLastUpdate,
    saveLastUpdate
  };
})();
