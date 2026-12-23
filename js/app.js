(function () {
  "use strict";

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }

      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Unable to load ${src}`));
      document.head.appendChild(script);
    });
  }

  function initializeMobileNavigation() {
    const headerActions = document.querySelector(".header__actions");
    const sidebar = document.querySelector(".sidebar");
    const mobileQuery = window.matchMedia("(max-width: 760px)");

    if (!headerActions || !sidebar) return;

    if (!headerActions.querySelector(".menu-toggle")) {
      const menuButton = document.createElement("button");
      menuButton.className = "menu-toggle";
      menuButton.type = "button";
      menuButton.setAttribute("aria-label", "Open navigation");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-controls", "mobile-sidebar");
      menuButton.innerHTML = "<span></span><span></span><span></span>";
      headerActions.appendChild(menuButton);

      const overlay = document.createElement("button");
      overlay.className = "mobile-overlay";
      overlay.type = "button";
      overlay.setAttribute("aria-label", "Close navigation");
      document.body.appendChild(overlay);

      sidebar.id = "mobile-sidebar";

      const setMenuState = (isOpen) => {
        document.body.classList.toggle("menu-open", isOpen);
        menuButton.classList.toggle("is-active", isOpen);
        menuButton.setAttribute("aria-expanded", String(isOpen));
        menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
      };

      menuButton.addEventListener("click", () => {
        setMenuState(!document.body.classList.contains("menu-open"));
      });
      overlay.addEventListener("click", () => setMenuState(false));
      const navigationLinks = Array.from(sidebar.querySelectorAll("a"));
      const setActiveNavigation = (hash) => {
        navigationLinks.forEach((link) => {
          const isActive = link.getAttribute("href") === hash;
          link.classList.toggle("is-active", isActive);
          if (isActive) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      };
      setActiveNavigation(window.location.hash || "#overview");
      window.addEventListener("hashchange", () => {
        setActiveNavigation(window.location.hash || "#overview");
      });
      navigationLinks.forEach((link) => {
        link.addEventListener("click", () => setMenuState(false));
      });
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") setMenuState(false);
      });

      const handleViewportChange = () => {
        if (!mobileQuery.matches) setMenuState(false);
      };
      mobileQuery.addEventListener("change", handleViewportChange);
    }
  }

  async function initializeWeather() {
    const form = document.querySelector("#search-form");
    const input = document.querySelector("#city-search");
    if (!form || !input || !window.WeatherAPI || !window.WeatherUI || !window.WeatherStorage) {
      return;
    }

    const ui = window.WeatherUI;
    const storage = window.WeatherStorage;
    const { geocodeCity, reverseGeocode, fetchWeather } = window.WeatherAPI;
    const geocodeCache = new Map();
    const forecastCache = new Map();
    let geocodeTimer = null;
    let isSearching = false;
    let isLocating = false;
    let selectedLocation = null;
    let isRefreshing = false;

    ui.setupSearchControls(
      () => ui.hideSuggestions(),
      (locationButton) => detectCurrentLocation(locationButton)
    );
    ui.setupTemperatureToggle(
      storage.getTemperatureUnit(),
      (unit) => storage.saveTemperatureUnit(unit)
    );
    ui.setupRefreshControl(async () => {
      if (!selectedLocation || isRefreshing) return;
      isRefreshing = true;
      ui.setRefreshLoading(true);
      ui.setLoading(true, "Refreshing latest weather...");

      const coordinateKey = `${selectedLocation.latitude},${selectedLocation.longitude}`;
      try {
        const forecast = await fetchWeather(selectedLocation.latitude, selectedLocation.longitude);
        forecastCache.set(coordinateKey, forecast);
        ui.clearError();
        ui.renderCurrent(selectedLocation, forecast);
        ui.renderHourly(forecast);
        ui.renderWeekly(forecast);
        ui.renderHighlights(forecast);
        const updated = new Date();
        ui.setLastUpdated(updated);
        storage.saveLastUpdate(updated.toISOString());
      } catch (error) {
        const message = error instanceof window.WeatherAPI.WeatherApiError
          ? error.message
          : "Unable to refresh weather data.";
        ui.showRetryError(message, () => {
          ui.setRefreshLoading(false);
          const refreshButton = document.querySelector(".refresh-weather");
          if (refreshButton) refreshButton.click();
        });
      } finally {
        isRefreshing = false;
        ui.setRefreshLoading(false);
        ui.setLoading(false);
      }
    }, storage.getLastUpdate());

    function detectCurrentLocation(locationButton) {
      if (isLocating) return;
      if (!navigator.geolocation) {
        ui.showError("Location detection is not supported by this browser.");
        return;
      }

      isLocating = true;
      locationButton.disabled = true;
      locationButton.textContent = "Locating...";
      ui.setLoading(true, "Detecting your location...");

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;
            const forecast = await fetchWeather(latitude, longitude);
            let location;
            try {
              location = await reverseGeocode(latitude, longitude);
            } catch (reverseError) {
              location = {
                name: "Current Location",
                admin1: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
                country: "",
                latitude,
                longitude
              };
            }

            forecastCache.set(`${latitude},${longitude}`, forecast);
            selectedLocation = location;
            ui.clearError();
            ui.renderCurrent(location, forecast);
            ui.renderHourly(forecast);
            ui.renderWeekly(forecast);
            ui.renderHighlights(forecast);
            storage.saveLocation(location.name, location);
            const updated = new Date();
            ui.setLastUpdated(updated);
            storage.saveLastUpdate(updated.toISOString());
            ui.hideSuggestions();
          } catch (error) {
            const message = error instanceof window.WeatherAPI.WeatherApiError
              ? error.message
              : "Unable to determine your location name or load its weather.";
            ui.showRetryError(message, () => detectCurrentLocation(locationButton));
          } finally {
            isLocating = false;
            locationButton.disabled = false;
            locationButton.textContent = "Use My Location";
            ui.setLoading(false);
          }
        },
        (error) => {
          const messages = {
            1: "Location permission was denied. Enable location access or search for a city.",
            2: "Your location is unavailable. Try again or search for a city.",
            3: "Location detection timed out. Try again or search for a city."
          };
          ui.showError(messages[error.code] || "Unable to detect your location.");
          isLocating = false;
          locationButton.disabled = false;
          locationButton.textContent = "Use My Location";
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0
        }
      );
    }

    async function loadLocation(location) {
      if (!location || isSearching) return;
      isSearching = true;
      ui.hideSuggestions();
      ui.setLoading(true, `Loading weather for ${formatLocation(location)}...`);

      const coordinateKey = `${location.latitude},${location.longitude}`;

      try {
        let forecast = forecastCache.get(coordinateKey);
        if (!forecast) {
          forecast = await fetchWeather(location.latitude, location.longitude);
          forecastCache.set(coordinateKey, forecast);
        }

        ui.clearError();
        selectedLocation = location;
        ui.renderCurrent(location, forecast);
        ui.renderHourly(forecast);
        ui.renderWeekly(forecast);
        ui.renderHighlights(forecast);
        storage.saveLocation(location.name, {
          name: location.name,
          latitude: location.latitude,
          longitude: location.longitude,
          admin1: location.admin1,
          country: location.country
        });
        const updated = new Date();
        ui.setLastUpdated(updated);
        storage.saveLastUpdate(updated.toISOString());
        input.value = "";
      } catch (error) {
        const message = error instanceof window.WeatherAPI.WeatherApiError
          ? error.message
          : "Unable to load weather data.";
        ui.showRetryError(message, () => loadLocation(location));
      } finally {
        isSearching = false;
        ui.setLoading(false);
      }
    }

    function formatLocation(location) {
      return [location.name, location.admin1, location.country]
        .filter((value, index, array) => value && array.indexOf(value) === index)
        .join(", ");
    }

    async function geocode(name) {
      const normalized = name.trim();
      if (!normalized) return null;
      if (!geocodeCache.has(normalized.toLowerCase())) {
        const results = await geocodeCity(normalized);
        geocodeCache.set(normalized.toLowerCase(), results);
      }
      return geocodeCache.get(normalized.toLowerCase());
    }

    async function searchCity(cityName) {
      const name = cityName.trim();
      if (!name) {
        ui.showError("Enter a city name to search.");
        input.focus();
        return;
      }
      if (isSearching) return;

      isSearching = true;
      ui.setLoading(true, `Finding ${name}...`);
      try {
        const results = await geocode(name);
        if (!results || results.length === 0) {
          ui.showError(`No location found for "${name}". Check the city name and try again.`);
          ui.hideSuggestions();
          return;
        }

        ui.clearError();
        ui.renderSearchResults(results, (location) => loadLocation(location), name);
      } catch (error) {
        const message = error instanceof window.WeatherAPI.WeatherApiError
          ? error.message
          : "Unable to connect to the search service.";
        ui.showRetryError(message, () => searchCity(name));
      } finally {
        isSearching = false;
        ui.setLoading(false);
      }
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      searchCity(input.value);
    });

    input.addEventListener("input", () => {
      window.clearTimeout(geocodeTimer);
      const name = input.value.trim();
      if (name.length < 2) {
        ui.hideSuggestions();
        return;
      }

      geocodeTimer = window.setTimeout(async () => {
        try {
          const results = await geocode(name);
          if (input.value.trim() === name) {
            ui.renderSearchResults(results || [], (location) => loadLocation(location), name);
          }
        } catch (error) {
          ui.hideSuggestions();
          ui.showError("Unable to update city suggestions. Check your connection and try again.");
        }
      }, 350);
    });

    input.addEventListener("focus", () => {
      if (!input.value.trim()) {
        ui.renderRecentSearches(
          storage.getRecentSearches(),
          (location) => loadLocation(location),
          () => {
            storage.clearRecentSearches();
            ui.hideSuggestions();
          }
        );
      }
    });

    document.addEventListener("click", (event) => {
      const suggestions = document.querySelector(".search-suggestions");
      if (!form.contains(event.target) && !suggestions?.contains(event.target)) {
        ui.hideSuggestions();
      }
    });

    const lastLocation = storage.getLastLocation();
    if (lastLocation) {
      loadLocation(lastLocation);
    }
  }

  async function boot() {
    initializeMobileNavigation();
    try {
      await loadScript("js/storage.js");
      await loadScript("js/api.js");
      await loadScript("js/ui.js");
      await initializeWeather();
    } catch (error) {
      console.error(error);
    }
  }

  boot();
})();
