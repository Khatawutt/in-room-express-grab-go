// Test mock for OrderSystem.gs (Google Apps Script) — runs in Node.js
const fs = require('fs');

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
  setNumberFormat(fmt) { this.numberFormat = fmt; return this; }
}

class SimulatedSheet {
  constructor(name, data, sheetId) {
    this.name = name; this.data = data.map(row=>row.slice()); this.sheetId = sheetId;
    this.lastRow = this.data.length; this.lastCol = this.data[0] ? this.data[0].length : 0;
    this.maxRows = Math.max(this.data.length, 1); this.insertedRows = 0;
  }
  getMaxRows() { return Math.max(this.maxRows, this.data.length); }
  insertRowsAfter(after, count) { this.maxRows = this.getMaxRows() + count; this.insertedRows += count; return this; }
  deleteRow(rowNum) { if (rowNum >= 1 && rowNum <= this.data.length) { this.data.splice(rowNum - 1, 1); this.lastRow = this.data.length; } return this; }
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

global.SpreadsheetApp={ getActiveSpreadsheet:()=>global._testSpreadsheet, flush:()=>{} };
global.Utilities={
  formatDate:(date,tz,fmt)=>formatDateMs(date.getTime(),tz,fmt),
  getUuid:()=>'test-uuid-'+Math.random().toString(36).slice(2),
  base64Decode:(s)=>Buffer.from(s,'base64'),
  newBlob:(bytes,mime,name)=>({getBytes:()=>bytes,getContentType:()=>mime,getName:()=>name})
};
global._driveFiles=[];
global.DriveApp={
  getFoldersByName:()=>({hasNext:()=>false}),
  createFolder:(name)=>({getUrl:()=>'https://drive.google.com/drive/folders/test',createFile:(blob)=>{global._driveFiles.push(blob);return {getUrl:()=>'https://drive.google.com/file/d/'+blob.getName()+'/view'};}})
};
global._lockFree=true; global._lockCalls=0;
global.LockService={ getScriptLock:()=>({waitLock:()=>{global._lockCalls++;},tryLock:()=>{global._lockCalls++;return global._lockFree;},releaseLock:()=>{}}) };
global._kdsActionToken='test-kds-token';
global._supervisorCancelCode='sup-9999';
global._bookingSyncToken='sync-secret';
global._bookingApiUrl='https://script.google.com/macros/s/booking-mock/exec';
global._bookingCallbacks=[];
global.UrlFetchApp={
  fetch:(url, opts)=>{ global._bookingCallbacks.push({ url, opts, body: JSON.parse(opts.payload) }); return { getResponseCode:()=>200, getContentText:()=>'{"ok":true}' }; }
};
global._devUser='test-dev-user';
global._devPass='test-dev-pass';
global._extraOrderSourcesJson=null;
global.PropertiesService={
  getScriptProperties:()=>({setProperty:(key,value)=>{global._savedProps[key]=String(value);},getProperty:key=>{ global._propReads++; if(global._propsDown) throw new Error('Service invoked too many times for one day: properties'); return global._savedProps[key]||({
    KDS_ACTION_TOKEN:global._kdsActionToken,
    SUPERVISOR_CANCEL_CODE:global._supervisorCancelCode,
    BOOKING_SYNC_TOKEN:global._bookingSyncToken,
    BOOKING_API_URL:global._bookingApiUrl,
    EXTRA_ORDER_SOURCES_JSON:global._extraOrderSourcesJson,
    DEV_USER:global._devUser,
    DEV_PASS:global._devPass
  })[key]||null;}})
};
global._savedProps={}; global._propReads=0; global._propsDown=false;
global.ContentService={
  createTextOutput:(s)=>{ const o = typeof s==='string' ? JSON.parse(s) : s; o.getContent=()=>JSON.stringify(o||{}); o.setMimeType=()=>o; return o; },
  MimeType:{JSON:'application/json'}
};
global.console={error:(...a)=>process.stderr.write(a.join(' ')+'\n'),log:(...a)=>process.stdout.write(a.join(' ')+'\n'),warn:()=>{}};

// --- Load OrderSystem.gs source and eval in this context ---
const gsSource = fs.readFileSync('apps-script/OrderSystem.gs','utf8');
eval(gsSource);

const wallClock = Date.now;
const testDay = new Date(wallClock() + 7*3600000).toISOString().slice(0,10);
Date.now = () => Date.parse(testDay+'T12:00:00+07:00');
let passed=0, failed=0;
function assert(cond,msg){ if(cond){passed++;}else{failed++; console.log('FAIL: '+msg);} }
function doPostQuiet(event) {
  const originalError = console.error;
  console.error = () => {};
  try { return doPost(event); }
  finally { console.error = originalError; }
}

// ====== TEST 1: Column migration (ensureOrderColumns_) ======
console.log('--- TEST 1: Column migration ---');

// Test 1a: Empty sheet
const sheet1 = new SimulatedSheet('Orders', [], 12345);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet1]);
ensureOrderColumns_(sheet1);
assert(sheet1.getLastRow()===1, '1a: empty sheet gets header row');
assert(sheet1.getLastColumn()===23, '1a: 23 headers');
const h1 = sheet1.getDataRange().getValues()[0];
assert(h1[0]==='Timestamp'&&h1[3]==='ชื่อ'&&h1.includes('Phone')&&h1.includes('จำนวน')&&h1.includes('Cancel Reason')&&h1.includes('Station')&&h1.includes('Source')&&h1.includes('Queue No')&&h1.includes('Booking Meta'),'1a: headers correct');

// Test 1b: Sheet with old partial headers + data, missing ชื่อ/จำนวน/Cancel Reason
const oldHeaders = ['Timestamp','เวลา','Room','Menu Details','Price','Status','Payment','Order ID'];
const oldData = [
  oldHeaders,
  ['2026-11-26','10:00','101','Pizza (x2)','690','Pending','Thai QR','ord-001'],
  ['2026-11-26','10:05','102','Salad (x1)','350','Pending','Cash','ord-002']
];
const sheet2 = new SimulatedSheet('Orders', oldData, 12345);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet2]);
ensureOrderColumns_(sheet2);
const h2 = sheet2.getDataRange().getValues()[0];
assert(h2.includes('ชื่อ'),'1b: missing column ชื่อ added');
assert(h2.includes('จำนวน'),'1b: missing column จำนวน added');
assert(h2.includes('Cancel Reason'),'1b: Cancel Reason added');
assert(sheet2.getDataRange().getValues()[1][0]==='2026-11-26','1b: row1 col1 preserved');
assert(sheet2.getDataRange().getValues()[1][2]==='101','1b: row1 col3 preserved');
console.log('TEST 1 done. passed='+passed+' failed='+failed);

// ====== TEST 2: appendOrder_ ======
console.log('--- TEST 2: appendOrder_ ---');

// Test 2a: New order with 2 items
const sheet3 = new SimulatedSheet('Orders', [], 12345);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet3]);
ensureOrderColumns_(sheet3);
let res1;
try {
  res1 = appendOrder_(sheet3, {
    roomNumber: '101', room: '101', name: 'Somchai', phone: '0812345678',
    items: [
      { name: 'Pizza', quantity: 2, price: 690, station: 'PIZZA' },
      { name: 'Salad', quantity: 1, price: 350, station: 'KITCHEN' }
    ],
    price: 1730, orderId: 'ORD-001', payment: 'Thai QR (PromptPay - slip attached)'
  });
} catch(e) { res1 = { status: 'error', message: e.message }; console.log('2a ERROR:', e.message); }
assert(res1.status==='success','2a: status success');
assert(res1.orderId==='ORD-001','2a: orderId returned');
const data3 = sheet3.getDataRange().getValues();
const map3 = headerMap_(sheet3);
assert(data3.length===3,'2a: header + 2 item rows = 3 rows');
assert(data3[1][map3.menu]==='Pizza','2a: row1 menu Pizza');
assert(data3[1][map3.quantity]===2,'2a: row1 qty 2');
assert(data3[1][map3.name]==='Somchai','2a: row1 name Somchai');
assert(data3[1][map3.room]==='101','2a: row1 room 101');
assert(data3[1][map3.phone]==='0812345678','2a: guest phone is stored');
assert(data3[2][map3.menu]==='Salad','2a: row2 menu Salad');
assert(data3[2][map3.quantity]===1,'2a: row2 qty 1');
assert(data3[2][map3.orderId]==='ORD-001','2a: row2 orderId ORD-001');
assert(data3[2][map3.payment]==='Thai QR (PromptPay - slip attached)','2a: row2 payment');
assert(data3[1][map3.station]==='PIZZA','2a: row1 station PIZZA');
assert(data3[2][map3.station]==='KITCHEN','2a: row2 station KITCHEN');

// Test 2b: Duplicate orderId
const res2 = appendOrder_(sheet3, {
  roomNumber: '101', room: '101', name: 'Somchai',
  items: [{ name: 'Pizza', quantity: 2 }],
  price: 1730, orderId: 'ORD-001', payment: 'Cash'
});
assert(res2.duplicate===true,'2b: duplicate detected');
assert(data3.length===3,'2b: no new rows added');

console.log('TEST 2 done. passed='+passed+' failed='+failed);

// ====== TEST 3: getOrders_ (KDS grouping) ======
console.log('--- TEST 3: getOrders_ ---');
const sheet4 = new SimulatedSheet('Orders', [], 12345);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet4]);
ensureOrderColumns_(sheet4);
appendOrder_(sheet4, { roomNumber:'101', room:'101', name:'Alice', items:[{name:'Pizza',quantity:2},{name:'Salad',quantity:1}], price:1730, orderId:'ORD-A', payment:'Thai QR' });
appendOrder_(sheet4, { roomNumber:'102', room:'102', name:'Bob', items:[{name:'Steak',quantity:1}], price:590, orderId:'ORD-B', payment:'Cash' });
const result = getOrders_(sheet4);
assert(result.status==='success','3a: status success');
assert(result.orders.length===2,'3a: 2 orders');
const ordA = result.orders.find(o=>o.orderId==='ORD-A');
assert(ordA!=null,'3a: ORD-A found');
assert(ordA.room==='101','3a: ORD-A room 101');
assert(ordA.name==='Alice','3a: ORD-A name Alice');
assert(ordA.items.length===2,'3a: ORD-A 2 items');
assert(ordA.items[0].name==='Pizza'&&ordA.items[0].quantity===2,'3a: ORD-A item1 Pizza x2');
assert(ordA.status==='Pending','3a: ORD-A status Pending');
assert(ordA.payment==='Thai QR','3a: ORD-A payment Thai QR');
console.log('TEST 3 done. passed='+passed+' failed='+failed);

// ====== TEST 4: updateStatus_ (cancel pending >1 hour) ======
console.log('--- TEST 4: updateStatus_ ---');
const sheet5 = new SimulatedSheet('Orders', [], 12345);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet5]);
ensureOrderColumns_(sheet5);
const twoHoursAgo = new Date(Date.now() - 2*60*60*1000);
appendOrder_(sheet5, { roomNumber:'101', room:'101', name:'OldOrder', items:[{name:'Pizza',quantity:1}], price:690, orderId:'ORD-OLD', payment:'Thai QR' });
const map5 = headerMap_(sheet5);
const rows5 = sheet5.getDataRange().getValues();
rows5[1][map5.timestamp] = twoHoursAgo;
rows5[1][map5.time] = '10:00';
sheet5.getRange(2,1,1,rows5[1].length).setValues([rows5[1]]);
appendOrder_(sheet5, { roomNumber:'102', room:'102', name:'NewOrder', items:[{name:'Salad',quantity:1}], price:350, orderId:'ORD-NEW', payment:'Cash' });

const cancelOld = updateStatus_(sheet5, { orderId:'ORD-OLD', status:'Cancelled', reason:'เกินกำหนดเวลาชำระเงิน' });
assert(cancelOld.status==='success','4a: cancel old order success');
const data5a = sheet5.getDataRange().getValues();
assert(data5a[1][map5.status]==='Cancelled','4a: status Cancelled');
assert(data5a[1][map5.cancelReason]==='เกินกำหนดเวลาชำระเงิน','4a: cancel reason set');

try { updateStatus_(sheet5, { orderId:'ORD-NEW', status:'Cancelled', reason:'เกินกำหนดเวลาชำระเงิน' }); assert(false,'4b: should throw'); }
catch(e) { assert(e.message==='Only Pending orders older than one hour can be cancelled','4b: correct error'); }

try { updateStatus_(sheet5, { orderId:'ORD-OLD', status:'Cancelled', reason:'ไม่ชอบอาหาร' }); assert(false,'4c: should throw'); }
catch(e) { assert(e.message==='Choose a valid cancellation reason','4c: correct error'); }

console.log('TEST 4 done. passed='+passed+' failed='+failed);

