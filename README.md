# Alpine Desk forecast pages

Refreshes the forecast in Alpine Desk's main resort pages about four times a day and publishes them with GitHub Pages. alpinedesk.app forwards those addresses here.

- **Run by hand:** Actions → Refresh forecasts → Run workflow, or `node refresh.mjs` (Node 22, no packages).
- **If a fetch fails**, that resort keeps its last good forecast and the time it was really fetched. A run is marked as failed, and GitHub emails the owner, when a forecast is more than 24 hours old.
- **Don't edit files here.** Everything comes from `tools/build_forecast_feed.mjs` in the Alpine Desk source; only `data/forecast/` is updated by the schedule.

Weather data by [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Resort positions: OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL).
