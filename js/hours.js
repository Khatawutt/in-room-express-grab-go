// MANA In-Room Dining — ordering-hours rules (shop hours + per-station cutoffs).
// Pure functions (no DOM) so they can be unit-tested with a fake clock.
window.OrderHours = (function () {
  function parse(value) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(value == null ? '' : value).trim());
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }
  // Minutes since midnight in the configured time zone (Asia/Bangkok = UTC+7, no DST).
  function minutesNow(tz, date) {
    const d = date || new Date();
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
      const v = {};
      parts.forEach(p => { if (p.type === 'hour' || p.type === 'minute') v[p.type] = Number(p.value); });
      if (Number.isFinite(v.hour) && Number.isFinite(v.minute)) return (v.hour % 24) * 60 + v.minute;
    } catch (e) { /* fall through to UTC+7 */ }
    const b = new Date(d.getTime() + 7 * 3600 * 1000);
    return b.getUTCHours() * 60 + b.getUTCMinutes();
  }
  function isShopOpen(cfg, nowMin) {
    if (!cfg) return true;
    return nowMin >= parse(cfg.open) && nowMin < parse(cfg.close);
  }
  // Cutoff for a station (e.g. PIZZA), as minutes; null = follows the shop close time.
  function cutoffMinutes(cfg, station) {
    const c = cfg && cfg.stationCutoffs && cfg.stationCutoffs[station];
    const m = parse(c);
    return m == null ? null : m;
  }
  function cutoffLabel(cfg, station) {
    return cfg && cfg.stationCutoffs && cfg.stationCutoffs[station] ? String(cfg.stationCutoffs[station]) : '';
  }
  // True when the station still accepts orders now (shop open AND before its own cutoff).
  function isStationOpen(cfg, station, nowMin) {
    if (!isShopOpen(cfg, nowMin)) return false;
    const cut = cutoffMinutes(cfg, station);
    return cut == null || nowMin < cut;
  }
  // Stations whose own cutoff has passed while the shop is still open.
  function closedStations(cfg, nowMin) {
    if (!cfg || !cfg.stationCutoffs || !isShopOpen(cfg, nowMin)) return [];
    return Object.keys(cfg.stationCutoffs).filter(s => !isStationOpen(cfg, s, nowMin)).sort();
  }
  // Split cart lines [{id, station}] into still-orderable and closed lines.
  function partition(cfg, lines, nowMin) {
    const open = [], closed = [];
    lines.forEach(l => (isStationOpen(cfg, l.station, nowMin) ? open : closed).push(l));
    return { open, closed };
  }
  return { parse, minutesNow, isShopOpen, cutoffMinutes, cutoffLabel, isStationOpen, closedStations, partition };
})();