// ====== TEST 5: cancel a single menu item ======
console.log('--- TEST 5: cancelItem_ ---');
const sheet6 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet6]);
ensureOrderColumns_(sheet6);
appendOrder_(sheet6, {
  roomNumber:'201', name:'Guest',
  items:[{name:'Soup',quantity:1},{name:'Tea',quantity:2}],
  price:250, orderId:'ORD-ITEM'
});
const map6 = headerMap_(sheet6);
const itemCancel = cancelItem_(sheet6, { orderId:'ORD-ITEM', rowIndex:2 });
assert(itemCancel.status==='success','5a: item cancellation succeeds');
assert(sheet6.getRange(2,map6.status+1).getValues()[0][0]==='Cancelled','5a: only selected item is cancelled');
assert(sheet6.getRange(3,map6.status+1).getValues()[0][0]==='Pending','5a: other item remains pending');
assert(sheet6.getRange(2,map6.cancelReason+1).getValues()[0][0]==='ลูกค้าไม่เอาแล้ว','5a: item cancellation records the customer reason');
const itemOrder = getOrders_(sheet6).orders[0];
assert(itemOrder.status==='Pending','5a: order remains active while another item is pending');
assert(itemOrder.items[0].rowIndex===2&&itemOrder.items[0].status==='Cancelled','5a: KDS receives cancelled item metadata');
assert(itemOrder.items[1].rowIndex===3&&itemOrder.items[1].status==='Pending','5a: KDS receives active item row index');
try { updateStatus_(sheet6, { orderId:'ORD-ITEM', status:'Ready' }); assert(false,'5b: skipping confirmation should fail'); }
catch(e) { assert(e.message==='Order status has changed; refresh the queue and try again','5b: workflow transition is enforced'); }
try { updateStatus_(sheet6, { orderId:'ORD-ITEM', status:'Completed' }); assert(false,'5b: completing unconfirmed pending order should fail'); }
catch(e) { assert(e.message==='Order status has changed; refresh the queue and try again','5b: unconfirmed pending cannot jump to Completed'); }
updateStatus_(sheet6, { orderId:'ORD-ITEM', status:'Preparing' });
updateStatus_(sheet6, { orderId:'ORD-ITEM', status:'Ready' });
updateStatus_(sheet6, { orderId:'ORD-ITEM', status:'Completed' });
assert(sheet6.getRange(2,map6.status+1).getValues()[0][0]==='Cancelled','5b: completing order preserves cancelled item');
assert(sheet6.getRange(3,map6.status+1).getValues()[0][0]==='Completed','5b: completing order updates active item');
try { cancelItem_(sheet6, { orderId:'ORD-ITEM', rowIndex:3 }); assert(false,'5c: completed item should not cancel'); }
catch(e) { assert(e.message==='Only pending menu items can be cancelled','5c: completed item rejected'); }
appendOrder_(sheet6, { roomNumber:'203', items:[{name:'Tea',quantity:1}], price:60, orderId:'ORD-STATUS-AUTH' });
let authStatus = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'updateStatus', orderId:'ORD-STATUS-AUTH', status:'Preparing' }) } });
assert(authStatus.status==='error'&&authStatus.message==='KDS authorization failed','5c: order status requires the KDS token');
authStatus = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'updateStatus', orderId:'ORD-STATUS-AUTH', status:'Preparing', token:'test-kds-token' }) } });
assert(authStatus.status==='success'&&getOrders_(sheet6).orders.find(o=>o.orderId==='ORD-STATUS-AUTH').status==='Preparing','5c: authorized status transition succeeds');
appendOrder_(sheet6, { roomNumber:'202', items:[{name:'Cake',quantity:1}], price:80, orderId:'ORD-ITEM-AUTH' });
let authCancel = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'cancelItem', orderId:'ORD-ITEM-AUTH', rowIndex:5, token:'wrong' }) } });
assert(authCancel.status==='error'&&authCancel.message==='KDS authorization failed','5d: item cancellation requires the KDS token');
assert(sheet6.getRange(5,map6.status+1).getValues()[0][0]==='Pending','5d: failed authorization does not change item');
authCancel = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'cancelItem', orderId:'ORD-ITEM-AUTH', rowIndex:5, token:'test-kds-token' }) } });
assert(authCancel.status==='success'&&sheet6.getRange(5,map6.status+1).getValues()[0][0]==='Cancelled','5e: authorized item cancellation succeeds');
console.log('TEST 5 done. passed='+passed+' failed='+failed);

// ====== TEST 5B: printer route state ======
console.log('--- TEST 5B: printer route state ---');
const sheet5b = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet5b]);
ensureOrderColumns_(sheet5b);
appendOrder_(sheet5b, {
  roomNumber:'205', name:'Printer Guest',
  items:[
    {name:'Tea',quantity:1,station:'BAR'},
    {name:'Pizza Margherita',quantity:1,station:'PIZZA'},
    {name:'Steak',quantity:1,station:'KITCHEN'}
  ],
  price:850, orderId:'ORD-PRINT'
});
const orderPrint = getOrders_(sheet5b).orders[0];
assert(orderPrint.items[0].station==='BAR'&&orderPrint.items[1].station==='PIZZA'&&orderPrint.items[2].station==='KITCHEN','5B: getOrders returns per-item station');
const printResult = markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'KITCHEN' });
assert(printResult.status==='success','5B: kitchen print status succeeds');
assert(getOrders_(sheet5b).orders[0].printed==='KITCHEN','5B: KDS sees kitchen print state');
markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'PIZZA' });
markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'BAR' });
markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'RECEIPT' });
assert(getOrders_(sheet5b).orders[0].printed==='KITCHEN,PIZZA,BAR,RECEIPT','5B: all station and receipt routes stored once');
markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'KITCHEN' });
markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'BAR' });
assert(getOrders_(sheet5b).orders[0].printed==='KITCHEN,PIZZA,BAR,RECEIPT','5B: reprint does not duplicate route');
try { markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'DELIVERY' }); assert(false,'5B: invalid route should throw'); }
catch(e) { assert(e.message==='Print route must be KITCHEN, PIZZA, BAR or RECEIPT','5B: invalid route is rejected'); }
console.log('TEST 5B done. passed='+passed+' failed='+failed);

// ====== TEST 6: daily summary and close ======
console.log('--- TEST 6: daily sales close ---');
const sheet7 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet7]);
ensureOrderColumns_(sheet7);
appendOrder_(sheet7, { roomNumber:'301', items:[{name:'Soup',quantity:1}], price:100, orderId:'ORD-SALES-1', payment:'Cash' });
sheet7.getRange(2,map6.status+1).setValue('Completed');
appendOrder_(sheet7, { roomNumber:'302', items:[{name:'Tea',quantity:1}], price:50, orderId:'ORD-SALES-2', payment:'Thai QR' });
const today = todayDateKey_();
let salesSummary = dailySalesSummary_(sheet7, today);
assert(salesSummary.completedOrderCount===1&&salesSummary.totalSales===100,'6a: summary totals completed sales');
assert(salesSummary.pendingOrderCount===1,'6a: summary counts pending orders');
try { closeDailySales_(sheet7, { date:today }); assert(false,'6b: pending orders should block close'); }
catch(e) { assert(e.message.indexOf('still pending')>=0,'6b: pending order blocks close'); }
sheet7.getRange(3,map6.status+1).setValue('Cancelled');
const closeResult = closeDailySales_(sheet7, { date:today });
assert(closeResult.status==='success'&&closeResult.summary.closed,'6c: daily close stores snapshot');
assert(closeResult.summary.totalSales===100,'6c: closing snapshot preserves sales total');
const closeSheet = global._testSpreadsheet.getSheetByName('Daily Sales Closing');
assert(closeSheet.getLastRow()===2,'6c: daily close is recorded once');
const repeatClose = closeDailySales_(sheet7, { date:today });
assert(repeatClose.summary.alreadyClosed===true&&closeSheet.getLastRow()===2,'6d: repeated close is idempotent');
let routeClose = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'closeDailySales', date:today, token:'wrong' }) } });
assert(routeClose.status==='error'&&routeClose.message==='KDS authorization failed','6d: closing requires the KDS token');
routeClose = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'closeDailySales', date:today, token:'test-kds-token' }) } });
assert(routeClose.status==='success'&&routeClose.summary.alreadyClosed===true,'6e: authorized close API returns existing snapshot');
const summaryRoute = doGet({ parameter:{ action:'getDailySalesSummary', date:today } });
assert(summaryRoute.status==='success'&&summaryRoute.summary.closed,'6f: summary endpoint returns the stored close');
try { appendOrder_(sheet7, { roomNumber:'303', items:[{name:'Cake',quantity:1}], price:80, orderId:'ORD-AFTER-CLOSE' }); assert(false,'6e: closed day should reject new orders'); }
catch(e) { assert(e.message.indexOf('Sales for today are closed')===0,'6e: closed day rejects new orders'); }
const closedHistory = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'historicalOrder', user:global._devUser, pass:global._devPass,
  roomNumber:'303', phone:'0812345678', occurredAt:new Date(Date.now()).toISOString(),
  status:'Completed', payment:'Cash', price:80, orderId:'ORD-CLOSED-HISTORY',
  items:[{name:'Cake',quantity:1,price:80}]
}) } });
assert(closedHistory.status==='error'&&closedHistory.message==='Sales for the selected date are closed','6g: closed day rejects historical entries');
console.log('TEST 6 done. passed='+passed+' failed='+failed);

// ====== TEST 7: Slip upload ======
console.log('--- TEST 7: slip upload ---');
const ssheet7 = new SimulatedSheet('Orders', [['Timestamp','Room','Menu Details','Total Price','Status','Printed','Slip','Payment']], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([ssheet7]);
ensureOrderColumns_(ssheet7);
const sh7 = ssheet7.getDataRange().getValues()[0];
assert(sh7.filter(h=>h==='Slip').length===1, '7a: existing Slip column is reused, not duplicated');
assert(sh7.includes('Printed'), '7a: unrelated legacy column is kept');
const sslipData = Buffer.from('fake-jpeg-bytes').toString('base64');
const sr7 = appendOrder_(ssheet7, { roomNumber:'205', name:'A', orderId:'SLIP-1', price:500, payment:'Thai QR (PromptPay - slip attached)',
  items:[{name:'Tea',quantity:1},{name:'Cake',quantity:2}], slip:{ data:sslipData, mime:'image/jpeg' } });
assert(sr7.status==='success' && sr7.slip==='saved', '7b: order reports slip saved');
assert(global._driveFiles.length===1 && global._driveFiles[0].getName()==='SLIP-1.jpg', '7b: one slip file named after the order');
const sm7 = headerMap_(ssheet7); const sd7 = ssheet7.getDataRange().getValues();
assert(String(sd7[1][sm7.slip]).includes('drive.google.com/file/d/SLIP-1.jpg'), '7c: slip link stored on first item row');
assert(sd7[2][sm7.slip]==='', '7c: other item rows have no duplicate link');
const so7 = getOrders_(ssheet7).orders.find(o=>o.orderId==='SLIP-1');
assert(so7 && so7.slip.includes('drive.google.com'), '7d: getOrders returns the slip link for KDS');
const sr7b = appendOrder_(ssheet7, { roomNumber:'206', orderId:'NOSLIP', price:100, payment:'Pay at restaurant', items:[{name:'Tea',quantity:1}] });
assert(sr7b.slip==='none' && global._driveFiles.length===1, '7e: orders without slip save no file');
let sbadMime=false; try { appendOrder_(ssheet7,{roomNumber:'207',orderId:'BAD',items:[{name:'Tea',quantity:1}],slip:{data:sslipData,mime:'text/html'}}); } catch(e){ sbadMime=/JPEG/.test(e.message); }
assert(sbadMime, '7f: non-image slips are rejected');
assert(!ssheet7.getDataRange().getValues().some(r=>r[sm7.orderId]==='BAD'), '7f: rejected order is not written');
// 7g: Drive unavailable (missing permission) must not block the order
const realDrive = global.DriveApp;
global.DriveApp = { getFoldersByName:()=>{ throw new Error('คุณไม่ได้รับอนุญาตให้เรียกใช้ DriveApp.getFoldersByName'); }, createFolder:()=>{ throw new Error('no drive'); } };
const sr7g = doPostQuiet({ postData:{ contents:JSON.stringify({ roomNumber:'208', name:'B', orderId:'SLIP-NODRIVE', price:189, payment:'Thai QR (PromptPay - slip attached)', items:[{name:'Tea',quantity:1}], slip:{ data:sslipData, mime:'image/jpeg' } }) } });
assert(sr7g.status==='success' && sr7g.slip==='failed', '7g: order succeeds when Drive permission is missing');
const sd7g = ssheet7.getDataRange().getValues().find(r=>r[sm7.orderId]==='SLIP-NODRIVE');
assert(sd7g && String(sd7g[sm7.slip]).indexOf('SLIP NOT SAVED')===0, '7g: sheet flags the slip for staff to check manually');
let authFailed=false; try { authorizeDrive(); } catch(e){ authFailed=true; }
assert(authFailed, '7h: authorizeDrive surfaces the Drive error in the editor');
global.DriveApp = realDrive;
assert(String(authorizeDrive()).includes('drive.google.com'), '7h: authorizeDrive returns the slip folder once Drive works');
console.log('TEST 7 done. passed='+passed+' failed='+failed);

// ====== HOTFIX: lock contention must never break guest orders ======
console.log('--- HOTFIX: lock and header writes ---');
const hsheet = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([hsheet]);
ensureOrderColumns_(hsheet);
let headerWrites = 0;
const origGetRange = hsheet.getRange.bind(hsheet);
hsheet.getRange = (...a) => { const rg = origGetRange(...a); const sv = rg.setValue.bind(rg); rg.setValue = v => { if (a[0] === 1) headerWrites++; return sv(v); }; return rg; };
ensureOrderColumns_(hsheet); ensureOrderColumns_(hsheet);
assert(headerWrites === 0, 'H1: complete header row causes no sheet writes per request');
hsheet.getRange = origGetRange;
global._lockCalls = 0;
doGet({ parameter:{ action:'getOrders' } });
assert(global._lockCalls === 0, 'H2: getOrders polling does not take the script lock');
global._lockFree = false;
const busy = doPostQuiet({ postData:{ contents:JSON.stringify({ roomNumber:'501', items:[{name:'Tea',quantity:1}], orderId:'BUSY-1' }) } });
assert(busy.status==='error' && busy.code==='busy', 'H3: busy lock returns JSON (retryable) instead of throwing an HTML error');
assert(!hsheet.getDataRange().getValues().some(r=>r.indexOf('BUSY-1')>=0), 'H3: nothing written while busy');
global._lockFree = true;
const ok = doPostQuiet({ postData:{ contents:JSON.stringify({ roomNumber:'501', items:[{name:'Tea',quantity:1}], orderId:'BUSY-1' }) } });
const again = doPostQuiet({ postData:{ contents:JSON.stringify({ roomNumber:'501', items:[{name:'Tea',quantity:1}], orderId:'BUSY-1' }) } });
assert(ok.status==='success' && again.duplicate===true, 'H4: retry after busy saves once; repeated send is a duplicate, not a second order');
console.log('HOTFIX done. passed='+passed+' failed='+failed);

// ====== TEST 8: batched writes & cancelled-item protection ======
console.log('--- TEST 8: batched writes ---');
const sheet8 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet8]);
ensureOrderColumns_(sheet8);
appendOrder_(sheet8, { roomNumber:'301', name:'Batch', items:[{name:'A',quantity:1},{name:'B',quantity:1},{name:'C',quantity:1}], price:300, orderId:'ORD-B' });
assert(sheet8.insertedRows>0, '8a: appendOrder_ grows the sheet when it is full');
assert(sheet8.getDataRange().getValues().length===4, '8a: three item rows written');
const map8 = headerMap_(sheet8);
cancelItem_(sheet8, { orderId:'ORD-B', rowIndex:3 });
const rows8 = sheet8.getDataRange().getValues();
[2,3,4].forEach(r => { rows8[r-1][map8.timestamp] = new Date(Date.now() - 2*60*60*1000); });
sheet8.getRange(1,1,rows8.length,rows8[0].length).setValues(rows8);
let setValueCalls = 0;
const origGetRange8 = sheet8.getRange.bind(sheet8);
sheet8.getRange = (...args) => { const r = origGetRange8(...args); const sv = r.setValue.bind(r); r.setValue = v => { setValueCalls++; return sv(v); }; return r; };
const cancel8 = updateStatus_(sheet8, { orderId:'ORD-B', status:'Cancelled', reason:'เกินกำหนดเวลาชำระเงิน' });
const after8 = sheet8.getDataRange().getValues();
assert(after8[2][map8.cancelReason]==='ลูกค้าไม่เอาแล้ว', '8b: whole-order cancel keeps the item-level customer reason');
assert(after8[1][map8.cancelReason]==='เกินกำหนดเวลาชำระเงิน' && after8[3][map8.cancelReason]==='เกินกำหนดเวลาชำระเงิน', '8b: active items get the timeout reason');
assert(after8.slice(1).every(r => r[map8.status]==='Cancelled'), '8b: every item ends Cancelled');
assert(cancel8.rowIndexes.join(',')==='2,4', '8b: only active rows reported');
assert(setValueCalls===0, '8b: no per-cell setValue calls');
sheet8.getRange = origGetRange8;
const sheet8b = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet8b]);
ensureOrderColumns_(sheet8b);
appendOrder_(sheet8b, { roomNumber:'302', name:'P', items:[{name:'X',quantity:1},{name:'Y',quantity:2}], price:100, orderId:'ORD-P' });
appendOrder_(sheet8b, { roomNumber:'303', name:'Q', items:[{name:'Z',quantity:1}], price:50, orderId:'ORD-Q' });
const map8b = headerMap_(sheet8b);
markPrinted_(sheet8b, { orderId:'ORD-P', route:'KITCHEN' });
markPrinted_(sheet8b, { orderId:'ORD-P', route:'RECEIPT' });
const p8 = sheet8b.getDataRange().getValues();
assert(p8[1][map8b.printed]==='KITCHEN,RECEIPT' && p8[2][map8b.printed]==='KITCHEN,RECEIPT', '8c: routes appended on every row of the order');
assert(!p8[3][map8b.printed], '8c: other orders untouched');
const byRowPrep = updateStatus_(sheet8b, { rowIndex:3, status:'Preparing' });
assert(byRowPrep.rowIndexes.join(',')==='2,3', '8d: rowIndex lookup expands to the whole order');
const byRow = updateStatus_(sheet8b, { rowIndex:3, status:'Completed' });
assert(byRow.rowIndexes.join(',')==='2,3', '8d: Preparing can complete across whole order');
assert(sheet8b.getDataRange().getValues()[3][map8b.status]==='Pending', '8d: other order stays Pending');
console.log('TEST 8 done. passed='+passed+' failed='+failed);

