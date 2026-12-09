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
global._devUser='test-dev-user';
global._devPass='test-dev-pass';
global.PropertiesService={
  getScriptProperties:()=>({getProperty:key=>({
    KDS_ACTION_TOKEN:global._kdsActionToken,
    DEV_USER:global._devUser,
    DEV_PASS:global._devPass
  })[key]||null})
};
global.ContentService={
  createTextOutput:(s)=>{ const o = typeof s==='string' ? JSON.parse(s) : s; o.getContent=()=>JSON.stringify(o||{}); o.setMimeType=()=>o; return o; },
  MimeType:{JSON:'application/json'}
};
global.console={error:(...a)=>process.stderr.write(a.join(' ')+'\n'),log:(...a)=>process.stdout.write(a.join(' ')+'\n'),warn:()=>{}};

// --- Load OrderSystem.gs source and eval in this context ---
const gsSource = fs.readFileSync('apps-script/OrderSystem.gs','utf8');
eval(gsSource);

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
assert(sheet1.getLastColumn()===18, '1a: 18 headers');
const h1 = sheet1.getDataRange().getValues()[0];
assert(h1[0]==='Timestamp'&&h1[3]==='ชื่อ'&&h1.includes('Phone')&&h1.includes('จำนวน')&&h1.includes('Cancel Reason')&&h1.includes('Station'),'1a: headers correct');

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
updateStatus_(sheet6, { orderId:'ORD-ITEM', status:'Completed' });
assert(sheet6.getRange(2,map6.status+1).getValues()[0][0]==='Cancelled','5b: completing order preserves cancelled item');
assert(sheet6.getRange(3,map6.status+1).getValues()[0][0]==='Completed','5b: completing order updates active item');
try { cancelItem_(sheet6, { orderId:'ORD-ITEM', rowIndex:3 }); assert(false,'5c: completed item should not cancel'); }
catch(e) { assert(e.message==='Only pending menu items can be cancelled','5c: completed item rejected'); }
appendOrder_(sheet6, { roomNumber:'202', items:[{name:'Cake',quantity:1}], price:80, orderId:'ORD-ITEM-AUTH' });
let authCancel = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'cancelItem', orderId:'ORD-ITEM-AUTH', rowIndex:4, token:'wrong' }) } });
assert(authCancel.status==='error'&&authCancel.message==='KDS authorization failed','5d: item cancellation requires the KDS token');
assert(sheet6.getRange(4,map6.status+1).getValues()[0][0]==='Pending','5d: failed authorization does not change item');
authCancel = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'cancelItem', orderId:'ORD-ITEM-AUTH', rowIndex:4, token:'test-kds-token' }) } });
assert(authCancel.status==='success'&&sheet6.getRange(4,map6.status+1).getValues()[0][0]==='Cancelled','5e: authorized item cancellation succeeds');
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
  roomNumber:'303', phone:'0812345678', occurredAt:new Date().toISOString(),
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
const byRow = updateStatus_(sheet8b, { rowIndex:3, status:'Completed' });
assert(byRow.rowIndexes.join(',')==='2,3', '8d: rowIndex lookup expands to the whole order');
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

console.log('TOTAL: passed='+passed+' failed='+failed);
if (failed) process.exitCode = 1;
