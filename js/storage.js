(function () {
  "use strict";

  const LAST_CITY_KEY = "atmos.lastCity";
  const LAST_LOCATION_KEY = "atmos.lastLocation";

  function getLastCity() {
    try {
      return localStorage.getItem(LAST_CITY_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  function saveLocation(city, location) {
    try {
      localStorage.setItem(LAST_CITY_KEY, city);
      localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(location));
    } catch (error) {
      // Storage can be unavailable in private browsing or restricted contexts.
    }
  }

  window.WeatherStorage = {
    getLastCity,
    saveLocation
  };
})();