// ====== TEST 9: authenticated historical orders ======
console.log('--- TEST 9: historical order entry ---');
const historySheet9 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([historySheet9]);
ensureOrderColumns_(historySheet9);
const deniedHistory = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'historicalOrder', user:'wrong', pass:'wrong',
  roomNumber:'401', phone:'0812345678', occurredAt:'2026-10-01T04:30:00.000Z',
  status:'Completed', payment:'Cash', price:100, orderId:'ORD-HISTORY-DENIED',
  items:[{name:'Soup',quantity:1,price:100}]
}) } });
assert(deniedHistory.status==='error'&&deniedHistory.message==='unauthorized','9a: historical entry requires developer credentials');
assert(historySheet9.getLastRow()===1,'9a: unauthorized request writes no order');
const historicalTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
const historicalOrder = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'historicalOrder', user:global._devUser, pass:global._devPass,
  roomNumber:'401', name:'History Guest', phone:'0812345678', occurredAt:historicalTime.toISOString(),
  status:'Completed', payment:'Cash', price:250, orderId:'ORD-HISTORY-1',
  items:[{name:'Soup',quantity:1,price:100},{name:'Tea',quantity:1,price:150}]
}) } });
assert(historicalOrder.status==='success'&&historicalOrder.orderId==='ORD-HISTORY-1','9b: valid historical entry succeeds');
const historyMap9 = headerMap_(historySheet9), historyRows9 = historySheet9.getDataRange().getValues();
assert(historyRows9.length===3,'9b: historical order writes one row per item');
assert(historyRows9[1][historyMap9.timestamp].getTime()===historicalTime.getTime(),'9b: selected historical timestamp is saved');
assert(historyRows9[1][historyMap9.phone]==='0812345678','9b: phone is saved with the order');
assert(historyRows9[1][historyMap9.status]==='Completed'&&historyRows9[2][historyMap9.status]==='Completed','9b: selected status applies to each item');
const historicalDate = dateKey_(historicalTime,'Asia/Bangkok');
const historicalSummary9 = dailySalesSummary_(historySheet9,historicalDate);
assert(historicalSummary9.completedOrderCount===1&&historicalSummary9.totalSales===250,'9b: historical completed order is included in its sales date');
const badTotalHistory = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'historicalOrder', user:global._devUser, pass:global._devPass,
  roomNumber:'402', phone:'0812345678', occurredAt:historicalTime.toISOString(),
  status:'Completed', payment:'Cash', price:99, orderId:'ORD-HISTORY-BAD-TOTAL',
  items:[{name:'Soup',quantity:1,price:100}]
}) } });
assert(badTotalHistory.status==='error'&&badTotalHistory.message==='Order total does not match the menu items','9c: mismatched historical totals are rejected');
assert(historySheet9.getLastRow()===3,'9c: invalid historical total writes no order');
const plusHistory = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'historicalOrder', user:global._devUser, pass:global._devPass,
  roomNumber:'403', phone:'0812345678', occurredAt:historicalTime.toISOString(),
  status:'Completed', payment:'Cash', price:pricingBreakdown_(10000, serviceChargePercentAt_(historicalTime)).total/100, orderId:'ORD-HISTORY-PLUS',
  items:[{name:'Soup',quantity:1,price:100}]
}) } });
assert(plusHistory.status==='success'&&plusHistory.bill.mode==='plus','9d: historical ++ total (SC rate of that day + VAT) is accepted');
console.log('TEST 9 done. passed='+passed+' failed='+failed);

// ====== TEST 10: Service Charge 10% + VAT 7% (ราคา ++) และช่วงยกเว้นค่าบริการ ======
console.log('--- TEST 10: service charge and VAT ---');
const b259 = pricingBreakdown_(25900);
assert(b259.serviceCharge===2590&&b259.vat===1994&&b259.total===30484,'10a: 259 -> SC 25.90, VAT 19.94, total 304.84');
const b100 = pricingBreakdown_(10000);
assert(b100.serviceCharge===1000&&b100.vat===770&&b100.total===11770,'10a: 100 -> total 117.70 (x1.177)');
const w259 = pricingBreakdown_(25900, 0);
assert(w259.serviceCharge===0&&w259.vat===1813&&w259.total===27713,'10a: waived SC: 259 -> VAT 18.13, total 277.13 (x1.07)');
const r100 = pricingFromTotal_(11770);
assert(r100.subtotal===10000&&r100.serviceCharge===1000&&r100.vat===770,'10b: reverse 117.70 -> subtotal 100');
assert(pricingFromTotal_(10700, 0).subtotal===10000,'10b: reverse during waiver 107.00 -> subtotal 100');
assert(toSatang_('1,234.565')===123457&&toSatang_(0.1+0.2)===30&&toSatang_('')===null,'10c: money parsing has no float drift');
// ช่วงยกเว้น: 9 ธ.ค. 2026 00:00 ถึง 31 ม.ค. 2027 23:59 เวลาไทย
assert(serviceChargePercentAt_(new Date('2026-12-08T16:59:59Z'))===10,'10w: 8 Dec 2026 23:59 BKK still charges SC');
assert(serviceChargePercentAt_(new Date('2026-12-08T17:00:00Z'))===0,'10w: 9 Dec 2026 00:00 BKK SC waived');
assert(serviceChargePercentAt_(new Date('2027-01-31T16:59:59Z'))===0,'10w: 31 Jan 2027 23:59 BKK SC waived');
assert(serviceChargePercentAt_(new Date('2027-01-31T17:00:00Z'))===10,'10w: 1 Feb 2027 00:00 BKK SC back to 10%');
const items259 = [{name:'Pad Thai',quantity:1,price:259}];
const inWaiver = new Date('2027-01-15T05:00:00Z'), afterWaiver = new Date('2027-02-15T05:00:00Z');
let ob = orderBill_({ price:277.13, items:items259 }, inWaiver);
assert(ob.mode==='plus'&&ob.serviceCharge===0&&ob.vat===1813,'10w: during waiver 277.13 is the correct ++ total');
ob = orderBill_({ price:304.84, items:items259 }, afterWaiver);
assert(ob.mode==='plus'&&ob.serviceCharge===2590,'10w: after waiver 304.84 is the correct ++ total');
ob = orderBill_({ price:304.84, items:items259 }, inWaiver);
assert(ob.mode==='plus-other-rate'&&ob.serviceCharge===2590,'10w: page left open across midnight still records what the guest paid');
ob = orderBill_({ price:277.13 }, inWaiver);
assert(ob.mode==='derived'&&ob.subtotal===25900&&ob.serviceCharge===0,'10w: no item prices -> reverse with the day rate');
// ออร์เดอร์จริงผ่าน appendOrder_ ใช้อัตราของวันนี้
const rate10 = serviceChargePercentAt_(new Date());
const sat = (sub) => pricingBreakdown_(sub, rate10);
const priceOf = (sub) => sat(sub).total / 100;
const sheet10 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet10]);
ensureOrderColumns_(sheet10);
const plusOrder = appendOrder_(sheet10, { roomNumber:'501', orderId:'ORD-PLUS', payment:'Cash', price:priceOf(25900), items:items259 });
assert(plusOrder.status==='success'&&plusOrder.bill.mode==='plus'&&plusOrder.bill.total===priceOf(25900),'10d: ++ order accepted and priced');
assert(plusOrder.bill.serviceChargePercent===rate10,'10d: response reports the SC rate used');
const map10 = headerMap_(sheet10); let rows10 = sheet10.getDataRange().getValues();
assert(rows10[1][map10.price]===priceOf(25900),'10d: Price column keeps the amount the guest pays');
assert(rows10[1][map10.subtotal]===259&&rows10[1][map10.serviceCharge]===sat(25900).serviceCharge/100&&rows10[1][map10.vat]===sat(25900).vat/100,'10d: Subtotal / Service Charge / VAT columns written');
const multi = appendOrder_(sheet10, { roomNumber:'502', orderId:'ORD-PLUS-2', payment:'Cash', price:priceOf(115700),
  items:[{name:'Pizza',quantity:1,price:690},{name:'Salad',quantity:1,price:350},{name:'Tea',quantity:1,price:117}] });
