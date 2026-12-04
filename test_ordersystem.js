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
  }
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

global.SpreadsheetApp={ getActiveSpreadsheet:()=>global._testSpreadsheet };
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
global.LockService={ getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}}) };
global._kdsActionToken='test-kds-token';
global.PropertiesService={
  getScriptProperties:()=>({getProperty:key=>key==='KDS_ACTION_TOKEN'?global._kdsActionToken:null})
};
global.ContentService={
  createTextOutput:(s)=>{ const o = typeof s==='string' ? JSON.parse(s) : s; o.getContent=()=>JSON.stringify(o||{}); o.setMimeType=()=>o; return o; },
  MimeType:{JSON:'application/json'}
};
global.console={error:(...a)=>process.stderr.write(a.join(' ')+'\n'),log:(...a)=>process.stdout.write(a.join(' ')+'\n')};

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
assert(sheet1.getLastColumn()===16, '1a: 16 headers');
assert(sheet1.getDataRange().getValues()[0].slice(12).join('|')==='Printed|เบอร์โทร|Confirmed At|Call Attempts', '1a: print, phone and confirmation columns at the end');
const h1 = sheet1.getDataRange().getValues()[0];
assert(h1[0]==='Timestamp'&&h1[3]==='ชื่อ'&&h1[5]==='จำนวน'&&h1[10]==='Cancel Reason','1a: headers correct');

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
assert(h2.slice(-4).join('|')==='Printed|เบอร์โทร|Confirmed At|Call Attempts','1b: phone and confirmation columns appended at the end');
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
    roomNumber: '101', room: '101', name: 'Somchai',
    items: [
      { name: 'Pizza', quantity: 2, price: 690 },
      { name: 'Salad', quantity: 1, price: 350 }
    ],
    price: 1730, orderId: 'ORD-001', payment: 'Thai QR (PromptPay - slip attached)'
  });
} catch(e) { res1 = { status: 'error', message: e.message }; console.log('2a ERROR:', e.message); }
assert(res1.status==='success','2a: status success');
assert(res1.orderId==='ORD-001','2a: orderId returned');
const data3 = sheet3.getDataRange().getValues();
assert(data3.length===3,'2a: header + 2 item rows = 3 rows');
assert(data3[1][4]==='Pizza','2a: row1 menu Pizza');
assert(data3[1][5]===2,'2a: row1 qty 2');
assert(data3[1][3]==='Somchai','2a: row1 name Somchai');
assert(data3[1][2]==='101','2a: row1 room 101');
assert(data3[2][4]==='Salad','2a: row2 menu Salad');
assert(data3[2][5]===1,'2a: row2 qty 1');
assert(data3[2][9]==='ORD-001','2a: row2 orderId ORD-001');
assert(data3[2][8]==='Thai QR (PromptPay - slip attached)','2a: row2 payment');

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
confirmOrder_(sheet6, { orderId:'ORD-ITEM', result:'confirmed' });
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
  items:[{name:'Tea',quantity:1},{name:'Cake',quantity:2}],
  price:250, orderId:'ORD-PRINT'
});
const printResult = markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'KITCHEN' });
assert(printResult.status==='success','5B: kitchen print status succeeds');
assert(getOrders_(sheet5b).orders[0].printed==='KITCHEN','5B: KDS sees kitchen print state');
markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'RECEIPT' });
assert(getOrders_(sheet5b).orders[0].printed==='KITCHEN,RECEIPT','5B: duplicate routes are retained once');
markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'KITCHEN' });
assert(getOrders_(sheet5b).orders[0].printed==='KITCHEN,RECEIPT','5B: reprint does not duplicate route');
try { markPrinted_(sheet5b, { orderId:'ORD-PRINT', route:'BAR' }); assert(false,'5B: invalid route should throw'); }
catch(e) { assert(e.message==='Print route must be KITCHEN or RECEIPT','5B: invalid route is rejected'); }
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
console.log('TEST 7 done. passed='+passed+' failed='+failed);

