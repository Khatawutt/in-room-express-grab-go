// STAGING ONLY — simulated Google Apps Script runtime (in-memory sheet = simulated kitchen queue).
// Runs the real apps-script/OrderSystem.gs source. Never contacts Google or the production sheet.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// --- Mock Google Apps Script services ---
class SimulatedRange {
  constructor(sheet, row, col, numRows, numCols) {
    this.sheet = sheet; this.row = row; this.col = col; this.numRows = numRows; this.numCols = numCols;
    this.values = [];
    for (let r = 0; r < numRows; r++) {
      this.values[r] = [];
      for (let c = 0; c < numCols; c++) {
        const sr = row - 1 + r, sc = col - 1 + c;
        this.values[r][c] = (sr >= 0 && sr < sheet.data.length && sc >= 0 && sc < sheet.data[sr].length) ? sheet.data[sr][sc] : '';
      }
    }
  }
  getValues() { return this.values; }
  getValue() { return this.values[0] ? this.values[0][0] : ''; }
  getDisplayValues() { return this.values.map(row => row.map(String)); }
  setValue(v) { const r=this.row-1, c=this.col-1; const s=this.sheet; while(s.data.length<=r)s.data.push([]); while(s.data[r].length<=c)s.data[r].push(''); s.data[r][c]=v; s.lastRow=Math.max(s.lastRow,r+1); s.lastCol=Math.max(s.lastCol,c+1); return this; }
  setValues(vs) { const s=this.sheet; for (let i=0;i<vs.length;i++) { const r=this.row-1+i; while(s.data.length<=r)s.data.push([]); for (let j=0;j<vs[i].length;j++) { const c=this.col-1+j; while(s.data[r].length<=c)s.data[r].push(''); s.data[r][c]=vs[i][j]; } } s.lastRow=s.data.length; s.lastCol=s.data[0]?s.data[0].length:0; return this; }
}

class SimulatedSheet {
  constructor(name, data, sheetId) {
    this.name = name; this.data = data.map(row=>row.slice()); this.sheetId = sheetId;
    this.lastRow = this.data.length; this.lastCol = this.data[0] ? this.data[0].length : 0;
    this.maxRows = Math.max(this.data.length, 1); this.insertedRows = 0;
  }
  getMaxRows() { return Math.max(this.maxRows, this.data.length); }
  insertRowsAfter(after, count) { this.maxRows = this.getMaxRows() + count; this.insertedRows += count; return this; }
  getName() { return this.name; }
  getSheetId() { return this.sheetId; }
  getLastRow() { return this.lastRow; }
  getLastColumn() { return this.lastCol; }
  getRange(row,col,numRows=1,numCols=1) { return new SimulatedRange(this,row,col,numRows,numCols); }
  getDataRange() { return this.getRange(1,1,this.lastRow,this.lastCol); }
  insertColumnAfter(after) { const ci=after; for(let r=0;r<this.data.length;r++) this.data[r].splice(ci,0,''); this.lastCol=this.data[0]?this.data[0].length:0; return this; }
  appendRow(row) { this.data.push(row.slice()); this.lastRow=this.data.length; if(row.length>this.lastCol)this.lastCol=row.length; return this; }
}

class SimulatedSpreadsheet {
  constructor(sheets){ this.sheets=sheets; }
  getSheets(){return this.sheets;}
  getSheetByName(name){return this.sheets.find(sheet=>sheet.name===name)||null;}
  insertSheet(name){const sheet=new SimulatedSheet(name,[],this.sheets.length+20000);this.sheets.push(sheet);return sheet;}
  getSpreadsheetTimeZone(){return 'Asia/Bangkok';}
}

function pad(n,w){return String(n).padStart(w,'0');}
function formatDateMs(ms,tz,fmt){
  const d=new Date(ms);
  if(fmt==='HH:mm') {
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);
    return parts.find(part=>part.type==='hour').value+':'+parts.find(part=>part.type==='minute').value;
  }
  if(fmt==='yyyy-MM-dd') return new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
  return d.toISOString();
}

const STAGING_GID = 1306309405; // same gid constant the .gs looks up, but in an in-memory sheet

