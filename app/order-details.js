
/* FOODNATI — ORDER DETAILS + MAP + AUTO MAIN BOTTOM SHEET */

(function () {
  'use strict';

  /* MAP TRACKING ONLY — existing sheet, chat and CSS remain unchanged. */
  const trackingObj = v => { if (typeof v === 'string') { try { return JSON.parse(v) || {}; } catch (_) { return {}; } } return v && typeof v === 'object' ? v : {}; };
  const trackingCoord = v => {
    v = trackingObj(v);
    const lat = Number(v.latitude ?? v.lat), lng = Number(v.longitude ?? v.lng ?? v.lon);
    return v.latitude != null || v.lat != null ? (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180 && (lat!==0 || lng!==0) ? {lat,lng} : null) : null;
  };
  const restaurantCache = new Map();
  function getTrackingLocations(order) {
    const details = trackingObj(order?.restaurant_details);
    const customer = trackingCoord(order?.delivery_location) || trackingCoord(order?.delivery_address);
    const name = String(order?.restaurant_name || (Array.isArray(order?.items) && order.items[0]?.restaurant_name) || '').trim();
    const restaurant = trackingCoord({latitude:order?.restaurant_latitude,longitude:order?.restaurant_longitude}) ||
      trackingCoord(details.location) || trackingCoord(details) || trackingCoord(order?.restaurant_location) || restaurantCache.get(name)?.position || null;
    const partner = trackingCoord(order?.delivery_partner_location);
    return {customer,restaurant,partner};
  }
  function isPartnerAssigned(order) {
    const status = String(order?.delivery_accept_status ?? order?.delivery_partner_accept_status ?? order?.partner_accept_status ?? '').trim().toLowerCase();
    if (['accepted','assigned','yes','true'].includes(status)) return true;
    if (['pending','declined','rejected','no','false'].includes(status)) return false;
    return !!(order?.delivery_name || order?.delivery_boy_mobile_number || order?.delivery_boy_mobile || order?.delivery_partner_id ||
      ['picked_up','out_for_delivery','on_the_way','delivered'].includes(String(order?.order_status||'').toLowerCase()));
  }
   let foodnatiGoogleMap=null, foodnatiDirectionsService=null, foodnatiRouteLine=null;
   const foodnatiTrackingMarkers={};
   let lastRouteKey='', lastRouteTime=0, lastFitKey='', foodnatiMapRequest=0;
   let routeRequestSequence=0;
   let fodLastRoutePhase='';
   // Camera follows the assigned partner. Manual exploration pauses it briefly.
   const FOD_FOLLOW_ZOOM=17;
   const FOD_FOLLOW_RESUME_MS=1000;
   let fodFollowPausedUntil=0, fodFollowResumeTimer=null;
   let fodFollowEnabled=false, fodFollowEventsAttached=false;
   let fodLastCameraTarget=null;
   function fodFollowBike(force=false){
     if(!foodnatiGoogleMap || !fodFollowEnabled)return;
     if(!force && Date.now()<fodFollowPausedUntil)return;
     const point=bikeDisplayedPoint || fodLastCameraTarget;
     if(!point)return;
     const center=foodnatiGoogleMap.getCenter();
     const centerPoint=center?{lat:center.lat(),lng:center.lng()}:null;
     if(force || !centerPoint || routeDistanceMeters(centerPoint,point)>16)
       foodnatiGoogleMap.panTo(point);
     if(foodnatiGoogleMap.getZoom()<FOD_FOLLOW_ZOOM)
       foodnatiGoogleMap.setZoom(FOD_FOLLOW_ZOOM);
   }
   function fodPauseFollow(){
     if(!fodFollowEnabled)return;
     fodFollowPausedUntil=Date.now()+FOD_FOLLOW_RESUME_MS;
     clearTimeout(fodFollowResumeTimer);
     fodFollowResumeTimer=setTimeout(()=>{
       if(fodFollowEnabled && Date.now()>=fodFollowPausedUntil)fodFollowBike(true);
     },FOD_FOLLOW_RESUME_MS+50);
   }
   function fodSetupFollowEvents(){
     if(fodFollowEventsAttached || !foodnatiGoogleMap)return;
     fodFollowEventsAttached=true;
     // Dragging or touching the map pauses automatic camera movement.
     foodnatiGoogleMap.addListener('dragstart',fodPauseFollow);
     const mapDiv=foodnatiGoogleMap.getDiv();
     mapDiv.addEventListener('pointerdown',fodPauseFollow,{passive:true});
     mapDiv.addEventListener('touchstart',fodPauseFollow,{passive:true});
     mapDiv.addEventListener('wheel',fodPauseFollow,{passive:true});
   }
   // Bike-only movement state. No changes to sheet, CSS or order logic.
   let bikeAnimationFrame=0, bikeDisplayedPoint=null, bikeRawPoint=null;
   let bikeLastAcceptedAt=0, bikeLastHeading=0, bikeRoutePath=[];
   const bikeMaxSpeedMps=55;
   const bikeImageUrl='bike.webp'; // Same folder as website JS/page; no Xcode asset path.
   const bikeAngle=(a,b)=>((Math.atan2((b.lng-a.lng)*Math.cos(a.lat*Math.PI/180),b.lat-a.lat)*180/Math.PI)+360)%360;
   const bikeTurn=(a,b)=>((b-a+540)%360)-180;
   function nearestBikeRoadPoint(point){
     if(!bikeRoutePath.length)return point;
     let best=point,dist=Infinity;
     // Project onto each road segment rather than snapping to far-away vertices.
     for(let i=1;i<bikeRoutePath.length;i++){
       const a=bikeRoutePath[i-1],b=bikeRoutePath[i];
       const scale=Math.cos(point.lat*Math.PI/180);
       const dx=(b.lng-a.lng)*scale,dy=b.lat-a.lat;
       const t=Math.max(0,Math.min(1,((point.lng-a.lng)*scale*dx+(point.lat-a.lat)*dy)/(dx*dx+dy*dy||1)));
       const candidate={lat:a.lat+(b.lat-a.lat)*t,lng:a.lng+(b.lng-a.lng)*t};
       const d=routeDistanceMeters(point,candidate);
       if(d<dist){dist=d;best=candidate;}
     }
     return dist<=65?best:point;
   }
   function setBikeVisual(position,angle){
     const marker=foodnatiTrackingMarkers.partner;
     if(!marker)return;
     marker.setPosition(position);
     const icon=marker.getIcon();
     if(icon && icon.url===bikeImageUrl && marker.__bikeOverlay){
       marker.__bikeOverlay.style.transform=`rotate(${angle}deg)`;
     }
   }
   function updateBikeSmooth(raw){
     if(!raw)return;
     const now=Date.now();
     if(bikeRawPoint){
       const distance=routeDistanceMeters(bikeRawPoint,raw);
       const elapsed=Math.max(.5,(now-bikeLastAcceptedAt)/1000);
       // Disconnected GPS may resume elsewhere: ignore one implausible jump.
       if(distance>120 && distance/elapsed>bikeMaxSpeedMps)return;
     }
     bikeRawPoint=raw;bikeLastAcceptedAt=now;
     const target=nearestBikeRoadPoint(raw);
     if(!bikeDisplayedPoint){bikeDisplayedPoint=target;setBikeVisual(target,bikeLastHeading);return;}
     const start={...bikeDisplayedPoint};
     const distance=routeDistanceMeters(start,target);
     if(distance<1)return;
     const nextHeading=bikeAngle(start,target),oldHeading=bikeLastHeading;
     const turn=bikeTurn(oldHeading,nextHeading);
     const duration=Math.min(2500,Math.max(850,distance*32));
     cancelAnimationFrame(bikeAnimationFrame);
     const started=performance.now();
     const frame=time=>{
       const t=Math.min(1,(time-started)/duration),smooth=t*t*(3-2*t);
       bikeDisplayedPoint={lat:start.lat+(target.lat-start.lat)*smooth,lng:start.lng+(target.lng-start.lng)*smooth};
       bikeLastHeading=(oldHeading+turn*smooth+360)%360;
       setBikeVisual(bikeDisplayedPoint,bikeLastHeading);
       if(t<1)bikeAnimationFrame=requestAnimationFrame(frame);
       else fodFollowBike();
     };
     bikeAnimationFrame=requestAnimationFrame(frame);
   }

   // Stable alternating restaurant artwork, based on the order number.
   const restaurantPin = order => {
     const id=String(order?.id ?? order?.order_id ?? '1');
     const n=Number(id);
     const parity=Number.isSafeInteger(n)?Math.abs(n)%2:[...id].reduce((v,ch)=>(v+ch.charCodeAt(0))%2,0);
     return parity ? 'rest1.png' : 'rest2.png';
   };
   function trackingMarker(map,kind,position,order) {
     if(!position) {
       if(foodnatiTrackingMarkers[kind]){foodnatiTrackingMarkers[kind].__bikeOverlayInstance?.setMap(null);foodnatiTrackingMarkers[kind].setMap(null);}
       delete foodnatiTrackingMarkers[kind];
       if(kind==='partner'){
         cancelAnimationFrame(bikeAnimationFrame);
         bikeDisplayedPoint=null;bikeRawPoint=null;bikeLastAcceptedAt=0;
       }
       return;
     }
     const image=kind==='partner'?bikeImageUrl:kind==='customer'?'homie.png':restaurantPin(order);
     if(!foodnatiTrackingMarkers[kind]) {
       const marker=new google.maps.Marker({map,position,
         title:{customer:'Customer',restaurant:'Restaurant',partner:'Delivery Partner'}[kind],
         icon:{url:image,scaledSize:new google.maps.Size(kind==='partner'?72:43,kind==='partner'?72:43),
           anchor:new google.maps.Point(kind==='partner'?36:21.5,kind==='partner'?36:41)}});
       foodnatiTrackingMarkers[kind]=marker;
       if(kind==='partner'){
         // OverlayView supports real CSS rotation of the local bike.webp image.
         class BikeOverlay extends google.maps.OverlayView {
           onAdd(){
             const div=document.createElement('div');
             div.style.cssText='position:absolute;width:72px;height:72px;pointer-events:none;z-index:30;';
             const img=document.createElement('img');
             img.src=bikeImageUrl;img.alt='';
             img.style.cssText='width:72px;height:72px;object-fit:contain;transform-origin:center;display:block;';
             div.appendChild(img);this.div=div;this.img=img;
             this.getPanes().overlayMouseTarget.appendChild(div);
             marker.__bikeOverlay=img;
             marker.setOpacity(0); // Overlay image is the visible bike.
           }
           draw(){
             if(!this.div)return;
             const p=this.getProjection().fromLatLngToDivPixel(marker.getPosition());
             if(p){this.div.style.left=(p.x-36)+'px';this.div.style.top=(p.y-36)+'px';}
           }
           onRemove(){this.div?.remove();marker.__bikeOverlay=null;}
         }
         const overlay=new BikeOverlay();overlay.setMap(map);marker.__bikeOverlayInstance=overlay;
         google.maps.event.addListener(marker,'position_changed',()=>overlay.draw());
       }
     }else {
       const marker=foodnatiTrackingMarkers[kind];
       marker.setMap(map);
       if(kind!=='partner' && marker.getIcon()?.url!==image) marker.setIcon({...marker.getIcon(),url:image});
     }
     if(kind==='partner')updateBikeSmooth(position);
     else foodnatiTrackingMarkers[kind].setPosition(position);
   }
   function routeDistanceMeters(a,b) {
     if(!a||!b)return Infinity;
     const rad=Math.PI/180, dLat=(b.lat-a.lat)*rad,dLng=(b.lng-a.lng)*rad;
     const h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLng/2)**2;
     return 12742000*Math.asin(Math.min(1,Math.sqrt(h)));
   }
   let lastRoutePoints=null;
   async function fetchTrackingRestaurant(order) {
     const name=String(order?.restaurant_name || (Array.isArray(order?.items) && order.items[0]?.restaurant_name) || '').trim();
     if(!name || restaurantCache.has(name)) return;
     const client=[window.mithaiSupabase,window.foodnatiSupabase,window.supabaseClient,window.supabaseDB,
       window.supabaseInstance,window.supabase,window.sb,window.supabaseDb,window._supabase,window.dbClient,window.foodnatiClient]
       .find(c=>c && typeof c.from==='function');
     if(!client)return;
     try {
       const result=await client.from('patnersfoodnati')
         .select('restaurant_name,restaurant_address,restaurant_latitude,restaurant_longitude')
         .eq('restaurant_name',name).limit(1).maybeSingle();
       if(result.error){console.warn('Foodnati restaurant GPS:',result.error.message);return;}
       const position=trackingCoord({latitude:result.data?.restaurant_latitude,longitude:result.data?.restaurant_longitude});
       if(position){restaurantCache.set(name,{position});if(document.getElementById('fodMap')&&window.foodnatiSelectedOrder)loadOrderMap(window.foodnatiSelectedOrder);}
       else console.warn('Foodnati: restaurant GPS missing for',name);
     }catch(e){console.warn('Foodnati restaurant GPS:',e);}
   }
   async function loadOrderMap(order) {
     const container=document.getElementById('fodMap');if(!container||!order)return;
     const requestId=++foodnatiMapRequest;
     const {customer,restaurant,partner:rawPartner}=getTrackingLocations(order);
     const assigned=isPartnerAssigned(order),partner=assigned?rawPartner:null;
     const orderStage=String(order.order_status||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
     const pickedUp=['picked_up','pickedup','pickup','out_for_delivery','on_the_way','delivered','order_delivered'].includes(orderStage);
     const routePhase=partner?(pickedUp?'customer':'restaurant'):'unassigned';
     if(!restaurant)fetchTrackingRestaurant(order);
     try {
       for(let i=0;i<100&&!(window.google&&google.maps&&google.maps.importLibrary);i++)await new Promise(r=>setTimeout(r,100));
       if(!(window.google&&google.maps&&google.maps.importLibrary))throw Error('Google Maps API not loaded');
       const {Map}=await google.maps.importLibrary('maps');
       if(requestId!==foodnatiMapRequest||!container.isConnected)return;
       if(!foodnatiGoogleMap){
         container.replaceChildren();
         foodnatiGoogleMap=new Map(container,{center:customer||restaurant||partner||{lat:16.7545,lng:81.6817},zoom:14,
           disableDefaultUI:true,keyboardShortcuts:false,clickableIcons:false,gestureHandling:'greedy'});
         // Recalculate screen-pixel corner offsets after projection/zoom changes.
         const refreshCorners=()=>{
           const selected=window.foodnatiSelectedOrder;
           if(selected && !fodFollowEnabled && document.getElementById('fodMap')===container)loadOrderMap(selected);
         };
         foodnatiGoogleMap.addListener('zoom_changed',refreshCorners);
         foodnatiGoogleMap.addListener('projection_changed',refreshCorners);
       }
       fodSetupFollowEvents();
       const wasFollowing=fodFollowEnabled;
       fodFollowEnabled=!!partner;
       if(partner)fodLastCameraTarget=partner;
       if(!partner){
         clearTimeout(fodFollowResumeTimer);
         fodFollowPausedUntil=0;
       }
       trackingMarker(foodnatiGoogleMap,'customer',customer);
       trackingMarker(foodnatiGoogleMap,'restaurant',pickedUp&&partner?null:restaurant,order);
       trackingMarker(foodnatiGoogleMap,'partner',partner);
       if(!foodnatiDirectionsService)foodnatiDirectionsService=new google.maps.DirectionsService();
       if(!foodnatiRouteLine)foodnatiRouteLine=new google.maps.Polyline({map:foodnatiGoogleMap});
       // Order placed: a decorative curved black dashed connector (NOT a road route).
       // Partner accepted: Google driving directions, solid pink, refreshed as rider moves.
       // Route by pickup stage, not just by whether a delivery partner exists.
       const destination=partner?(pickedUp?customer:restaurant):null;
       const routePoints=partner?(destination?[partner,destination]:[]):(customer&&restaurant?[restaurant,customer]:[]);
       const routeKey=JSON.stringify([routePhase,routePoints]);
       const now=Date.now();
       const phaseChanged=fodLastRoutePhase!==routePhase;
       const moved=!!partner && !!lastRoutePoints && lastRoutePoints.length===2 &&
         routeDistanceMeters(lastRoutePoints[0],partner)>=25;
       const due=now-lastRouteTime>=8000;
       if(phaseChanged){
         // Invalidate old Directions callbacks, and remove previous route immediately.
         ++routeRequestSequence;
         foodnatiRouteLine.setPath([]);
         bikeRoutePath=[];
         lastRouteKey='';lastRoutePoints=null;lastRouteTime=0;
         fodLastRoutePhase=routePhase;
       }
       if(!partner){
         if(routePoints.length===2){
           // Connect the facing upper corners of the 43px marker images.
           const projection=foodnatiGoogleMap.getProjection();
           const scale=Math.pow(2,foodnatiGoogleMap.getZoom()||14);
           const corner=(point,dx)=>{
             if(!projection)return point;
             const pixel=projection.fromLatLngToPoint(new google.maps.LatLng(point.lat,point.lng));
             const result=projection.fromPointToLatLng(new google.maps.Point(pixel.x+dx/scale,pixel.y-41/scale));
             return {lat:result.lat(),lng:result.lng()};
           };
           const restaurantLeft=restaurant.lng<=customer.lng;
           const left=corner(restaurantLeft?restaurant:customer,21.5);
           const right=corner(restaurantLeft?customer:restaurant,-21.5);
           const dLat=Math.abs(left.lat-right.lat),dLng=Math.abs(left.lng-right.lng);
           const archRise=Math.max(dLat*.22,dLng*.14,0.00008);
           const peakLat=Math.max(left.lat,right.lat)+archRise;
           const c1={lat:peakLat,lng:left.lng+dLng*.12};
           const c2={lat:peakLat,lng:right.lng-dLng*.12};
           const curve=[];
           for(let i=0;i<=100;i++){
             const t=i/100,u=1-t;
             curve.push({lat:u*u*u*left.lat+3*u*u*t*c1.lat+3*u*t*t*c2.lat+t*t*t*right.lat,
               lng:u*u*u*left.lng+3*u*u*t*c1.lng+3*u*t*t*c2.lng+t*t*t*right.lng});
           }
           foodnatiRouteLine.setOptions({path:curve,strokeOpacity:0,strokeWeight:0,
             icons:[{icon:{path:'M 0,-1 0,1',strokeOpacity:1,strokeColor:'#252c38',strokeWeight:3,scale:3},offset:'0',repeat:'16px'}]});
         }else foodnatiRouteLine.setPath([]);
         lastRouteKey=routeKey;
         lastRoutePoints=routePoints.map(p=>({...p}));
       }else if(routePoints.length===2){
         foodnatiRouteLine.setOptions({strokeColor:'#f04491',strokeWeight:5,strokeOpacity:1,icons:[]});
         if(phaseChanged || !lastRouteKey || (moved&&due)){
           lastRouteKey=routeKey;lastRouteTime=now;
           lastRoutePoints=routePoints.map(p=>({...p}));
           const sequence=++routeRequestSequence;
           foodnatiDirectionsService.route({origin:partner,destination,
             travelMode:google.maps.TravelMode.DRIVING},(result,status)=>{
               if(sequence!==routeRequestSequence || fodLastRoutePhase!==routePhase)return;
               if(status==='OK'&&result?.routes?.[0]){
                 const road=result.routes[0].overview_path;
                 foodnatiRouteLine.setPath(road);
                 bikeRoutePath=road.map(p=>({lat:p.lat(),lng:p.lng()}));
               }else console.warn('Foodnati driving route:',status);
             });
         }
       }else{
         ++routeRequestSequence;lastRouteKey='';lastRoutePoints=null;
         foodnatiRouteLine.setPath([]);bikeRoutePath=[];
       }
       // Only fit restaurant/customer before assignment. After assignment the camera
       // tracks the rider, without fitting all three locations on each GPS refresh.
       const fitKey=JSON.stringify([customer,pickedUp&&partner?null:restaurant,!!partner]);
       if(partner){
         lastFitKey=fitKey;
         if(!wasFollowing){
           fodFollowPausedUntil=0;
           fodFollowBike(true);
         }else fodFollowBike();
       }else if(fitKey!==lastFitKey){
         lastFitKey=fitKey;
         const points=[customer,restaurant].filter(Boolean);
         if(points.length>1){const bounds=new google.maps.LatLngBounds();points.forEach(p=>bounds.extend(p));foodnatiGoogleMap.fitBounds(bounds,45);}
         else if(points.length===1){foodnatiGoogleMap.setCenter(points[0]);foodnatiGoogleMap.setZoom(15);}
       }
     }catch(e){console.error('Foodnati tracking map:',e);if(!foodnatiGoogleMap&&requestId===foodnatiMapRequest)
       container.textContent='Google Map could not load. Check Maps API, billing and website restrictions.';}
   }

  function init() {
    if (document.getElementById('foodnatiOrderDetailsPage')) {
      return;
    }

    const page = document.createElement('section');
    page.id = 'foodnatiOrderDetailsPage';
    page.setAttribute('aria-label', 'Order Details');

    page.innerHTML = `
      <div class="fod-topspace"></div>

      <!-- HEADER -->
      <header class="fod-header">

        <button
          type="button"
          class="fod-back"
          aria-label="Back"
        >
          <i
            class="fa-solid fa-chevron-left"
            aria-hidden="true"
          ></i>
        </button>

        <h1 class="fod-title">Order Details</h1>
        <div class="fod-receipt-brand">foodnati</div>

        <button
          type="button"
          class="fod-help"
          aria-label="Help"
        >
          <svg
            class="fod-help-icon"
            viewBox="0 0 48 48"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M24 5C13.5 5 5 13.2 5 23.4c0 4.3 1.5 8.2 4.1 11.3L6.5 43l9-3.6A20 20 0 0 0 24 41c10.5 0 19-7.9 19-17.6S34.5 5 24 5Z"
              stroke="currentColor"
              stroke-width="3.6"
              stroke-linejoin="round"
            />
            <path
              d="M18.5 18.7a5.7 5.7 0 1 1 8.5 5c-2.2 1.3-3 2.4-3 4.3"
              stroke="currentColor"
              stroke-width="3.5"
              stroke-linecap="round"
            />
            <circle
              cx="24"
              cy="33.4"
              r="2"
              fill="currentColor"
            />
          </svg>

          <span>Help</span>
        </button>

      </header>

      <!-- ORDER NOTE: BELOW TOP NAV, ABOVE MAP -->
      <div id="fodRainNotice" role="status" aria-live="polite" style="display:none;">
        <div class="fod-rain-cloud fod-rain-cloud-a" aria-hidden="true">☁</div>
        <div class="fod-rain-cloud fod-rain-cloud-b" aria-hidden="true">☁</div>
        <div class="fod-rain-streaks" aria-hidden="true">
          <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
        </div>
        <div class="fod-rain-flash" aria-hidden="true"></div>
        <span class="fod-rain-message" id="fodRainNoticeText">Your order may be delayed due to rain.</span>
      </div>

      <!-- RUSH-HOUR NOTE -->
      <div id="fodRushNotice" class="fod-extra-notice" role="status" aria-live="polite" style="display:none;">
        <span class="fod-alarm-wrap" aria-hidden="true"><span class="fod-alarm-bell bell-left"></span><span class="fod-alarm-bell bell-right"></span><span class="fod-rush-clock"><span class="fod-clock-hand"></span><span class="fod-clock-pin"></span></span></span>
        <span id="fodRushNoticeText" class="fod-extra-text">Your order may be delayed due to rush hours.</span>
      </div>

      <!-- FOOD PREPARATION NOTE -->
      <div id="fodPrepNotice" class="fod-extra-notice" role="status" aria-live="polite" style="display:none;">
        <span id="fodPrepNoticeText" class="fod-extra-text">Your food preparation may take longer than expected.</span>
        <span class="fod-prep-effect" aria-hidden="true"><i class="fod-flame f1"></i><i class="fod-flame f2"></i><i class="fod-flame f3"></i><i class="fod-flame f4"></i><i class="fod-flame f5"></i><i class="fod-flame f6"></i><i class="fod-flame f7"></i><i class="fod-flame f8"></i><i class="fod-flame f9"></i><i class="fod-flame f10"></i><i class="fod-flame f11"></i><i class="fod-flame f12"></i><i class="fod-smoke s1"></i><i class="fod-smoke s2"></i><i class="fod-smoke s3"></i><i class="fod-smoke s4"></i><i class="fod-smoke s5"></i><i class="fod-smoke s6"></i><i class="fod-smoke s7"></i><i class="fod-smoke s8"></i></span>
      </div>

      <!-- SCROLLABLE CONTENT -->
      <main class="fod-content">

        <!-- MAIN WHITE CONTAINER -->
        <div class="fod-outer-container">

          <!-- MAP -->
          <div
            class="fod-map-container"
            id="fodMap"
          ></div>

          <!-- ORDER STATUS -->
          <div class="fod-order-status">

            <div class="fod-status-circle">
              <img
                class="fod-status-image"
                src="mithai-local://images/bag.webp"
                alt="Order Placed"
              >
            </div>

            <div class="fod-status-info">

              <div class="fod-status-title">
                Order Placed
              </div>

              <div class="fod-status-subtitle">
                Waiting for the restaurant to accept your order
              </div>

            </div>

          </div>

          <!-- DELIVERY PARTNER -->
          <div class="fod-partner-row">

            <div class="fod-partner-circle">
              <img
                src="mithai-local://images/partner.png"
                alt="Delivery Partner"
                class="fod-partner-image"
              >
            </div>

            <div class="fod-partner-info">

              <div
                class="fod-partner-name"
                id="fodPartnerName"
              >
                Delivery Partner
              </div>

              <div class="fod-partner-subtitle">
                Delivery Partner
              </div>

            </div>

            <button
              type="button"
              class="fod-partner-call fod-partner-chat"
              aria-label="Chat with delivery partner"
              title="Chat with delivery partner"
            >
              <i class="fa-regular fa-comment-dots" aria-hidden="true"></i>
            </button>

            <button
              type="button"
              class="fod-partner-call"
              aria-label="Call delivery partner"
            >
              <i class="fa-solid fa-phone"></i>
            </button>

          </div>

          <!-- ORDER ITEMS -->
          <div class="fod-items-row">

            <div class="fod-items-circle">
              <img
                src="mithai-local://images/list.webp"
                alt="Order Items"
                class="fod-items-image"
              >
            </div>

            <div class="fod-items-info">

              <!-- ARROW KEPT, NO ITEMS SHEET -->
              <div
                class="fod-items-title"
                id="fodItemsCount"
              >
                2 Items

                <i
                  class="fa-solid fa-chevron-down fod-items-arrow"
                  aria-hidden="true"
                ></i>
              </div>

              <div
                class="fod-items-subtitle"
                id="fodDeliveryAddress"
              >
                Delivering to address
              </div>

            </div>

          </div>

        </div>

        <!-- UPI PAYMENT BOX -->
        <div class="fod-upi-box">

          <div class="fod-upi-text">

            <span class="fod-upi-title">
              To Pay: <span class="fod-currency-symbol">₹</span>20
            </span>

            <span class="fod-upi-divider"></span>

            <span class="fod-upi-subtitle">
              Ask for QR code to pay via UPI
            </span>

          </div>

          <img
            src="mithai-local://images/upi.png"
            alt="UPI Payment"
            class="fod-upi-image"
          >

        </div>

      </main>

      <!-- ALWAYS VISIBLE MAIN BOTTOM SHEET -->
      <div
        class="fod-main-sheet"
        id="fodMainSheet"
      >

        <!-- DRAG AREA -->
        <div
          class="fod-main-sheet-drag"
          id="fodMainSheetDrag"
          role="button"
          tabindex="0"
          aria-label="Expand or collapse bottom sheet"
          aria-expanded="false"
        >
          <div class="fod-main-sheet-handle"></div>
        </div>

        <!-- CONTENT -->
       <!-- BOTTOM SHEET STATUS IMAGE -->
<div class="fod-main-sheet-content">

  <img
    id="fodStatusImage"
    class="fod-main-status-image"
    src="mithai-local://images/status1.webp"
    alt="Order Status"
  >


<h3 class="fod-bill-heading">
    Bill Details
  </h3>
  
  <div class="fod-bill-details">

    <!-- ITEMS TOTAL -->
    <div class="fod-bill-row">
      <span>Items Total</span>
      <span id="fodBillItemsTotal"><span class="fod-currency-symbol">₹</span>0.00</span>
    </div>

    <div class="fod-bill-divider"></div>

    <!-- DELIVERY FEE -->
    <div class="fod-bill-row">
      <span>Delivery Fee</span>
      <span id="fodBillDeliveryFee"><span class="fod-currency-symbol">₹</span>0.00</span>
    </div>

    <div class="fod-bill-divider"></div>

    <!-- GOVERNMENT TAXES -->
    <div class="fod-bill-row">
      <span>Government Taxes</span>
      <span id="fodBillTaxes"><span class="fod-currency-symbol">₹</span>0.00</span>
    </div>

    <div class="fod-bill-divider"></div>

    <!-- FINAL TOTAL -->
    <div class="fod-bill-row fod-bill-final">
      <span>Final Total</span>
      <span id="fodBillFinalTotal"><span class="fod-currency-symbol">₹</span>0.00</span>
    </div>

  </div>

<!-- ITEMS YOU ORDERED SECTION -->

<div class="fod-ordered-section">

  <h3 class="fod-ordered-heading">
    Items You Ordered
  </h3>

  <div id="fodOrderedItemsList">

    <!-- VEG ITEM -->
    <div class="fod-ordered-item">

      <span class="fod-food-dot veg"></span>

      <div class="fod-ordered-info">

        <div class="fod-ordered-name">
          Veg Biryani
          <span class="fod-ordered-qty">× 1</span>
        </div>

        <div class="fod-ordered-restaurant">
          Foodnati Restaurant
        </div>

      </div>

      <span class="fod-ordered-price">
        <span class="fod-currency-symbol">₹</span>180.00
      </span>

    </div>

    <!-- NON-VEG ITEM -->
    <div class="fod-ordered-item">

      <span class="fod-food-dot nonveg"></span>

      <div class="fod-ordered-info">

        <div class="fod-ordered-name">
          Chicken Biryani
          <span class="fod-ordered-qty">× 2</span>
        </div>

        <div class="fod-ordered-restaurant">
          Foodnati Restaurant
        </div>

      </div>

      <span class="fod-ordered-price">
        <span class="fod-currency-symbol">₹</span>440.00
      </span>

    </div>

  </div>

</div>

<!-- ORDERED TO — CUSTOMER DETAILS ONLY -->

<div class="fod-address-details">

  <div class="fod-address-block">

    <!-- SIDE HEADING -->
    <h3 class="fod-address-heading">
      <i class="fa-solid fa-location-dot"></i>
      <span>Ordered To</span>
    </h3>

    <!-- CUSTOMER NAME -->
    <div class="fod-address-name" id="fodCustomerName">
      Rahul Kumar
    </div>

    <!-- MOBILE NUMBER -->
    <div class="fod-address-mobile" id="fodCustomerMobile">
      <i class="fa-solid fa-phone"></i>
      <span>+91 9876543210</span>
    </div>

    <!-- DELIVERY ADDRESS -->
    <div class="fod-address-text" id="fodCustomerAddress">
      Door No. 12-45, Main Road, Tanuku,
      Andhra Pradesh - 534211
    </div>

  </div>

</div>

<!-- FOODNATI SCROLLING TEXT -->







</div>
        <div class="fod-cancel-wrap" id="fodCancelWrap" hidden>
          <button type="button" id="fodCancelButton" class="fod-cancel-button">Cancel Order</button>
        </div>

      </div>
    `;

    document.body.appendChild(page);
    // Keep the existing map instance and live tracking when expanding.
    const mapBox = page.querySelector('#fodMap');
    const mapToggle = document.createElement('button');
    mapToggle.type = 'button'; mapToggle.className = 'fod-map-expand';
    mapToggle.setAttribute('aria-label','Expand map');
    mapToggle.setAttribute('aria-expanded','false');
    mapToggle.innerHTML = '<i class="fa-solid fa-expand" aria-hidden="true"></i>';
    const mapFrame = document.createElement('div');
    mapFrame.className = 'fod-map-frame-wrap';
    mapBox.before(mapFrame);
    mapFrame.append(mapBox,mapToggle);
    const mapSummary = document.createElement('div');
    mapSummary.className = 'fod-map-summary';
    mapSummary.innerHTML = '<div class="fod-map-sheet-handle" aria-hidden="true"></div><div class="fod-map-live-area" hidden></div><div class="fod-map-live-status"></div><div class="fod-map-live-pay"></div><img class="fod-map-character" src="chara.webp" alt="">';
    mapToggle.after(mapSummary);
    const character=mapSummary.querySelector('.fod-map-character');
    character.addEventListener('error',()=>{character.hidden=true;});
    const areaLine=mapSummary.querySelector('.fod-map-live-area');
    let areaRequest=0, areaKey='', areaTime=0;
    async function updateMapArea(order,force=false){
      const point=isPartnerAssigned(order)?getTrackingLocations(order).partner:null;
      const stage=fodStage(order);
      if(!mapExpanded||!point||['delivered','cancelled'].includes(stage)){
        ++areaRequest;areaKey='';areaLine.hidden=true;return;
      }
      const key=String(order.id??order.order_id)+':'+point.lat.toFixed(3)+','+point.lng.toFixed(3);
      if(!force&&key===areaKey&&Date.now()-areaTime<60000)return;
      if(!force&&areaKey&&Date.now()-areaTime<10000)return;
      areaKey=key;areaTime=Date.now();areaLine.hidden=true;
      const seq=++areaRequest;
      try{
        const {Geocoder}=await google.maps.importLibrary('geocoding');
        const result=await new Geocoder().geocode({location:point});
        if(seq!==areaRequest||!mapExpanded)return;
        const parts=result.results.flatMap(r=>r.address_components||[]);
        const area=['sublocality_level_2','sublocality_level_1','neighborhood','route','locality'].map(t=>parts.find(p=>p.types.includes(t))?.long_name).find(Boolean);
        if(area){areaLine.textContent='Delivery partner near '+area;areaLine.hidden=false;}
      }catch(_){if(seq===areaRequest)areaLine.hidden=true;}
    }
    let mapExpanded = false;
    function setMapExpanded(expanded) {
      if(mapExpanded === expanded)return;
      mapExpanded = expanded;
      updateMapArea(window.foodnatiSelectedOrder||{},true);
      page.classList.toggle('fod-map-full',expanded);
      mapToggle.setAttribute('aria-expanded',String(expanded));
      mapToggle.setAttribute('aria-label',expanded?'Restore map':'Expand map');
      mapToggle.firstElementChild.className = 'fa-solid '+(expanded?'fa-chevron-down':'fa-expand');
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(!foodnatiGoogleMap || !page.classList.contains('is-open') || page.classList.contains('fod-terminal-mode'))return;
        google.maps.event.trigger(foodnatiGoogleMap,'resize');
        lastFitKey='';
        if(fodFollowEnabled){fodFollowPausedUntil=0;fodFollowBike(true);}
        if(window.foodnatiSelectedOrder)loadOrderMap(window.foodnatiSelectedOrder);
      }));
    }
    mapToggle.addEventListener('click',()=>setMapExpanded(!mapExpanded));
    page.addEventListener('keydown',e=>{if(e.key==='Escape'&&mapExpanded){e.stopPropagation();setMapExpanded(false);}});

    /* Rain notice: only added UI, existing page styles remain untouched. */
    const rainNoticeStyle = document.createElement('style');
    rainNoticeStyle.textContent = `
      #foodnatiOrderDetailsPage #fodRainNotice {
        position:relative; isolation:isolate; overflow:hidden; box-sizing:border-box;
        flex-shrink:0; min-height:49px; padding:9px 15px;
        align-items:center; gap:0; color:#263b53;
        background:linear-gradient(115deg,#e4f1ff 0%,#f1f6ff 55%,#d8eafa 100%);
        border-bottom:1px solid #c9ddec; font:600 12.5px/1.55 Poppins,Arial,sans-serif;
        box-shadow:0 3px 10px rgba(39,77,109,.09);
      }
      #foodnatiOrderDetailsPage #fodRainNotice.fod-rain-enter {
        animation:fodRainSlide .75s cubic-bezier(.2,.85,.25,1) both;
      }
      #foodnatiOrderDetailsPage .fod-rain-icon {
        position:relative; z-index:3; font-size:27px; flex-shrink:0;
        filter:drop-shadow(0 2px 2px rgba(22,57,94,.12));
        animation:fodRainIconBob 2.6s ease-in-out infinite;
      }
      #foodnatiOrderDetailsPage .fod-rain-message { position:relative; z-index:3; max-width:calc(100% - 72px); }
      #foodnatiOrderDetailsPage .fod-rain-cloud {
        position:absolute; z-index:0; color:#fff; opacity:.62; line-height:1;
        pointer-events:none; filter:drop-shadow(0 2px 5px rgba(86,131,174,.12));
      }
      #foodnatiOrderDetailsPage .fod-rain-cloud-a {
        font-size:64px; top:-29px; right:9%; animation:fodRainCloudDrift 8s ease-in-out infinite alternate;
      }
      #foodnatiOrderDetailsPage .fod-rain-cloud-b {
        font-size:48px; top:-20px; right:-12px; opacity:.48;
        animation:fodRainCloudDrift 6s ease-in-out -2s infinite alternate-reverse;
      }
      #foodnatiOrderDetailsPage .fod-rain-streaks {
        position:absolute; z-index:1; inset:0; overflow:hidden; pointer-events:none;
      }
      #foodnatiOrderDetailsPage .fod-rain-streaks i {
        position:absolute; top:-24px; width:1.5px; height:17px; border-radius:3px;
        background:linear-gradient(transparent,rgba(69,142,210,.6));
        transform:rotate(13deg); animation:fodRainFall 1.25s linear infinite;
      }
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(1){left:4%;animation-delay:-.2s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(2){left:13%;animation-delay:-.8s;animation-duration:1.6s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(3){left:22%;animation-delay:-.4s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(4){left:31%;animation-delay:-1.1s;animation-duration:1.5s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(5){left:40%;animation-delay:-.7s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(6){left:49%;animation-delay:-.1s;animation-duration:1.7s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(7){left:58%;animation-delay:-1s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(8){left:67%;animation-delay:-.3s;animation-duration:1.55s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(9){left:75%;animation-delay:-.9s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(10){left:83%;animation-delay:-.5s;animation-duration:1.65s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(11){left:91%;animation-delay:-1.2s}
      #foodnatiOrderDetailsPage .fod-rain-streaks i:nth-child(12){left:97%;animation-delay:-.6s;animation-duration:1.45s}
      #foodnatiOrderDetailsPage .fod-rain-flash {
        position:absolute; z-index:2; inset:0; pointer-events:none; opacity:0;
        background:rgba(255,255,255,.8); animation:fodRainLightning 9s ease-in-out infinite;
      }

      /* Note2 and Note3: compact, smooth and independent of rain note. */
      #foodnatiOrderDetailsPage .fod-extra-notice {
        position:relative; isolation:isolate; overflow:hidden; box-sizing:border-box;
        flex-shrink:0; min-height:42px; padding:8px 12px;
        align-items:center; gap:9px; font:600 clamp(9px,2.65vw,12px)/1.3 Poppins,Arial,sans-serif;
        border-bottom:1px solid rgba(0,0,0,.07);
      }
      #foodnatiOrderDetailsPage .fod-extra-notice.fod-note-enter {
        animation:fodExtraSlide .5s cubic-bezier(.2,.85,.25,1) both;
      }
      #foodnatiOrderDetailsPage .fod-extra-text {
        position:relative; z-index:2; display:block; min-width:0;
        white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
      }
      #foodnatiOrderDetailsPage #fodRushNotice {
        background:linear-gradient(100deg,#fff8e8,#fff2d3);color:#70501e;
      }
      #foodnatiOrderDetailsPage .fod-rush-clock {
        width:23px;height:23px;flex:0 0 23px;border:2px solid #a66b22;
        border-radius:50%;position:relative;z-index:2;box-sizing:border-box;
        background:rgba(255,255,255,.55);
      }
      #foodnatiOrderDetailsPage .fod-rush-clock:before {
        content:"";position:absolute;width:2px;height:6px;left:9px;top:4px;
        background:#a66b22;border-radius:2px;transform-origin:bottom center;
        transform:rotate(-45deg);
      }
      #foodnatiOrderDetailsPage .fod-clock-hand {
        position:absolute;left:9px;top:3px;width:2px;height:8px;
        background:#a66b22;border-radius:2px;transform-origin:50% 8px;
        animation:fodClockSpin 3s linear infinite;
      }
      #foodnatiOrderDetailsPage .fod-clock-pin {
        position:absolute;left:8px;top:9px;width:4px;height:4px;
        border-radius:50%;background:#a66b22;
      }
      #foodnatiOrderDetailsPage #fodPrepNotice {
        background:linear-gradient(100deg,#fff5ed,#ffe7d9);color:#783f26;
        padding-right:12px;
      }
      #foodnatiOrderDetailsPage #fodPrepNoticeText {flex:1;z-index:3;}
      /* Flames and smoke cover the whole note background, like rain drops. */
      #foodnatiOrderDetailsPage .fod-prep-effect {
        position:absolute;inset:0;z-index:1;pointer-events:none;
        overflow:hidden;opacity:.48;
      }
      #foodnatiOrderDetailsPage #fodPrepNoticeText {flex:1;z-index:3;}
      #foodnatiOrderDetailsPage .fod-flame {
        position:absolute;bottom:-28px;width:12px;height:24px;
        border-radius:75% 0 65% 45%;
        background:linear-gradient(0deg,#f98b2c,#ffc36b 75%,#fff0b7);
        transform:rotate(-35deg);transform-origin:bottom center;
        animation:fodFlameRise 2.8s ease-out infinite;
      }
      #foodnatiOrderDetailsPage .fod-smoke {
        position:absolute;bottom:-10px;width:10px;height:10px;
        border-radius:50%;background:rgba(139,115,106,.32);filter:blur(3px);
        animation:fodSmokeRise 3.3s ease-out infinite;
      }
      #foodnatiOrderDetailsPage .fod-flame.f1 {left:3.0%;animation-delay:-0.37s;animation-duration:2.45s;}
      #foodnatiOrderDetailsPage .fod-flame.f2 {left:11.3%;animation-delay:-0.74s;animation-duration:2.80s;}
      #foodnatiOrderDetailsPage .fod-flame.f3 {left:19.6%;animation-delay:-1.11s;animation-duration:3.15s;}
      #foodnatiOrderDetailsPage .fod-flame.f4 {left:27.9%;animation-delay:-1.48s;animation-duration:2.10s;}
      #foodnatiOrderDetailsPage .fod-flame.f5 {left:36.2%;animation-delay:-1.85s;animation-duration:2.45s;}
      #foodnatiOrderDetailsPage .fod-flame.f6 {left:44.5%;animation-delay:-2.22s;animation-duration:2.80s;}
      #foodnatiOrderDetailsPage .fod-flame.f7 {left:52.8%;animation-delay:-2.59s;animation-duration:3.15s;}
      #foodnatiOrderDetailsPage .fod-flame.f8 {left:61.1%;animation-delay:-0.16s;animation-duration:2.10s;}
      #foodnatiOrderDetailsPage .fod-flame.f9 {left:69.4%;animation-delay:-0.53s;animation-duration:2.45s;}
      #foodnatiOrderDetailsPage .fod-flame.f10 {left:77.7%;animation-delay:-0.90s;animation-duration:2.80s;}
      #foodnatiOrderDetailsPage .fod-flame.f11 {left:86.0%;animation-delay:-1.27s;animation-duration:3.15s;}
      #foodnatiOrderDetailsPage .fod-flame.f12 {left:94.3%;animation-delay:-1.64s;animation-duration:2.10s;}
      #foodnatiOrderDetailsPage .fod-smoke.s1 {left:7.0%;animation-delay:-0.53s;animation-duration:3.10s;}
      #foodnatiOrderDetailsPage .fod-smoke.s2 {left:19.2%;animation-delay:-1.06s;animation-duration:3.50s;}
      #foodnatiOrderDetailsPage .fod-smoke.s3 {left:31.4%;animation-delay:-1.59s;animation-duration:2.70s;}
      #foodnatiOrderDetailsPage .fod-smoke.s4 {left:43.6%;animation-delay:-2.12s;animation-duration:3.10s;}
      #foodnatiOrderDetailsPage .fod-smoke.s5 {left:55.8%;animation-delay:-2.65s;animation-duration:3.50s;}
      #foodnatiOrderDetailsPage .fod-smoke.s6 {left:68.0%;animation-delay:-3.18s;animation-duration:2.70s;}
      #foodnatiOrderDetailsPage .fod-smoke.s7 {left:80.2%;animation-delay:-0.41s;animation-duration:3.10s;}
      #foodnatiOrderDetailsPage .fod-smoke.s8 {left:92.4%;animation-delay:-0.94s;animation-duration:3.50s;}
      @keyframes fodExtraSlide {from{opacity:0;transform:translateY(-12px)}to{opacity:1;transform:translateY(0)}}
      @keyframes fodClockSpin {to{transform:rotate(360deg)}}
      @keyframes fodFlameRise {0%{opacity:0;transform:translateY(0) rotate(-38deg) scale(.65)}20%{opacity:.9}75%{opacity:.8}100%{opacity:0;transform:translateY(-75px) translateX(10px) rotate(-24deg) scale(1.2)}}
      @keyframes fodSmokeRise {0%{opacity:0;transform:translateY(0) scale(.5)}25%{opacity:.65}100%{opacity:0;transform:translate(-10px,-75px) scale(2.2)}}

      /* Realistic alarm bell: animated clock wobble and two ringing bells */
      #foodnatiOrderDetailsPage #fodRushNotice {justify-content:center;}
      #foodnatiOrderDetailsPage #fodRushNoticeText {flex:0 1 auto;text-align:center;}
      #foodnatiOrderDetailsPage .fod-alarm-wrap {
        position:relative;display:block;width:30px;height:30px;flex:0 0 30px;
        z-index:3;animation:fodAlarmShake .48s ease-in-out infinite alternate;
        transform-origin:50% 70%;
      }
      #foodnatiOrderDetailsPage .fod-alarm-wrap .fod-rush-clock {
        position:absolute;top:6px;left:4px;width:22px;height:22px;
        border:2px solid #b2762d;background:#fff9ec;
        box-shadow:0 1px 3px rgba(120,80,30,.16);
      }
      #foodnatiOrderDetailsPage .fod-alarm-wrap .fod-rush-clock:before {
        left:8px;top:3px;height:6px;
      }
      #foodnatiOrderDetailsPage .fod-alarm-wrap .fod-clock-hand {
        left:8px;top:2px;height:8px;transform-origin:50% 8px;
        animation:fodClockSpin 2s linear infinite;
      }
      #foodnatiOrderDetailsPage .fod-alarm-wrap .fod-clock-pin {left:7px;top:8px;}
      #foodnatiOrderDetailsPage .fod-alarm-bell {
        position:absolute;top:0;width:11px;height:7px;
        border-radius:11px 11px 3px 3px;background:#bd833b;
        box-shadow:0 1px 2px rgba(120,80,30,.2);
      }
      #foodnatiOrderDetailsPage .bell-left {left:1px;transform:rotate(-28deg)}
      #foodnatiOrderDetailsPage .bell-right {right:1px;transform:rotate(28deg)}
      #foodnatiOrderDetailsPage .fod-alarm-wrap:after {
        content:"";position:absolute;bottom:0;left:11px;width:8px;height:3px;
        border-radius:2px;background:#b2762d;
      }
      @keyframes fodAlarmShake {
        0%{transform:rotate(-10deg)}100%{transform:rotate(10deg)}
      }
      /* Food steam: translucent curling plumes from bottom across whole background */
      #foodnatiOrderDetailsPage #fodPrepNotice {
        justify-content:center;background:linear-gradient(100deg,#fff5eb,#ffe8d8,#fff4e9);
      }
      #foodnatiOrderDetailsPage #fodPrepNoticeText {
        flex:0 1 auto;text-align:center;z-index:3;
        text-shadow:0 1px 1px rgba(255,255,255,.9);
      }
      #foodnatiOrderDetailsPage .fod-prep-effect {opacity:1;inset:0;z-index:1;}
      #foodnatiOrderDetailsPage .fod-flame {
        bottom:-22px;width:18px;height:31px;
        border-radius:70% 10% 65% 40%;
        background:radial-gradient(ellipse at 65% 78%,#ffeec4 0%,#ffcc76 38%,#ef8d43 75%,rgba(232,112,49,.3) 100%);
        filter:blur(1px);opacity:.65;
        animation:fodNaturalHeat 2.5s ease-out infinite;
      }
      #foodnatiOrderDetailsPage .fod-smoke {
        bottom:-18px;width:23px;height:34px;
        border-radius:45% 55% 40% 60%;
        background:radial-gradient(ellipse at 45% 65%,rgba(170,157,149,.28),rgba(178,163,151,.12) 50%,transparent 75%);
        filter:blur(5px);
        animation:fodFoodSteam 3.1s ease-out infinite;
      }
      #foodnatiOrderDetailsPage .fod-smoke:after {
        content:"";position:absolute;top:12px;left:8px;width:19px;height:26px;
        border-radius:50%;background:rgba(170,158,149,.14);filter:blur(5px);
      }
      @keyframes fodNaturalHeat {
        0%{opacity:0;transform:translateY(10px) rotate(-36deg) scale(.5)}
        20%{opacity:.7}65%{opacity:.48}
        100%{opacity:0;transform:translate(8px,-55px) rotate(-17deg) scale(1.25)}
      }
      @keyframes fodFoodSteam {
        0%{opacity:0;transform:translate(0,8px) rotate(-8deg) scale(.65)}
        25%{opacity:.8}
        55%{opacity:.65;transform:translate(7px,-23px) rotate(11deg) scale(1.3)}
        100%{opacity:0;transform:translate(-6px,-66px) rotate(-9deg) scale(2)}
      }

      @media(prefers-reduced-motion:reduce) {
        #foodnatiOrderDetailsPage .fod-extra-notice *,
        #foodnatiOrderDetailsPage .fod-extra-notice.fod-note-enter {animation:none!important}
      }
      @keyframes fodRainSlide {from{opacity:0;transform:translateY(-55px)}to{opacity:1;transform:translateY(0)}}
      @keyframes fodRainFall {from{transform:translate3d(0,-10px,0) rotate(13deg)}to{transform:translate3d(-14px,125px,0) rotate(13deg)}}
      @keyframes fodRainCloudDrift {from{transform:translateX(-8px)}to{transform:translateX(13px)}}
      @keyframes fodRainIconBob {0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
      @keyframes fodRainLightning {0%,42%,44%,45%,47%,100%{opacity:0}42.5%,45.5%{opacity:.6}}
      @media(prefers-reduced-motion:reduce){
        #foodnatiOrderDetailsPage #fodRainNotice *,
        #foodnatiOrderDetailsPage #fodRainNotice.fod-rain-enter{animation:none!important}
      }
    `;
    page.appendChild(rainNoticeStyle);
     // Keep chat button beside Call with the same visual size; no existing call logic changed.
     const partnerChatStyle = document.createElement('style');
     partnerChatStyle.textContent = `
       #foodnatiOrderDetailsPage .fod-partner-chat {
         display:inline-flex;align-items:center;justify-content:center;
         flex-shrink:0;margin-right:7px;
       }
       #foodnatiOrderDetailsPage .fod-partner-chat i {font-size:17px;}
     `;
     page.appendChild(partnerChatStyle);

    // Partner assignment: slightly larger scrolling-news text at the bottom
    // of the main sheet. Only active while the partner row is visible.
    const partnerSheetStyle = document.createElement('style');
    partnerSheetStyle.textContent = `
      #foodnatiOrderDetailsPage.fod-has-delivery-partner .fod-scrolling-news {
        min-height: 28px;
        display: flex;
        align-items: center;
      }
      #foodnatiOrderDetailsPage.fod-has-delivery-partner .fod-scrolling-track,
      #foodnatiOrderDetailsPage.fod-has-delivery-partner .fod-scrolling-track span {
        font-size: 12px !important;
        line-height: 1.55 !important;
      }
    `;
    page.appendChild(partnerSheetStyle);



    /* Messenger-like order chat sheet, independent of main bill sheet. */
    const chatStyle = document.createElement('style');
    chatStyle.textContent = `
      #foodnatiOrderDetailsPage .fod-chat-shade{position:absolute;inset:0;background:rgba(15,20,30,.35);z-index:45;opacity:0;pointer-events:none;transition:opacity .24s ease}
      #foodnatiOrderDetailsPage .fod-chat-panel{position:absolute;left:20px;right:20px;top:50px;bottom:20px;height:auto;border-radius:20px;background:#fff;z-index:46;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.19);transform:translateY(35px) scale(.98);opacity:0;visibility:hidden;transition:transform .34s cubic-bezier(.2,.8,.2,1),opacity .34s ease,visibility 0s linear .34s;font-family:Poppins,Arial,sans-serif}
      #foodnatiOrderDetailsPage.fod-chat-open .fod-chat-shade{opacity:1;pointer-events:auto}
      #foodnatiOrderDetailsPage.fod-chat-open .fod-chat-panel{transform:translateY(0) scale(1);opacity:1;visibility:visible;transition:transform .34s cubic-bezier(.2,.8,.2,1),opacity .34s ease,visibility 0s}
      #foodnatiOrderDetailsPage .fod-chat-header{display:flex;align-items:center;gap:12px;flex-shrink:0;padding:12px 14px;background:#fff;border-bottom:1px solid #f0f0f0;min-height:67px;box-sizing:border-box}
      #foodnatiOrderDetailsPage .fod-chat-back{background:none;border:0;color:#222;padding:8px;display:grid;place-items:center;font-size:18px;cursor:pointer}
      #foodnatiOrderDetailsPage .fod-chat-avatar{width:37px;height:37px;border-radius:50%;display:grid;place-items:center;background:#fff;color:#ec4386;font-size:17px;flex-shrink:0;overflow:hidden}
      #foodnatiOrderDetailsPage .fod-chat-avatar img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%}
      #foodnatiOrderDetailsPage .fod-chat-respect{flex-shrink:0;padding:9px 13px;text-align:center;background:#fff8fb;border-bottom:1px solid #f9e6ed;color:#80616d;font-size:clamp(7px,2.25vw,10.5px);line-height:1.5;white-space:nowrap;overflow:hidden;letter-spacing:-.12px}
      #foodnatiOrderDetailsPage .fod-chat-contact{min-width:0;flex:1}
      #foodnatiOrderDetailsPage .fod-chat-name{font-size:14px;font-weight:700;color:#222;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #foodnatiOrderDetailsPage .fod-chat-mobile{font-size:11px;color:#777;margin-top:2px}
      #foodnatiOrderDetailsPage .fod-chat-messages{flex:1;min-height:0;overflow-y:auto;padding:16px 13px 20px;display:flex;flex-direction:column;gap:11px;overscroll-behavior:contain;background:#fafafa;-webkit-overflow-scrolling:touch}
      #foodnatiOrderDetailsPage .fod-chat-empty{text-align:center;color:#999;font-size:12px;margin:auto;line-height:1.7}
      #foodnatiOrderDetailsPage .fod-chat-bubble{max-width:82%;padding:10px 12px 7px;border-radius:15px;word-break:break-word;white-space:pre-wrap;font-size:12.5px;line-height:1.5;box-shadow:0 1px 2px rgba(0,0,0,.04)}
      #foodnatiOrderDetailsPage .fod-chat-bubble.partner{align-self:flex-start;background:#fff;border:1px solid #ececec;border-bottom-left-radius:4px;color:#242424}
      #foodnatiOrderDetailsPage .fod-chat-bubble.customer{align-self:flex-end;background:#fce1ec;border-bottom-right-radius:4px;color:#292029}
      #foodnatiOrderDetailsPage .fod-chat-time{display:block;text-align:right;margin-top:4px;font-size:9px;color:#8a7b83}
      #foodnatiOrderDetailsPage .fod-chat-form{display:flex;align-items:center;gap:9px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));background:#fff;border-top:1px solid #f1f1f1;flex-shrink:0}
      #foodnatiOrderDetailsPage .fod-chat-input{flex:1;min-width:0;border:1px solid #ededed;border-radius:22px;padding:12px 14px;outline:none;background:#f7f7f7;color:#222;font:12px Poppins,Arial,sans-serif}
      #foodnatiOrderDetailsPage .fod-chat-input:focus{border-color:#f5a0c0;background:#fff}
      #foodnatiOrderDetailsPage .fod-chat-send{border:0;border-radius:50%;background:#f65391;color:#fff;width:41px;height:41px;flex:0 0 41px;display:grid;place-items:center;cursor:pointer;font-size:15px}
      #foodnatiOrderDetailsPage .fod-chat-send:disabled{opacity:.45;cursor:default}
      #foodnatiOrderDetailsPage .fod-chat-error{font-size:10px;color:#c33838;padding:0 14px 5px;display:none;background:#fff}
      @media(prefers-reduced-motion:reduce){#foodnatiOrderDetailsPage .fod-chat-panel,#foodnatiOrderDetailsPage .fod-chat-shade{transition:none!important}}
    `;
    page.appendChild(chatStyle);
    const chatShade = document.createElement('div');
    chatShade.className = 'fod-chat-shade';
    const chatPanel = document.createElement('section');
    chatPanel.className = 'fod-chat-panel';
    chatPanel.setAttribute('aria-label','Delivery partner chat');
    chatPanel.innerHTML = `
      <div class="fod-chat-header">
        <button type="button" class="fod-chat-back" aria-label="Back to order details"><i class="fa-solid fa-arrow-left"></i></button>
        <div class="fod-chat-avatar"><img src="mithai-local://images/partner.png" alt="Delivery Partner"></div>
        <div class="fod-chat-contact"><div class="fod-chat-name">Delivery Partner</div><div class="fod-chat-mobile"></div></div>
      </div>
      <div class="fod-chat-respect">Please respect your delivery partner. Keep the conversation polite.</div>
      <div class="fod-chat-messages" aria-live="polite"><div class="fod-chat-empty">No messages yet.<br>Start a conversation with your delivery partner.</div></div>
      <div class="fod-chat-error" role="alert"></div>
      <form class="fod-chat-form"><input class="fod-chat-input" type="text" maxlength="1000" placeholder="Type a message" autocomplete="off" aria-label="Type a message"><button class="fod-chat-send" type="submit" aria-label="Send message"><i class="fa-solid fa-paper-plane"></i></button></form>
    `;
    page.append(chatShade,chatPanel);
    const chatMessages = chatPanel.querySelector('.fod-chat-messages');
    const chatInput = chatPanel.querySelector('.fod-chat-input');
    const chatSend = chatPanel.querySelector('.fod-chat-send');
    const chatError = chatPanel.querySelector('.fod-chat-error');
    let chatLastFingerprint = null;
    let chatSending = false;
    const chatParse = value => {
      if (Array.isArray(value)) return value;
      if (typeof value === 'string') {try {const parsed=JSON.parse(value);return Array.isArray(parsed)?parsed:[];}catch(_){return [];}}
      return [];
    };
    function chatRender(order) {
      if (!page.classList.contains('fod-chat-open')) return;
      const partnerName = String(order?.delivery_name || 'Delivery Partner');
      const mobile = String(order?.delivery_boy_mobile_number || '');
      const nameEl = chatPanel.querySelector('.fod-chat-name');
      const mobileEl = chatPanel.querySelector('.fod-chat-mobile');
      if (nameEl.textContent !== partnerName) nameEl.textContent = partnerName;
      if (mobileEl.textContent !== mobile) mobileEl.textContent = mobile;
      const messages = chatParse(order?.order_chats);
      const fingerprint = JSON.stringify(messages);
      if (fingerprint === chatLastFingerprint) return;
      const nearBottom = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight < 95;
      chatLastFingerprint = fingerprint;
      chatMessages.replaceChildren();
      if (!messages.length) {
        const empty=document.createElement('div');empty.className='fod-chat-empty';
        empty.textContent='No messages yet. Start a conversation with your delivery partner.';
        chatMessages.appendChild(empty);
      }
      for (const msg of messages) {
        if (!msg || typeof msg !== 'object') continue;
        const bubble=document.createElement('div');
        bubble.className='fod-chat-bubble '+(msg.sender==='delivery_partner'?'partner':'customer');
        const body=document.createElement('span');body.textContent=String(msg.message??'');
        bubble.appendChild(body);
        if (msg.sent_at) {
          const time=document.createElement('small');time.className='fod-chat-time';
          const date=new Date(msg.sent_at);
          if (!Number.isNaN(date.getTime())) time.textContent=date.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
          bubble.appendChild(time);
        }
        chatMessages.appendChild(bubble);
      }
      if (nearBottom || !messages.length) chatMessages.scrollTop=chatMessages.scrollHeight;
    }
    function chatClose() {
      page.classList.remove('fod-chat-open');
      chatError.style.display='none';
    }
    function chatOpen(order) {
      if (!page.classList.contains('is-open')) return;
      page.classList.add('fod-chat-open');
      chatLastFingerprint=null;
      chatRender(order || liveOrder);
      requestAnimationFrame(()=>{chatMessages.scrollTop=chatMessages.scrollHeight;});
    }
    chatShade.addEventListener('click',chatClose);
    chatPanel.querySelector('.fod-chat-back').addEventListener('click',chatClose);
    window.openFoodnatiPartnerChat = chatOpen;
    window.closeFoodnatiPartnerChat = chatClose;
    chatPanel.querySelector('.fod-chat-form').addEventListener('submit',async event => {
      event.preventDefault();
      const message=chatInput.value.trim();
      if (!message || chatSending || !liveOrder) return;
      const client=getClient();
      if (!client || typeof client.rpc!=='function') {
        chatError.textContent='Chat connection unavailable. Please try again.';chatError.style.display='block';return;
      }
      const identity=liveOrderIdentity(liveOrder);
      if (identity.value == null) return;
      chatSending=true;chatSend.disabled=true;chatError.style.display='none';
      try {
        // Atomic server-side append avoids two simultaneous messages overwriting each other.
        const result=await client.rpc('foodnati_append_order_chat', {
          p_order_key:identity.key,p_order_value:String(identity.value),
          p_sender:'customer',p_message:message
        });
        if (result.error) throw result.error;
        chatInput.value='';
        await refreshLiveOrder(liveToken);
      } catch (err) {
        console.warn('Foodnati chat send:',err);
        chatError.textContent='Could not send message. Check chat SQL and permissions.';
        chatError.style.display='block';
      } finally {chatSending=false;chatSend.disabled=false;}
    });

    /* COMPLETED / CANCELLED ORDER UI — REAL ORDER DATA */
    const terminalStyle = document.createElement('style');
    terminalStyle.textContent = `
      #foodnatiOrderDetailsPage.fod-terminal-mode .fod-content,
      #foodnatiOrderDetailsPage.fod-terminal-mode .fod-main-sheet { display:none !important; }
      #foodnatiOrderDetailsPage .fod-terminal-screen { display:none; }
      #foodnatiOrderDetailsPage.fod-terminal-mode .fod-terminal-screen {
        display:flex; flex-direction:column; position:absolute; left:0; right:0;
        top:var(--fod-terminal-top, 65px); bottom:0; background:#fff;
        z-index:5; min-height:0; font-family:inherit;
      }
      #foodnatiOrderDetailsPage .fod-terminal-scroll { flex:1; overflow-y:auto;
        -webkit-overflow-scrolling:touch; overscroll-behavior:contain; padding:24px 20px 28px; }
      #foodnatiOrderDetailsPage .fod-terminal-heading { display:flex; align-items:center; gap:13px; margin-bottom:22px; }
      #foodnatiOrderDetailsPage .fod-terminal-symbol { width:48px; height:48px; border-radius:50%; display:grid;
        place-items:center; flex-shrink:0; background:#e8f7ed; color:#199653; font-size:25px; }
      #foodnatiOrderDetailsPage .fod-terminal-screen.is-cancelled .fod-terminal-symbol { background:#ffebeb; color:#dc3d45; }
      #foodnatiOrderDetailsPage .fod-terminal-heading h2 { font-size:20px; font-weight:700; margin:0; color:#171717; }
      #foodnatiOrderDetailsPage .fod-terminal-dash { border:0; border-top:1.5px dashed #d5d5d5; margin:23px 0; }
      #foodnatiOrderDetailsPage .fod-terminal-section-title { font-size:16px; font-weight:700; margin:0 0 17px; color:#191919; }
      #foodnatiOrderDetailsPage .fod-terminal-item { display:flex; gap:12px; align-items:flex-start; margin-bottom:17px; font-size:14px; }
      #foodnatiOrderDetailsPage .fod-terminal-food-dot { margin-top:5px; width:13px; height:13px; border:1.5px solid #238a47; display:grid; place-items:center; flex-shrink:0; }
      #foodnatiOrderDetailsPage .fod-terminal-food-dot::after { content:''; width:6px; height:6px; border-radius:50%; background:#238a47; }
      #foodnatiOrderDetailsPage .fod-terminal-food-dot.nonveg { border-color:#c84343; }
      #foodnatiOrderDetailsPage .fod-terminal-food-dot.nonveg::after { background:#c84343; }
      #foodnatiOrderDetailsPage .fod-terminal-item-name { flex:1; min-width:0; font-weight:600; }
      #foodnatiOrderDetailsPage .fod-terminal-item-sub { font-size:12px; color:#777; margin-top:5px; font-weight:400; }
      #foodnatiOrderDetailsPage .fod-terminal-price { white-space:nowrap; font-weight:600; }
      #foodnatiOrderDetailsPage .fod-terminal-bill-row { display:flex; justify-content:space-between; gap:12px; font-size:14px; margin:0 0 15px; color:#555; }
      #foodnatiOrderDetailsPage .fod-terminal-bill-row span:last-child { color:#222; font-weight:500; }
      #foodnatiOrderDetailsPage .fod-terminal-bill-row.final { border-top:1px solid #eee; padding-top:14px; font-weight:700; color:#171717; margin-bottom:0; }
      #foodnatiOrderDetailsPage .fod-terminal-bill-row.final span:last-child { font-weight:700; }
      #foodnatiOrderDetailsPage .fod-terminal-detail-name { font-weight:600; font-size:14px; margin-bottom:6px; }
      #foodnatiOrderDetailsPage .fod-terminal-detail-text { font-size:13px; color:#666; line-height:1.7; overflow-wrap:anywhere; }
      #foodnatiOrderDetailsPage .fod-terminal-footer { padding:12px 20px calc(12px + env(safe-area-inset-bottom, 0px));
        background:#fff; border-top:1px solid #eee; flex-shrink:0; }
      #foodnatiOrderDetailsPage .fod-terminal-action { width:100%; border:0; border-radius:12px; background:#f65391;
        color:white; font:600 15px inherit; font-family:inherit; font-size:15px; font-weight:600;
        padding:15px; min-height:49px; cursor:pointer; }
    `;
    terminalStyle.textContent += `
      #foodnatiOrderDetailsPage .fod-rating-section{margin:18px 0 20px}
      #foodnatiOrderDetailsPage .fod-rating-section[hidden],#foodnatiOrderDetailsPage .fod-rating-submit-wrap[hidden]{display:none!important}
      #foodnatiOrderDetailsPage .fod-rating-heading{font-size:14px;font-weight:650;color:#222;margin:0 0 8px}
      #foodnatiOrderDetailsPage .fod-rating-food-row{padding:9px 0;border-bottom:1px solid #f4f4f4}
      #foodnatiOrderDetailsPage .fod-rating-food-name{font-size:13px;font-weight:550;color:#333;margin-bottom:5px}
      #foodnatiOrderDetailsPage .fod-rating-stars{display:flex;gap:5px;align-items:center}
      #foodnatiOrderDetailsPage .fod-rating-star{appearance:none;-webkit-appearance:none;border:0;background:none;padding:4px 2px;line-height:1;font-size:29px;color:#d6d6d6;cursor:pointer;transition:color .2s,transform .25s;touch-action:manipulation}
      #foodnatiOrderDetailsPage .fod-rating-star.is-filled{color:#ffb92e}
      #foodnatiOrderDetailsPage .fod-rating-star.fod-rating-burst{filter:drop-shadow(0 0 5px currentColor);animation:fodRatingPop .48s cubic-bezier(.18,1.9,.38,1)}
      #foodnatiOrderDetailsPage .fod-rating-star.is-pop{animation:fodRatingPop .34s cubic-bezier(.2,1.8,.4,1)}
      #foodnatiOrderDetailsPage .fod-rating-star:disabled{cursor:default;opacity:1}
      #foodnatiOrderDetailsPage .fod-rating-submit{width:100%;border:0;border-radius:12px;padding:13px 15px;background:#f65391;color:#fff;font:600 14px Poppins,Arial,sans-serif;cursor:pointer}
      #foodnatiOrderDetailsPage .fod-rating-submit:disabled{opacity:.6;cursor:default}
      #foodnatiOrderDetailsPage .fod-rating-feedback{font-size:12px;text-align:center;margin-top:8px;color:#b33458}
      @keyframes fodRatingPop{0%{transform:scale(.7)}65%{transform:scale(1.3)}100%{transform:scale(1)}}
      @media(prefers-reduced-motion:reduce){#foodnatiOrderDetailsPage .fod-rating-star{transition:none}#foodnatiOrderDetailsPage .fod-rating-star.is-pop{animation:none}}
    `;
    page.appendChild(terminalStyle);

    const terminalScreen = document.createElement('div');
    terminalScreen.className = 'fod-terminal-screen';
    terminalScreen.innerHTML = `
      <div class="fod-terminal-scroll">
        <div class="fod-receipt-section"><div class="fod-receipt-printer">
          <div class="fod-receipt-outer"></div><div class="fod-receipt-inner"></div>
          <div class="fod-receipt-window"><div class="fod-receipt-paper">
            <div class="fod-terminal-heading"><div class="fod-terminal-symbol"><i class="fa-solid fa-check"></i></div><h2 id="fodTerminalTitle">Order Delivered</h2></div>
            <div id="fodReceiptDate"></div><div id="fodReceiptTime" hidden></div>
            <div class="fod-receipt-pop"><img id="fodReceiptPop" alt=""><div class="fod-receipt-pop-line"></div></div>
            <div class="fod-receipt-label">Total</div><div id="fodReceiptAmount"></div>
            <div id="fodReceiptPayment" hidden></div>
          </div></div>
        </div></div>
        <hr class="fod-terminal-dash">
        <h3 class="fod-terminal-section-title">Items You Ordered</h3>
        <div id="fodTerminalItems">
          <div class="fod-terminal-item"><span class="fod-terminal-food-dot"></span><div class="fod-terminal-item-name">Veg Biryani × 1<div class="fod-terminal-item-sub">Foodnati Restaurant</div></div><span class="fod-terminal-price"><span class="fod-currency-symbol">₹</span>180.00</span></div>
          <div class="fod-terminal-item"><span class="fod-terminal-food-dot nonveg"></span><div class="fod-terminal-item-name">Chicken Biryani × 2<div class="fod-terminal-item-sub">Foodnati Restaurant</div></div><span class="fod-terminal-price"><span class="fod-currency-symbol">₹</span>440.00</span></div>
        </div>
        <div class="fod-rating-section" id="fodFoodRatingSection" hidden>
          <h3 class="fod-terminal-section-title">Rate Your Food</h3>
          <div id="fodFoodRatingRows"></div>
        </div>
        <hr class="fod-terminal-dash">
        <h3 class="fod-terminal-section-title">Bill Details</h3>
        <div class="fod-terminal-bill-row"><span>Items Total</span><span id="fodTerminalSubtotal"><span class="fod-currency-symbol">₹</span>620.00</span></div>
        <div class="fod-terminal-bill-row"><span>Delivery Fee</span><span id="fodTerminalDeliveryFee"><span class="fod-currency-symbol">₹</span>0.00</span></div>
        <div class="fod-terminal-bill-row"><span>Government Taxes</span><span id="fodTerminalTaxes"><span class="fod-currency-symbol">₹</span>0.00</span></div>
        <div class="fod-terminal-bill-row final"><span>Final Total</span><span id="fodTerminalFinalTotal"><span class="fod-currency-symbol">₹</span>620.00</span></div>
        <hr class="fod-terminal-dash">
        <h3 class="fod-terminal-section-title">Ordered To</h3>
        <div class="fod-terminal-detail-name" id="fodTerminalCustomerName">Rahul Kumar</div>
        <div class="fod-terminal-detail-text" id="fodTerminalCustomerMobile"></div><div class="fod-terminal-detail-text" id="fodTerminalCustomerAddress"></div>
        <hr class="fod-terminal-dash">
        <h3 class="fod-terminal-section-title">From Restaurant</h3>
        <div class="fod-terminal-detail-name" id="fodTerminalRestaurantName">Restaurant</div>
        <div class="fod-terminal-detail-text" id="fodTerminalRestaurantAddress">Restaurant address unavailable</div>
        <div class="fod-rating-section" id="fodRestaurantRatingSection" hidden>
          <h3 class="fod-rating-heading">Restaurant Rating</h3>
          <div class="fod-rating-stars" data-rating-key="restaurant" aria-label="Restaurant rating"></div>
        </div>
        <div class="fod-rating-section" id="fodDeliveryRatingSection" hidden>
          <h3 class="fod-rating-heading">Delivery Rating</h3>
          <div class="fod-rating-stars" data-rating-key="delivery" aria-label="Delivery partner rating"></div>
        </div>
        <div class="fod-rating-feedback" id="fodRatingFeedback" role="status" aria-live="polite"></div>
      </div>
      <div class="fod-terminal-footer"><button type="button" class="fod-terminal-action">Download Invoice</button></div>
    `;
    page.appendChild(terminalScreen);

    const terminalMoney = value => '₹' + (Number(value) || 0).toFixed(2);
    const terminalSafe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const terminalField = (selector, value) => {
      const el = terminalScreen.querySelector(selector);
      if (!el) return;
      el.textContent = value;
      if (typeof value === 'string' && value.startsWith('₹')) {
        const symbol = document.createElement('span');
        symbol.className = 'fod-currency-symbol';
        symbol.textContent = '₹';
        el.replaceChildren(symbol, document.createTextNode(value.slice(1)));
      }
    };
    let terminalCurrentOrder = null;
    let terminalRequest = 0;
    function terminalRestaurant(order) {
      const items = Array.isArray(order?.items) ? order.items : [];
      return items[0]?.restaurant_name || order?.restaurant_name || trackingObj(order?.restaurant_details).restaurant_name || 'Restaurant';
    }
    async function terminalLoadRestaurant(order, requestId) {
      const items = Array.isArray(order?.items) ? order.items : [];
      const name = terminalRestaurant(order);
      const addressEl = terminalScreen.querySelector('#fodTerminalRestaurantAddress');
      if (!addressEl) return;
      addressEl.textContent = order?.restaurant_address || 'Restaurant address unavailable';
      // Use an already initialized Supabase client; do not expose service-role credentials.
      const client = getClient();
      if (!client || typeof client.from !== 'function') return;
      try {
        let query = client.from('patnersfoodnati').select('restaurant_name,restaurant_address');
        // Restaurant ID column in patnersfoodnati was not confirmed; match known restaurant name.
        if (!name || name === 'Restaurant') return;
        const result = await query.eq('restaurant_name', name).limit(1).maybeSingle();
        if (requestId !== terminalRequest) return;
        if (result.error) { console.warn('Foodnati restaurant lookup:', result.error.message); return; }
        if (!result.data) return;
        if (result.data.restaurant_address) addressEl.textContent = result.data.restaurant_address;
        if (result.data.restaurant_name) terminalField('#fodTerminalRestaurantName', result.data.restaurant_name);
      } catch (err) { console.warn('Foodnati restaurant lookup:', err); }
    }
    // Delivered-only ratings: tapping a star saves that category automatically, once.
    let fodRatingDraft = {};
    let fodRatingOrderKey = '';
    let fodRatingSaving = false;
    let fodRatingQueue = Promise.resolve();
    function fodRatingStored(order) {
      let value = order?.rating;
      if (typeof value === 'string') { try { value = JSON.parse(value); } catch (_) { value = null; } }
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    }
    function fodRatingIdentity(order) {
      const key = window.foodnatiOrderIdColumn || (order?.id != null ? 'id' : order?.order_id != null ? 'order_id' : 'id');
      return {key, value:order?.[key] ?? order?.id ?? order?.order_id};
    }
    function fodRatingValue(stored, key) {
      if (key === 'restaurant') return Number(stored.restaurant?.stars || 0);
      if (key === 'delivery') return Number(stored.delivery_partner?.stars || 0);
      const index = Number(key.slice(5));
      return Number(stored.food_items?.[index]?.stars || 0);
    }
    function fodRatingPaint(container, value, locked) {
      if (!container) return;
      container.replaceChildren();
      const key = container.dataset.ratingKey;
      for (let n = 1; n <= 5; n++) {
        const star = document.createElement('button');
        star.type = 'button';
        star.className = 'fod-rating-star' + (n <= value ? ' is-filled' : '');
        star.textContent = '★'; star.disabled = locked;
        star.setAttribute('aria-label', n + ' star' + (n === 1 ? '' : 's'));
        star.setAttribute('aria-pressed', String(n === value));
        if (!locked) star.addEventListener('click', () => fodRatingChoose(container, n));
        container.appendChild(star);
      }
    }
    function fodRatingChoose(container, value) {
      const order = terminalCurrentOrder;
      const key = container.dataset.ratingKey;
      if (!order || fodRatingDraft[key] || fodRatingValue(fodRatingStored(order), key)) return;
      fodRatingDraft[key] = value; // Lock immediately to prevent duplicate taps.
      fodRatingPaint(container, 0, true);
      const stars = Array.from(container.children);
      const palette = ['#ffb92e','#fb7299','#8c7cf0','#40bfa5','#ff9854'];
      const colors = [...palette].sort(() => Math.random() - .5);
      stars.slice(0, value).forEach((star, index) => {
        setTimeout(() => {
          if (!star.isConnected) return;
          star.classList.add('is-filled','is-pop','fod-rating-burst');
          star.style.color = colors[index % colors.length];
        }, index * 95);
      });
      // Wait for the visible left-to-right fill before committing the rating.
      fodRatingQueue = fodRatingQueue.catch(() => {}).then(async () => {
        await new Promise(resolve => setTimeout(resolve, Math.max(380, value * 95 + 140)));
        await fodRatingSave(key, value, order);
      });
    }
    async function fodRatingSave(key, value, clickedOrder) {
      const feedback = terminalScreen.querySelector('#fodRatingFeedback');
      const client = getClient();
      const identity = fodRatingIdentity(clickedOrder);
      if (!client || identity.value == null) {
        delete fodRatingDraft[key];
        if (feedback) feedback.textContent = 'Could not save rating. Tap again.';
        fodRatingRender(terminalCurrentOrder || clickedOrder, true);
        return;
      }
      fodRatingSaving = true;
      try {
        // Read the latest JSONB first so separately rated sections are preserved.
        const latest = await client.from('foodnati_orders').select('*')
          .eq(identity.key, identity.value).maybeSingle();
        if (latest.error || !latest.data) throw latest.error || Error('Order unavailable');
        const current = latest.data;
        const status = String(current.order_status || '').trim().toLowerCase().replace(/[\s-]+/g,'_');
        if (!['delivered','order_delivered'].includes(status)) throw Error('Order not delivered');
        const rating = {...fodRatingStored(current)};
        if (!fodRatingValue(rating, key)) {
          if (key.startsWith('food_')) {
            const index = Number(key.slice(5));
            const items = Array.isArray(current.items) ? current.items : [];
            if (!items[index]) throw Error('Food item unavailable');
            const foodRatings = Array.isArray(rating.food_items) ? rating.food_items.slice() : [];
            foodRatings[index] = {product_name:items[index].product_name || 'Item', stars:value};
            rating.food_items = foodRatings;
          } else if (key === 'restaurant') {
            rating.restaurant = {name:terminalRestaurant(current), stars:value};
          } else if (key === 'delivery') {
            rating.delivery_partner = {name:current.delivery_name || 'Delivery Partner', stars:value};
          }
          rating.rated_at = new Date().toISOString();
          const saved = await client.from('foodnati_orders').update({rating})
            .eq(identity.key, identity.value)
            .in('order_status',['delivered','order_delivered']).select('*');
          if (saved.error || !saved.data?.length) throw saved.error || Error('Rating not saved');
          terminalCurrentOrder = saved.data[0];
        } else terminalCurrentOrder = current;
        if (liveOrder && String(fodRatingIdentity(liveOrder).value) === String(identity.value)) liveOrder = terminalCurrentOrder;
        delete fodRatingDraft[key];
        if (feedback) feedback.textContent = '';
      } catch (error) {
        console.warn('Foodnati auto rating:', error);
        delete fodRatingDraft[key];
        if (feedback) feedback.textContent = 'Could not save rating. Please tap again.';
      } finally {
        fodRatingSaving = false;
        if (terminalCurrentOrder && String(fodRatingIdentity(terminalCurrentOrder).value) === String(identity.value))
          fodRatingRender(terminalCurrentOrder, true);
      }
    }
    function fodRatingRender(order, delivered) {
      const foodSection = terminalScreen.querySelector('#fodFoodRatingSection');
      const restaurantSection = terminalScreen.querySelector('#fodRestaurantRatingSection');
      const deliverySection = terminalScreen.querySelector('#fodDeliveryRatingSection');
      foodSection.hidden = restaurantSection.hidden = deliverySection.hidden = !delivered;
      if (!delivered) return;
      const identity = fodRatingIdentity(order);
      const orderKey = String(identity.key) + ':' + String(identity.value);
      if (fodRatingOrderKey !== orderKey) { fodRatingOrderKey = orderKey; fodRatingDraft = {}; }
      const stored = fodRatingStored(order);
      const items = Array.isArray(order.items) ? order.items : [];
      const rows = terminalScreen.querySelector('#fodFoodRatingRows');
      rows.replaceChildren();
      items.forEach((item, index) => {
        const key = 'food_' + index;
        const row = document.createElement('div'); row.className = 'fod-rating-food-row';
        const name = document.createElement('div'); name.className = 'fod-rating-food-name';
        name.textContent = item.product_name || 'Item ' + (index + 1);
        const stars = document.createElement('div'); stars.className = 'fod-rating-stars'; stars.dataset.ratingKey = key;
        const saved = fodRatingValue(stored, key);
        fodRatingPaint(stars, saved || fodRatingDraft[key] || 0, !!saved || !!fodRatingDraft[key]);
        row.append(name, stars); rows.appendChild(row);
      });
      foodSection.hidden = !items.length;
      for (const key of ['restaurant','delivery']) {
        const saved = fodRatingValue(stored, key);
        fodRatingPaint(terminalScreen.querySelector('[data-rating-key="' + key + '"]'),
          saved || fodRatingDraft[key] || 0, !!saved || !!fodRatingDraft[key]);
      }
    }
    function showTerminalPreview(order) {
      const status = String(order?.order_status || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
      const cancelled = ['cancelled', 'canceled', 'order_cancelled', 'order_canceled'].includes(status);
      const delivered = ['delivered', 'order_delivered'].includes(status);
      page.classList.toggle('fod-terminal-mode', delivered || cancelled);
      page.classList.toggle('fod-receipt-cancelled', cancelled);
      terminalRequest++;
      if (!delivered && !cancelled) { terminalCurrentOrder = null; return false; }
      terminalCurrentOrder = order;
      terminalScreen.classList.toggle('is-cancelled', cancelled);
      terminalField('#fodTerminalTitle', cancelled ? 'Order Cancelled' : 'Order Delivered');
      terminalScreen.querySelector('#fodReceiptPop').src = cancelled ? 'pop2.png' : 'pop.png';
      terminalScreen.querySelector('.fod-terminal-symbol').innerHTML = cancelled
        ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-check"></i>';
      terminalScreen.querySelector('.fod-terminal-action').textContent = cancelled ? 'Reorder' : 'Download Invoice';
      const items = Array.isArray(order?.items) ? order.items : [];
      terminalScreen.querySelector('#fodTerminalItems').innerHTML = items.length ? items.map(item => {
        const nonveg = String(item.veg_or_nonveg || '').trim().toLowerCase() === 'no';
        const qty = Number(item.quantity) || 1;
        const price = item.line_total ?? ((Number(item.unit_price) || 0) * qty);
        return '<div class="fod-terminal-item"><span class="fod-terminal-food-dot ' + (nonveg ? 'nonveg' : '') + '"></span>' +
          '<div class="fod-terminal-item-name">' + terminalSafe(item.product_name || 'Item') + ' × ' + qty +
          '<div class="fod-terminal-item-sub">' + terminalSafe(item.restaurant_name || terminalRestaurant(order)) + '</div></div>' +
          '<span class="fod-terminal-price"><span class="fod-currency-symbol">₹</span>' + terminalMoney(price).slice(1) + '</span></div>';
      }).join('') : '<div class="fod-terminal-detail-text">No items available</div>';
      const bill = order?.bill_details || {};
      const sum = items.reduce((total, item) => total + (Number(item.line_total) || 0), 0);
      terminalField('#fodTerminalSubtotal', terminalMoney(bill.subtotal ?? sum));
      terminalField('#fodTerminalDeliveryFee', terminalMoney(bill.delivery_charge));
      const terminalDelivery = terminalScreen.querySelector('#fodTerminalDeliveryFee');
      if (terminalDelivery && Number(bill.delivery_charge ?? 0) === 0) {
        const original = Number(bill.delivery_original_charge ?? 0);
        terminalDelivery.innerHTML = (original > 0 ? '<span style="text-decoration:line-through;color:#999;margin-right:7px">' + terminalMoney(original).replace('₹', '<span class="fod-currency-symbol">₹</span>') + '</span>' : '') + '<span style="color:#168b42;font-weight:700">FREE</span>';
      }
      terminalField('#fodTerminalTaxes', terminalMoney(bill.gst));
      terminalField('#fodTerminalFinalTotal', terminalMoney(bill.final_total ?? order?.total_amount ?? sum));
      terminalField('#fodReceiptAmount', terminalMoney(bill.final_total ?? order?.total_amount ?? sum));
      const receiptDate = new Date(order.created_at || order.placed_at || '');
      const validDate = Number.isFinite(receiptDate.getTime());
      terminalField('#fodReceiptDate', validDate ? receiptDate.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}) + ', ' + receiptDate.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true}).toUpperCase() : '');
      terminalField('#fodReceiptTime', validDate ? 'Time: ' + receiptDate.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) : '');
      const paymentDetails = trackingObj(order.payment_details);
      const payment = String(paymentDetails.method ?? order.payment_method ?? order.payment_mode ?? bill.payment_method ?? '').trim();
      const paymentKey = payment.toLowerCase().replace(/[\s-]+/g, '_');
      const paymentLabel = /^(cod|cash|cash_on_delivery)$/.test(paymentKey) ? 'Cash on Delivery'
        : paymentKey === 'not_selected' ? 'Not selected'
        : paymentKey === 'upi' ? 'UPI Payment'
        : payment || 'Not available';
      terminalField('#fodReceiptPayment', paymentLabel);

      const loc = order?.delivery_location || {};
      terminalField('#fodTerminalCustomerName', loc.recipient_name || order?.customer_name || 'Customer');
      terminalField('#fodTerminalCustomerMobile', loc.recipient_phone || order?.mobile_number || '');
      terminalField('#fodTerminalCustomerAddress', loc.address || 'Address unavailable');
      terminalField('#fodTerminalRestaurantName', terminalRestaurant(order));
      terminalLoadRestaurant(order, terminalRequest);
      fodRatingRender(order, delivered);
      terminalScreen.querySelector('.fod-terminal-scroll').scrollTop = 0;
      return true;
    }
    function positionTerminalScreen() {
      const header = page.querySelector('.fod-header');
      if (!header) return;
      const offset = Math.max(0, header.getBoundingClientRect().bottom - page.getBoundingClientRect().top);
      page.style.setProperty('--fod-terminal-top', offset + 'px');
    }
    // Invoice uses real order fields and restaurant FSSAI from patnersfoodnati.
    const fodInvoiceTemplateBase64 = 'PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImVuIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xLjAiPgoKPHRpdGxlPkZvb2RuYXRpIHwgRm9vZCBPcmRlciBSZWNlaXB0PC90aXRsZT4KCjxsaW5rCiAgaHJlZj0iaHR0cHM6Ly9mb250cy5nb29nbGVhcGlzLmNvbS9jc3MyP2ZhbWlseT1GcmVkb2thOndnaHRANDAwOzUwMDs2MDA7NzAwJmZhbWlseT1OdW5pdG8rU2Fuczp3Z2h0QDQwMDs1MDA7NjAwOzcwMCZkaXNwbGF5PXN3YXAiCiAgcmVsPSJzdHlsZXNoZWV0Igo+Cgo8c3R5bGU+CiogewogIGJveC1zaXppbmc6IGJvcmRlci1ib3g7Cn0KCmJvZHkgewogIG1hcmdpbjogMDsKICBiYWNrZ3JvdW5kOiAjZWVlOwogIGNvbG9yOiAjMjIyOwogIGZvbnQ6IDEycHggJ051bml0byBTYW5zJywgQXJpYWwsIHNhbnMtc2VyaWY7Cn0KCi50b29sYmFyIHsKICBtYXgtd2lkdGg6IDkwMHB4OwogIG1hcmdpbjogMjBweCBhdXRvOwogIGRpc3BsYXk6IGZsZXg7CiAganVzdGlmeS1jb250ZW50OiBmbGV4LWVuZDsKICBnYXA6IDEwcHg7CiAgcGFkZGluZzogMCAxMnB4Owp9CgoudG9vbGJhciBidXR0b24gewogIGJhY2tncm91bmQ6ICNmZmY7CiAgY29sb3I6ICMyMjI7CiAgYm9yZGVyOiAxcHggc29saWQgIzIyMjsKICBwYWRkaW5nOiAxMnB4IDE4cHg7CiAgYm9yZGVyLXJhZGl1czogNXB4OwogIGN1cnNvcjogcG9pbnRlcjsKfQoKLnRvb2xiYXIgLnByaW1hcnkgewogIGJhY2tncm91bmQ6ICMyMjI7CiAgY29sb3I6ICNmZmY7Cn0KCi5pbnZvaWNlIHsKICB3aWR0aDogMjEwbW07CiAgbWluLWhlaWdodDogMjk3bW07CiAgbWFyZ2luOiAwIGF1dG8gMjVweDsKICBwYWRkaW5nOiAxOG1tIDEzbW0gMTRtbTsKICBiYWNrZ3JvdW5kOiAjZmZmOwogIGRpc3BsYXk6IGZsZXg7CiAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjsKICBib3gtc2hhZG93OiAwIDJweCAxMnB4ICMwMDAwMDAxMjsKfQoKaDEgewogIGZvbnQtZmFtaWx5OiAnTnVuaXRvIFNhbnMnLCBBcmlhbCwgc2Fucy1zZXJpZjsKICBmb250LXNpemU6IDE5cHg7CiAgZm9udC13ZWlnaHQ6IDYwMDsKICBtYXJnaW46IDAgMCAzMHB4Owp9CgouZm9vZG5hdGktYnJhbmQgewogIGZvbnQtZmFtaWx5OiAnRnJlZG9rYScsIHNhbnMtc2VyaWY7CiAgZm9udC13ZWlnaHQ6IDYwMDsKICBjb2xvcjogI2YwNDQ5MTsKfQoKLm9yZGVyLWRldGFpbHMsCi5pdGVtcywKLmJpbGwtc3VtbWFyeSB7CiAgd2lkdGg6IDEwMCU7CiAgYm9yZGVyLWNvbGxhcHNlOiBjb2xsYXBzZTsKfQoKLm9yZGVyLWRldGFpbHMgewogIG1hcmdpbi1ib3R0b206IDI4cHg7Cn0KCi5vcmRlci1kZXRhaWxzIHRkIHsKICBwYWRkaW5nOiA1cHggMDsKICB2ZXJ0aWNhbC1hbGlnbjogdG9wOwogIGxpbmUtaGVpZ2h0OiAxLjU7Cn0KCi5vcmRlci1kZXRhaWxzIHRkOmZpcnN0LWNoaWxkIHsKICB3aWR0aDogMTg1cHg7Cn0KCi5pdGVtcyB0aCB7CiAgcGFkZGluZzogMTFweCA1cHg7CiAgdGV4dC1hbGlnbjogbGVmdDsKICBib3JkZXItYm90dG9tOiAxcHggc29saWQgI2RkZDsKfQoKLml0ZW1zIHRkIHsKICBwYWRkaW5nOiAxNHB4IDVweDsKfQoKLml0ZW1zIHRoOm5vdCg6Zmlyc3QtY2hpbGQpLAouaXRlbXMgdGQ6bm90KDpmaXJzdC1jaGlsZCkgewogIHRleHQtYWxpZ246IHJpZ2h0Owp9CgouaXRlbXMgdGg6Zmlyc3QtY2hpbGQgewogIHdpZHRoOiA1MyU7Cn0KCi5iaWxsLXN1bW1hcnkgewogIG1hcmdpbi10b3A6IDEwcHg7Cn0KCi5iaWxsLXN1bW1hcnkgdGQgewogIHBhZGRpbmc6IDdweCA1cHg7CiAgZm9udC1zaXplOiAxMC41cHg7CiAgZm9udC13ZWlnaHQ6IDUwMDsKICBsZXR0ZXItc3BhY2luZzogMDsKfQoKLmJpbGwtc3VtbWFyeSB0ZDpmaXJzdC1jaGlsZCB7CiAgdGV4dC1hbGlnbjogcmlnaHQ7Cn0KCi5iaWxsLXN1bW1hcnkgdGQ6bGFzdC1jaGlsZCB7CiAgd2lkdGg6IDk1cHg7CiAgdGV4dC1hbGlnbjogcmlnaHQ7Cn0KCi50b3RhbC1yb3cgdGQgewogIGJvcmRlci10b3A6IDFweCBzb2xpZCAjZGRkOwogIGZvbnQtd2VpZ2h0OiBib2xkOwogIGZvbnQtc2l6ZTogMTRweDsKICBwYWRkaW5nLXRvcDogMTNweDsKfQoKLmJvdHRvbS1zZWN0aW9uIHsKICBtYXJnaW4tdG9wOiBhdXRvOwogIHBhZGRpbmctdG9wOiAzNXB4Owp9CgoudGVybXMtdGl0bGUgewogIGZvbnQtd2VpZ2h0OiBib2xkOwogIG1hcmdpbi1ib3R0b206IDEwcHg7Cn0KCi50ZXJtcyB7CiAgZm9udC1zaXplOiA5LjVweDsKICBsaW5lLWhlaWdodDogMS42Owp9CgoudGVybXMgb2wgewogIHBhZGRpbmctbGVmdDogMTVweDsKICBtYXJnaW46IDA7Cn0KCi50ZXJtcyBsaSB7CiAgbWFyZ2luLWJvdHRvbTogNnB4Owp9CgouaW52b2ljZS1mb29kLWRvdCB7IGRpc3BsYXk6aW5saW5lLWJsb2NrOyB3aWR0aDoxMXB4OyBoZWlnaHQ6MTFweDsgYm9yZGVyOjEuNXB4IHNvbGlkICMxNjhiNDI7IGJvcmRlci1yYWRpdXM6MnB4OyBtYXJnaW4tcmlnaHQ6N3B4OyB2ZXJ0aWNhbC1hbGlnbjptaWRkbGU7IHBvc2l0aW9uOnJlbGF0aXZlOyB9Ci5pbnZvaWNlLWZvb2QtZG90OjphZnRlciB7IGNvbnRlbnQ6Jyc7IHBvc2l0aW9uOmFic29sdXRlOyB3aWR0aDo1cHg7IGhlaWdodDo1cHg7IGJvcmRlci1yYWRpdXM6NTAlOyBiYWNrZ3JvdW5kOiMxNjhiNDI7IHRvcDoxLjVweDsgbGVmdDoxLjVweDsgfQouaW52b2ljZS1mb29kLWRvdC5ub252ZWcgeyBib3JkZXItY29sb3I6I2QxMmQzNzsgfQouaW52b2ljZS1mb29kLWRvdC5ub252ZWc6OmFmdGVyIHsgYmFja2dyb3VuZDojZDEyZDM3OyB9CgoubGljZW5zZS1zZWN0aW9uIHsKICBkaXNwbGF5OiBmbGV4OwogIGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjsKICBnYXA6IDIwcHg7CiAgbWFyZ2luLXRvcDogMzVweDsKfQoKLmxpY2Vuc2UtYm94IHsKICB3aWR0aDogNDglOwp9CgoubGljZW5zZS1zZWN0aW9uLm9ubHktcmlnaHQgeyBqdXN0aWZ5LWNvbnRlbnQ6IGZsZXgtZW5kOyB9CgoubGljZW5zZS1ib3gucmlnaHQgewogIHRleHQtYWxpZ246IHJpZ2h0Owp9CgoubGljZW5zZS1ib3ggaDMgewogIG1hcmdpbjogMCAwIDEwcHg7CiAgZm9udC1zaXplOiAxNHB4Owp9CgoubGljZW5zZS1ib3gucmlnaHQgaDMgewogIGZvbnQtZmFtaWx5OiAnRnJlZG9rYScsIHNhbnMtc2VyaWY7CiAgZm9udC1zaXplOiAxNnB4OwogIGZvbnQtd2VpZ2h0OiA2MDA7Cn0KCi5mc3NhaS1sb2dvIHsKICBkaXNwbGF5OiBibG9jazsKICB3aWR0aDogMTA1cHg7CiAgaGVpZ2h0OiA0OHB4OwogIG9iamVjdC1maXQ6IGNvbnRhaW47CiAgb2JqZWN0LXBvc2l0aW9uOiBsZWZ0IGNlbnRlcjsKICBtYXJnaW46IDhweCAwOwp9CgoubGljZW5zZS1ib3gucmlnaHQgLmZzc2FpLWxvZ28gewogIG1hcmdpbi1sZWZ0OiBhdXRvOwogIG9iamVjdC1wb3NpdGlvbjogcmlnaHQgY2VudGVyOwp9CgoubGljZW5zZS1ib3ggcCB7CiAgbWFyZ2luOiA1cHggMDsKICBmb250LXNpemU6IDExcHg7Cn0KCi5zYW1wbGUtbm90ZSB7CiAgYm9yZGVyLXRvcDogMXB4IHNvbGlkICNkZGQ7CiAgbWFyZ2luLXRvcDogMjBweDsKICBwYWRkaW5nLXRvcDogMTBweDsKICBmb250LXNpemU6IDlweDsKICBjb2xvcjogIzY2NjsKICB0ZXh0LWFsaWduOiBjZW50ZXI7Cn0KCkBtZWRpYSBzY3JlZW4gYW5kIChtYXgtd2lkdGg6IDg1MHB4KSB7CiAgLmludm9pY2UgewogICAgd2lkdGg6IDEwMCU7CiAgICBtaW4taGVpZ2h0OiAxMDB2aDsKICAgIHBhZGRpbmc6IDI1cHggMTZweDsKICB9CgogIC5vcmRlci1kZXRhaWxzIHRkOmZpcnN0LWNoaWxkIHsKICAgIHdpZHRoOiAxMzVweDsKICB9CgogIC5pdGVtcyB0aDpmaXJzdC1jaGlsZCB7CiAgICB3aWR0aDogNDUlOwogIH0KCiAgLmJvdHRvbS1zZWN0aW9uIHsKICAgIG1hcmdpbi10b3A6IDUwcHg7CiAgfQp9CgpAcGFnZSB7CiAgc2l6ZTogQTQ7CiAgbWFyZ2luOiAwOwp9CgpAbWVkaWEgcHJpbnQgewogIGh0bWwsIGJvZHkgewogICAgbWFyZ2luOiAwOwogICAgYmFja2dyb3VuZDogd2hpdGU7CiAgICAtd2Via2l0LXByaW50LWNvbG9yLWFkanVzdDogZXhhY3Q7CiAgICBwcmludC1jb2xvci1hZGp1c3Q6IGV4YWN0OwogIH0KCiAgLnRvb2xiYXIgewogICAgZGlzcGxheTogbm9uZTsKICB9CgogIC5pbnZvaWNlIHsKICAgIHdpZHRoOiAyMTBtbTsKICAgIG1pbi1oZWlnaHQ6IDI5N21tOwogICAgaGVpZ2h0OiAyOTdtbTsKICAgIG1hcmdpbjogMDsKICAgIHBhZGRpbmc6IDE4bW0gMTNtbSAxNG1tOwogICAgYm94LXNoYWRvdzogbm9uZTsKICB9CgogIC5ib3R0b20tc2VjdGlvbiwKICAubGljZW5zZS1zZWN0aW9uIHsKICAgIGJyZWFrLWluc2lkZTogYXZvaWQ7CiAgfQp9Cjwvc3R5bGU+CjwvaGVhZD4KCjxib2R5PgoKPGRpdiBjbGFzcz0idG9vbGJhciI+CiAgPGJ1dHRvbiBvbmNsaWNrPSJ3aW5kb3cucHJpbnQoKSI+CiAgICBQcmludCBJbnZvaWNlCiAgPC9idXR0b24+CgogIDxidXR0b24gY2xhc3M9InByaW1hcnkiIG9uY2xpY2s9ImRvd25sb2FkUERGKCkiPgogICAgRG93bmxvYWQgUERGCiAgPC9idXR0b24+CjwvZGl2PgoKPG1haW4gY2xhc3M9Imludm9pY2UiPgoKPGgxPgogIDxzcGFuIGNsYXNzPSJmb29kbmF0aS1icmFuZCI+Rm9vZG5hdGk8L3NwYW4+CiAgRm9vZCBPcmRlcjogU3VtbWFyeSBhbmQgUmVjZWlwdAo8L2gxPgoKPHRhYmxlIGNsYXNzPSJvcmRlci1kZXRhaWxzIj4KICA8dHI+CiAgICA8dGQ+T3JkZXIgSUQ6PC90ZD4KICAgIDx0ZCBpZD0ib3JkZXJJZCI+PC90ZD4KICA8L3RyPgogIDx0cj4KICAgIDx0ZD5PcmRlciBUaW1lOjwvdGQ+CiAgICA8dGQgaWQ9Im9yZGVyVGltZSI+PC90ZD4KICA8L3RyPgogIDx0cj4KICAgIDx0ZD5DdXN0b21lciBOYW1lOjwvdGQ+CiAgICA8dGQgaWQ9ImN1c3RvbWVyTmFtZSI+PC90ZD4KICA8L3RyPgogIDx0cj4KICAgIDx0ZD5EZWxpdmVyeSBBZGRyZXNzOjwvdGQ+CiAgICA8dGQgaWQ9ImRlbGl2ZXJ5QWRkcmVzcyI+PC90ZD4KICA8L3RyPgogIDx0cj4KICAgIDx0ZD5SZXN0YXVyYW50IE5hbWU6PC90ZD4KICAgIDx0ZCBpZD0icmVzdGF1cmFudE5hbWUiPjwvdGQ+CiAgPC90cj4KICA8dHI+CiAgICA8dGQ+UmVzdGF1cmFudCBBZGRyZXNzOjwvdGQ+CiAgICA8dGQgaWQ9InJlc3RhdXJhbnRBZGRyZXNzIj48L3RkPgogIDwvdHI+CiAgPHRyPgogICAgPHRkPkRlbGl2ZXJ5IHBhcnRuZXIncyBOYW1lOjwvdGQ+CiAgICA8dGQgaWQ9ImRlbGl2ZXJ5UGFydG5lciI+PC90ZD4KICA8L3RyPgo8L3RhYmxlPgoKPHRhYmxlIGNsYXNzPSJpdGVtcyI+CiAgPHRoZWFkPgogICAgPHRyPgogICAgICA8dGg+SXRlbTwvdGg+CiAgICAgIDx0aD5RdWFudGl0eTwvdGg+CiAgICAgIDx0aD5Vbml0IFByaWNlPC90aD4KICAgICAgPHRoPlRvdGFsIFByaWNlPC90aD4KICAgIDwvdHI+CiAgPC90aGVhZD4KICA8dGJvZHkgaWQ9Iml0ZW1zQm9keSI+PC90Ym9keT4KPC90YWJsZT4KCjx0YWJsZSBjbGFzcz0iYmlsbC1zdW1tYXJ5Ij4KICA8dGJvZHkgaWQ9ImJpbGxCb2R5Ij48L3Rib2R5Pgo8L3RhYmxlPgoKPGRpdiBjbGFzcz0iYm90dG9tLXNlY3Rpb24iPgoKICA8ZGl2IGNsYXNzPSJ0ZXJtcy10aXRsZSI+CiAgICBUZXJtcyAmYW1wOyBDb25kaXRpb25zIChodHRwczovL2Zvb2RuYXRpLmNvbS90ZXJtKToKICA8L2Rpdj4KCiAgPGRpdiBjbGFzcz0idGVybXMiPgogICAgPG9sPgogICAgICA8bGk+CiAgICAgICAgRm9vZG5hdGkgcHJvdmlkZXMgYW4gb25saW5lIHBsYXRmb3JtIGZvciBwbGFjaW5nCiAgICAgICAgZm9vZCBvcmRlcnMgd2l0aCBwYXJ0aWNpcGF0aW5nIHJlc3RhdXJhbnRzLgogICAgICAgIFJlc3RhdXJhbnQgcGFydG5lcnMgYXJlIHJlc3BvbnNpYmxlIGZvciBwcmVwYXJpbmcKICAgICAgICBmb29kIGFuZCBpc3N1aW5nIGFwcGxpY2FibGUgZm9vZCB0YXggaW52b2ljZXMuCiAgICAgIDwvbGk+CgogICAgICA8bGk+CiAgICAgICAgRGVsaXZlcnkgY2hhcmdlcywgcGxhdGZvcm0gZmVlcywgZGlzY291bnRzIGFuZAogICAgICAgIGFwcGxpY2FibGUgdGF4ZXMgYXJlIGRpc3BsYXllZCBpbiB0aGUgb3JkZXIgc3VtbWFyeS4KICAgICAgPC9saT4KCiAgICAgIDxsaT4KICAgICAgICBGb3Igb3JkZXItcmVsYXRlZCBhc3Npc3RhbmNlLCBjdXN0b21lcnMgY2FuIHVzZQogICAgICAgIHRoZSBzdXBwb3J0IGNoYW5uZWxzIGF2YWlsYWJsZSBvbiB3d3cuZm9vZG5hdGkuY29tLgogICAgICA8L2xpPgoKICAgICAgPGxpPgogICAgICAgIEZTU0FJIGxpY2Vuc2UgZGV0YWlscyBjYW4gYmUgdmVyaWZpZWQgdGhyb3VnaAogICAgICAgIGh0dHBzOi8vZm9zY29zLmZzc2FpLmdvdi5pbi8uCiAgICAgIDwvbGk+CgogICAgICA8bGk+CiAgICAgICAgTmV2ZXIgc2hhcmUgY29uZmlkZW50aWFsIGJhbmtpbmcgaW5mb3JtYXRpb24KICAgICAgICBpbmNsdWRpbmcgVVBJIFBJTiwgT1RQIG9yIENWVi4KICAgICAgPC9saT4KCiAgICAgIDxsaT4KICAgICAgICBGb29kIHNhZmV0eSBjb21wbGFpbnRzIGNhbiBiZSBzdWJtaXR0ZWQgdGhyb3VnaAogICAgICAgIHRoZSBvZmZpY2lhbCBGU1NBSSBGb29kIFNhZmV0eSBDb25uZWN0IHNlcnZpY2UuCiAgICAgIDwvbGk+CiAgICA8L29sPgogIDwvZGl2PgoKICA8ZGl2IGNsYXNzPSJsaWNlbnNlLXNlY3Rpb24iPgoKICAgIDxkaXYgY2xhc3M9ImxpY2Vuc2UtYm94Ij4KICAgICAgPGgzIGlkPSJyZXN0YXVyYW50Rm9vdGVyIj48L2gzPgoKICAgICAgPGltZwogICAgICAgIGNsYXNzPSJmc3NhaS1sb2dvIgogICAgICAgIHNyYz0iZnNzYWkucG5nIgogICAgICAgIGFsdD0iRlNTQUkgTG9nbyIKICAgICAgPgoKICAgICAgPHA+UmVzdGF1cmFudCBGU1NBSSBMaWNlbnNlPC9wPgogICAgICA8cD4KICAgICAgICBMaWMuIE5vLgogICAgICAgIDxzdHJvbmcgaWQ9InJlc3RhdXJhbnRGc3NhaSI+PC9zdHJvbmc+CiAgICAgIDwvcD4KICAgIDwvZGl2PgoKICAgIDxkaXYgY2xhc3M9ImxpY2Vuc2UtYm94IHJpZ2h0Ij4KICAgICAgPGgzPkZPT0ROQVRJPC9oMz4KCiAgICAgIDxpbWcKICAgICAgICBjbGFzcz0iZnNzYWktbG9nbyIKICAgICAgICBzcmM9ImZzc2FpLnBuZyIKICAgICAgICBhbHQ9IkZTU0FJIExvZ28iCiAgICAgID4KCiAgICAgIDxwPkZvb2RuYXRpIEZTU0FJIExpY2Vuc2U8L3A+CiAgICAgIDxwPgogICAgICAgIExpYy4gTm8uCiAgICAgICAgPHN0cm9uZyBpZD0iZm9vZG5hdGlGc3NhaSI+PC9zdHJvbmc+CiAgICAgIDwvcD4KICAgIDwvZGl2PgoKICA8L2Rpdj4KCiAgPGRpdiBjbGFzcz0ic2FtcGxlLW5vdGUiPgogICAgU0FNUExFIFJFQ0VJUFQg4oCUIERFTU9OU1RSQVRJT04gT05MWS4KICAgIE5PVCBBIFZBTElEIFRBWCBJTlZPSUNFLgogICAgRlNTQUkgTElDRU5TRSBERVRBSUxTIE5PVCBJTkRFUEVOREVOVExZIFZFUklGSUVELgogIDwvZGl2PgoKPC9kaXY+CjwvbWFpbj4KCjxzY3JpcHQ+CmNvbnN0IGludm9pY2VEYXRhID0gd2luZG93Ll9fRk9PRE5BVElfSU5WT0lDRV9EQVRBX18gfHwge307Cgpjb25zdCBydXBlZXMgPSB2YWx1ZSA9PgogICLigrkiICsgTnVtYmVyKHZhbHVlKS50b0ZpeGVkKDIpOwoKZnVuY3Rpb24gc2V0VGV4dChpZCwgdmFsdWUpIHsKICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZChpZCkudGV4dENvbnRlbnQgPSB2YWx1ZTsKfQoKZnVuY3Rpb24gcmVuZGVySW52b2ljZSgpIHsKICBzZXRUZXh0KCJvcmRlcklkIiwgaW52b2ljZURhdGEub3JkZXJJZCAhPSBudWxsICYmIFN0cmluZyhpbnZvaWNlRGF0YS5vcmRlcklkKS50cmltKCkgPyBTdHJpbmcoaW52b2ljZURhdGEub3JkZXJJZCkgOiAi4oCUIik7CiAgc2V0VGV4dCgib3JkZXJUaW1lIiwgaW52b2ljZURhdGEub3JkZXJUaW1lIHx8ICIiKTsKICBpZiAoIWludm9pY2VEYXRhLm9yZGVyVGltZSkgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoIm9yZGVyVGltZSIpLmNsb3Nlc3QoInRyIikuc3R5bGUuZGlzcGxheT0ibm9uZSI7CiAgc2V0VGV4dCgiY3VzdG9tZXJOYW1lIiwgaW52b2ljZURhdGEuY3VzdG9tZXJOYW1lIHx8ICIiKTsKICBpZiAoIWludm9pY2VEYXRhLmN1c3RvbWVyTmFtZSkgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoImN1c3RvbWVyTmFtZSIpLmNsb3Nlc3QoInRyIikuc3R5bGUuZGlzcGxheT0ibm9uZSI7CiAgc2V0VGV4dCgiZGVsaXZlcnlBZGRyZXNzIiwgaW52b2ljZURhdGEuZGVsaXZlcnlBZGRyZXNzIHx8ICIiKTsKICBpZiAoIWludm9pY2VEYXRhLmRlbGl2ZXJ5QWRkcmVzcykgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoImRlbGl2ZXJ5QWRkcmVzcyIpLmNsb3Nlc3QoInRyIikuc3R5bGUuZGlzcGxheT0ibm9uZSI7CiAgc2V0VGV4dCgicmVzdGF1cmFudE5hbWUiLCBpbnZvaWNlRGF0YS5yZXN0YXVyYW50TmFtZSB8fCAiIik7CiAgaWYgKCFpbnZvaWNlRGF0YS5yZXN0YXVyYW50TmFtZSkgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoInJlc3RhdXJhbnROYW1lIikuY2xvc2VzdCgidHIiKS5zdHlsZS5kaXNwbGF5PSJub25lIjsKICBzZXRUZXh0KCJyZXN0YXVyYW50QWRkcmVzcyIsIGludm9pY2VEYXRhLnJlc3RhdXJhbnRBZGRyZXNzIHx8ICIiKTsKICBpZiAoIWludm9pY2VEYXRhLnJlc3RhdXJhbnRBZGRyZXNzKSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgicmVzdGF1cmFudEFkZHJlc3MiKS5jbG9zZXN0KCJ0ciIpLnN0eWxlLmRpc3BsYXk9Im5vbmUiOwogIHNldFRleHQoImRlbGl2ZXJ5UGFydG5lciIsIGludm9pY2VEYXRhLmRlbGl2ZXJ5UGFydG5lciB8fCAiIik7CiAgaWYgKCFpbnZvaWNlRGF0YS5kZWxpdmVyeVBhcnRuZXIpIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCJkZWxpdmVyeVBhcnRuZXIiKS5jbG9zZXN0KCJ0ciIpLnN0eWxlLmRpc3BsYXk9Im5vbmUiOwogIHNldFRleHQoInJlc3RhdXJhbnRGb290ZXIiLCBpbnZvaWNlRGF0YS5yZXN0YXVyYW50TmFtZSk7CiAgc2V0VGV4dCgicmVzdGF1cmFudEZzc2FpIiwgaW52b2ljZURhdGEucmVzdGF1cmFudEZzc2FpKTsKICBzZXRUZXh0KCJmb29kbmF0aUZzc2FpIiwgaW52b2ljZURhdGEuZm9vZG5hdGlGc3NhaSB8fCAiIik7CiAgY29uc3QgcmVzdGF1cmFudExpY2Vuc2UgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcubGljZW5zZS1ib3g6bm90KC5yaWdodCknKTsKICBjb25zdCBmb29kbmF0aUxpY2Vuc2UgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcubGljZW5zZS1ib3gucmlnaHQnKTsKICBpZiAoIWludm9pY2VEYXRhLnJlc3RhdXJhbnRGc3NhaSkgeyByZXN0YXVyYW50TGljZW5zZS5zdHlsZS5kaXNwbGF5PSdub25lJzsgZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLmxpY2Vuc2Utc2VjdGlvbicpLmNsYXNzTGlzdC5hZGQoJ29ubHktcmlnaHQnKTsgfQogIGlmICghaW52b2ljZURhdGEuZm9vZG5hdGlGc3NhaSkgewogICAgZm9vZG5hdGlMaWNlbnNlLnF1ZXJ5U2VsZWN0b3IoJy5mc3NhaS1sb2dvJykuc3R5bGUuZGlzcGxheT0nbm9uZSc7CiAgICBmb29kbmF0aUxpY2Vuc2UucXVlcnlTZWxlY3RvckFsbCgncCcpLmZvckVhY2goZWw9PmVsLnN0eWxlLmRpc3BsYXk9J25vbmUnKTsKICB9CiAgZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLnNhbXBsZS1ub3RlJykucmVtb3ZlKCk7CgogIGNvbnN0IGl0ZW1zQm9keSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCJpdGVtc0JvZHkiKTsKICBpdGVtc0JvZHkuaW5uZXJIVE1MID0gIiI7CgogIGxldCBzdWJ0b3RhbCA9IDA7CgogIGludm9pY2VEYXRhLml0ZW1zLmZvckVhY2goaXRlbSA9PiB7CiAgICBjb25zdCB0b3RhbCA9IGl0ZW0ucXVhbnRpdHkgKiBpdGVtLnByaWNlOwogICAgc3VidG90YWwgKz0gdG90YWw7CgogICAgY29uc3Qgcm93ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgidHIiKTsKCiAgICBbCiAgICAgIGl0ZW0ubmFtZSwKICAgICAgaXRlbS5xdWFudGl0eSwKICAgICAgcnVwZWVzKGl0ZW0ucHJpY2UpLAogICAgICBydXBlZXModG90YWwpCiAgICBdLmZvckVhY2godmFsdWUgPT4gewogICAgICBjb25zdCBjZWxsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgidGQiKTsKICAgICAgY2VsbC50ZXh0Q29udGVudCA9IHZhbHVlOwogICAgICBpZiAocm93LmNoaWxkcmVuLmxlbmd0aCA9PT0gMCkgewogICAgICAgIGNvbnN0IGRpZXQgPSBTdHJpbmcoaXRlbS52ZWdfb3Jfbm9udmVnID8/IGl0ZW0udmVnT3JOb252ZWcgPz8gJycpLnRyaW0oKS50b0xvd2VyQ2FzZSgpOwogICAgICAgIGlmIChkaWV0ID09PSAneWVzJyB8fCBkaWV0ID09PSAnbm8nIHx8IGRpZXQgPT09ICd2ZWcnIHx8IGRpZXQgPT09ICdub252ZWcnIHx8IGRpZXQgPT09ICdub24tdmVnJyB8fCBkaWV0ID09PSAndmVnZXRhcmlhbicgfHwgZGlldCA9PT0gJ25vbiB2ZWdldGFyaWFuJykgewogICAgICAgICAgY29uc3QgZG90ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnc3BhbicpOwogICAgICAgICAgZG90LmNsYXNzTmFtZSA9ICdpbnZvaWNlLWZvb2QtZG90ICcgKyAoWydubycsJ25vbnZlZycsJ25vbi12ZWcnLCdub24gdmVnZXRhcmlhbiddLmluY2x1ZGVzKGRpZXQpID8gJ25vbnZlZycgOiAndmVnJyk7CiAgICAgICAgICBjZWxsLnByZXBlbmQoZG90KTsKICAgICAgICB9CiAgICAgIH0KICAgICAgcm93LmFwcGVuZENoaWxkKGNlbGwpOwogICAgfSk7CgogICAgaXRlbXNCb2R5LmFwcGVuZENoaWxkKHJvdyk7CiAgfSk7CgogIGNvbnN0IGJpbGxCb2R5ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoImJpbGxCb2R5Iik7CiAgYmlsbEJvZHkuaW5uZXJIVE1MID0gIiI7CgogIGZ1bmN0aW9uIGFkZFJvdyhsYWJlbCwgYW1vdW50LCB0b3RhbCA9IGZhbHNlKSB7CiAgICBjb25zdCByb3cgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCJ0ciIpOwoKICAgIGlmICh0b3RhbCkgcm93LmNsYXNzTmFtZSA9ICJ0b3RhbC1yb3ciOwoKICAgIGNvbnN0IGxhYmVsQ2VsbCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoInRkIik7CiAgICBjb25zdCB2YWx1ZUNlbGwgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCJ0ZCIpOwoKICAgIGxhYmVsQ2VsbC50ZXh0Q29udGVudCA9IGxhYmVsOwogICAgdmFsdWVDZWxsLnRleHRDb250ZW50ID0gYW1vdW50OwoKICAgIHJvdy5hcHBlbmRDaGlsZChsYWJlbENlbGwpOwogICAgcm93LmFwcGVuZENoaWxkKHZhbHVlQ2VsbCk7CiAgICBiaWxsQm9keS5hcHBlbmRDaGlsZChyb3cpOwogIH0KCiAgY29uc3Qgcm93cyA9IFsKICAgIFsiVGF4ZXMiLCBpbnZvaWNlRGF0YS50YXhlc10sCiAgICBbIkRlbGl2ZXJ5IEZlZSIsIGludm9pY2VEYXRhLmRlbGl2ZXJ5Q2hhcmdlXSwKICAgIFsiUGxhdGZvcm0gZmVlIiwgaW52b2ljZURhdGEucGxhdGZvcm1GZWVdLAogICAgWyJGcmVlIERlbGl2ZXJ5IERpc2NvdW50IiwgaW52b2ljZURhdGEuZGVsaXZlcnlEaXNjb3VudCwgdHJ1ZV0sCiAgICBbaW52b2ljZURhdGEuY291cG9uQ29kZSA/ICJDb3Vwb24gLSAoIiArIGludm9pY2VEYXRhLmNvdXBvbkNvZGUgKyAiKSIgOiAiQ291cG9uIERpc2NvdW50IiwgaW52b2ljZURhdGEuY291cG9uRGlzY291bnQsIHRydWVdCiAgXTsKICByb3dzLmZvckVhY2goKFtsYWJlbCxhbW91bnQsZGlzY291bnRdKT0+ewogICAgaWYoYW1vdW50ICE9PSBudWxsICYmIGFtb3VudCAhPT0gdW5kZWZpbmVkICYmIE51bWJlci5pc0Zpbml0ZShOdW1iZXIoYW1vdW50KSkgJiYgKE51bWJlcihhbW91bnQpIT09MCB8fCAhZGlzY291bnQpKQogICAgICBpZiAobGFiZWwgPT09ICdEZWxpdmVyeSBGZWUnICYmIE51bWJlcihhbW91bnQpID09PSAwKSB7CiAgICAgICAgY29uc3Qgb3JpZ2luYWwgPSBOdW1iZXIoaW52b2ljZURhdGEuZGVsaXZlcnlPcmlnaW5hbENoYXJnZSA/PyAwKTsKICAgICAgICBjb25zdCByb3cgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCd0cicpOwogICAgICAgIGNvbnN0IG5hbWVDZWxsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgndGQnKTsKICAgICAgICBjb25zdCBmZWVDZWxsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgndGQnKTsKICAgICAgICBuYW1lQ2VsbC50ZXh0Q29udGVudCA9IGxhYmVsOwogICAgICAgIGlmIChvcmlnaW5hbCA+IDApIHsKICAgICAgICAgIGNvbnN0IHN0cnVjayA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NwYW4nKTsKICAgICAgICAgIHN0cnVjay5zdHlsZS5jc3NUZXh0ID0gJ3RleHQtZGVjb3JhdGlvbjpsaW5lLXRocm91Z2g7Y29sb3I6Izk5OTttYXJnaW4tcmlnaHQ6N3B4JzsKICAgICAgICAgIHN0cnVjay50ZXh0Q29udGVudCA9IHJ1cGVlcyhvcmlnaW5hbCk7CiAgICAgICAgICBmZWVDZWxsLmFwcGVuZENoaWxkKHN0cnVjayk7CiAgICAgICAgfQogICAgICAgIGNvbnN0IGZyZWUgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJyk7CiAgICAgICAgZnJlZS5zdHlsZS5jc3NUZXh0ID0gJ2NvbG9yOiMxNjhiNDI7Zm9udC13ZWlnaHQ6NzAwJzsKICAgICAgICBmcmVlLnRleHRDb250ZW50ID0gJ0ZSRUUnOwogICAgICAgIGZlZUNlbGwuYXBwZW5kQ2hpbGQoZnJlZSk7CiAgICAgICAgcm93LmFwcGVuZChuYW1lQ2VsbCxmZWVDZWxsKTsKICAgICAgICBiaWxsQm9keS5hcHBlbmRDaGlsZChyb3cpOwogICAgICB9IGVsc2UgYWRkUm93KGxhYmVsLCBkaXNjb3VudCA/ICcoJyArIHJ1cGVlcyhhbW91bnQpICsgJyknIDogcnVwZWVzKGFtb3VudCkpOwogIH0pOwogIGlmKGludm9pY2VEYXRhLnRvdGFsICE9PSBudWxsICYmIGludm9pY2VEYXRhLnRvdGFsICE9PSB1bmRlZmluZWQpIGFkZFJvdygiVG90YWwiLCBydXBlZXMoaW52b2ljZURhdGEudG90YWwpLCB0cnVlKTsKCn0KCmZ1bmN0aW9uIGRvd25sb2FkUERGKCkgewogIGRvY3VtZW50LnRpdGxlID0gIkZvb2RuYXRpX09yZGVyXyIgKyBpbnZvaWNlRGF0YS5vcmRlcklkOwogIHdpbmRvdy5wcmludCgpOwp9CgpyZW5kZXJJbnZvaWNlKCk7Cjwvc2NyaXB0PgoKPC9ib2R5Pgo8L2h0bWw+';
    const fodInvoiceObj = value => { if (typeof value === 'string') {try{return JSON.parse(value)||{};}catch(_){return {};}}return value && typeof value==='object'?value:{}; };
    const fodInvoiceNum = value => value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null);
    async function fodBuildInvoiceData(order){
      const details=fodInvoiceObj(order.restaurant_details);
      const loc=fodInvoiceObj(order.delivery_location);
      const bill=fodInvoiceObj(order.bill_details);
      const items=Array.isArray(order.items)?order.items:[];
      const name=items[0]?.restaurant_name || order.restaurant_name || details.restaurant_name || '';
      const client=getClient();
      let restaurant={};
      if(client && name){
        try{
          const response=await client.from('patnersfoodnati')
            .select('restaurant_name,restaurant_address,fssai_number')
            .eq('restaurant_name',name).limit(1).maybeSingle();
          if(response.error)console.warn('Foodnati invoice restaurant:',response.error.message);
          else restaurant=response.data||{};
        }catch(err){console.warn('Foodnati invoice restaurant:',err);}
      }
      const parsedItems=items.map(item=>{
        const qty=Number(item.quantity)||1;
        const unit=fodInvoiceNum(item.unit_price ?? item.price ?? item.product_price);
        const line=fodInvoiceNum(item.line_total ?? item.total_price);
        return {name:item.product_name||item.food_name||item.name||'',quantity:qty,
          price:unit!==null?unit:(line!==null?line/qty:0),veg_or_nonveg:item.veg_or_nonveg ?? item.vegOrNonveg ?? ''};
      });
      const date=order.created_at||order.placed_at||order.order_date;
      const parsedDate=date?new Date(date):null;
      return {
        orderId:order.order_id ?? order.order_number ?? order.order_no ?? order.id ?? window.foodnatiSelectedOrder?.order_id ?? window.foodnatiSelectedOrder?.id ?? '',
        orderTime:parsedDate&&!Number.isNaN(parsedDate.getTime())?parsedDate.toLocaleString('en-IN',{dateStyle:'long',timeStyle:'short'}):'',
        customerName:loc.recipient_name||order.customer_name||'',
        deliveryAddress:loc.address||order.delivery_address?.address|| (typeof order.delivery_address==='string'?order.delivery_address:'') ||'',
        restaurantName:restaurant.restaurant_name||name,
        restaurantAddress:restaurant.restaurant_address||order.restaurant_address||details.address||details.location?.address||'',
        deliveryPartner:order.delivery_name||order.delivery_partner_name||'',
        restaurantFssai:String(restaurant.fssai_number||'').trim(),
        foodnatiFssai:'20126102001096', // Foodnati FSSAI number confirmed by owner.
        items:parsedItems,
        taxes:fodInvoiceNum(bill.gst ?? bill.taxes ?? bill.government_taxes),
        deliveryCharge:fodInvoiceNum(bill.delivery_charge ?? bill.delivery_fee),
        deliveryOriginalCharge:fodInvoiceNum(bill.delivery_original_charge),
        platformFee:fodInvoiceNum(bill.platform_fee),
        deliveryDiscount:fodInvoiceNum(bill.delivery_discount ?? bill.free_delivery_discount),
        couponCode:bill.coupon_code||order.coupon_code||'',
        couponDiscount:fodInvoiceNum(bill.coupon_discount ?? bill.discount),
        total:fodInvoiceNum(bill.final_total ?? order.total_amount)
      };
    }
    function fodInvoiceHtml(data){
      const raw=atob(fodInvoiceTemplateBase64);
      const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
      const html=new TextDecoder().decode(bytes);
      const safeJson=JSON.stringify(data).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
      return html.replace('<script>', '<script>window.__FOODNATI_INVOICE_DATA__='+safeJson+';<\/script><script>');
    }
    const fodInvoiceSpinnerStyle=document.createElement('style');
    fodInvoiceSpinnerStyle.textContent='.fod-invoice-spinner{display:inline-block;width:16px;height:16px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;vertical-align:middle;margin-right:0;animation:fodInvoiceSpin .7s linear infinite}@keyframes fodInvoiceSpin{to{transform:rotate(360deg)}}';
    page.appendChild(fodInvoiceSpinnerStyle);
    terminalScreen.querySelector('.fod-terminal-action').addEventListener('click', async function () {
      if (!terminalCurrentOrder) return;
      const status = String(terminalCurrentOrder.order_status || '').toLowerCase();
      if (status.includes('cancel')) {
        // Integrate with the existing cart flow when available; otherwise notify the host app.
        if (typeof window.foodnatiReorder === 'function') window.foodnatiReorder(terminalCurrentOrder);
        else window.dispatchEvent(new CustomEvent('foodnati:reorder', { detail: { order: terminalCurrentOrder } }));
        return;
      }
      const button=terminalScreen.querySelector('.fod-terminal-action');
      if(button.disabled)return;
      button.disabled=true;
      const previousHTML=button.innerHTML;
      button.innerHTML='<span class="fod-invoice-spinner" aria-hidden="true"></span>';
      button.setAttribute('aria-label','Downloading invoice PDF');
      let invoiceFrame=null;
      try{
        const data=await fodBuildInvoiceData(terminalCurrentOrder);
        let html=fodInvoiceHtml(data);
        // Inline the app's real fssai.png before PDF capture. No external logo or replacement artwork.
        const logoUrl=new URL('fssai.png', document.baseURI).href;
        try {
          const response=await fetch(logoUrl);
          if(!response.ok)throw new Error('HTTP '+response.status);
          const logoBlob=await response.blob();
          const logoData=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result);
            reader.onerror=()=>reject(reader.error);
            reader.readAsDataURL(logoBlob);
          });
          html=html.replace(/src="fssai\.png"/g, 'src="'+logoData+'"');
        } catch(logoError) {
          console.warn('fssai.png could not be embedded:',logoError);
          // Relative path fallback for same-origin hosted assets.
          html=html.replace(/src="fssai\.png"/g,'src="'+logoUrl+'"');
        }
        // Render the SAME invoice offscreen. Never open an invoice webpage or print dialog.
        invoiceFrame=document.createElement('iframe');
        invoiceFrame.setAttribute('aria-hidden','true');
        invoiceFrame.style.cssText='position:fixed;left:-12000px;top:0;width:794px;height:1123px;border:0;opacity:0;pointer-events:none;';
        document.body.appendChild(invoiceFrame);
        const frame=invoiceFrame;
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(new Error('Invoice rendering timed out')),15000);
          frame.onload=()=>{clearTimeout(timer);resolve();};
          frame.onerror=()=>{clearTimeout(timer);reject(new Error('Invoice could not render'));};
          frame.srcdoc=html;
        });
        const doc=frame.contentDocument;
        const win=frame.contentWindow;
        if(!doc || !win)throw new Error('Invoice frame unavailable');
        if(doc.fonts?.ready)await Promise.race([doc.fonts.ready,new Promise(r=>setTimeout(r,2500))]);
        await Promise.all(Array.from(doc.images).map(img=>img.complete?Promise.resolve():new Promise(r=>{img.onload=r;img.onerror=r;setTimeout(r,2000);})))
        if(!win.html2pdf){
          await new Promise((resolve,reject)=>{
            const script=doc.createElement('script');
            script.src='https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
            script.onload=resolve;
            script.onerror=()=>reject(new Error('PDF library could not load. Check internet connection.'));
            doc.head.appendChild(script);
          });
        }
        const invoice=doc.querySelector('.invoice');
        if(!invoice)throw new Error('Invoice layout missing');
        // A4 PDF, matching original HTML invoice appearance.
        const blob=await win.html2pdf().set({
          margin:0,
          filename:'Foodnati_Order_'+String(data.orderId||'Invoice').replace(/[^a-zA-Z0-9_-]/g,'')+'.pdf',
          image:{type:'jpeg',quality:0.98},
          html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',scrollX:0,scrollY:0},
          jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},
          pagebreak:{mode:['css','legacy']}
        }).from(invoice).outputPdf('blob');
        if(!blob || !blob.size)throw new Error('PDF generation returned an empty file');
        const fileName='Foodnati_Order_'+String(data.orderId||'Invoice').replace(/[^a-zA-Z0-9_-]/g,'')+'.pdf';
        const file=new File([blob],fileName,{type:'application/pdf'});
        // Optional native Android/iOS WebView download bridge, if installed by the app.
        if(typeof window.foodnatiSavePDF==='function'){
          await window.foodnatiSavePDF(file);
        }else{
          const url=URL.createObjectURL(blob);
          const link=document.createElement('a');
          link.href=url;link.download=fileName;link.style.display='none';
          document.body.appendChild(link);link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(url),60000);
        }
      }catch(err){
        console.error('Foodnati PDF download:',err);
        alert('Could not download invoice PDF. '+(err?.message||'Please try again.'));
      }finally{
        if(invoiceFrame)invoiceFrame.remove();
        button.disabled=false;button.innerHTML=previousHTML;button.removeAttribute('aria-label');
      }

    });


    /* ======================================
       MAIN BOTTOM SHEET ELEMENTS
    ====================================== */

    const mainSheet = page.querySelector('#fodMainSheet');
    const mainSheetDrag = page.querySelector('#fodMainSheetDrag');
    const upiBox = page.querySelector('.fod-upi-box');
    // Isolated cancellation UI. Does not alter the existing order sheet.
    const cancelStyles = document.createElement('style');
    cancelStyles.textContent = `
      #foodnatiOrderDetailsPage .fod-cancel-wrap{display:flex;flex-shrink:0;justify-content:center;align-items:center;background:#fff;border-top:1px solid #f3f4f6;padding:5px 12px calc(7px + env(safe-area-inset-bottom,0px))}
      #foodnatiOrderDetailsPage .fod-cancel-wrap[hidden]{display:none!important}
      #foodnatiOrderDetailsPage .fod-cancel-button{border:0;background:transparent;color:#777f8d;font:600 14px Poppins,Arial,sans-serif;min-height:39px;padding:9px 18px;cursor:pointer}
      #foodnatiOrderDetailsPage .fod-cancel-overlay{position:fixed;inset:0;z-index:2147483640;background:rgba(18,25,38,.38);display:flex;align-items:center;justify-content:center;padding:20px max(20px,env(safe-area-inset-right,0px)) 20px max(20px,env(safe-area-inset-left,0px))}
      #foodnatiOrderDetailsPage .fod-cancel-overlay[hidden]{display:none!important}
      #foodnatiOrderDetailsPage .fod-cancel-dialog{width:min(100%,340px);background:#fff;border-radius:16px;padding:24px 20px 18px;box-shadow:0 12px 40px #0002;text-align:center}
      #foodnatiOrderDetailsPage .fod-cancel-question{font:600 15px Poppins,Arial,sans-serif;color:#17243b;margin-bottom:22px}
      #foodnatiOrderDetailsPage .fod-cancel-actions{display:flex;gap:12px}
      #foodnatiOrderDetailsPage .fod-cancel-actions button{flex:1;min-height:44px;border-radius:10px;font:600 14px Poppins,Arial,sans-serif;cursor:pointer}
      #foodnatiOrderDetailsPage .fod-cancel-no{background:#f3f4f6;color:#17243b;border:1px solid #e5e7eb}
      #foodnatiOrderDetailsPage .fod-cancel-yes{background:#f04491;color:#fff;border:1px solid #f04491}
      #foodnatiOrderDetailsPage .fod-crying-emoji{display:inline-block;font-size:24px;line-height:1;animation:fodCryWobble .7s ease-in-out infinite;transform-origin:center}
      @keyframes fodCryWobble{0%,100%{transform:rotate(-10deg) scale(1)}50%{transform:rotate(10deg) scale(1.18)}}
      @media(prefers-reduced-motion:reduce){#foodnatiOrderDetailsPage .fod-crying-emoji{animation:none}}
    `;
    document.head.appendChild(cancelStyles);
    const cancelWrap = page.querySelector('#fodCancelWrap');
    const cancelButton = page.querySelector('#fodCancelButton');
    const cancelDialog = document.createElement('div');
    cancelDialog.className = 'fod-cancel-overlay';
    cancelDialog.hidden = true;
    cancelDialog.innerHTML = '<div class="fod-cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="fodCancelQuestion"><div id="fodCancelQuestion" class="fod-cancel-question">Cancel the order?</div><div class="fod-cancel-actions"><button type="button" class="fod-cancel-no">No</button><button type="button" class="fod-cancel-yes">Yes</button></div></div>';
    page.appendChild(cancelDialog);
    let fodCancelling = false;
    function fodCloseCancelDialog() { if (!fodCancelling) cancelDialog.hidden = true; }
    // Cancellation is permitted only before the restaurant accepts the order.
    // Never change a completed/accepted order locally if the server rejects the update.
    const fodCanCancel = order => {
      if (!order || fodStage(order) !== 'placed') return false;
      const acceptance = String(order.restaurant_accept_status ?? 'pending').trim().toLowerCase();
      return !acceptance || ['pending','waiting','not_accepted'].includes(acceptance);
    };
    // Immediately after checkout, the screen may use the submitted-order preview.
    // Do not block the cancel button on an incomplete/stale preview: check the
    // authoritative database row when the user confirms instead.
    // Direct-checkout opening can race the page transition and its live-order refresh.
    // Resolve the current selected order at tap time, not only the cached liveOrder.
    cancelButton.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (fodCancelling) return;
      const selected = liveOrder || window.foodnatiSelectedOrder;
      if (!selected) { alert('Order details are still loading. Please try again.'); return; }
      if (['cancelled', 'delivered'].includes(fodStage(selected))) return;
      cancelDialog.hidden = false;
    });
    cancelDialog.querySelector('.fod-cancel-no').addEventListener('click', fodCloseCancelDialog);
    cancelDialog.addEventListener('click', e => { if (e.target === cancelDialog) fodCloseCancelDialog(); });
    cancelDialog.querySelector('.fod-cancel-yes').addEventListener('click', async () => {
      if (fodCancelling) return;
      const selectedOrder = liveOrder || window.foodnatiSelectedOrder;
      if (!selectedOrder || ['cancelled', 'delivered'].includes(fodStage(selectedOrder))) {
        cancelDialog.hidden = true;
        return;
      }
      const client = getClient();
      if (!client) { alert('Connection unavailable. Please try again.'); return; }
      fodCancelling = true;
      const yes = cancelDialog.querySelector('.fod-cancel-yes');
      yes.disabled = true;
      const oldText = yes.textContent;
      yes.innerHTML = '<span class="fod-crying-emoji" role="img" aria-label="Processing cancellation">😭</span>';
      try {
        const {key,value} = liveOrderIdentity(selectedOrder);
        if (value == null || value === '') throw new Error('Order ID unavailable');
        // Fetch the authoritative row first: submitted-order preview may be stale.
        const latest = await client.from('foodnati_orders').select('*').eq(key,value).limit(1).maybeSingle();
        if (latest.error) throw latest.error;
        if (!latest.data) throw new Error('Order not accessible. Check order SELECT permission.');
        if (!fodCanCancel(latest.data)) {
          cancelDialog.hidden = true;
          applyLiveOrder(latest.data);
          alert('Restaurant has already accepted this order, so it cannot be cancelled.');
          return;
        }
        // The former multi-column conditional UPDATE could silently match zero
        // rows after a background refresh. Use the stable primary key; the
        // authoritative acceptance check above still protects accepted orders.
        const updateResult = await client.from('foodnati_orders')
          .update({order_status:'cancelled'}).eq(key,value).select('*');
        if (updateResult.error) throw updateResult.error;
        // Supabase RLS may hide RETURNING rows even if UPDATE succeeds.
        // Always read back the actual persisted status before displaying success.
        const verification = await client.from('foodnati_orders')
          .select('*').eq(key,value).limit(1).maybeSingle();
        if (verification.error) throw verification.error;
        const saved = verification.data || updateResult.data?.[0];
        if (!saved || fodStage(saved) !== 'cancelled') {
          throw new Error('Cancel was not saved in Supabase. Check foodnati_orders UPDATE policy for this user.');
        }
        cancelDialog.hidden = true;
        liveFingerprint = JSON.stringify(saved);
        applyLiveOrder(saved);
        window.dispatchEvent(new CustomEvent('foodnati:order-updated',{detail:{order:saved}}));
      } catch (error) {
        console.warn('Foodnati cancellation:',error);
        alert(error?.message || 'Could not cancel the order. Please try again.');
        refreshLiveOrder(liveToken);
      } finally {
        fodCancelling = false;
        yes.disabled = false;
        yes.textContent = oldText;
      }
    });

    const content = page.querySelector('.fod-content');

    let startY = 0;
    let dragging = false;
    let didDrag = false;
    let baseSheetHeight = 120;

    /* ======================================
       AUTO ADJUST TO UPI BOX
    ====================================== */

    function adjustMainSheetHeight() {
      if (!page.classList.contains('is-open')) return;

      const pageRect = page.getBoundingClientRect();
      const upiRect = upiBox.getBoundingClientRect();

      /*
       * Bottom sheet top edge should align
       * with the bottom of the UPI box.
       */

      const availableHeight =
  pageRect.bottom - upiRect.bottom - 12;

      /*
       * If the screen is too short, allow
       * content to scroll rather than using
       * a negative or oversized sheet.
       */

      baseSheetHeight = Math.max(
        70,
        Math.min(
          availableHeight,
          pageRect.height * 0.9
        )
      );

      mainSheet.style.setProperty(
        '--fod-sheet-height',
        baseSheetHeight + 'px'
      );

      /*
       * Reserve enough scrollable space so
       * the UPI box can stay above the sheet.
       */

      const contentRect = content.getBoundingClientRect();

      if (upiRect.bottom > pageRect.bottom - 70) {
        const extraSpace =
          upiRect.bottom - (pageRect.bottom - 70);

        content.style.paddingBottom =
          (12 + Math.ceil(extraSpace)) + 'px';
      } else {
        content.style.paddingBottom = '12px';
      }
    }

    /* ======================================
       EXPAND / COLLAPSE
    ====================================== */

    function expandMainSheet() {
      mainSheet.classList.add('is-expanded');
      mainSheetDrag.setAttribute('aria-expanded', 'true');
    }

    function collapseMainSheet() {
      mainSheet.classList.remove('is-expanded');
      mainSheetDrag.setAttribute('aria-expanded', 'false');
    }

    function toggleMainSheet() {
      if (mainSheet.classList.contains('is-expanded')) {
        collapseMainSheet();
      } else {
        expandMainSheet();
      }
    }

    /* Items arrow: open the existing main sheet and show ordered items. */
    const fodItemsTitle = page.querySelector('#fodItemsCount');
    if (fodItemsTitle) {
      fodItemsTitle.style.cursor = 'pointer';
      fodItemsTitle.setAttribute('role', 'button');
      fodItemsTitle.setAttribute('tabindex', '0');
      fodItemsTitle.setAttribute('aria-label', 'View ordered items');
      function fodOpenOrderedItems() {
        expandMainSheet();
        const orderedSection = page.querySelector('.fod-ordered-section');
        if (!orderedSection || !fodSheetContent) return;
        // Wait until the sheet is open, then scroll only its inner content.
        setTimeout(() => {
          if (!mainSheet.classList.contains('is-expanded')) return;
          const targetY = orderedSection.getBoundingClientRect().top -
            fodSheetContent.getBoundingClientRect().top + fodSheetContent.scrollTop - 12;
          fodSheetContent.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
        }, 360);
      }
      fodItemsTitle.addEventListener('click', fodOpenOrderedItems);
      fodItemsTitle.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          fodOpenOrderedItems();
        }
      });
    }

    /* ======================================
       DRAG SUPPORT
    ====================================== */

    