rows10 = sheet10.getDataRange().getValues();
assert(multi.bill.mode==='plus'&&rows10[2][map10.subtotal]===1157&&rows10[3][map10.subtotal]==='','10e: breakdown on first item row only');
const legacy = appendOrder_(sheet10, { roomNumber:'503', orderId:'ORD-LEGACY', payment:'Cash', price:259, items:items259 });
assert(legacy.status==='success'&&legacy.bill.mode==='legacy'&&legacy.bill.serviceCharge===0&&legacy.bill.vat===0,'10f: cached old page (menu price only) still orders, no SC/VAT recorded');
const orders10 = getOrders_(sheet10).orders;
const o10 = orders10.find(o=>o.orderId==='ORD-PLUS');
assert(o10&&String(o10.subtotal)==='259'&&String(o10.vat)===String(sat(25900).vat/100),'10g: getOrders returns the breakdown for KDS/printer');
rows10 = sheet10.getDataRange().getValues();
for (let r=1;r<rows10.length;r++) sheet10.getRange(r+1,map10.status+1).setValue('Completed');
const summary10 = dailySalesSummary_(sheet10, todayDateKey_());
const expSales = sat(25900).total + sat(115700).total + 25900;
const expSc = sat(25900).serviceCharge + sat(115700).serviceCharge, expVat = sat(25900).vat + sat(115700).vat;
assert(Math.round(summary10.totalSales*100)===expSales,'10h: daily sales total');
assert(summary10.subtotalTotal===1675&&Math.round(summary10.serviceChargeTotal*100)===expSc&&Math.round(summary10.vatTotal*100)===expVat,'10h: daily close splits subtotal / SC / VAT');
assert(Math.round((summary10.subtotalTotal+summary10.serviceChargeTotal+summary10.vatTotal)*100)===expSales,'10h: parts add up to sales total');
closeDailySales_(sheet10, { date:todayDateKey_() });
const closeSheet10 = global._testSpreadsheet.getSheetByName('Daily Sales Closing');
const closeRow10 = closeSheet10.getDataRange().getValues();
assert(closeRow10[0][10]==='VAT Total'&&Math.round(closeRow10[1][10]*100)===expVat,'10i: closing sheet stores SC and VAT totals');
assert(Math.round(dailySalesSummary_(sheet10, todayDateKey_()).vatTotal*100)===expVat,'10i: closed snapshot returns VAT total');
console.log('TEST 10 done. passed='+passed+' failed='+failed);

// ====== TEST 11: KDS confirmation, H-/R- queues, Ratchayothin reservation sync, supervisor cancel & monthly close ======
console.log('--- TEST 11: queues, reservations, supervisor cancel ---');
const sheet11 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet11]);
global._bookingCallbacks = [];
ensureOrderColumns_(sheet11);

// 11a: Reject non-Ratchayothin branch
const gardenRes = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'createReservationOrder', syncToken:'sync-secret', branch:'garden',
  bookingCode:'MN-261223-001', name:'Garden Guest', phone:'0811111111',
  iso:todayDateKey_(), dmy:'23/12/2026', slot:'17:00 - 19:00', guests:4, preorder:false
}) } });
assert(gardenRes.status==='error'&&/Ratchayothin/.test(gardenRes.message),'11a: non-Ratchayothin bookings are blocked from Ratch KDS');

// 11b: Reject wrong sync token
const badSync = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'createReservationOrder', syncToken:'bad', branch:'ratch', bookingCode:'RT-261223-001'
}) } });
assert(badSync.status==='error'&&badSync.message==='Booking sync authorization failed','11b: reservation sync requires valid token');

// 11c: Create Ratchayothin table-only reservation + pre-order reservation with slipUrl + Hotel orders
const ratchTableOnly = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'createReservationOrder', syncToken:'sync-secret', branch:'ratch',
  bookingCode:'RT-261223-001', name:'คุณสมหญิง', phone:'0812345678',
  iso:todayDateKey_(), dmy:'23/12/2026', slot:'19:00 - 21:00', guests:4, tables:1,
  zone:'ห้องแอร์', special:'ขอเก้าอี้เด็ก', preorder:false, minSpend:500
}) } });
assert(ratchTableOnly.status==='success'&&ratchTableOnly.source==='RESERVATION','11c: Ratchayothin table-only booking enters KDS queue');

const ratchPreorder = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'createReservationOrder', syncToken:'sync-secret', branch:'ratch',
  bookingCode:'RT-261223-002', name:'คุณประยุทธ์', phone:'0898765432',
  iso:new Date(Date.now() + 32*86400000).toISOString().slice(0,10), dmy:'', slot:'13:00 - 15:00', guests:6, tables:2,
  zone:'ห้องแอร์', preorder:true, foodTotal:940, depositAmount:600, reference:'12:30 / REF99',
  slipUrl:'https://drive.google.com/file/d/BOOKING-SLIP-2/view',
  items:[
    { name:'พิซซ่ามาร์เกริต้า', quantity:1, price:390, station:'PIZZA' },
    { name:'ข้าวผัดปู', quantity:2, price:275, station:'KITCHEN' }
  ]
}) } });
assert(ratchPreorder.status==='success'&&ratchPreorder.slip==='saved','11c: Ratchayothin pre-order with Drive slip URL succeeds');

appendOrder_(sheet11, { roomNumber:'2501', name:'Hotel A', phone:'0800000001', items:[{name:'Steak',quantity:1,price:590,station:'KITCHEN'}], price:590, orderId:'MN-H1', payment:'Cash' });
appendOrder_(sheet11, { roomNumber:'2502', name:'Hotel B', phone:'0800000002', items:[{name:'Latte',quantity:1,price:120,station:'BAR'}], price:120, orderId:'MN-H2', payment:'Pay on delivery (collect at room)' });

// 11d: Accept orders & verify separated letter-prefixed daily queues (H-001, H-002, R-001, R-002)
const accH1 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'MN-H1', token:'test-kds-token' }) } });
assert(accH1.status==='success'&&accH1.queueNo==='H-001'&&accH1.orderStatus==='Preparing','11d: first hotel order gets H-001');
const accR1 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'RT-261223-001', targetStatus:'Preparing', assignedTable:'T05', token:'test-kds-token' }) } });
assert(accR1.status==='success'&&accR1.queueNo==='R-001'&&accR1.assignedTable==='T05','11d: first reservation gets R-001');
const accH2 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'MN-H2', token:'test-kds-token' }) } });
assert(accH2.status==='success'&&accH2.queueNo==='H-002','11d: second hotel order gets H-002 independently of R-001');
const accR2 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'RT-261223-002', targetStatus:'Scheduled', assignedTable:'T08', token:'test-kds-token' }) } });
assert(accR2.status==='success'&&accR2.queueNo==='R-002'&&accR2.orderStatus==='Scheduled','11d: future reservation gets R-002 in Scheduled queue');
assert(global._bookingCallbacks.length===2&&global._bookingCallbacks[0].body.decision==='confirmed'&&global._bookingCallbacks[0].body.queueNo==='R-001','11d: reservation confirmation notifies booking backend');

// 11e: Public status endpoint returns queueNo and status without leaking PII
const statusH1 = doGet({ parameter:{ action:'getOrderStatus', orderId:'MN-H1' } });
assert(statusH1.status==='success'&&statusH1.order.queueNo==='H-001'&&statusH1.order.status==='Preparing'&&!statusH1.order.phone&&!statusH1.order.slip,'11e: getOrderStatus exposes queue & status safely');
const statusR2 = doGet({ parameter:{ action:'getOrderStatus', orderId:'RT-261223-002' } });
assert(statusR2.status==='success'&&statusR2.order.queueNo==='R-002'&&statusR2.order.assignedTable==='T08','11e: reservation status includes assigned table');

// 11f: Double-accept fails cleanly
const doubleAcc = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'MN-H1', token:'test-kds-token' }) } });
assert(doubleAcc.status==='error'&&/status has changed/.test(doubleAcc.message),'11f: already accepted order cannot be accepted twice');

// 11g: Supervisor-authorized cancel (rejectOrder) requires supervisor code AND reason
appendOrder_(sheet11, { roomNumber:'2503', name:'Cancel Test', phone:'0800000003', items:[{name:'Soup',quantity:1,price:150}], price:150, orderId:'MN-CANCEL-1', payment:'Thai QR' });
const badSup = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'rejectOrder', orderId:'MN-CANCEL-1', reason:'สลิปไม่ถูกต้อง / ยอดเงินไม่ตรง', supervisorCode:'wrong' }) } });
assert(badSup.status==='error'&&badSup.message==='Supervisor authorization failed','11g: rejectOrder rejects wrong supervisor code');
const noReason = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'rejectOrder', orderId:'MN-CANCEL-1', reason:'', supervisorCode:'sup-9999' }) } });
assert(noReason.status==='error'&&noReason.message==='Cancellation reason is required','11g: rejectOrder requires reason');
const goodReject = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'rejectOrder', orderId:'MN-CANCEL-1', reason:'สลิปไม่ถูกต้อง / ยอดเงินไม่ตรง', supervisorName:'ผจก.แนน', supervisorAcknowledged:true, supervisorCode:'sup-9999' }) } });
assert(goodReject.status==='success'&&goodReject.orderStatus==='Cancelled'&&goodReject.reason.includes('ผจก.แนน'),'11g: supervisor-authorized cancellation succeeds with audit trail');

// 11h: Future-date Scheduled reservation does NOT block today's daily closing
updateStatus_(sheet11, { orderId:'MN-H1', status:'Completed' });
updateStatus_(sheet11, { orderId:'MN-H2', status:'Completed' });
updateStatus_(sheet11, { orderId:'RT-261223-001', status:'Completed' });
const sum11 = dailySalesSummary_(sheet11, todayDateKey_());
assert(sum11.pendingOrderCount===0&&sum11.scheduledOrderCount===1,'11h: future Scheduled booking does not block today closing');
// Google Sheets เก็บวันนัดเป็น Date จริง ไม่ใช่ข้อความ
const map11 = headerMap_(getSourceSheet_('RESERVATION', false, sheet11));
const rsv11 = getSourceSheet_('RESERVATION', false, sheet11);
const future11 = rsv11.data.find((r, i) => i > 0 && r[map11.status] === 'Scheduled');
const original11 = future11[map11.scheduledFor];
const day11 = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
future11[map11.scheduledFor] = new Date(day11 + 'T17:00:00+07:00');
const sumDate11 = dailySalesSummary_(sheet11, todayDateKey_());
assert(sumDate11.pendingOrderCount===0&&sumDate11.scheduledOrderCount===1,'11h: booking date stored as a Date does not block closing');
assert(getOrders_(sheet11).orders.some(o => o.scheduledFor === day11 + ' 17:00'),'11h: getOrders returns a Date as yyyy-MM-dd HH:mm');
assert(scheduledText_('31/12/2026')==='2026-12-31'&&scheduledText_(new Date('2026-12-31T00:00:00+07:00'))==='2026-12-31','11h: d/M/yyyy text and date-only cells become ISO');
const meta11 = future11[map11.bookingMeta];
future11[map11.scheduledFor] = new Date(todayDateKey_() + 'T17:00:00+07:00');
future11[map11.bookingMeta] = JSON.stringify(Object.assign({}, parseBookingMeta_(meta11), { iso: todayDateKey_(), dmy: '' }));
assert(dailySalesSummary_(sheet11, todayDateKey_()).pendingOrderCount===1,'11h: a booking due today still blocks closing');
future11[map11.scheduledFor] = original11;
future11[map11.bookingMeta] = meta11;
const close11 = closeDailySales_(sheet11, { date: todayDateKey_() });
assert(close11.status==='success'&&close11.summary.closed,'11h: daily close succeeds while future booking is Scheduled');

// 11i: Monthly sales summary & closing
const nowParts = todayDateKey_().split('-');
const mSum = doGet({ parameter:{ action:'getMonthlySalesSummary', year:nowParts[0], month:nowParts[1] } });
assert(mSum.status==='success'&&mSum.summary.completedOrderCount===3&&mSum.summary.totalSales===710,'11i: monthly summary groups multi-row orders accurately');
const mClose = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'closeMonthlySales', year:Number(nowParts[0]), month:Number(nowParts[1]), token:'test-kds-token' }) } });
assert(mClose.status==='success'&&mClose.summary.closed,'11i: monthly sales close saves snapshot');
console.log('TEST 11 done. passed='+passed+' failed='+failed);