// ====== TEST 8: guest phone number ======
console.log('--- TEST 8: guest phone ---');
const psheet = new SimulatedSheet('Orders', [], 12345);
global._testSpreadsheet = new SimulatedSpreadsheet([psheet]);
ensureOrderColumns_(psheet);
const pm = headerMap_(psheet);
appendOrder_(psheet, { roomNumber:'301', name:'Nok', phone:'081-234 5678', orderId:'PH-1', price:100, payment:'Cash', items:[{name:'Tea',quantity:1},{name:'Cake',quantity:1}] });
let pd = psheet.getDataRange().getValues();
assert(pd[1][pm.phone]==="'0812345678", '8a: phone normalized and stored as text (keeps leading 0)');
assert(pd[2][pm.phone]==="'0812345678", '8a: phone on every item row for staff lookup');
const po = getOrders_(psheet).orders.find(o=>o.orderId==='PH-1');
assert(po && po.phone==='0812345678', '8b: getOrders returns phone for KDS without apostrophe');
appendOrder_(psheet, { roomNumber:'302', phone:'+66 81 234 5678', orderId:'PH-2', items:[{name:'Tea',quantity:1}] });
assert(getOrders_(psheet).orders.find(o=>o.orderId==='PH-2').phone==='+66812345678', '8c: international number accepted');
appendOrder_(psheet, { roomNumber:'303', orderId:'PH-OLD', items:[{name:'Tea',quantity:1}] });
assert(getOrders_(psheet).orders.find(o=>o.orderId==='PH-OLD').phone==='', '8d: older app without phone still accepted');
['12345','abc0812345678','08123456789012','+12'].forEach(bad => {
  let rejected=false; try { appendOrder_(psheet,{roomNumber:'304',phone:bad,orderId:'PH-BAD',items:[{name:'Tea',quantity:1}]}); } catch(e){ rejected=/Phone/.test(e.message); }
  assert(rejected, '8e: invalid phone rejected: '+bad);
});
assert(!psheet.getDataRange().getValues().some(r=>r[pm.orderId]==='PH-BAD'), '8e: rejected order is not written');
const legacy = new SimulatedSheet('Orders', [['Timestamp','เวลา','Room','ชื่อ','Menu Details','จำนวน','Price','Status','Payment','Order ID','Cancel Reason','Slip','Phone'],['2026-11-26','10:00','101','A','Tea','1','50','Pending','Cash','L-1','','',"'0899999999"]], 12345);
global._testSpreadsheet = new SimulatedSpreadsheet([legacy]);
ensureOrderColumns_(legacy);
assert(legacy.getLastColumn()===16 && legacy.getDataRange().getValues()[0][12]==='เบอร์โทร', '8f: existing Phone header reused, not duplicated');
console.log('TEST 8 done. passed='+passed+' failed='+failed);