/* ==========================================
   FOODNATI — SMOOTH BOTTOM SHEET DRAG
   Keeps the sheet attached to the bottom while moving.
========================================== */
const fodSheetContent = page.querySelector('.fod-main-sheet-content');
let fodDrag = null;
let fodIgnoreClick = false;
let fodSheetFrame = 0;

function fodExpandedHeight() {
  return Math.min(page.getBoundingClientRect().height * .85,
    window.innerHeight * .9);
}
function fodSetDragHeight(height) {
  cancelAnimationFrame(fodSheetFrame);
  fodSheetFrame = requestAnimationFrame(() => {
    mainSheet.style.height = Math.max(70, Math.min(fodExpandedHeight(), height)) + 'px';
  });
}
function fodStartDrag(y, fromHandle) {
  if (fodDrag) return;
  fodDrag = {
    y, lastY:y, lastTime:performance.now(), velocity:0,
    height:mainSheet.getBoundingClientRect().height,
    moved:false, fromHandle,
    expanded:mainSheet.classList.contains('is-expanded')
  };
  mainSheet.classList.add('fod-is-dragging');
}
function fodMoveDrag(y, event) {
  if (!fodDrag) return;
  const delta=y-fodDrag.y;
  if (!fodDrag.fromHandle && fodDrag.expanded &&
      (delta<0 || fodSheetContent.scrollTop>1)) {
    // Let the bill and items scroll normally while expanded.
    fodDrag=null;
    mainSheet.classList.remove('fod-is-dragging');
    return;
  }
  if (Math.abs(delta)<5 && !fodDrag.moved) return;
  fodDrag.moved=true;
  if (event?.cancelable) event.preventDefault();
  const now=performance.now();
  fodDrag.velocity=(y-fodDrag.lastY)/Math.max(1,now-fodDrag.lastTime);
  fodDrag.lastY=y; fodDrag.lastTime=now;
  fodSetDragHeight(fodDrag.height-delta);
}
function fodFinishDrag() {
  if (!fodDrag) return;
  const gesture=fodDrag;
  fodDrag=null;
  mainSheet.classList.remove('fod-is-dragging');
  cancelAnimationFrame(fodSheetFrame);
  if (!gesture.moved) { mainSheet.style.height=''; return; }
  fodIgnoreClick=true;
  const delta=gesture.lastY-gesture.y;
  const shouldExpand=Math.abs(delta)>38
    ? delta<0
    : (gesture.height-delta)>(baseSheetHeight+fodExpandedHeight())/2;
  if (shouldExpand) expandMainSheet();
  else collapseMainSheet();
  requestAnimationFrame(()=>{ mainSheet.style.height=''; });
  // A swipe should never activate a button under the finger.
  setTimeout(()=>{fodIgnoreClick=false;},350);
}