// ====== TEST 12: Direct Google Sheet Reservation Sync (1T-gB3TEeho61NTtK35bBNTmsML5DL8dm7s956yqu1n8, gid=149730846) ======
console.log('--- TEST 12: reservation sheet sync & write-back ---');
const sheet12 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet12]);
ensureOrderColumns_(sheet12);
const rsvHeaders = [
  'Timestamp','ช่องทาง','รหัสการจอง','ชื่อลูกค้า','เบอร์โทร','LINE ID','วันที่จอง','รอบเวลา',
  'จำนวนท่าน','จำนวนโต๊ะ','โซน','ความต้องการพิเศษ','สถานะมัดจำ','ยอดมัดจำ','เลขอ้างอิง',
  'สถานะ','หมายเหตุร้าน','หมายเหตุ','ผู้บันทึก','ยอดอาหาร','รายการอาหาร'
];
const todayIso12 = todayDateKey_();
const rsvSheetMock = new SimulatedSheet('Master Database', [
  rsvHeaders,
  // Row 2: Pending pre-order booking with Drive slip in note -> enters as Pending for KDS confirmation modal
  [new Date(), 'เว็บ Web', 'RT-261223-101', 'คุณอารยา', '0811112222', '', todayIso12, '19:00 - 21:00', 4, 1, 'ห้องแอร์', 'ติดหน้าต่าง', 'รอตรวจสอบสลิป', 500, '12:15/REF101', 'รอยืนยัน', '', 'สลิป: https://drive.google.com/file/d/SLIP101/view', 'Web', 780, 'พิซซ่ามาร์เกริต้า x 1\nมัทฉะลาเต้ x 2'],
  // Row 3: Already confirmed in sheet -> still enters as Pending (staff must confirm on the KDS before anything prints)
  [new Date(), 'เว็บ Web', 'RT-261223-102', 'คุณธนพล', '0822223333', '', '2027-01-20', '17:00 - 19:00', 2, 1, 'ห้องแอร์', '', 'ไม่ต้องมัดจำ', 0, '', 'ยืนยันแล้ว', '', '', 'Web', 0, ''],
  // Row 4: Cancelled booking -> skipped
  [new Date(), 'เว็บ Web', 'RT-261223-103', 'คุณยกเลิก', '0833334444', '', todayIso12, '13:00 - 15:00', 2, 1, 'ห้องแอร์', '', 'ไม่ต้องมัดจำ', 0, '', 'ยกเลิก', '', '', 'Web', 0, ''],
  // Row 5: Past completed booking -> skipped
  [new Date('2025-01-01T05:00:00Z'), 'เว็บ Web', 'RT-250101-001', 'ลูกค้าเก่า', '0844445555', '', '2025-01-01', '19:00 - 21:00', 2, 1, 'ห้องแอร์', '', 'ไม่ต้องมัดจำ', 0, '', 'ยืนยันแล้ว', '', '', 'Web', 0, '']
], 149730846);
const origOpenById = SpreadsheetApp.openById;
// Include a Chart/OBJECT sheet with gid=149730846 to prove OBJECT sheets are skipped safely in favor of Master Database (GRID)
const objectChartSheet = {
  getName: () => 'Chart Dashboard',
  getSheetId: () => 149730846,
  getType: () => 'OBJECT',
  getLastRow: () => { throw new Error('Exception: ชีต OBJECT ไม่รองรับการดำเนินการนี้'); },
  getDataRange: () => { throw new Error('Exception: ชีต OBJECT ไม่รองรับการดำเนินการนี้'); }
};
rsvSheetMock.getType = () => 'GRID';
rsvSheetMock.sheetId = 999001;
SpreadsheetApp.openById = (id) => {
  assert(id === '1T-gB3TEeho61NTtK35bBNTmsML5DL8dm7s956yqu1n8', '12a: opens configured Ratchayothin booking spreadsheet');
  return new SimulatedSpreadsheet([objectChartSheet, rsvSheetMock]);
};
const syncRes = doGet({ parameter: { action: 'syncReservations' } });
assert(syncRes.status==='success'&&syncRes.sheetName==='Master Database'&&syncRes.imported===2&&syncRes.skipped===2,'12b: skips OBJECT sheet, falls back to Master Database GRID, imports 2 active bookings');
const syncAgain = doGet({ parameter: { action: 'syncReservations' } });
assert(syncAgain.status==='success'&&syncAgain.imported===0,'12c: repeated sync is idempotent (zero duplicates)');
const orders12 = getOrders_(sheet12).orders;
const r101 = orders12.find(o=>o.orderId==='RT-261223-101');
const r102 = orders12.find(o=>o.orderId==='RT-261223-102');
assert(r101&&r101.status==='Pending'&&r101.source==='RESERVATION'&&r101.slip.includes('SLIP101'),'12d: pending sheet booking enters KDS as Pending with Drive slip');
assert(r101.name.includes('คุณอารยา')&&r101.name.includes('0811112222'),'12d: booking includes name and phone for all KDS screens');
assert(r101.items[0].name.includes('19:00 - 21:00')&&r101.items[0].name.includes('สั่งอาหารล่วงหน้า')&&r101.items[0].station==='BAR','12d: summary row includes booking date/time, pre-order status, and BAR station');
assert(r101.items.length===3&&r101.items[1].station==='PIZZA'&&r101.items[2].station==='BAR','12d: pre-ordered food items parsed with stations after summary row');
assert(r102&&r102.status==='Pending'&&!r102.queueNo&&!r102.acceptedAt,'12e: pre-confirmed sheet booking still waits for KDS confirmation before printing');
assert(r102.name.includes('คุณธนพล')&&r102.name.includes('0822223333')&&r102.items[0].name.includes('20/1/2027')&&r102.items[0].name.includes('17:00 - 19:00')&&r102.items[0].name.includes('ไม่ได้สั่งอาหารล่วงหน้า'),'12e: table-only booking shows name, phone, date/time and no-preorder status');
// Refreshing Pending bookings updates existing sheet row in-place with updated phone/slot
rsvSheetMock.data[1][4] = '0899998888';
rsvSheetMock.data[1][7] = '20:00 - 22:00';
const refreshRes = doGet({ parameter: { action: 'syncReservations', refresh: '1' } });
assert(refreshRes.status==='success'&&refreshRes.updated===2&&refreshRes.updatedCodes[0]==='RT-261223-101','12e2: refresh=1 updates pending booking row in-place');
const r101Refreshed = getOrders_(sheet12).orders.find(o=>o.orderId==='RT-261223-101');
assert(r101Refreshed.name.includes('0899998888')&&r101Refreshed.items[0].name.includes('20:00 - 22:00'),'12e2: refreshed pending booking reflects updated phone and slot');
const acc102 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'RT-261223-102', targetStatus:'Scheduled', token:'test-kds-token' }) } });
assert(acc102.status==='success'&&acc102.queueNo==='R-001'&&acc102.orderStatus==='Scheduled','12f: KDS confirmation moves the pre-confirmed booking to Scheduled + R-001');
// Confirming RT-261223-101 on KDS assigns R-002 and writes back directly to 1T-gB3TEeho61NTtK35bBNTmsML5DL8dm7s956yqu1n8
const acc101 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'RT-261223-101', targetStatus:'Preparing', assignedTable:'T09', token:'test-kds-token' }) } });
assert(acc101.status==='success'&&acc101.queueNo==='R-002','12f: confirming imported booking assigns next R-002 queue');
assert(rsvSheetMock.data[1][15]==='ยืนยันแล้ว'&&String(rsvSheetMock.data[1][16]).includes('R-002')&&String(rsvSheetMock.data[1][16]).includes('T09'),'12g: KDS confirmation writes status, queue and table directly back to booking sheet');
// Table-only Scheduled reservation can also be marked Completed when guest arrives
let early102 = '';
try { updateStatus_(sheet12, { orderId:'RT-261223-102', status:'Completed' }); } catch (error) { early102 = error.message; }
assert(/ยังไม่ถึงวันนัด/.test(early102),'12g2: booking cannot be completed before its visit date');
// ถึงวันนัดแล้ว: ตั้งวันนัดในแถวคิวเป็นวันนี้
const queue102 = getSourceSheet_('RESERVATION', false, sheet12), map102 = headerMap_(queue102);
queue102.data.filter(r => r[map102.orderId] === 'RT-261223-102').forEach(r => { r[map102.scheduledFor] = todayDateKey_(); r[map102.bookingMeta] = ''; });
const done102 = updateStatus_(sheet12, { orderId:'RT-261223-102', status:'Completed' });
assert(done102.status==='success','12g2: Scheduled reservation can transition directly to Completed upon arrival');
// Supervisor cancel on RT-261223-101 writes 'ยกเลิก' directly back to booking sheet
const rej101 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'rejectOrder', orderId:'RT-261223-101', reason:'ลูกค้าขอยกเลิกเอง', supervisorName:'ผจก.บีม', supervisorAcknowledged:true, supervisorCode:'sup-9999' }) } });
assert(rej101.status==='success'&&rsvSheetMock.data[1][15]==='ยกเลิก'&&String(rsvSheetMock.data[1][16]).includes('ผจก.บีม'),'12h: supervisor cancel writes cancellation back to booking sheet');

// 12i: Exact 25-column production Master Database header layout (เวลาที่จอง != รอบเวลา, เลขคิว, โต๊ะที่ใช้, สั่งล่วงหน้า, สถานะการมัดจำ, จำนวนเงินมัดจำ, หมายเลขโต๊ะ, บันทึกของพนักงาน)
const prod25Headers = [
  'เวลาที่จอง','รหัสจอง','เลขคิว','สาขา','ช่องทางการจอง','พนักงานที่รับ','วันที่','รอบเวลา',
  'โซนที่นั่ง','ชื่อ','เบอร์โทร','LINE ID','จำนวนท่าน','โต๊ะที่ใช้','ความต้องการพิเศษ','สั่งล่วงหน้า',
  'สถานะการมัดจำ','จำนวนเงินมัดจำ (บาท)','อ้างอิงการโอน','สถานะการจอง','หมายเลขโต๊ะ','บันทึกของพนักงาน',
  'ผู้ลงข้อมูล','ยอดอาหารรวม (บาท)','รายการอาหารที่สั่ง'
];
const prod25Map = reservationHeaderMap_(prod25Headers);
assert(prod25Map.timestamp===0&&prod25Map.code===1&&prod25Map.queueNo===2&&prod25Map.branch===3,'12i: prod 25-col maps timestamp/code/queueNo/branch accurately');
assert(prod25Map.date===6&&prod25Map.slot===7&&prod25Map.zone===8&&prod25Map.name===9&&prod25Map.phone===10,'12i: prod 25-col maps date=6, slot=7 (รอบเวลา, NOT เวลาที่จอง), zone=8, name=9, phone=10');
assert(prod25Map.guests===12&&prod25Map.tables===13&&prod25Map.preorderFlag===15&&prod25Map.depositStatus===16&&prod25Map.depositAmount===17,'12i: prod 25-col maps guests/tables/preorderFlag/depositStatus/depositAmount without fallback collisions');
assert(prod25Map.status===19&&prod25Map.tableNo===20&&prod25Map.kdsNote===21&&prod25Map.recorder===22&&prod25Map.foodTotal===23&&prod25Map.menu===24,'12i: prod 25-col maps status/tableNo/kdsNote/recorder/foodTotal/menu accurately');
const prod25Sheet = new SimulatedSheet('Master Database', [
  prod25Headers,
  [new Date(), 'RT-261221-002', '', 'รัชโยธิน', 'เว็บ', '', '2026-12-23', '19:00 - 21:00', 'ห้องแอร์', 'คุณ ทิว', '0812345678', '', 2, 1, 'มุมเงียบ', 'ไม่สั่ง', 'ไม่ต้องมัดจำ', 0, '', 'รอยืนยัน', '', '', 'Web', 0, '']
], 0);
prod25Sheet.getType = () => 'GRID';
const sheet12i = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet12i]);
ensureOrderColumns_(sheet12i);
SpreadsheetApp.openById = () => new SimulatedSpreadsheet([prod25Sheet]);
const sync25 = doGet({ parameter: { action: 'syncReservations', refresh: '1' } });
assert(sync25.status==='success'&&sync25.imported===1,'12i: syncs real 25-column Master Database row');
const o25 = getOrders_(sheet12i).orders[0];
assert(o25.name==='คุณ ทิว · โทร 0812345678'&&o25.phone==='0812345678','12i: 25-col guest name & phone accurate');
assert(o25.bookingMeta.dmy==='23/12/2026'&&o25.bookingMeta.slot==='19:00 - 21:00'&&o25.bookingMeta.tables===1&&o25.bookingMeta.preorder===false,'12i: 25-col date, slot (19:00 - 21:00), tables=1, preorder=false accurate');
const acc25 = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'RT-261221-002', targetStatus:'Scheduled', assignedTable:'T05', token:'test-kds-token' }) } });
assert(acc25.status==='success'&&acc25.queueNo==='R-001','12i: acceptOrder assigns R-001');
assert(prod25Sheet.data[1][2]==='R-001'&&prod25Sheet.data[1][19]==='ยืนยันแล้ว'&&prod25Sheet.data[1][20]==='T05'&&String(prod25Sheet.data[1][21]).includes('R-001'),'12i: writes queueNo->col2, status->col19, tableNo->col20, kdsNote->col21');

// 12j: Sheets ส่งวันที่/เวลาเป็นเลขดิบเมื่อช่องไม่ได้ตั้งรูปแบบไว้ (ข้อมูลจริง 31/12/2026)
assert(normalizeBookingSlot_('0.7916666667')==='19:00'&&normalizeBookingSlot_(0.4791666667)==='11:30'&&normalizeBookingSlot_('0.5416666667')==='13:00','12j: time fractions become HH:mm');
assert(normalizeBookingSlot_('19:00:00')==='19:00'&&normalizeBookingSlot_('7:30 PM')==='19:30'&&normalizeBookingSlot_('12:15:00 AM')==='00:15','12j: seconds and AM/PM become 24-hour HH:mm');
assert(normalizeBookingSlot_('19:00 - 21:00')==='19:00 - 21:00'&&normalizeBookingSlot_('')===''&&normalizeBookingSlot_('ช่วงเย็น')==='ช่วงเย็น','12j: ranges and free text stay as typed');
assert(parseReservationDate_(46419).iso==='2027-02-01'&&parseReservationDate_('46387').dmy==='31/12/2026'&&parseReservationDate_('12345').iso==='','12j: date serials become real dates');
const serialDay = Math.round((Date.parse(todayDateKey_() + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000);
const serialSheet = new SimulatedSheet('Master Database', [
  prod25Headers,
  [new Date(), 'RT-SERIAL-1', 'R-007', 'รัชโยธิน', 'เว็บ', '', serialDay + 33, 0.7916666667, 'ห้องแอร์', 'คุณ เลขดิบ', '0812345678', '', 2, 1, '', 'ไม่สั่ง', 'ไม่ต้องมัดจำ', 0, '', 'ยืนยันแล้ว', '', '', 'Web', 0, '']
], 0);
serialSheet.getType = () => 'GRID';
const sheet12j = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet12j]);
ensureOrderColumns_(sheet12j);
SpreadsheetApp.openById = () => new SimulatedSpreadsheet([serialSheet]);
doGet({ parameter: { action: 'syncReservations' } });
const oSerial = getOrders_(sheet12j).orders[0];
const serialIso = new Date(Date.parse(todayDateKey_() + 'T00:00:00Z') + 33 * 86400000).toISOString().slice(0, 10);
assert(oSerial.bookingMeta.iso===serialIso&&oSerial.bookingMeta.slot==='19:00'&&oSerial.scheduledFor===serialIso+' 19:00','12j: serial date/time import as the real booking day and time, not today');
assert(oSerial.status==='Pending'&&oSerial.queueNo==='R-007','12j: a queue number already in the booking sheet is kept while waiting for confirmation');
// คิวเก่าที่บันทึกเลขดิบไว้แล้ว ต้องอ่านออกมาถูกโดยไม่แก้ชีต
const queue12j = getSourceSheet_('RESERVATION', false, sheet12j), map12j = headerMap_(queue12j);
queue12j.data[1][map12j.bookingMeta] = JSON.stringify({ iso: todayDateKey_(), dmy: '46419', slot: '0.4791666667', guests: 2 });
queue12j.data[1][map12j.scheduledFor] = todayDateKey_();
queue12j.data[1][map12j.menu] = '📅 วันที่ 46419 เวลา 0.4791666667 (2 ท่าน · ห้องแอร์) [การสั่งล่วงหน้า: ไม่ได้สั่งอาหารล่วงหน้า]';
const oStored = getOrders_(sheet12j).orders[0];
assert(oStored.bookingMeta.iso==='2027-02-01'&&oStored.bookingMeta.dmy==='1/2/2027'&&oStored.bookingMeta.slot==='11:30'&&oStored.scheduledFor==='2027-02-01 11:30','12j: raw numbers stored by older imports are corrected when read');
assert(oStored.items[0].name.indexOf('📅 วันที่ 1/2/2027 เวลา 11:30 (')===0,'12j: the booking summary line is corrected too');

