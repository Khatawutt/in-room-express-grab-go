# Staging (simulated) — In-Room Express

Separate test environment. Nothing here talks to Google, the production Apps Script, the real sheet, POS or kitchen printers.

- `gas-runtime.js` runs the **real** `apps-script/OrderSystem.gs` in Node with an in-memory sheet (= simulated kitchen queue).
- `server.js` serves it at `http://127.0.0.1:8787/exec` (`node staging/server.js`). Data is lost on restart.
- Server-side cutoff lives in `OrderSystem.gs` (`orderHoursRejection_`). It is OFF unless Script Property `ORDER_HOURS_ENFORCE=true`, so the live script is unchanged until deliberately enabled. Station comes from the trusted menu table (`TRUSTED_MENU_STATIONS`), never from what the phone sends.
- The staging build of the app (`js/config.js`: `environment:'staging'`) refuses to send unless the URL is allow-listed and `?action=whoami` answers `environment:"staging"`.
- Tests: `node test_staging.js`, `python -X utf8 -I staging/staging_e2e.py "<repo path>"`.

Do NOT merge `js/config.js` from this branch to main.