function fodBindDrag(element,fromHandle) {
  element.addEventListener('touchstart',e=>{
    if(e.touches.length!==1)return;
    fodStartDrag(e.touches[0].clientY,fromHandle);
  },{passive:true});
  element.addEventListener('touchmove',e=>{
    if(e.touches.length!==1)return;
    fodMoveDrag(e.touches[0].clientY,e);
  },{passive:false});
  element.addEventListener('touchend',fodFinishDrag,{passive:true});
  element.addEventListener('touchcancel',fodFinishDrag,{passive:true});
}
fodBindDrag(mainSheetDrag,true);
fodBindDrag(fodSheetContent,false);
// Mouse drag support for desktop / laptop.
mainSheetDrag.addEventListener('mousedown',e=>{
  if(e.button!==0)return;
  fodStartDrag(e.clientY,true);
  const move=event=>fodMoveDrag(event.clientY,event);
  const up=()=>{
    window.removeEventListener('mousemove',move);
    window.removeEventListener('mouseup',up);
    fodFinishDrag();
  };
  window.addEventListener('mousemove',move);
  window.addEventListener('mouseup',up);
});
mainSheetDrag.addEventListener('click',()=>{
  if(fodIgnoreClick){fodIgnoreClick=false;return;}
  toggleMainSheet();
});
mainSheetDrag.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleMainSheet();}
});

