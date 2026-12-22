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
      sidebar.querySelectorAll("a").forEach((link) => {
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
    const { geocodeCity, fetchWeather } = window.WeatherAPI;

    async function searchCity(cityName) {
      const name = cityName.trim();
      if (!name) {
        ui.showError("Enter a city name to search.");
        input.focus();
        return;
      }

      ui.setLoading(true, `Loading weather for ${name}...`);

      try {
        const location = await geocodeCity(name);
        if (!location) {
          ui.showError(`No location found for "${name}". Check the city name and try again.`);
          return;
        }

        const forecast = await fetchWeather(location.latitude, location.longitude);
        ui.clearError();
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
      } catch (error) {
        ui.showError(
          error instanceof window.WeatherAPI.WeatherApiError
            ? error.message
            : "Unable to load weather data."
        );
      } finally {
        ui.setLoading(false);
        input.value = "";
      }
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      searchCity(input.value);
    });

    const lastCity = storage.getLastCity();
    if (lastCity) {
      input.value = lastCity;
      searchCity(lastCity);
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