SpreadsheetApp.openById = origOpenById;
console.log('TEST 12 done. passed='+passed+' failed='+failed);

// ====== TEST 13: Separate Channel Sheets (Orders, Reservation Queue, Cookie Orders, + Future Custom Channels) & Migration ======
console.log('--- TEST 13: multi-tab channel separation & auto-migration ---');
const ordersTab13 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([ordersTab13]);
ensureOrderColumns_(ordersTab13);
// Register a future custom channel via EXTRA_ORDER_SOURCES_JSON (zero code changes needed)
global._extraOrderSourcesJson = JSON.stringify({
  CATERING: { sheetName: 'Catering Orders', queuePrefix: 'K', label: 'Catering' }
});

// 13a: Simulate a misplaced legacy reservation row sitting inside Orders (like row 106 RT-261221-002)
ordersTab13.appendRow([
  new Date(), '13:33', '2405', 'Hotel Guest', '0800000001', 'Pad Thai', 1, 220, 'Pending', 'Cash', 'MN-HOTEL-13', '', '', '', 'KITCHEN', 220, 0, 0, 'HOTEL', '', '', '', ''
]);
ordersTab13.appendRow([
  new Date(), '13:33', 'จอง RT-261221-002', 'ทิว · โทร 0910387292', '0910387292', '📅 วันที่ 31/12/2026 เวลา 19:00 - 21:00', 1, 0, 'Pending', 'จองโต๊ะล่วงหน้า', 'RT-261221-002', '', '', '', 'BAR', 0, 0, 0, 'RESERVATION', '', '2026-12-31 19:00', '{"bookingCode":"RT-261221-002","preorder":false}', ''
]);

// setupChannelSheets creates Reservation Queue, Cookie Orders, Catering Orders AND moves RT-261221-002 out of Orders
const setup13 = setupChannelSheets();
assert(setup13.status==='success'&&setup13.migrated.moved===1,'13a: setupChannelSheets migrates misplaced reservation row out of Orders');
assert(ordersTab13.getLastRow()===2,'13a: Orders tab now holds ONLY the Hotel order (1 data row)');
const rsvTab13 = global._testSpreadsheet.getSheetByName('Reservation Queue');
const cookieTab13 = global._testSpreadsheet.getSheetByName('Cookie Orders');
const cateringTab13 = global._testSpreadsheet.getSheetByName('Catering Orders');
assert(rsvTab13&&rsvTab13.getLastRow()===2,'13a: Reservation Queue tab created with migrated RT-261221-002');
assert(cookieTab13&&cookieTab13.getLastRow()===1,'13a: Cookie Orders tab created with headers');
assert(cateringTab13&&cateringTab13.getLastRow()===1,'13a: Future Catering Orders tab created from EXTRA_ORDER_SOURCES_JSON');

// 13b: Create Cookie order -> lands ONLY in Cookie Orders tab, NOT Orders
const cookieRes = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'createCookieOrder', syncToken:'sync-secret', orderId:'CK-261223-001',
  name:'คุณฟ้า', phone:'0851112222', pickupDate:'2026-12-25', pickupSlot:'14:00 - 16:00',
  branch:'ratch', price:650, payment:'PromptPay (slip attached)',
  items:[{ name:'Christmas Cookie Set A', quantity:2, price:325 }]
}) } });
assert(cookieRes.status==='success'&&cookieRes.source==='COOKIE'&&cookieRes.sheetName==='Cookie Orders','13b: createCookieOrder writes to Cookie Orders tab');
assert(cookieTab13.getLastRow()===2&&ordersTab13.getLastRow()===2,'13b: Orders tab remains untouched by Cookie order');

// 13c: Create future custom channel (CATERING) order -> lands ONLY in Catering Orders tab
const catRes = doPostQuiet({ postData:{ contents:JSON.stringify({
  action:'createChannelOrder', syncToken:'sync-secret', source:'CATERING', orderId:'CAT-001',
  name:'บจก.มานา', phone:'0863334444', pickupDate:'2026-12-28', pickupSlot:'10:00',
  price:4500, payment:'โอนมัดจำ',
  items:[{ name:'Coffee Break Set', quantity:30, price:150, station:'BAR' }]
}) } });
assert(catRes.status==='success'&&catRes.source==='CATERING'&&catRes.sheetName==='Catering Orders','13c: createChannelOrder writes to future Catering Orders tab');
assert(cateringTab13.getLastRow()===2,'13c: Catering Orders tab holds the catering order');

// 13d: getOrders merges all channel tabs; filtering by ?source=COOKIE isolates Cookie Orders
const all13 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } });
assert(all13.status==='success'&&all13.orders.length===4&&Array.isArray(all13.channels)&&all13.channels.length===4,'13d: getOrders aggregates all 4 channel tabs and returns channel list');
const onlyCookie13 = doGet({ parameter:{ action:'getOrders', skipSync:'1', source:'COOKIE' } });
assert(onlyCookie13.orders.length===1&&onlyCookie13.orders[0].orderId==='CK-261223-001','13d: getOrders supports source filter');

// 13e: acceptOrder across separate tabs assigns H-001, R-001, C-001, K-001 independently and updates each tab cleanly
const aH = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'MN-HOTEL-13', token:'test-kds-token' }) } });
const aR = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'RT-261221-002', targetStatus:'Scheduled', token:'test-kds-token' }) } });
const aC = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'CK-261223-001', targetStatus:'Scheduled', token:'test-kds-token' }) } });
const aK = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'acceptOrder', orderId:'CAT-001', targetStatus:'Scheduled', token:'test-kds-token' }) } });
assert(aH.queueNo==='H-001'&&aH.sheetName==='Orders','13e: Hotel order gets H-001 in Orders');
assert(aR.queueNo==='R-001'&&aR.sheetName==='Reservation Queue','13e: Reservation gets R-001 in Reservation Queue');
assert(aC.queueNo==='C-001'&&aC.sheetName==='Cookie Orders','13e: Cookie order gets C-001 in Cookie Orders');
assert(aK.queueNo==='K-001'&&aK.sheetName==='Catering Orders','13e: Future Catering order gets K-001 in Catering Orders');
const stC = doGet({ parameter:{ action:'getOrderStatus', orderId:'CK-261223-001' } });
assert(stC.status==='success'&&stC.order.queueNo==='C-001'&&stC.order.sheetName==='Cookie Orders','13e: getOrderStatus resolves order across separate tabs');
const mpC = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'markPrinted', orderId:'CK-261223-001', route:'BAR', token:'test-kds-token' }) } });
assert(mpC.status==='success'&&mpC.sheetName==='Cookie Orders','13e: markPrinted updates the exact channel tab');
global._extraOrderSourcesJson = null;
console.log('TEST 13 done. passed='+passed+' failed='+failed);

// ====== TEST 14: เปิด/ปิดรับ Hotel Order ======
console.log('--- TEST 14: hotel intake pause ---');
const orders14 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([orders14]);
global._savedProps = {};
const cache14 = {};
global.CacheService = { getScriptCache:()=>({ get:k=>cache14[k]||null, put:(k,v)=>{ cache14[k]=v; } }) };
const syncKey14 = 'mana_rsv_sheet_sync_v1';
cache14[syncKey14] = '1';
const realNow14 = Date.now, t14 = realNow14();
const post14 = body => doPostQuiet({ postData:{ contents:JSON.stringify(body) } });
const guest14 = (orderId, extra) => post14(Object.assign({ source:'HOTEL', roomNumber:'1201', name:'Guest', items:[{name:'Tea',quantity:1}], price:50, orderId:orderId, payment:'Cash' }, extra||{}));
const slip14 = { data:Buffer.from('slip').toString('base64'), mime:'image/jpeg' };
const pause14 = extra => post14(Object.assign({ action:'setHotelIntake', open:false, reason:'ครัวแน่น / ออเดอร์ล้น', supervisorName:'ผจก.แนน', supervisorCode:'sup-9999', screen:'Kitchen KDS' }, extra||{}));
const kds14 = () => doGet({ parameter:{ action:'getOrders', skipSync:'1' } });
const guestState14 = () => doGet({ parameter:{ action:'getHotelIntake' } }).hotelIntake;

// 14a: ค่าเริ่มต้น (ยังไม่เคยกด) = เปิดรับ
assert(guestState14().open===true&&kds14().hotelIntake.open===true,'14a: intake is open by default');
assert(guest14('MN-14-OPEN').status==='success','14a: open intake accepts orders');
const spoofOpen14 = guest14('MN-14-OPEN-SPOOF',{ source:'COOKIE' });
assert(spoofOpen14.status==='success'&&spoofOpen14.source==='HOTEL'&&spoofOpen14.sheetName==='Orders','14a: direct guest POST without action always forces source=HOTEL');

// 14b: ต้องเป็นรหัสหัวหน้างานเท่านั้น รหัส KDS ของพนักงานใช้ไม่ได้
assert(pause14({ supervisorCode:'' }).message==='Supervisor authorization failed','14b: pausing without the supervisor code is refused');
assert(pause14({ supervisorCode:undefined, token:'test-kds-token' }).message==='Supervisor authorization failed','14b: the staff KDS token cannot pause');
assert(pause14({ supervisorCode:'test-kds-token' }).message==='Supervisor authorization failed','14b: the KDS token is not a supervisor code');
assert(pause14({ reason:'' }).status==='error'&&pause14({ supervisorName:'' }).status==='error'&&pause14({ open:'false' }).status==='error','14b: reason, name and a boolean are required');
global._supervisorCancelCode = null;
assert(/Separate supervisor code/.test(pause14({ supervisorCode:'test-kds-token' }).message),'14b: without a separate supervisor code the staff token cannot stand in');
global._supervisorCancelCode = 'test-kds-token';
assert(/Separate supervisor code/.test(pause14({ supervisorCode:'test-kds-token' }).message),'14b: a supervisor code equal to the staff token is refused');
global._supervisorCancelCode = 'sup-9999';
assert(guestState14().open===true,'14b: refused presses change nothing');

// 14c: ปิดแล้วออเดอร์ที่ยิงตรงเข้าเซิร์ฟเวอร์ไม่ถูกบันทึก
Date.now = () => t14;
const paused14 = pause14();
assert(paused14.status==='success'&&paused14.changed===true&&paused14.hotelIntake.open===false&&paused14.hotelIntake.by==='ผจก.แนน','14c: supervisor pauses intake');
const closedAt14 = Date.parse(paused14.hotelIntake.closedAt);
Date.now = () => closedAt14 + 1000;
const rows14 = orders14.getLastRow();
const blocked14 = guest14('MN-14-CASH');
assert(blocked14.status==='error'&&blocked14.code==='intake_closed'&&blocked14.hotelIntake.open===false,'14c: unpaid order is refused with a code');
assert(guest14('MN-14-NOSRC',{ source:undefined }).code==='intake_closed','14c: order without a source is still a hotel order');
assert(guest14('MN-14-SPOOF-COOKIE',{ source:'COOKIE' }).code==='intake_closed','14c: direct guest POST cannot spoof source=COOKIE to bypass hotel intake pause');
assert(guest14('MN-14-SPOOF-RSV',{ source:'RESERVATION' }).code==='intake_closed','14c: direct guest POST cannot spoof source=RESERVATION to bypass hotel intake pause');
assert(orders14.getLastRow()===rows14,'14c: refused orders are not written to the sheet');
assert(guest14('MN-14-OPEN').duplicate===true,'14c: resending an accepted order still succeeds');
const pub14 = guestState14();
assert(pub14.open===false&&pub14.graceSecondsLeft>590&&pub14.graceSecondsLeft<=600&&pub14.by===undefined&&pub14.reason===undefined,'14c: guests get only the state and remaining grace');
assert(guest14('CK-14',{ action:'createCookieOrder', syncToken:'sync-secret', source:undefined }).status==='success','14c: cookie orders are unaffected');
assert(post14({ action:'historicalOrder', user:global._devUser, pass:global._devPass, roomNumber:'1', phone:'0812345678', occurredAt:new Date(t14-60000).toISOString(), status:'Completed', payment:'Cash', price:80, orderId:'MN-14-HIST', items:[{name:'Cake',quantity:1,price:80}] }).status==='success','14c: staff can still record past orders');