/* UPDATE STATUS IMAGE */

function updateOrderStatusImage(order) {
  const image = page.querySelector('#fodStatusImage');
  if (!image) return;

  const status = String(order?.order_status || '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');

  let imageName = 'status1.webp';

  if ([
    'accepted',
    'confirmed',
    'preparing',
    'restaurant_accepted'
  ].includes(status)) {
    imageName = 'status2.webp';
  }

  if ([
    'picked_up',
    'out_for_delivery',
    'on_the_way'
  ].includes(status)) {
    imageName = 'status3.webp';
  }

  const newSrc = 'mithai-local://images/' + imageName;
  if (image.getAttribute('src') !== newSrc) image.src = newSrc;
}
    /* LIVE ORDER DATA — update only changed fields (no page reload/blink) */
    let liveTimer = null;
    let liveChannel = null;
    let liveToken = 0;
    let liveOrder = null;
    let liveFingerprint = '';
    let lastMapCoords = '';
    let lastStatusImage = '';
    const getClient = () => {
      const candidates = [window.mithaiSupabase, window.foodnatiSupabase, window.supabaseClient,
        window.supabaseDB, window.supabaseInstance, window.supabase,
        window.sb, window.supabaseDb, window._supabase, window.dbClient,
        window.foodnatiClient];
      return candidates.find(c => c && typeof c.from === 'function') || null;
    };
    const money = value => '₹' + (Number(value) || 0).toFixed(2);
    const safe = value => String(value ?? '').replace(/[&<>"']/g, c =>
      ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    function setText(selector, value) {
      const el = page.querySelector(selector);
      if (!el || (el.textContent === String(value) && (!String(value).includes('₹') || el.querySelector('.fod-currency-symbol')))) return;
      const str=String(value);
      if(str.includes('₹')) {
        const parts=str.split('₹');
        const nodes=[document.createTextNode(parts.shift())];
        for(const part of parts){const symbol=document.createElement('span');symbol.className='fod-currency-symbol';symbol.textContent='₹';nodes.push(symbol,document.createTextNode(part));}
        el.replaceChildren(...nodes);
      } else el.textContent=str;
    }
    function setHTML(selector, value) {
      const el = page.querySelector(selector);
      if (el && el.innerHTML !== value) el.innerHTML = value;
    }
    // Display stage is derived from BOTH restaurant acceptance and order status.
    function fodStage(order) {
      const raw = String(order?.order_status || 'placed').trim().toLowerCase().replace(/[\s-]+/g, '_');
      const accept = String(order?.restaurant_accept_status || 'pending').trim().toLowerCase();
      if (['delivered','order_delivered'].includes(raw)) return 'delivered';
      if (['cancelled','canceled','order_cancelled','order_canceled'].includes(raw) || accept === 'declined') return 'cancelled';
      if (['on_the_way','out_for_delivery'].includes(raw)) return 'on_the_way';
      if (['picked_up','pickedup','pickup'].includes(raw)) return 'picked_up';
      if (['accepted','confirmed','preparing','restaurant_accepted'].includes(raw) || accept === 'accepted') return 'accepted';
      return 'placed';
    }
    const fodStageCopy = {
      placed: ['Order Placed', 'Waiting for the restaurant to accept your order'],
      accepted: ['Order Accepted by Restaurant', 'Preparing your food'],
      picked_up: ['Picked Up by Delivery Partner', 'Your food has been picked up by your delivery partner'],
      on_the_way: ['Out for Delivery', 'Your order is on the way to you'],
      delivered: ['Order Delivered', ''],
      cancelled: ['Order Cancelled', '']
    };
    function setImageSrc(selector, value) {
      const el = page.querySelector(selector);
      if (el && el.getAttribute('src') !== value) el.setAttribute('src', value);
    }
    // Realtime and polling can overlap: never allow an older response to overwrite a newer one.
    let fodRevealTimer=null;
    function fodRevealPage(){
      clearTimeout(fodRevealTimer);fodRevealTimer=null;
      page.classList.remove('fod-waiting-for-live');
    }
    const fodAntiBlinkStyle=document.createElement('style');
    fodAntiBlinkStyle.textContent=`
      #foodnatiOrderDetailsPage.fod-waiting-for-live .fod-content,
      #foodnatiOrderDetailsPage.fod-waiting-for-live .fod-main-sheet,
      #foodnatiOrderDetailsPage.fod-waiting-for-live .fod-terminal-screen{visibility:hidden!important}
      #foodnatiOrderDetailsPage .fod-menu-loading-overlay{display:none;position:absolute;inset:0;z-index:100;background:#fff;align-items:center;justify-content:center}
      #foodnatiOrderDetailsPage.fod-waiting-for-live .fod-menu-loading-overlay{display:flex}
      #foodnatiOrderDetailsPage .fod-menu-loading-wrapper{position:relative;width:85px;height:110px;transform:rotate(-12deg);flex-shrink:0}
      #foodnatiOrderDetailsPage .fod-menu-loading-paper{position:absolute;inset:0;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.12)}
      #foodnatiOrderDetailsPage .fod-menu-loading-heading{height:24px;background:#f2f2f2;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:1px}
      #foodnatiOrderDetailsPage .fod-menu-loading-heading strong{font-size:7px;font-weight:900;color:#111}
      #foodnatiOrderDetailsPage .fod-menu-loading-heading small{font-size:4px;color:#777;letter-spacing:.5px}
      #foodnatiOrderDetailsPage .fod-menu-loading-row{height:28px;padding:2px 4px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #eee}
      #foodnatiOrderDetailsPage .fod-menu-loading-row h4{font-size:5px;color:#222;margin:0 0 3px}
      #foodnatiOrderDetailsPage .fod-menu-loading-line{width:25px;height:2px;background:#e5e5e5;border-radius:3px;margin-bottom:2px}
      #foodnatiOrderDetailsPage .fod-menu-loading-line.short{width:16px}
      #foodnatiOrderDetailsPage .fod-menu-loading-food{width:21px;height:21px;border-radius:50%;object-fit:cover;display:block}
      #foodnatiOrderDetailsPage .fod-menu-loading-border{position:absolute;inset:-3px;width:calc(100% + 6px);height:calc(100% + 6px);pointer-events:none;z-index:5;overflow:visible}
      #foodnatiOrderDetailsPage .fod-menu-loading-border rect{fill:none;stroke:#f52c9a;stroke-width:3.5;stroke-linecap:round;stroke-dasharray:40 150 40 150;animation:fodMenuBorderTravel .7s linear infinite}
      @keyframes fodMenuBorderTravel{from{stroke-dashoffset:0}to{stroke-dashoffset:-380}}
      @media(prefers-reduced-motion:reduce){#foodnatiOrderDetailsPage .fod-menu-loading-border rect{animation:none}}
    `;
    page.appendChild(fodAntiBlinkStyle);
    const fodMenuLoader=document.createElement('div');
    fodMenuLoader.className='fod-menu-loading-overlay';
    fodMenuLoader.setAttribute('role','status');
    fodMenuLoader.setAttribute('aria-label','Loading order details');
    fodMenuLoader.innerHTML=`<div class="fod-menu-loading-wrapper"><div class="fod-menu-loading-paper"><div class="fod-menu-loading-heading"><strong>RESTAURANT</strong><small>MENU</small></div>${['Breakfast','Main','Salads'].map((label,i)=>`<div class="fod-menu-loading-row"><div><h4>${label}</h4><div class="fod-menu-loading-line"></div><div class="fod-menu-loading-line short"></div><div class="fod-menu-loading-line"></div></div><img class="fod-menu-loading-food" alt="" src="${['https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=100','https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=100','https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=100'][i]}"></div>`).join('')}</div><svg class="fod-menu-loading-border" viewBox="0 0 91 116" preserveAspectRatio="none" aria-hidden="true"><rect x="2" y="2" width="87" height="112" rx="10" pathLength="380"/></svg></div>`;
    page.appendChild(fodMenuLoader);
    let liveFetching = false;
    let liveRetryChannelTimer = null;
    let liveRequestSequence = 0;
    let lastOrderUpdatedAt = 0;
    let lastRenderedTerminalKey = '';
    function applyLiveOrder(order, initial = false) {
      if (!order || !page.classList.contains('is-open')) return;
      const previous = liveOrder;
      liveOrder = order;
      window.foodnatiSelectedOrder = order;
       chatRender(order);
       // Only note1 (rain) is displayed; other notes remain untouched.
       const noteData = typeof order.note === 'string' ? (() => { try { return JSON.parse(order.note); } catch (_) { return {}; } })() : (order.note || {});
       const rainNote = noteData.note1;
       const rainEnabled = typeof rainNote === 'object' && rainNote !== null
         ? String(rainNote.status || '').trim().toLowerCase() === 'yes'
         : String(rainNote || '').trim().toLowerCase() === 'yes';
       const rainText = typeof rainNote === 'object' && rainNote !== null && typeof rainNote.text === 'string' && rainNote.text.trim()
         ? rainNote.text.trim() : 'Your order may be delayed due to rain.';
       const rainBanner = page.querySelector('#fodRainNotice');
       if (rainBanner) {
         const wasVisible = rainBanner.style.display !== 'none';
         // Do not replay entry animation on every live refresh or on an already-visible note.
         if (rainEnabled !== wasVisible) {
           rainBanner.classList.remove('fod-rain-enter');
           rainBanner.style.display = rainEnabled ? 'flex' : 'none';
           if (rainEnabled) rainBanner.classList.add('fod-rain-enter');
           // Note height changes the available content height: realign the bottom sheet.
           requestAnimationFrame(() => requestAnimationFrame(adjustMainSheetHeight));
         }
         setText('#fodRainNoticeText', rainText);
       }
       // Note2 (rush) and note3 (preparation) use their own status flags.
       // Update only when visibility changes to avoid blinking during polling.
       const showExtraNote = (key, selector, textSelector, fallback) => {
         const entry = noteData[key];
         const enabled = entry && typeof entry === 'object'
           ? String(entry.status || '').trim().toLowerCase() === 'yes'
           : String(entry || '').trim().toLowerCase() === 'yes';
         const text = entry && typeof entry === 'object' && typeof entry.text === 'string' && entry.text.trim()
           ? entry.text.trim() : fallback;
         const banner = page.querySelector(selector);
         if (!banner) return;
         const visible = banner.style.display !== 'none';
         if (enabled !== visible) {
           banner.classList.remove('fod-note-enter');
           banner.style.display = enabled ? 'flex' : 'none';
           if (enabled) banner.classList.add('fod-note-enter');
           requestAnimationFrame(() => requestAnimationFrame(adjustMainSheetHeight));
         }
         setText(textSelector, text);
       };
       showExtraNote('note2', '#fodRushNotice', '#fodRushNoticeText', 'Your order may be delayed due to rush hours.');
       showExtraNote('note3', '#fodPrepNotice', '#fodPrepNoticeText', 'Your food preparation may take longer than expected.');
       const items = Array.isArray(order.items) ? order.items : [];
      const bill = order.bill_details || {};
      const loc = order.delivery_location || {};
      const subtotal = items.reduce((n, item) => n + (Number(item.line_total) ||
        (Number(item.unit_price) || 0) * (Number(item.quantity) || 1)), 0);
      setText('#fodBillItemsTotal', money(bill.subtotal ?? subtotal));
      const deliveryFee = Number(bill.delivery_charge ?? 0);
      const originalDeliveryFee = Number(bill.delivery_original_charge ?? 0);
      const deliveryFeeHTML = deliveryFee === 0
        ? (originalDeliveryFee > 0 ? '<span style="text-decoration:line-through;color:#999;margin-right:7px">' + money(originalDeliveryFee).replace('₹', '<span class="fod-currency-symbol">₹</span>') + '</span>' : '') + '<span style="color:#168b42;font-weight:700">FREE</span>'
        : money(deliveryFee).replace('₹', ' <span class="fod-currency-symbol">₹</span>'.trim());
      const deliveryFeeNode = page.querySelector('#fodBillDeliveryFee');
      if (deliveryFeeNode) deliveryFeeNode.innerHTML = deliveryFeeHTML;
      setText('#fodBillTaxes', money(bill.gst ?? 0));
      const payable = bill.final_total ?? order.total_amount ??
        (Number(bill.subtotal ?? subtotal) + Number(bill.delivery_charge || 0) + Number(bill.gst || 0));
      setText('#fodBillFinalTotal', money(payable));
      setText('.fod-upi-title', 'To Pay: ' + money(payable));
      const itemHTML = items.map(item => {
        const nonveg = String(item.veg_or_nonveg ?? '').toLowerCase().trim() === 'no';
        const qty = Number(item.quantity) || 1;
        const price = item.line_total ?? ((Number(item.unit_price) || 0) * qty);
        return '<div class="fod-ordered-item"><span class="fod-food-dot ' + (nonveg ? 'nonveg' : 'veg') +
          '"></span><div class="fod-ordered-info"><div class="fod-ordered-name">' + safe(item.product_name || 'Item') +
          ' <span class="fod-ordered-qty">× ' + qty + '</span></div><div class="fod-ordered-restaurant">' +
          safe(item.restaurant_name || '') + '</div></div><span class="fod-ordered-price">' + money(price).replace('₹', '<span class="fod-currency-symbol">₹</span>') + '</span></div>';
      }).join('');
      setHTML('#fodOrderedItemsList', itemHTML || '<div class="fod-ordered-item">No items available</div>');
      const count = Number(order.total_quantity) || items.reduce((n, i) => n + (Number(i.quantity) || 1), 0);
      setHTML('#fodItemsCount', count + ' Item' + (count === 1 ? '' : 's') +
        ' <i class="fa-solid fa-chevron-down fod-items-arrow" aria-hidden="true"></i>');
      setText('#fodDeliveryAddress', loc.address || 'Delivering to address');
      setText('#fodCustomerName', loc.recipient_name || order.customer_name || 'Customer');
      setHTML('#fodCustomerMobile', '<i class="fa-solid fa-phone"></i> <span>' +
        safe(loc.recipient_phone || order.mobile_number || '') + '</span>');
      setText('#fodCustomerAddress', loc.address || 'Address unavailable');
      setText('#fodPartnerName', order.delivery_name || 'Delivery Partner');
             const stage = fodStage(order);
       const canCancel = fodStage(order) === 'placed' && !!(order.id ?? order.order_id ?? window.foodnatiSelectedOrder?.id);
       if (cancelWrap) {
         cancelWrap.hidden = !canCancel;
         if (canCancel) requestAnimationFrame(() => requestAnimationFrame(adjustMainSheetHeight));
       }
       if (!canCancel && !fodCancelling && cancelDialog.hidden) cancelDialog.hidden = true;

       const copy = fodStageCopy[stage];
       const shortStatus = {placed:'Order placed',accepted:'Preparing your food',picked_up:'Order picked up',on_the_way:'Order on the way',delivered:'Delivered',cancelled:'Cancelled'};
       setText('.fod-map-live-status',shortStatus[stage]);
       setText('.fod-map-live-pay','To Pay: '+money(payable));
       updateMapArea(order);
       if(stage==='delivered'||stage==='cancelled')setMapExpanded(false);
       setText('.fod-status-title', copy[0]);
       setText('.fod-status-subtitle', copy[1]);
       const partnerRow = page.querySelector('.fod-partner-row');
       // Detect assignment from the live order, even when delivery_name arrives later.
       const showPartner = isPartnerAssigned(order);
       if (partnerRow) {
         const wasPartnerVisible = partnerRow.style.display !== 'none';
         partnerRow.style.display = showPartner ? '' : 'none';
         page.classList.toggle('fod-has-delivery-partner', showPartner);
         // The new row changes the UPI box position. Recalculate only when
         // visibility changes, after layout settles, to avoid polling flicker.
         if (wasPartnerVisible !== showPartner) {
           requestAnimationFrame(() => requestAnimationFrame(() => {
             adjustMainSheetHeight();
             if (foodnatiGoogleMap && window.google?.maps?.event) {
               google.maps.event.trigger(foodnatiGoogleMap, 'resize');
             }
           }));
         }
       }
       const phone = String(order.delivery_boy_mobile_number || '').replace(/[^+\d]/g, '');
       const chatButton = page.querySelector('.fod-partner-chat');
       if (chatButton) {
         chatButton.onclick = () => {
           chatOpen(liveOrder);
         };
       }
       const callButton = page.querySelector('.fod-partner-call:not(.fod-partner-chat)');
       if (callButton) {
         callButton.disabled = !phone;
         callButton.onclick = phone ? () => { window.location.href = 'tel:' + phone; } : null;
         callButton.setAttribute('aria-label', 'Call delivery partner');
       }
       const terminal = stage === 'delivered' || stage === 'cancelled';
       const wasTerminal = page.classList.contains('fod-terminal-mode');
       if (terminal) {
         const terminalKey = JSON.stringify([stage,order.items,order.bill_details,order.delivery_location,
           order.customer_name,order.mobile_number,order.restaurant_address,order.rating,
           order.payment_details,order.payment_method,order.payment_mode,order.restaurant_name,order.restaurant_details]);
         if (terminalKey !== lastRenderedTerminalKey || !wasTerminal) {
           const scroll = terminalScreen.querySelector('.fod-terminal-scroll');
           const oldScroll = scroll.scrollTop;
           showTerminalPreview(order);
           if (!initial && wasTerminal) scroll.scrollTop = oldScroll;
           lastRenderedTerminalKey = terminalKey;
         }
       } else if (wasTerminal || initial) {
         showTerminalPreview(order);
         lastRenderedTerminalKey = '';
       }
       // Rain note overrides only the bottom-sheet status image.
       // Turning note1 off restores the correct current order-stage image immediately.
       const imageName = rainEnabled && !terminal ? 'status4.webp'
         : stage === 'accepted' ? 'status2.webp'
         : ['picked_up','on_the_way'].includes(stage) ? 'status3.webp' : 'status1.webp';
       if (imageName !== lastStatusImage) {
         lastStatusImage = imageName;
         const statusImage = page.querySelector('#fodStatusImage');
         const desiredSrc = 'mithai-local://images/' + imageName;
         if (statusImage && statusImage.getAttribute('src') !== desiredSrc) {
           // Preload first; keep the old frame visible until the replacement is ready.
           const nextImage = new Image();
           nextImage.onload = () => {
             if (lastStatusImage === imageName && page.classList.contains('is-open')) {
               setImageSrc('#fodStatusImage', desiredSrc);
             }
           };
           nextImage.onerror = () => {
             if (lastStatusImage === imageName && page.classList.contains('is-open')) {
               setImageSrc('#fodStatusImage', desiredSrc);
             }
           };
           nextImage.src = desiredSrc;
           if (nextImage.complete && nextImage.naturalWidth > 0) nextImage.onload();
         }
       }
       const topImage = stage === 'accepted' ? 'bag.webp' : 'bag.webp';
       setImageSrc('.fod-status-image', 'mithai-local://images/' + topImage);
if (!terminal) {
        const locations = getTrackingLocations(order);
        const key = JSON.stringify([locations, isPartnerAssigned(order), fodStage(order)]);
        if (key !== lastMapCoords) { loadOrderMap(order); lastMapCoords = key; }
      }
      if (initial || terminal !== wasTerminal) {
        positionTerminalScreen();
        requestAnimationFrame(adjustMainSheetHeight);
      }
    }
    // Optional integration: call window.foodnatiSetSupabaseClient(existingClient) once after creating Supabase.
    window.foodnatiSetSupabaseClient = function (client) {
      if (client && typeof client.from === 'function') {
        window.foodnatiSupabase = client;
        if (page.classList.contains('is-open')) { refreshLiveOrder(liveToken); connectLiveChannel(liveToken); }
      }
    };
    function liveOrderIdentity(order) {
      // foodnati_submit_order returns foodnati_orders.id. Always use the
      // canonical primary key shared by the working Your Orders route.
      return { key: 'id', value: order?.id ?? order?.order_id };
    }
    async function refreshLiveOrder(token) {
      if (token !== liveToken || !page.classList.contains('is-open') || !liveOrder || liveFetching) return;
      const client = getClient();
      if (!client) { if (!window.__fodWarnedClient) { console.warn('Foodnati: Supabase client not found. Expose your existing client as window.foodnatiSupabase = yourClient;'); window.__fodWarnedClient = true; } return; }
      const { key, value } = liveOrderIdentity(liveOrder);
      if (value == null || value === '') { if (!window.__fodWarnedId) { console.warn('Foodnati: order has no id/order_id; pass complete order with primary key to openFoodnatiOrderDetails.'); window.__fodWarnedId = true; } return; }
      liveFetching = true;
      const sequence = ++liveRequestSequence;
      try {
        const result = await client.from('foodnati_orders').select('*').eq(key, value).limit(1).maybeSingle();
        if (token !== liveToken || !page.classList.contains('is-open') || sequence !== liveRequestSequence) return;
        if (result.error) { console.warn('Foodnati live refresh:', result.error.message); return; }
        if (!result.data) { console.warn('Foodnati: live order not visible for', key, value, '(check RLS SELECT policy and ID)'); fodRevealPage(); return; }
        const fingerprint = JSON.stringify(result.data);
        if (fingerprint !== liveFingerprint) {
          liveFingerprint = fingerprint;
          applyLiveOrder(result.data);
        }
        fodRevealPage();
      } catch (error) { console.warn('Foodnati live refresh:', error); }
      finally { liveFetching = false; }
    }
    function stopLiveOrder() {
      liveToken++;
      liveRequestSequence++;
      liveFetching = false;
      if (liveTimer) clearInterval(liveTimer);
      if (liveRetryChannelTimer) clearInterval(liveRetryChannelTimer);
      liveTimer = null;
      liveRetryChannelTimer = null;
      if (liveChannel) {
        const client = getClient();
        if (client && typeof client.removeChannel === 'function') client.removeChannel(liveChannel);
        liveChannel = null;
      }
    }
    function connectLiveChannel(token) {
      if (token !== liveToken || liveChannel || !liveOrder) return;
      const client = getClient();
      const { key, value } = liveOrderIdentity(liveOrder);
      if (!client || typeof client.channel !== 'function' || value == null) return;
      try {
        liveChannel = client.channel('foodnati-order-details-' + String(value) + '-' + token)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'foodnati_orders' }, payload => {
            if (token !== liveToken) return;
            const changed = payload.new || {};
            if (String(changed[key]) === String(value)) {
              // Refresh the complete row rather than depending on partial Realtime payloads.
              refreshLiveOrder(token);
            }
          }).subscribe();
      } catch (err) { liveChannel = null; console.warn('Foodnati realtime:', err); }
    }
    function startLiveOrder(order, skipMenuLoader = false) {
      stopLiveOrder();
      const token = liveToken;
      liveFingerprint = JSON.stringify(order || {});
      lastMapCoords = '';
      ++routeRequestSequence;
      fodLastRoutePhase='';lastRouteKey='';lastRoutePoints=null;lastFitKey='';
      bikeRoutePath=[];
      if(foodnatiRouteLine)foodnatiRouteLine.setPath([]);
      lastStatusImage = '';
      lastRenderedTerminalKey = '';
      page.classList.toggle('fod-waiting-for-live', !skipMenuLoader);
      // A slow/offline DB must not leave the page blank indefinitely.
      clearTimeout(fodRevealTimer);
      fodRevealTimer=skipMenuLoader ? null : setTimeout(fodRevealPage,1800);
      applyLiveOrder(order, true);
      refreshLiveOrder(token);
      // Poll every 1 second while page remains open, even if Realtime isn't enabled.
      liveTimer = setInterval(() => refreshLiveOrder(token), 1000);
      connectLiveChannel(token);
      // Supabase can initialize after this script; attach the channel when ready.
      liveRetryChannelTimer = setInterval(() => connectLiveChannel(token), 4000);
    }
    // Called by the checkout animation's silent background fetch. Unlike a
    // UI reopen, this preserves the page, map, sheet, and animation state.
    window.foodnatiHydrateOrderDetails = function (row) {
      if (!row || row.id == null || !page.classList.contains('is-open') || !liveOrder) return;
      const currentId = liveOrderIdentity(liveOrder).value;
      if (String(currentId) !== String(row.id)) return;
      const nextFingerprint = JSON.stringify(row);
      if (nextFingerprint !== liveFingerprint) {
        liveFingerprint = nextFingerprint;
        applyLiveOrder(row);
      }
      // Ensure a new canonical row starts its own live polling/realtime cycle.
      if (!liveTimer) startLiveOrder(row, true);
      refreshLiveOrder(liveToken);
    };
    // Host application may dispatch this event immediately after a successful DB update.
    window.addEventListener('foodnati:order-updated', function (event) {
      if (!page.classList.contains('is-open') || !liveOrder) return;
      const updated = event.detail?.order;
      const currentId = liveOrderIdentity(liveOrder);
      if (updated && updated.id != null && String(updated.id) === String(currentId.value)) {
        liveFingerprint = JSON.stringify(updated);
        applyLiveOrder({ ...liveOrder, ...updated });
      }
      refreshLiveOrder(liveToken);
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && page.classList.contains('is-open')) refreshLiveOrder(liveToken);
    });
    window.addEventListener('focus', () => {
      if (page.classList.contains('is-open')) refreshLiveOrder(liveToken);
    });
    /* ======================================
       OPEN ORDER DETAILS
    ====================================== */