// ====== TEST 9: phone confirmation before preparing ======
console.log('--- TEST 9: order confirmation ---');
const csheet = new SimulatedSheet('Orders', [], 1306309405);
global._testSpreadsheet = new SimulatedSpreadsheet([csheet]);
ensureOrderColumns_(csheet);
const cm = headerMap_(csheet);
appendOrder_(csheet, { roomNumber:'401', name:'Ann', phone:'0811111111', orderId:'CF-1', price:200, payment:'Cash', items:[{name:'Soup',quantity:1},{name:'Tea',quantity:1}] });
let co = getOrders_(csheet).orders.find(o=>o.orderId==='CF-1');
assert(co.needsConfirmation===true && co.confirmed===false && co.callAttempts===0, '9a: new order waits for phone confirmation');
assert(co.confirmLate===false, '9a: fresh order is within confirm target time');
try { updateStatus_(csheet, { orderId:'CF-1', status:'Cooking' }); assert(false,'9b: unconfirmed order must not start'); }
catch(e) { assert(/confirm this order/.test(e.message), '9b: starting unconfirmed order is blocked'); }
assert(csheet.getRange(2,cm.status+1).getValues()[0][0]==='Pending', '9b: status unchanged when blocked');
let cr = confirmOrder_(csheet, { orderId:'CF-1', result:'no_answer' });
assert(cr.callAttempts===1 && cr.canCancelNoContact===false, '9c: first missed call counted');
try { updateStatus_(csheet, { orderId:'CF-1', status:'Cancelled', reason:'ติดต่อลูกค้าไม่ได้' }); assert(false,'9d: no-contact cancel needs 3 calls'); }
catch(e) { assert(/3 times/.test(e.message), '9d: no-contact cancel blocked before 3 attempts'); }
cr = confirmOrder_(csheet, { orderId:'CF-1', result:'confirmed' });
assert(cr.status==='success' && !!cr.confirmedAt, '9e: staff confirms order');
assert(csheet.getRange(2,cm.confirmedAt+1).getValues()[0][0] instanceof Date && csheet.getRange(3,cm.confirmedAt+1).getValues()[0][0] instanceof Date, '9e: confirmation stored on every item row');
co = getOrders_(csheet).orders.find(o=>o.orderId==='CF-1');
assert(co.confirmed===true && co.needsConfirmation===false && co.callAttempts===1, '9e: KDS sees confirmed order with call history');
assert(confirmOrder_(csheet, { orderId:'CF-1', result:'confirmed' }).alreadyConfirmed===true, '9f: repeat confirm is idempotent');
try { confirmOrder_(csheet, { orderId:'CF-1', result:'no_answer' }); assert(false,'9f'); } catch(e) { assert(/already confirmed/.test(e.message), '9f: missed call after confirm rejected'); }
updateStatus_(csheet, { orderId:'CF-1', status:'Cooking' });
assert(csheet.getRange(2,cm.status+1).getValues()[0][0]==='Cooking', '9g: confirmed order can start');
// no-contact cancel after 3 attempts
appendOrder_(csheet, { roomNumber:'402', phone:'0822222222', orderId:'CF-2', price:100, items:[{name:'Tea',quantity:1}] });
[1,2,3].forEach(()=>confirmOrder_(csheet, { orderId:'CF-2', result:'no_answer' }));
co = getOrders_(csheet).orders.find(o=>o.orderId==='CF-2');
assert(co.callAttempts===3 && co.canCancel===true && co.cancelReasonOptions.indexOf('ติดต่อลูกค้าไม่ได้')>=0, '9h: 3 missed calls unlock no-contact cancel');
assert(co.cancelReasonOptions.indexOf('เกินกำหนดเวลาชำระเงิน')<0, '9h: payment timeout not offered for fresh order');
updateStatus_(csheet, { orderId:'CF-2', status:'Cancelled', reason:'ติดต่อลูกค้าไม่ได้' });
assert(csheet.getRange(4,cm.cancelReason+1).getValues()[0][0]==='ติดต่อลูกค้าไม่ได้', '9h: no-contact cancel recorded');
// API routes
let api = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'confirmOrder', orderId:'CF-1', result:'confirmed', token:'wrong' }) } });
assert(api.status==='error' && api.message==='KDS authorization failed', '9i: confirm API requires KDS token');
appendOrder_(csheet, { roomNumber:'403', name:'Secret', phone:'0833333333', orderId:'CF-3', items:[{name:'Tea',quantity:1}] });
api = doPostQuiet({ postData:{ contents:JSON.stringify({ action:'confirmOrder', orderId:'CF-3', result:'confirmed', token:'test-kds-token' }) } });
assert(api.status==='success', '9i: authorized confirm API works');
let st = doGet({ parameter:{ action:'orderStatus', orderId:'CF-3' } });
assert(st.status==='success' && st.order.confirmed===true && st.order.cancelled===false, '9j: guest status endpoint shows confirmation');
const stJson = JSON.stringify(st);
assert(stJson.indexOf('0833333333')<0 && stJson.indexOf('Secret')<0 && stJson.indexOf('403')<0, '9j: guest status endpoint exposes no personal data');
st = doGet({ parameter:{ action:'orderStatus', orderId:'CF-2' } });
assert(st.order.cancelled===true && st.order.cancelReason==='ติดต่อลูกค้าไม่ได้', '9k: guest sees cancellation reason');
st = doGet({ parameter:{ action:'orderStatus', orderId:'NOPE' } });
assert(st.status==='error', '9l: unknown order id returns error');
try { confirmOrder_(csheet, { orderId:'CF-3', result:'maybe' }); assert(false,'9m'); } catch(e) { assert(/Result must be/.test(e.message), '9m: invalid result rejected'); }
console.log('TEST 9 done. passed='+passed+' failed='+failed);

console.log('TOTAL: passed='+passed+' failed='+failed);