// 14d: ผ่อนผัน 10 นาทีเฉพาะออเดอร์ที่แนบสลิป พร้อมป้าย
Date.now = () => closedAt14 + 9*60000 + 59000;
assert(guest14('MN-14-PAID',{ slip:slip14, payment:'Thai QR' }).status==='success','14d: slip order inside 10 minutes is accepted');
assert(guest14('MN-14-LATE-CASH').code==='intake_closed','14d: unpaid order inside 10 minutes is refused');
const again14 = pause14({ supervisorName:'อีกจอ' });
assert(again14.changed===false&&again14.hotelIntake.by==='ผจก.แนน'&&Date.parse(again14.hotelIntake.closedAt)===closedAt14,'14d: pausing twice does not extend the grace');
Date.now = () => closedAt14 + 10*60000;
assert(guest14('MN-14-PAID-LATE',{ slip:slip14, payment:'Thai QR' }).code==='intake_closed','14d: slip order at 10 minutes is refused');
assert(guest14('MN-14-PAID',{ slip:slip14, payment:'Thai QR' }).duplicate===true,'14d: resending the accepted slip order still succeeds');
const list14 = kds14().orders;
const paidOrder14 = list14.find(o=>o.orderId==='MN-14-PAID');
assert(paidOrder14.paidBeforePause===true&&paidOrder14.bookingMeta===null,'14d: KDS gets the badge flag without fake booking data');
assert(list14.filter(o=>o.paidBeforePause).length===1,'14d: only that order carries the badge');
post14({ action:'acceptOrder', orderId:'MN-14-PAID', kitchenNote:'รีบ', token:'test-kds-token' });
const accepted14 = kds14().orders.find(o=>o.orderId==='MN-14-PAID');
assert(accepted14.paidBeforePause===true&&accepted14.bookingMeta.kitchenNote==='รีบ','14d: the badge survives accepting with a kitchen note');

// 14e: ไม่เปิดเอง แม้ข้ามวัน ต้องมีคนกดเปิด
Date.now = () => closedAt14 + 3*24*3600000;
assert(guestState14().open===false&&guest14('MN-14-3DAYS').code==='intake_closed','14e: intake stays closed until someone opens it');
assert(post14({ action:'setHotelIntake', open:true, supervisorName:'ผจก.แนน', supervisorCode:'nope' }).status==='error','14e: reopening also needs the supervisor code');
Date.now = realNow14;
const reopened14 = post14({ action:'setHotelIntake', open:true, supervisorName:'ผจก.แนน', supervisorCode:'sup-9999', screen:'CRM KDS' });
assert(reopened14.hotelIntake.open===true&&guestState14().open===true&&guest14('MN-14-AFTER').status==='success','14e: reopening accepts orders again');
const log14 = global._testSpreadsheet.getSheetByName('Hotel Intake Log').getDataRange().getValues();
assert(log14.length===3&&log14[1][1]==='ปิดรับ'&&log14[1][2]==='ครัวแน่น / ออเดอร์ล้น'&&log14[2][1]==='เปิดรับ'&&log14[2][4]==='CRM KDS','14e: only real changes are logged');

// 14f: Script Properties ใช้ไม่ได้ (โควตาหมด) ต้องไม่ทำให้ KDS หรือการรับออเดอร์ล่ม
Object.keys(cache14).forEach(k=>{ if(k!==syncKey14) delete cache14[k]; });
global._propsDown = true;
const err14 = console.error; console.error = () => {};
assert(kds14().status==='success'&&guest14('MN-14-QUOTA').status==='success','14f: a properties outage does not stop the KDS or orders');
console.error = err14; global._propsDown = false;
const readsFor = () => { global._propReads=0; kds14(); return global._propReads; };
const few14 = readsFor();
for (let i=0;i<20;i++) guest14('MN-14-MANY-'+i);
assert(readsFor()<=few14,'14f: getOrders property reads do not grow with the number of orders');
delete global.CacheService;
console.log('TEST 14 done. passed='+passed+' failed='+failed);

// ====== TEST 15: editOrder (ก่อนและหลังยอมรับ + ยอดขายสรุปรายวัน + พิมพ์ใบแก้ไข) ======
console.log('--- TEST 15: editOrder ---');
const orders15 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([orders15]);
global._savedProps = {};
const post15 = body => doPostQuiet({ postData:{ contents:JSON.stringify(body) } });
const slip15 = { data:Buffer.from('slip-15').toString('base64'), mime:'image/jpeg' };

// สร้างออเดอร์ Pending ที่มี 2 เมนู พร้อมสลิป
const create15 = post15({
  source:'HOTEL', roomNumber:'2504', name:'คุณแนน (0812345678)', phone:'0812345678',
  orderId:'MN-EDIT-15', payment:'Thai QR (PromptPay - slip attached)', slip:slip15,
  items:[
    { id:'M001', name:'พิซซ่าทรัฟเฟิล', quantity:1, price:500, station:'PIZZA' },
    { id:'M002', name:'ชาไทยเย็น', quantity:2, price:100, station:'BAR' }
  ],
  price:749 // 700 + 0% SC (waiver) + 7% VAT = 749 (or 10% SC outside waiver)
});
assert(create15.status==='success','15a: initial Pending order created');
const initialOrders15 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } }).orders;
const orig15 = initialOrders15.find(o=>o.orderId==='MN-EDIT-15');
const origSlip15 = orig15.slip;
const rowM1 = orig15.items[0].rowIndex, rowM2 = orig15.items[1].rowIndex;

// 15a: แก้ไขออเดอร์ขณะที่ยัง Pending (ตัดพิซซ่าออก เปลี่ยนเป็นข้าวผัดปู x2 @ 250 + คงชาไทยเย็น x1 @ 100)
assert(post15({ action:'editOrder', orderId:'MN-EDIT-15', token:'wrong', items:[{ name:'ข้าวผัดปู', quantity:1, price:250 }] }).message==='KDS authorization failed','15a: editOrder requires KDS token');
const ed1 = post15({
  action:'editOrder', orderId:'MN-EDIT-15', token:'test-kds-token',
  editNote:'เปลี่ยนแทนพิซซ่าที่หมด',
  items:[
    { rowIndex:rowM2, name:'ชาไทยเย็น', quantity:1, price:100, note:'หวานน้อย', station:'BAR' },
    { name:'ข้าวผัดปู', quantity:2, price:250, station:'KITCHEN' }
  ]
});
assert(ed1.status==='success'&&ed1.editVersion===1&&ed1.reprinted===false&&ed1.removedCount===1,'15b: editOrder on Pending increments editVersion without reprinting unprinted order');
assert(ed1.bill&&ed1.bill.subtotal===600&&ed1.bill.total>600,'15b: editOrder recalculates ++ bill accurately');
const afterEd1 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } }).orders.find(o=>o.orderId==='MN-EDIT-15');
assert(afterEd1.editVersion===1&&afterEd1.editNote==='เปลี่ยนแทนพิซซ่าที่หมด'&&afterEd1.slip===origSlip15,'15b: slip and edit metadata preserved on active primary row');
assert(afterEd1.items.filter(i=>i.status==='Cancelled').length===1&&afterEd1.items.filter(i=>i.status==='Pending').length===2,'15b: removed item stays as Cancelled audit row and active items updated');

// 15c: ยอมรับออเดอร์ -> markPrinted -> แก้ไขอีกรอบตอน Preparing ต้องล้าง Printed เพื่อพิมพ์ใบแก้ไข (AMENDED)
const acc15 = post15({ action:'acceptOrder', orderId:'MN-EDIT-15', token:'test-kds-token' });
assert(acc15.status==='success'&&acc15.queueNo==='H-001','15c: edited order can be accepted normally');
post15({ action:'markPrinted', orderId:'MN-EDIT-15', route:'KITCHEN', token:'test-kds-token' });
const ed2 = post15({
  action:'editOrder', orderId:'MN-EDIT-15', token:'test-kds-token',
  editNote:'เพิ่มข้าวผัดปูอีก 1 จาน',
  items:[
    { rowIndex:rowM2, name:'ชาไทยเย็น [หวานน้อย]', quantity:1, price:100, station:'BAR' },
    { name:'ข้าวผัดปู', quantity:3, price:250, station:'KITCHEN' }
  ]
});
assert(ed2.status==='success'&&ed2.editVersion===2&&ed2.reprinted===true,'15d: editOrder on Preparing triggers reprint flag and increments editVersion to 2');
const afterEd2 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } }).orders.find(o=>o.orderId==='MN-EDIT-15');
assert(afterEd2.printed===''&&afterEd2.editVersion===2,'15d: Printed column cleared on all order rows so Printer Bridge reprints amended ticket');
const st15 = doGet({ parameter:{ action:'getOrderStatus', orderId:'MN-EDIT-15' } });
assert(st15.status==='success'&&st15.order.editVersion===2&&st15.order.items.length===2&&Number(st15.order.price)===ed2.bill.total,'15d: getOrderStatus reflects edited items and updated bill');

// 15e: เสิร์ฟเสร็จแล้ว สรุปยอดขายประจำวันต้องตรงกับยอดใหม่ (ไม่ซ้ำซ้อนจากแถวที่ถูกตัดออก)
post15({ action:'updateStatus', orderId:'MN-EDIT-15', status:'Completed', token:'test-kds-token' });
const sum15 = doGet({ parameter:{ action:'getDailySalesSummary' } }).summary;
assert(sum15.completedOrderCount===1&&Math.abs(sum15.totalSales-ed2.bill.total)<0.01,'15e: daily sales summary equals edited total without double counting');
assert(/cannot be edited/i.test(post15({ action:'editOrder', orderId:'MN-EDIT-15', token:'test-kds-token', items:[{ name:'Tea', quantity:1, price:50 }] }).message),'15e: Completed orders cannot be edited');
console.log('TEST 15 done. passed='+passed+' failed='+failed);

// ====== TEST 16: createStaffOrder (ปุ่มคีย์ออเดอร์จาก KDS) ======
console.log('--- TEST 16: createStaffOrder ---');
const orders16 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([orders16]);
global._savedProps = {};
// ปิดรับ Hotel intake ไว้ก่อน — พนักงานต้องยังคีย์ออเดอร์ทดแทนจาก KDS ได้
post15({ action:'setHotelIntake', open:false, reason:'ครัวแน่น', supervisorName:'ผจก.แนน', supervisorCode:'sup-9999' });

const stfPending = post15({
  action:'createStaffOrder', token:'test-kds-token',
  roomNumber:'2601', name:'คุณสมชาย', phone:'0891112222',
  acceptImmediately:false, staffNote:'แขกโทรสั่งเพิ่ม',
  items:[{ name:'ข้าวผัดปู', quantity:1, price:250, station:'KITCHEN' }]
});
assert(stfPending.status==='success'&&stfPending.orderStatus==='Pending'&&stfPending.queueNo==='','16a: createStaffOrder with acceptImmediately:false enters Pending queue even while intake paused');

const stfNow = post15({
  action:'createStaffOrder', token:'test-kds-token',
  roomNumber:'2602', name:'คุณวิภา', phone:'0893334444',
  acceptImmediately:true, payment:'คีย์โดยพนักงาน (KDS)',
  items:[{ name:'ต้มยำกุ้ง', quantity:1, price:350, station:'KITCHEN' }]
});
assert(stfNow.status==='success'&&stfNow.orderStatus==='Preparing'&&stfNow.queueNo==='H-001','16b: createStaffOrder with acceptImmediately:true assigns H-001 and enters Preparing');
const list16 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } }).orders;
const foundStf = list16.find(o=>o.orderId===stfNow.orderId);
assert(foundStf&&foundStf.staffCreated===true&&foundStf.bookingMeta===null,'16b: staffCreated extracted cleanly without polluting bookingMeta');
console.log('TEST 16 done. passed='+passed+' failed='+failed);

// ====== TEST 17: unavailable menu enforcement (ยังไม่โอนบล็อก / แนบสลิปแล้วรับเข้า Pending + ป้ายแดง) ======
console.log('--- TEST 17: unavailable menu validation ---');
const orders17 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([orders17]);
global._savedProps = { MENU_UNAVAILABLE_JSON: JSON.stringify({ ids:['M010', 'M025'] }) };

const intake17 = doGet({ parameter:{ action:'getHotelIntake' } }).hotelIntake;
assert(Array.isArray(intake17.unavailableMenuIds)&&intake17.unavailableMenuIds.indexOf('M010')>=0,'17a: getHotelIntake exposes unavailableMenuIds');
const kds17 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } });
assert(Array.isArray(kds17.unavailableMenuIds)&&kds17.unavailableMenuIds.length===2,'17a: getOrders exposes unavailableMenuIds');

const unpaidSoldOut = post15({
  source:'HOTEL', roomNumber:'2701', name:'Guest', orderId:'MN-17-UNPAID', payment:'Cash', price:590,
  items:[{ id:'M010', name:'พิซซ่าทรัฟเฟิล', quantity:1, price:590 }]
});
assert(unpaidSoldOut.status==='error'&&unpaidSoldOut.code==='items_unavailable'&&unpaidSoldOut.unavailableIds[0]==='M010','17b: unpaid order containing locked menu is blocked');
assert(orders17.getLastRow()===1,'17b: blocked order is not written to sheet');

const paidSoldOut = post15({
  source:'HOTEL', roomNumber:'2702', name:'Guest Paid', orderId:'MN-17-PAID', payment:'Thai QR', price:590,
  slip:slip15,
  items:[{ id:'M010', name:'พิซซ่าทรัฟเฟิล', quantity:1, price:590 }]
});
assert(paidSoldOut.status==='success'&&paidSoldOut.hasUnavailableItems===true,'17c: Thai QR slip order with just-locked menu is accepted safely into Pending');
const kdsPaid17 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } }).orders.find(o=>o.orderId==='MN-17-PAID');
assert(kdsPaid17&&kdsPaid17.hasUnavailableItems===true&&kdsPaid17.unavailableItemIds[0]==='M010'&&kdsPaid17.bookingMeta===null,'17c: KDS receives hasUnavailableItems flag for red warning badge');
console.log('TEST 17 done. passed='+passed+' failed='+failed);