window.openFoodnatiOrderDetails = function (order, options = {}) {
  const skipMenuLoader = options?.skipMenuLoader === true;
  // Allow callers to pass an ID, but never render an empty placeholder as order data.
  if ((typeof order === 'string' || typeof order === 'number' ||
      (order && !order.items && !order.bill_details && (order.id != null || order.order_id != null)))) {
    const id = typeof order === 'object' ? (order.id ?? order.order_id) : order;
    const client = getClient();
    if (client && id != null) {
      client.from('foodnati_orders').select('*').eq('id',id).limit(1).maybeSingle()
        .then(({data,error}) => {
          if (error || !data) { console.warn('Foodnati order details: order row unavailable',error); return; }
          window.openFoodnatiOrderDetails(data, options);
        }).catch(e => console.warn('Foodnati order details fetch:',e));
      return;
    }
  }
  collapseMainSheet();
  fodSheetContent.scrollTop = 0;
  page.classList.toggle('fod-waiting-for-live', !skipMenuLoader);
  page.classList.add('is-open');
  content.style.paddingBottom = '12px';
  requestAnimationFrame(() => requestAnimationFrame(adjustMainSheetHeight));
  startLiveOrder(order || {}, skipMenuLoader);
};

window.closeFoodnatiOrderDetails = function () {
  setMapExpanded(false);
  chatClose();
  stopLiveOrder();
  fodRevealPage();
  fodFollowEnabled=false;
  ++foodnatiMapRequest;++routeRequestSequence;
  clearTimeout(fodFollowResumeTimer);
  collapseMainSheet();
  page.classList.remove('is-open');
  page.classList.remove('fod-terminal-mode');
  liveOrder = null;
};

    /* BACK BUTTON */

    page.querySelector('.fod-back').addEventListener(
      'click',
      window.closeFoodnatiOrderDetails
    );

    /* HELP BUTTON */

    page.querySelector('.fod-help').addEventListener(
      'click',
      function () {
        if (typeof window.openFoodnatiHelp === 'function') {
          window.openFoodnatiHelp(
            window.foodnatiSelectedOrder
          );
        }
      }
    );

    /* AUTO ADJUST ON SCREEN RESIZE */

    window.addEventListener('resize', function () {
      if (!page.classList.contains('is-open')) return;

      requestAnimationFrame(function () {
        adjustMainSheetHeight();
      });
    });

    /* ESCAPE KEY */

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && page.classList.contains('fod-chat-open')) {
        e.preventDefault();e.stopImmediatePropagation();chatClose();return;
      }
      if (
        e.key !== 'Escape' ||
        !page.classList.contains('is-open')
      ) {
        return;
      }

      e.preventDefault();
      e.stopImmediatePropagation();

      if (mainSheet.classList.contains('is-expanded')) {
        collapseMainSheet();
      } else {
        window.closeFoodnatiOrderDetails();
      }
    }, true);
  }

  /* INITIALIZE */

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      init,
      { once: true }
    );
  } else {
    init();
  }

})();
