const fs=require('fs'),assert=require('assert'),vm=require('vm');
const app=fs.readFileSync('js/app.js','utf8');
const slice=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const nodes=new Map();
let opens=0,closes=0;
function element(tag) {
  return {tag,id:'',dataset:{},open:false,innerHTML:'',textContent:'',addEventListener(){},
    setAttribute(k,v){this[k]=k==='open'?true:v;},removeAttribute(k){if(k==='open')this.open=false;else delete this[k];},
    showModal(){if(this.open)throw Error('already open');this.open=true;opens++;},
    close(){this.open=false;closes++;}
  };
}
const append=n=>nodes.set('#'+n.id,n);
const mock={C:{orderHours:{open:'11:00',close:'21:00',timeZone:'Asia/Bangkok'}},S:{todayClosed:false,intake:null,pay:'qr',slip:{},screen:'menu',sending:false,lang:'th'},performance:{now:()=>mock.mono},mono:0,Intl,Date,document:{createElement:element,head:{append},body:{append}},$:s=>nodes.get(s),esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'),render:()=>{},picksKey:''};
const ctx=vm.createContext(mock);
vm.runInContext(slice('  function parseTimeMinutes(', '  function isItemUnavailable(')+slice('  function applyIntake(', '  function closedMsg(')+'\nthis.clock=applyIntake; this.info=dailyClosedWindow; this.notice=renderDailyClosedNotice; this.ack=closeDailyNotice; this.gate=orderGate; this.canOrder=canOrder; this.report=canReportAfterHoursSlip;',ctx);
let checks=0;
const eq=(a,b,msg)=>{assert.strictEqual(a,b,msg);checks++;};
const ok=(a,msg)=>{assert.ok(a,msg);checks++;};
function clock(t){ctx.clock({open:true,serverNowMs:Date.parse(t)});ctx.notice();}
const dialog=()=>nodes.get('#daily-closed-notice');
ctx.notice();eq(dialog(),undefined,'no false closure warning when clock unverified');
clock('2027-01-02T20:59:59+07:00');eq(ctx.canOrder(),true);eq(dialog(),undefined);
ctx.mono+=1000;ctx.notice();eq(ctx.canOrder(),false);eq(opens,1);ok(dialog().open);
ok(dialog().innerHTML.includes('21:00 น.'));ok(dialog().innerHTML.includes('11:00 น. ของวันถัดไป'));ok(dialog().innerHTML.includes('กรุณาอย่าชำระเงิน'));ok(dialog().innerHTML.includes('คืนเงินอัตโนมัติ'));ok(dialog().innerHTML.includes('daily-notice-paid'));eq(ctx.report(),true);
ctx.notice();eq(opens,1,'no repeated dialog');
ctx.S.lang='en';ctx.notice();ok(dialog().innerHTML.includes('Please do not pay'));ok(dialog().innerHTML.includes('11:00 tomorrow'));eq(opens,1);
ctx.S.lang='zh';ctx.notice();ok(dialog().innerHTML.includes('请勿付款'));ok(dialog().innerHTML.includes('明天 11:00'));
ctx.ack(true);eq(dialog().open,false);ctx.notice();eq(opens,1,'ack respected');
clock('2027-01-03T00:05:00+07:00');eq(ctx.info().tomorrow,false);eq(ctx.info().key,'2027-01-03');eq(opens,1,'same closure across midnight');
clock('2027-01-03T11:00:00+07:00');eq(ctx.canOrder(),true);eq(dialog().open,false);
ctx.S.lang='th';ctx.S.screen='receipt';clock('2027-01-03T21:00:00+07:00');eq(dialog().open,false,'accepted receipt uninterrupted');
ctx.S.screen='menu';ctx.S.sending=true;ctx.notice();eq(dialog().open,false,'in-flight order uninterrupted');
ctx.S.sending=false;ctx.notice();eq(dialog().open,true);eq(opens,2);
ctx.mono+=91000;ctx.notice();eq(dialog().open,true,'stale clock does not falsely dismiss warning');
clock('2027-01-04T07:00:00+07:00');ok(dialog().innerHTML.includes('11:00 น. วันนี้'));eq(opens,2);
clock('2027-01-04T11:00:00+07:00');eq(dialog().open,false,'reopen removes warning');eq(ctx.canOrder(),true);
clock('2027-01-04T21:05:00+07:00');eq(dialog().open,true);eq(opens,3);
ok(app.includes("case 'daily-notice-paid':"));ok(app.includes("case 'send-after-hours-slip':\n        submitAfterHoursSlip();"));
ok(app.includes("if (!canOrder()) { slot.innerHTML = ''; syncOrderGate(); return; }"));
console.log('Daily closed notice checks passed: '+checks+' assertions');