// ====== TEST 18: ลูกค้าโอนเงินตอนร้านปิดแล้ว (Ordering Hours + Grace + Closed Day -> After-Hours Paid Slips) ======
console.log('--- TEST 18: after-hours paid slips ---');
const orders18 = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([orders18]);
global._savedProps = {};
const realNow18 = Date.now;

// 18a: 15:00 Bangkok (08:00 UTC) -> open
Date.now = () => Date.UTC(2026, 11, 20, 8, 0, 0);
assert(post15({ source:'HOTEL', roomNumber:'2801', name:'Day', orderId:'MN-18-OPEN', payment:'Cash', price:100, enforceHours:true, items:[{ name:'Tea', quantity:1, price:100 }] }).status==='success','18a: enforceHours allows order during 11:00-21:00 Bangkok');

// 18a2: เวลาปิดรับ 21:00 — 20:59 ยังสั่งได้, 21:10 พ้นช่วงผ่อนผันแล้ว
const hoursAt = (h, m) => orderingHoursState_(Date.UTC(2026, 11, 20, h - 7, m, 0));
assert(hoursAt(10,59)==='closed'&&hoursAt(11,0)==='open'&&hoursAt(20,59)==='open'&&hoursAt(21,0)==='closed'&&hoursAt(21,5)==='closed'&&hoursAt(21,9)==='closed'&&hoursAt(21,10)==='closed','18a2: orders close at 21:00 with no grace');

Date.now = () => Date.UTC(2026, 11, 20, 13, 59, 59);
const last18 = post15({source:'HOTEL',roomNumber:'2801',name:'Last second',orderId:'MN-18-LAST',payment:'Cash',price:100,items:[{name:'Tea',quantity:1,price:100}]});
assert(last18.status==='success','18a3: 20:59:59 accepts');
Date.now = () => Date.UTC(2026, 11, 20, 14, 0, 0);
const exact18 = post15({source:'HOTEL',roomNumber:'2801',name:'Exact cutoff',orderId:'MN-18-EXACT',payment:'Cash',price:100,items:[{name:'Tea',quantity:1,price:100}]});
assert(exact18.status==='error'&&exact18.code==='hours_closed','18a3: 21:00:00 blocks');
const reopen18 = post15({action:'setHotelIntake',open:true,supervisorName:'Test Supervisor',supervisorCode:'sup-9999'});
assert(reopen18.status==='error'&&reopen18.code==='hours_closed','18a3: supervisor cannot reopen at 21:00');
const duplicate18 = post15({source:'HOTEL',roomNumber:'2801',name:'Last second',orderId:'MN-18-LAST',payment:'Cash',price:100,items:[{name:'Tea',quantity:1,price:100}]});
assert(duplicate18.status==='success'&&duplicate18.duplicate===true,'18a3: earlier accepted order retry stays idempotent');
assert(post15({action:'acceptOrder',orderId:'MN-18-LAST',token:'test-kds-token'}).status==='success','18a3: existing order processing allowed after cutoff');
assert(post15({action:'updateStatus',orderId:'MN-18-LAST',status:'Completed',token:'test-kds-token'}).status==='success','18a3: existing order can complete after cutoff');
// 18b: 21:05 Bangkok (14:05 UTC) -> grace period (21:00-21:10)
Date.now = () => Date.UTC(2026, 11, 20, 14, 5, 0);
const rowsBefore21 = orders18.getLastRow();
const graceUnpaid = post15({ source:'HOTEL', roomNumber:'2802', name:'LateCash', orderId:'MN-18-GRACE-CASH', payment:'Cash', price:100, enforceHours:true, items:[{ name:'Tea', quantity:1, price:100 }] });
assert(graceUnpaid.status==='error'&&graceUnpaid.code==='hours_closed','18b: unpaid order during 21:00-21:10 grace is rejected');
const gracePaid = post15({ source:'HOTEL', roomNumber:'2802', name:'LateQR', orderId:'MN-18-GRACE-QR', payment:'Thai QR', price:100, slip:slip15, enforceHours:true, items:[{ name:'Tea', quantity:1, price:100 }] });
assert(gracePaid.status==='success'&&gracePaid.afterHoursSlip===true,'18b: 21:05 paid slip routes to report only, not an order');
const kdsGrace18 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } }).orders.find(o=>o.orderId==='MN-18-GRACE-QR');
assert(!kdsGrace18 && orders18.getLastRow()===rowsBefore21,'18b: zero new Orders/KDS rows after cutoff');
const noFlag18 = post15({source:'HOTEL',roomNumber:'2804',name:'Old browser',orderId:'MN-18-OLD',payment:'Cash',price:100,items:[{name:'Tea',quantity:1,price:100}]});
assert(noFlag18.status==='error'&&noFlag18.code==='hours_closed','18b: missing enforceHours cannot bypass server');
const fakeFlag18 = post15({source:'HOTEL',roomNumber:'2804',name:'Old browser',orderId:'MN-18-OLD-FLAG',payment:'Cash',price:100,enforceHours:false,afterHoursPaid:true,items:[{name:'Tea',quantity:1,price:100}]});
assert(fakeFlag18.status==='error'&&fakeFlag18.code==='hours_closed','18b: false enforceHours cannot bypass server');
const state18 = doGet({parameter:{action:'getHotelIntake'}}).hotelIntake;
assert(state18.open===false&&state18.scheduledClosed===true&&state18.afterHoursGraceMinutes===0&&state18.graceSecondsLeft===0,'18b: live status reports hard close');
const staff18 = post15({action:'createStaffOrder',token:'test-kds-token',source:'HOTEL',room:'2805',items:[{name:'Tea',quantity:1,price:100}]});
assert(staff18.status==='error'&&staff18.code==='hours_closed','18b: staff cannot create new Hotel order');
assert(orders18.getLastRow()===rowsBefore21,'18b: all late paths create no orders');


// 18c: 22:15 Bangkok (15:15 UTC) -> completely closed!
Date.now = () => Date.UTC(2026, 11, 20, 15, 15, 0);
const closedUnpaid = post15({ source:'HOTEL', roomNumber:'2803', name:'NightCash', orderId:'MN-18-NIGHT-CASH', payment:'Cash', price:200, enforceHours:true, items:[{ name:'Soup', quantity:1, price:200 }] });
assert(closedUnpaid.status==='error'&&closedUnpaid.code==='hours_closed','18c: unpaid order at 22:15 is rejected');
const rowsBeforeNightSlip = orders18.getLastRow();
const closedPaid = post15({ source:'HOTEL', roomNumber:'2803', name:'NightQR', phone:'0810009999', orderId:'MN-18-NIGHT-QR', payment:'Thai QR', price:200, slip:slip15, enforceHours:true, items:[{ name:'Soup', quantity:1, price:200 }] });
assert(closedPaid.status==='success'&&closedPaid.afterHoursSlip===true&&closedPaid.reportId==='MN-18-NIGHT-QR','18c: slip order after closing is saved safely into After-Hours Paid Slips');
assert(orders18.getLastRow()===rowsBeforeNightSlip,'18c: after-hours slip does NOT enter Orders sheet or kitchen queue');
const ahSheet18 = global._testSpreadsheet.getSheetByName('After-Hours Paid Slips');
assert(ahSheet18&&ahSheet18.getLastRow()===3,'18c: After-Hours Paid Slips sheet created with 2 pending records');

// 18d: reportAfterHoursSlip direct endpoint + KDS visibility + resolveAfterHoursSlip + createStaffOrder auto-resolve
const directAh = post15({ action:'reportAfterHoursSlip', reportId:'AH-DIRECT-1', roomNumber:'2804', name:'คุณฟ้า', phone:'0821112222', price:320, slip:slip15, items:[{ name:'ผัดไทย', quantity:1, price:320 }] });
assert(directAh.status==='success'&&directAh.afterHoursSlip===true,'18d: direct reportAfterHoursSlip endpoint records slip');
const kdsAh18 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } });
assert(Array.isArray(kdsAh18.afterHoursSlips)&&kdsAh18.afterHoursSlips.length===3,'18d: getOrders surfaces pending afterHoursSlips for KDS banner');

const resolved18 = post15({ action:'resolveAfterHoursSlip', reportId:'MN-18-NIGHT-QR', resolution:'โอนคืนลูกค้าเรียบร้อย', resolvedBy:'ผจก.แนน', token:'test-kds-token' });
assert(resolved18.status==='success','18d: resolveAfterHoursSlip marks report resolved');
const kdsAhAfter1 = doGet({ parameter:{ action:'getOrders', skipSync:'1' } }).afterHoursSlips;
assert(kdsAhAfter1.length===2&&kdsAhAfter1.some(r=>r.reportId==='AH-DIRECT-1'),'18d: resolved slip disappears from pending KDS alert list');

// 18e: ปิดรอบการขายวันนี้แล้ว -> แขกที่โอนสลิปเข้ามายังถูกเก็บใน After-Hours Paid Slips โดยไม่แก้ยอดปิดรอบ และ getHotelIntake.todayClosed === true
Date.now = realNow18;
post15({ action:'acceptOrder', orderId:'MN-18-OPEN', token:'test-kds-token' });
post15({ action:'updateStatus', orderId:'MN-18-OPEN', status:'Completed', token:'test-kds-token' });
const close18 = post15({ action:'closeDailySales', date:todayDateKey_(), token:'test-kds-token' });
assert(close18.status==='success'&&close18.summary.closed===true,'18e: daily sales closed cleanly');
assert(doGet({ parameter:{ action:'getHotelIntake' } }).hotelIntake.todayClosed===true,'18e: getHotelIntake reports todayClosed:true after closing sales');
const postCloseSlip = post15({ source:'HOTEL', roomNumber:'2805', name:'AfterClose', phone:'0834445555', orderId:'MN-18-CLOSED-SLIP', payment:'Thai QR', price:450, slip:slip15, items:[{ name:'Steak', quantity:1, price:450 }] });
assert(postCloseSlip.status==='success'&&postCloseSlip.afterHoursSlip===true,'18e: slip sent after daily sales close is redirected safely to After-Hours Paid Slips');
console.log('TEST 18 done. passed='+passed+' failed='+failed);

console.log('--- TEST 19: ห้ามกดมาถึงแล้วก่อนวันนัด ---');
const isoIn19 = days => todayDateKey_() && new Date(Date.now() + days * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
const head19 = ['Timestamp','เวลา','Room','ชื่อ','Phone','Menu Details','จำนวน','Price','Status','Payment','Order ID','Cancel Reason','Source','Scheduled For','Booking Meta'];
const row19 = (id, source, scheduled, meta) => [new Date(), '10:00', 'R', 'x', '', 'x', 1, 0, 'Scheduled', '', id, '', source, scheduled, meta];
const sheet19 = new SimulatedSheet('Reservation Queue', [head19,
  row19('RT-19-FUTURE', 'RESERVATION', new Date(isoIn19(2) + 'T17:00:00+07:00'), ''),
  row19('RT-19-META', 'RESERVATION', '', JSON.stringify({ iso: isoIn19(3) })),
  row19('RT-19-TODAY', 'RESERVATION', isoIn19(0) + ' 17:00', '')], 19019);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet19]);
['RT-19-FUTURE', 'RT-19-META'].forEach(id => {
  let message = '';
  try { updateStatus_(sheet19, { orderId: id, status: 'Completed' }); } catch (error) { message = error.message; }
  assert(/ยังไม่ถึงวันนัด/.test(message), '19a: ' + id + ' cannot be completed before the visit date');
});
assert(sheet19.data[1][8] === 'Scheduled' && sheet19.data[2][8] === 'Scheduled', '19b: blocked bookings stay Scheduled');
assert(updateStatus_(sheet19, { orderId: 'RT-19-TODAY', status: 'Completed' }).status === 'success', '19c: a booking due today can be completed');
// 19d: คิวที่ช่อง Scheduled For เป็นวันนี้ แต่วันนัดจริงใน bookingMeta เป็นเลขดิบของอนาคต ต้องไม่ขวางการปิดรอบ
const serial19 = Math.round((Date.parse(isoIn19(32) + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000);
const sheet19d = new SimulatedSheet('Reservation Queue', [head19,
  row19('RT-19-SERIAL', 'RESERVATION', new Date(isoIn19(0) + 'T00:00:00+07:00'), JSON.stringify({ iso: isoIn19(0), dmy: String(serial19), slot: '0.4791666667' }))], 19020);
global._testSpreadsheet = new SimulatedSpreadsheet([sheet19d]);
const day19 = dailySalesSummary_(sheet19d, todayDateKey_());
assert(day19.pendingOrderCount === 0 && day19.scheduledOrderCount === 1, '19d: a future booking stored with today in Scheduled For does not block the daily close');
const [y19, m19] = todayDateKey_().split('-').map(Number);
assert(monthlySalesSummary_(sheet19d, y19, m19).pendingOrderCount === 0, '19d: nor the monthly close');
sheet19d.data[1][14] = JSON.stringify({ iso: isoIn19(0), slot: '19:00' });
assert(dailySalesSummary_(sheet19d, todayDateKey_()).pendingOrderCount === 1, '19d: a booking due today still blocks the close');
console.log('TEST 19 done. passed='+passed+' failed='+failed);

console.log('TOTAL: passed='+passed+' failed='+failed);
if (failed) process.exitCode = 1;
