(()=>{
'use strict';
let busy=false,device,writer,usbDevice,usbEndpoint,usbInterface;
let mode=localStorage.getItem('foodnati.pos.mode')||'bluetooth';
function setMode(v){mode=v;try{localStorage.setItem('foodnati.pos.mode',v)}catch{}}
function usbReady(){return !!(usbDevice?.opened&&usbEndpoint!=null)}
async function openUSB(search=false){if(!navigator.usb)throw Error('WebUSB unavailable in this browser.');const d=search?await navigator.usb.requestDevice({filters:[{classCode:7}]}):(await navigator.usb.getDevices()).find(x=>String(x.vendorId)+':'+x.productId+':'+(x.serialNumber||'')===localStorage.getItem('foodnati.pos.usb'));if(!d)throw Error('Saved USB printer unavailable');if(usbReady()&&usbDevice===d)return; if(usbDevice?.opened)await usbDevice.close();usbDevice=null;usbEndpoint=null;try{await d.open();if(!d.configuration)await d.selectConfiguration(d.configurations[0].configurationValue);const pair=d.configuration.interfaces.flatMap(i=>i.alternates.map(a=>({i,a}))).find(({a})=>a.interfaceClass===7&&a.endpoints.some(e=>e.direction==='out'&&e.type==='bulk'));if(!pair)throw Error('No compatible USB printer interface');await d.claimInterface(pair.i.interfaceNumber);await d.selectAlternateInterface(pair.i.interfaceNumber,pair.a.alternateSetting);usbInterface=pair.i.interfaceNumber;usbEndpoint=pair.a.endpoints.find(e=>e.direction==='out'&&e.type==='bulk').endpointNumber;usbDevice=d;localStorage.setItem('foodnati.pos.usb',String(d.vendorId)+':'+d.productId+':'+(d.serialNumber||''));}catch(e){await d.close().catch(()=>{});throw e}}
async function usbConnect(search){if(connecting)return connecting;connecting=openUSB(search).finally(()=>{connecting=null;status()});status();return connecting;}
function systemPrint(bytes){const frame=document.createElement('iframe');frame.style.cssText='position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';document.body.append(frame);const doc=frame.contentDocument;doc.open();doc.write('<!doctype html><html><head><style>@page{margin:5mm}body{margin:0}pre{font:12px monospace;white-space:pre-wrap}</style></head><body><pre></pre></body></html>');doc.close();let out=[];for(let i=0;i<bytes.length;i++){if(bytes[i]===27||bytes[i]===29){i+=bytes[i]===27&&bytes[i+1]===64?1:2;continue}out.push(bytes[i]);}doc.querySelector('pre').textContent=new TextDecoder().decode(new Uint8Array(out));frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});frame.contentWindow.focus();frame.contentWindow.print();}
const profiles=[['000018f0-0000-1000-8000-00805f9b34fb','00002af1-0000-1000-8000-00805f9b34fb'],['0000ff00-0000-1000-8000-00805f9b34fb','0000ff02-0000-1000-8000-00805f9b34fb'],['49535343-fe7d-4ae5-8fa9-9fafd205e455','49535343-8841-43f4-a8d4-ecbe34729bb3']];
const style=document.createElement('style');style.textContent='.fn-pos-spinner{display:block;width:19px;height:19px;border:2px solid #ddd;border-top-color:#e82b65;border-radius:50%;animation:fnPosSpin .7s linear infinite}@keyframes fnPosSpin{to{transform:rotate(360deg)}}';document.head.append(style);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function json(v,f){try{return typeof v==='string'?JSON.parse(v):v??f}catch{return f}}
function clean(v){return String(v??'').replace(/[^\x20-\x7e]/g,' ').trim()}
function money(v){return v!=null&&v!==''&&Number.isFinite(Number(v))?Number(v).toFixed(1)+'/-':''}
function wrap(v){const s=clean(v);return s.match(/.{1,32}/g)?.join('\n')||''}
function receipt(o,profile){
 const r=json(o.restaurant_details,{}),b=json(o.bill_details,{}),items=json(o.items,[]);
 const bytes=[27,64,27,77,0], add=t=>bytes.push(...new TextEncoder().encode(t)), align=n=>bytes.push(27,97,n), bold=n=>bytes.push(27,69,n);
 const rule=()=>add('--------------------------------\n');
 const row=(label,value)=>{const v=clean(value), width=Math.max(1,32-v.length-1), lines=clean(label).match(new RegExp('.{1,'+width+'}','g'))||[''];lines.slice(0,-1).forEach(l=>add(l+'\n'));add(lines.at(-1).padEnd(Math.max(width,32-v.length)) +v+'\n');};
 align(1);bold(1);bytes.push(29,33,17);const name=clean(profile?.restaurant_name||r.restaurant_name||o.restaurant_name||'Foodnati');const nameLines=name.match(/.{1,16}(?:\s|$)|.{1,16}/g)||[];nameLines.forEach(line=>add(line.trim()+'\n'));bytes.push(29,33,0);bold(0);const address=String(profile?.restaurant_address??'').trim();if(address&&!/^(null|undefined|unavailable|not available|—|-)$/i.test(address))add(wrap(address)+'\n');align(0);rule();
 add('Order ID : #'+clean(o.order_id)+'\n');const d=new Date(o.created_at);if(o.created_at&&!isNaN(d))add(d.toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+'\n');rule();bold(1);add('Item Name'.padEnd(19)+'Qty'.padEnd(4)+'Price'.padStart(9)+'\n');bold(0);rule();
 for(const i of Array.isArray(items)?items:[]){const q=i.quantity??1;const price=money(i.line_total??(i.unit_price!=null?Number(i.unit_price)*Number(q):null));const width=Math.max(8,32-5-Math.max(9,price.length));const lines=clean(i.product_name??i.name??'Item').match(new RegExp('.{1,'+width+'}(?:\\s|$)|.{1,'+width+'}','g'))||[''];lines.forEach((line,index)=>add(line.trim().padEnd(width+1)+(index===0?String(q).padEnd(4)+price.padStart(32-width-5):'')+'\n'));}
 rule();
 const num=(...values)=>{for(const v of values){if(v!=null&&v!==''&&Number.isFinite(Number(v)))return Number(v);}return null;};
 const settlement=json(o.settlement,{});
 const subtotal=num(b.subtotal,o.subtotal);if(subtotal!=null)row('Subtotal',money(subtotal));
 const gst=num(b.gst,o.gst,settlement.gst);if(gst!=null)row('GST',money(gst));
 const original=num(b.delivery_original_charge,o.delivery_original_charge);
 const discount=num(b.delivery_discount,o.delivery_discount);
 const delivery=num(b.delivery_charge,o.delivery_charge,settlement.customer_delivery_charge,original!=null&&discount!=null?Math.max(0,original-discount):null);
 if(delivery!=null)row('Delivery Fee',delivery<=0?'FREE':money(delivery));
 const coupon=num(b.coupon_discount,b.coupon_discount_amount,o.coupon_discount);if(coupon>0)row('Coupon Applied','-'+money(coupon));
 const referral=num(b.referral_points_used);if(referral>0&& !['refunded','reversed','cancelled','canceled'].includes(String(b.referral_points_status??'').toLowerCase()))row('Referral Discount','-'+money(referral));
 rule();bold(1);row('Total Payable',money(num(b.final_total,o.final_total,settlement.customer_final_bill)));bold(0);rule();align(1);add('See You Soon Again!\n\n\n\n\n\n\n');return new Uint8Array(bytes);
}
const nav=document.getElementById('foodnatiPosLabel');
const storageKey='foodnati.pos.deviceId';
let connecting=null,retryTimer=null,retries=0,restoring=false;
function savedId(){try{return localStorage.getItem(storageKey)}catch{return null}}
function remember(id){try{localStorage.setItem(storageKey,id)}catch{}}
function status(){if(!nav)return;const ready=mode==='usb'?usbReady():mode==='bluetooth'&&!!(device?.gatt?.connected&&writer);nav.querySelector('.fn-pos-transport').className='fn-pos-transport '+(mode==='usb'?'fa-solid fa-plug':mode==='system'?'fa-solid fa-print':'fa-brands fa-bluetooth-b');const waiting=!ready&&!!(connecting||restoring||retryTimer||restoreTimer);nav.querySelector('.fn-pos-connected').hidden=!ready;nav.querySelector('.fn-pos-retry-spinner').hidden=!waiting;nav.disabled=!!connecting;nav.setAttribute('aria-busy',String(waiting));nav.title=ready?'POS connected — tap to search printers':waiting?'Connecting POS printer':'Connect POS printer';nav.setAttribute('aria-label',nav.title);}
function retry(){clearTimeout(retryTimer);retryTimer=null;if(mode!=='bluetooth'||!device||retries>=4){status();return;}retryTimer=setTimeout(()=>{retryTimer=null;if(busy||connecting){retry();return}retries++;connect(false).catch(()=>retry());},Math.min(1500*2**retries,12000));status();}
function disconnected(){writer=null;status();retry();}
function selectDevice(next){if(device!==next){if(device){device.removeEventListener('gattserverdisconnected',disconnected);if(device.gatt?.connected)device.gatt.disconnect();}device=next;writer=null;device.addEventListener('gattserverdisconnected',disconnected);}}
async function openConnection(search){if(!navigator.bluetooth)throw Error('Web Bluetooth unavailable. Use supported Chrome over HTTPS.');if(search||!device){const next=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:profiles.map(p=>p[0])});selectDevice(next);}if(device?.gatt?.connected&&writer)return writer;const server=await device.gatt.connect();for(const [s,c] of profiles){try{const service=await server.getPrimaryService(s);const ch=await service.getCharacteristic(c);if(ch.properties.write||ch.properties.writeWithoutResponse){writer=ch;remember(device.id);retries=0;return ch}}catch(e){console.debug('POS profile unavailable',e)}}device.removeEventListener('gattserverdisconnected',disconnected);server.disconnect();device=null;writer=null;throw Error('No supported BLE printer service found. Check printer model.');}
function connect(search=false){if(connecting)return connecting;clearTimeout(retryTimer);retryTimer=null;connecting=openConnection(search).finally(()=>{connecting=null;status()});status();return connecting;}
const posMenu=document.getElementById('fnPosTypes');
function closePosMenu(){if(posMenu)posMenu.hidden=true;nav?.setAttribute('aria-expanded','false');}
nav?.setAttribute('aria-expanded','false');
nav?.addEventListener('click',()=>{if(!posMenu)return;if(!posMenu.hidden){closePosMenu();return;}if(busy||connecting)return;posMenu.hidden=false;nav.setAttribute('aria-expanded','true');});
document.addEventListener('pointerdown',e=>{if(posMenu&&!posMenu.hidden&&!posMenu.contains(e.target)&&!nav?.contains(e.target))closePosMenu();},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePosMenu();});
document.getElementById('fnPosTypes')?.addEventListener('click',e=>{const choice=e.target.closest('[data-pos-mode]')?.dataset.posMode;if(!choice||busy||connecting)return;closePosMenu();clearTimeout(restoreTimer);restoreTimer=null;clearTimeout(retryTimer);retryTimer=null;retries=0;setMode(choice);if(choice!=='bluetooth'&&device?.gatt?.connected)device.gatt.disconnect();if(choice!=='usb'&&usbDevice?.opened)usbDevice.close().catch(()=>{});const p=choice==='usb'?usbConnect(true):choice==='bluetooth'?connect(true):Promise.resolve();p.catch(e=>{if(e.name!=='NotFoundError')alert(e.message||'POS connection failed.');}).finally(status);});
navigator.usb?.addEventListener('disconnect',e=>{if(e.device===usbDevice){usbDevice=null;usbEndpoint=null;status();}});
navigator.usb?.addEventListener('connect',()=>{if(mode==='usb'&&!usbReady())usbConnect(false).catch(console.warn);});
let restoreAttempts=0,restoreTimer=null;
async function restore(){
 if(connecting||restoring||busy)return;if(mode==='system')return;if(mode==='usb'){if(!usbReady())await usbConnect(false).catch(console.warn);return;}if(device)return;
 if(!navigator.bluetooth?.getDevices){console.warn('POS auto reconnect unavailable: browser does not expose getDevices()');return;}
 clearTimeout(restoreTimer);restoreTimer=null;restoring=true;status();
 try{
  const list=await navigator.bluetooth.getDevices();
  if(connecting||device)return;
  const id=savedId();
  const previous=id?list.find(d=>d.id===id):list.length===1?list[0]:null;
  if(previous){selectDevice(previous);await connect(false);restoreAttempts=0;}
  else if(restoreAttempts++<4){restoreTimer=setTimeout(restore,2000);}
  else console.warn('POS: previously permitted printer not available; tap POS to grant permission.');
 }catch(e){console.warn('POS auto reconnect:',e);if(device)retry();else if(restoreAttempts++<4)restoreTimer=setTimeout(restore,2000);}
 finally{restoring=false;status();}
}
status();
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',restore,{once:true});else restore();
window.addEventListener('pageshow',restore);
function resumePOS(){if(mode!=='bluetooth'){restore();return;}if(!device)restore();else if(!device.gatt?.connected&&!connecting&&!busy&&!retryTimer){retries=0;connect(false).catch(()=>retry());}}
window.addEventListener('focus',resumePOS);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumePOS();});
async function print(btn,o,partner){if(busy||!btn||btn.disabled||!o)return;busy=true;const original=btn.innerHTML;btn.disabled=true;btn.setAttribute('aria-busy','true');btn.innerHTML='<span class="fn-pos-spinner" role="status" aria-label="Printing"></span>';try{const ch=mode==='bluetooth'?await connect():null;if(mode==='usb'&&!usbReady())await usbConnect(true);let profile={restaurant_name:partner?.restaurant_name};if(partner?.restaurant_id!=null&&partner?.mobile_number){const {data,error}=await window.foodnatiSupabase.from('patnersfoodnati').select('restaurant_name,restaurant_address').eq('restaurant_id',partner.restaurant_id).eq('mobile_number',partner.mobile_number).maybeSingle();if(error)console.warn('POS profile:',error.message);else if(data)profile=data;}const bytes=receipt(o,profile);if(mode==='system'){systemPrint(bytes);}else if(mode==='usb'){for(let i=0;i<bytes.length;i+=512){const chunk=bytes.slice(i,i+512);const result=await usbDevice.transferOut(usbEndpoint,chunk);if(result.status!=='ok'||result.bytesWritten!==chunk.length)throw Error('USB print transfer failed');}}else for(let i=0;i<bytes.length;i+=20){const chunk=bytes.slice(i,i+20);if(ch.properties.write)await ch.writeValueWithResponse(chunk);else await ch.writeValueWithoutResponse(chunk);await sleep(80)}await sleep(500)}catch(e){console.error('Foodnati POS:',e);if(e.name!=='NotFoundError')alert(e.message||'Bluetooth printing failed.');if(!writer)status()}finally{btn.innerHTML=original;btn.disabled=false;btn.removeAttribute('aria-busy');busy=false}}
window.foodnatiPOS={print};
})();