function createRuntime(options) {
  const opts = options || {};
  const menuPath = opts.menuPath || path.join(__dirname, '..', 'data', 'menuData.json');
  const gsPath = opts.gsPath || path.join(__dirname, '..', 'apps-script', 'OrderSystem.gs');
  const menu = JSON.parse(fs.readFileSync(menuPath, 'utf8'));
  const trusted = buildTrustedStations(menu);
  const state = {
    fixedNowMs: null,          // staging clock override (null = real server clock)
    lockFree: true,
    props: {
      KDS_ACTION_TOKEN: 'staging-kds-token',
      ORDER_HOURS_ENFORCE: opts.enforce === false ? 'false' : 'true',
      TRUSTED_MENU_STATIONS: JSON.stringify(trusted)
    },
    sheet: new SimulatedSheet('STAGING Orders (simulated)', [], STAGING_GID),
    requests: 0
  };
  state.spreadsheet = new SimulatedSpreadsheet([state.sheet]);

  const RealDate = Date;
  class StagingDate extends RealDate {
    constructor(...args) {
      if (args.length === 0 && state.fixedNowMs != null) super(state.fixedNowMs);
      else super(...args);
    }
    static now() { return state.fixedNowMs != null ? state.fixedNowMs : RealDate.now(); }
  }

  const sandbox = {
    console: { error() {}, log() {}, warn() {} },
    JSON, Math, Number, String, Array, Object, Error, Date: StagingDate, Intl, Set, Map, RegExp, Boolean, parseInt, parseFloat, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: () => state.spreadsheet, flush() {} },
    Utilities: {
      formatDate: (date, tz, fmt) => formatDateMs(date.getTime(), tz, fmt),
      getUuid: () => 'staging-uuid-' + Math.random().toString(36).slice(2),
      base64Decode: s => Buffer.from(s, 'base64'),
      newBlob: (bytes, mime, name) => ({ getBytes: () => bytes, getContentType: () => mime, getName: () => name })
    },
    DriveApp: { getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => ({ getUrl: () => 'staging://folder', createFile: b => ({ getUrl: () => 'staging://file/' + b.getName() }) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => state.lockFree, waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in state.props ? state.props[k] : null) }) },
    ContentService: {
      createTextOutput: s => ({ body: s, setMimeType() { return this; }, getContent() { return this.body; } }),
      MimeType: { JSON: 'application/json' }
    }
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(gsPath, 'utf8'), context, { filename: 'OrderSystem.gs' });

  function call(fn, arg) {
    context.__arg = arg;
    const out = vm.runInContext(fn + '(__arg)', context);
    return JSON.parse(out.getContent());
  }
  return {
    state,
    post(body) { state.requests++; return call('doPost', { postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }); },
    get(parameter) { state.requests++; return call('doGet', { parameter }); },
    setClock(isoOrNull) { state.fixedNowMs = isoOrNull == null ? null : new RealDate(isoOrNull).getTime(); },
    reset() { state.sheet.data = []; state.sheet.lastRow = 0; state.sheet.lastCol = 0; },
    rowCount() { return Math.max(0, state.sheet.getLastRow() - 1); },
    token: () => state.props.KDS_ACTION_TOKEN
  };
}

// station per menu item, using the same rules as js/menu.js stationOf (server side copy = trusted source)
function buildTrustedStations(menu) {
  const items = Array.isArray(menu) ? menu : (menu.items || []);
  const norm = v => String(v || '').trim().toLowerCase();
  const stationOf = i => {
    const raw = String(i.station || '').trim().toUpperCase();
    if (raw === 'KITCHEN' || raw === 'PIZZA' || raw === 'BAR') return raw;
    const cat = norm(i.desc || '');
    const text = [i.name, i.name_th, i.name_en, i.name_zh].filter(Boolean).join(' ');
    if (cat === 'pizza' || /pizza|พิซซ่า|披萨/i.test(text)) return 'PIZZA';
    if (cat === 'น้ำ' || cat.includes('cake') || cat.includes('bakery') || cat.includes('beverage') || cat.includes('drink')) return 'BAR';
    if (cat === 'recommend' && /(เค้ก|บราวนี่|ทีรามิสุ|เบเกอรี่|กาแฟ|โซดา|น้ำแร่|น้ำเปล่า|เบียร์|ไวน์|\b(cake|brownie|tiramisu|cheesecake|bakery|wine|beer|coffee|tea|latte|matcha|soda|smoothie|juice|kombucha)\b)/i.test(text)) return 'BAR';
    return 'KITCHEN';
  };
  const byId = {}, byName = {};
  items.forEach(i => { const st = stationOf(i); if (i.id != null) byId[String(i.id)] = st; if (i.name) byName[i.name] = st; });
  return { byId, byName };
}

module.exports = { createRuntime, buildTrustedStations };
