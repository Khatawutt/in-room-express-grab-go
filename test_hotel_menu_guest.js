// Test actual guest menu status functions in a VM, with no live Apps Script calls.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const app = fs.readFileSync('js/app.js','utf8');
const extract = (a,b) => app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const availability = extract('  let menuStatuses = null','  const byId =');
const poll = extract('  function preserveCartMenu(items)','  // Re-render when background menu refresh delivers fresh data');
const filter = extract('  function filtered()','  const catList');
const mock = [{id:'M001',name:'Tea',desc:'น้ำ'},{id:'M002',name:'Soup',desc:'ต้ม'}];
let statuses = mock.map(i=>({id:i.id,status:'พร้อมขาย'})), renders=0;
const state = {menu:mock.slice(),cart:{M001:{qty:1}},cat:'ALL',q:'',lang:'th',sending:false,slip:null};
const ctx = vm.createContext({S:state,C:{orderBackend:'apps-script',appsScriptUrl:'/mock'},document:{hidden:false},
  byId:()=>Object.fromEntries(state.menu.map(i=>[i.id,i])),Menu:{fetchSheetMenu:async()=>({items:mock.filter(i=>statuses.find(s=>s.id===i.id).status==='พร้อมขาย')})},
  catList:()=>['ALL'],render:()=>{renders++},picksKey:'',fetch:async()=>({json:async()=>({status:'success',menus:statuses})}),catLabel:s=>s});
vm.runInContext(availability+poll+filter+'\n globalThis.testApi={menuOnSale,blockedCart,menuStatusUnverified,preserveCartMenu,refreshMenuStatus,filtered};',ctx);
(async()=>{
 const api=ctx.testApi;
 assert(api.menuStatusUnverified(),'before live check payment must wait');
 await api.refreshMenuStatus(); assert(!api.menuStatusUnverified());
 assert.equal(api.filtered().length,2);
 statuses=[{id:'M001',status:'งดขายชั่วคราว'},{id:'M002',status:'พร้อมขาย'}];
 await api.refreshMenuStatus();
 assert.equal(api.filtered().length,1);assert.equal(api.filtered()[0].id,'M002');
 assert.equal(api.blockedCart()[0],'M001');
 assert.equal(state.menu.length,2,'sold-out cart item preserved so payment cannot silently change');
 assert(app.includes("canOrder() && !blocked ?")&&app.includes("(!blocked || (S.pay === 'qr' && !!S.slip))"),'checkout hides QR and blocks new unpaid submission');
 statuses=[{id:'M001',status:'พร้อมขาย'},{id:'M002',status:'พร้อมขาย'}];
 await api.refreshMenuStatus();assert.equal(api.filtered().length,2);assert.equal(api.blockedCart().length,0);
 assert(renders>=3);
 state.slip={file:'mock'};
 const fresh=api.preserveCartMenu([{id:'M001',price:999},{id:'M002'}]);
 assert.equal(fresh[0],state.menu.find(i=>i.id==='M001'),'attached-slip cart is not repriced');
 console.log('Guest menu availability tests passed (initial gate, pause, cart preservation, resume)');
})().catch(err=>{console.error(err);process.exitCode=1});
