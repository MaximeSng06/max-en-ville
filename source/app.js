"use strict";
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const asset=p=>window.FOOD_ASSETS?.[p]||p;
const icon=n=>'<svg aria-hidden="true"><use href="#i-'+n+'"/></svg>';
const esc=s=>String(s??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const safeUrl=(value,hosts)=>{try{const u=new URL(value);return u.protocol==="https:"&&(!hosts||hosts.some(h=>u.hostname===h||u.hostname.endsWith("."+h)))?u.href:""}catch{return""}};
const load=(key,fallback)=>{try{const value=JSON.parse(localStorage.getItem("mev2-"+key));return value??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem("mev2-"+key,JSON.stringify(value));return true}catch{toast("Le stockage local est indisponible.");return false}};
const motionMedia=window.matchMedia("(prefers-reduced-motion: reduce)");
let motionOff=Boolean(load("motion-off",false));
const motionAllowed=()=>!motionOff&&!motionMedia.matches;
function applyMotion(){
 document.documentElement.classList.toggle("reduce-motion",!motionAllowed());
 const button=$("#motion-toggle");
 button.setAttribute("aria-pressed",String(motionOff));
 button.textContent=motionOff?"Animations : désactivées":motionMedia.matches?"Animations : réduites (système)":"Animations : activées";
 if(!motionAllowed())document.getAnimations?.().forEach(a=>a.cancel());
}
function bounce(el){if(!el||!motionAllowed()||!el.animate)return;el.animate([{transform:"scale(1)"},{transform:"scale(1.2) rotate(-8deg)"},{transform:"scale(.96)"},{transform:"scale(1)"}],{duration:420,easing:"cubic-bezier(.15,.85,.25,1)"})}
function appear(el,delay=0){if(!el||!motionAllowed()||!el.animate)return;el.animate([{opacity:.48,transform:"translateY(12px)"},{opacity:1,transform:"translateY(0)"}],{duration:550,delay,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"})}
function setupScrollExperience(){
 const topbar=$(".topbar"),progress=$("#reading-progress"),sections=[["accueil",$(".hero")],["explorer",$("#explorer")],["videos",$("#videos")],["videos",$("#communaute")],["boutique",$("#boutique")]];
 let queued=false;
 function update(){queued=false;const y=window.scrollY||0,max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);progress.style.transform="scaleX("+Math.max(0,Math.min(1,y/max))+")";topbar.classList.toggle("scrolled",y>24);
  let current="accueil",threshold=(topbar.offsetHeight||0)+Math.min(170,window.innerHeight*.22);
  for(const [name,section] of sections){if(section.getBoundingClientRect().top<=threshold)current=name}
  $$(".desktop-nav a,.mobile-nav a").forEach(a=>{const on=a.getAttribute("href")==="#"+current;a.classList.toggle("active",on);if(on)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current")})
 }
 const queue=()=>{if(!queued){queued=true;requestAnimationFrame(update)}};
 addEventListener("scroll",queue,{passive:true});addEventListener("resize",queue,{passive:true});update();
 if("IntersectionObserver" in window){
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){appear(entry.target);observer.unobserve(entry.target)}}},{threshold:.12});
  $$(".section-head,.community-intro,.social-card,.shop-photo,.shop-info").forEach(x=>observer.observe(x));
 }
}
const normalize=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const data=window.FOOD_DATA || {videos:[],spots:[]};
let favorites=new Set(load("favorites",[]));let cart=load("cart",{});let localSpots=load("spots",[]).filter(s=>s&&s.id&&Number.isFinite(s.lat)&&Number.isFinite(s.lng));
let config=load("config",{});let reels=load("reels",[]).filter(r=>r&&safeUrl(r.url,["instagram.com"]));
let videoFilter="all",showAllVideos=false,spotFilter="all",selectedId=null,selectedSize="",position=null,map=null,markers=null,userLayer=null,markerById={},toastTimer=null,tilesOkay=false;
const channel="https://www.youtube.com/@MaxEnVille",officialInstagram="https://www.instagram.com/maxenville/", allSpots=()=>[...data.spots,...localSpots], allVideos=()=>[...data.videos,...reels];
const videoById=id=>allVideos().find(v=>v.id===id),spotById=id=>allSpots().find(s=>s.id===id);
const videosForSpot=s=>(s.videoIds||[]).map(videoById).filter(Boolean);
const spotsForVideo=v=>allSpots().filter(s=>(s.videoIds||[]).includes(v.id));
const videoKey=id=>"video:"+id,spotKey=id=>"spot:"+id;
function toast(message){const t=$("#toast");t.textContent=message;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,3200)}
function updateCounts(){const c=Object.values(cart).reduce((a,b)=>a+Number(b||0),0),f=favorites.size;$("#cart-count").textContent=c;$("#cart-count").hidden=!c;$("#fav-count").textContent=f;$("#fav-count").hidden=!f}
function toggleFavorite(key){if(favorites.has(key)){favorites.delete(key);toast("Retiré des favoris")}else{favorites.add(key);toast("Ajouté aux favoris")};save("favorites",Array.from(favorites));updateCounts();renderVideos();renderSpots(false);if(favorites.has(key)){for(const el of $$("[data-fav]"))if(el.dataset.fav===key)bounce(el);bounce($("#open-favorites"))}if($("#side-dialog").open&&$("#side-title").textContent==="Mes favoris")renderFavoritePanel()}
function empty(message,detail){return '<div class="empty-state"><span class="empty-icon">'+icon("pin")+'</span><h3>'+esc(message)+'</h3><p>'+esc(detail)+'</p></div>'}
function videoCard(v){const active=favorites.has(videoKey(v.id)),img=safeUrl(v.thumb)||(!v.instagram?asset('assets/'+encodeURIComponent(v.id)+'.jpg'):"");return '<article class="video-card"><button class="video-media" data-play="'+esc(v.id)+'" aria-label="Regarder : '+esc(v.title)+'">'+(img?'<img loading="lazy" src="'+esc(img)+'" alt="Vignette de '+esc(v.title)+'">':'<div style="width:100%;height:100%;background:radial-gradient(at 70% 20%,#b83a6a,#291c30 65%)"></div>')+'<span class="video-type">'+icon(v.instagram?"instagram":"youtube")+(v.instagram?" Reel":" Short")+'</span><span class="play-bubble">'+icon("play")+'</span></button><button class="card-fav '+(active?"active":"")+'" data-fav="'+esc(videoKey(v.id))+'" aria-label="'+(active?"Retirer des":"Ajouter aux")+' favoris" aria-pressed="'+active+'">'+icon("heart")+'</button><div class="video-details"><h3 title="'+esc(v.title)+'">'+esc(v.title)+'</h3><div class="video-bottom"><a href="'+esc(v.url)+'" target="_blank" rel="noopener">'+icon(v.instagram?"instagram":"youtube")+(v.instagram?"Instagram":"YouTube")+'</a>'+(spotsForVideo(v).length?'<button data-video-spot="'+esc(v.id)+'">'+icon("pin")+' Carte</button>':'<button data-share-video="'+esc(v.id)+'">'+icon("share")+' Partager</button>')+'</div></div></article>'}
function syncRail(){
 const rail=$("#video-grid"),controls=$("#video-carousel-controls"),cards=Array.from(rail.querySelectorAll(".video-card"));
 const carousel=rail.classList.contains("is-carousel")&&cards.length>0;
 controls.hidden=!carousel;
 if(!carousel)return;
 const left=rail.scrollLeft,max=Math.max(0,rail.scrollWidth-rail.clientWidth),r=rail.getBoundingClientRect();
 const visible=cards.map((c,i)=>({i,b:c.getBoundingClientRect()})).filter(x=>x.b.right>r.left+8&&x.b.left<r.right-8);
 const first=visible.length?visible[0].i+1:1,last=visible.length?visible[visible.length-1].i+1:1;
 $("#video-rail-label").textContent=first===last?first+" / "+cards.length:first+"–"+last+" / "+cards.length;
 $("#video-prev").disabled=left<3;$("#video-next").disabled=left>=max-3;
 $("#video-rail-progress").style.width=Math.max(5,Math.min(100,last/cards.length*100))+"%";
}
function moveRail(dir){
 const rail=$("#video-grid");if(!rail.classList.contains("is-carousel"))return;
 const card=rail.querySelector(".video-card");if(!card)return;
 const step=card.getBoundingClientRect().width+parseFloat(getComputedStyle(rail).columnGap||0),n=Math.max(1,Math.floor((rail.clientWidth+2)/step));
 rail.scrollBy({left:dir*n*step,behavior:motionAllowed()?"smooth":"auto"});
}
function renderVideos(reset=false){
 const rail=$("#video-grid"),oldScroll=reset?0:rail.scrollLeft,q=normalize($("#video-search").value);
 let result=allVideos().filter(v=>(!q||normalize(v.title).includes(q)||spotsForVideo(v).some(s=>normalize(s.name+" "+s.city+" "+s.cuisine).includes(q)))&&(videoFilter==="all"||videoFilter==="youtube"&&!v.instagram||videoFilter==="instagram"&&v.instagram||videoFilter==="fav"&&favorites.has(videoKey(v.id))));
 const limit=showAllVideos||videoFilter!=="all"||q?result.length:8;
 rail.classList.toggle("is-carousel",!showAllVideos&&result.length>0);
 rail.innerHTML=result.length?result.slice(0,limit).map(videoCard).join(""):'<div class="video-empty"><h3>'+(videoFilter==="instagram"?"Les Reels sont à découvrir sur Instagram":videoFilter==="fav"?"Aucun favori vidéo":"Aucune vidéo trouvée")+'</h3><p>'+(videoFilter==="instagram"?"Les Reels peuvent être ajoutés au site depuis la configuration.":videoFilter==="fav"?"Appuie sur le cœur d’une vidéo pour la retrouver ici.":"Essaie une autre recherche.")+'</p>'+(videoFilter==="instagram"?'<a class="btn outline" style="margin-top:14px" href="'+esc(safeUrl(config.instagram,["instagram.com"])||officialInstagram)+'" target="_blank" rel="noopener">'+icon("instagram")+' Voir Instagram</a> <button class="btn outline" style="margin-top:14px" data-configure>Ajouter des Reels</button>':'')+'</div>';
 rail.scrollLeft=oldScroll;
 const more=$("#video-more");more.parentElement.hidden=!(videoFilter==="all"&&!q&&result.length>8);
 more.textContent=showAllVideos?"Revenir au carrousel":"Voir les "+result.length+" vidéos";
 $$("[data-video-filter]").forEach(b=>{b.classList.toggle("active",b.dataset.videoFilter===videoFilter);b.setAttribute("aria-pressed",b.dataset.videoFilter===videoFilter)});
 requestAnimationFrame(syncRail)
}
function distance(s){if(!position||!Number.isFinite(s.lat)||!Number.isFinite(s.lng))return null;const r=Math.PI/180,dl=(s.lng-position.lng)*r,dp=(s.lat-position.lat)*r,a=Math.sin(dp/2)**2+Math.cos(position.lat*r)*Math.cos(s.lat*r)*Math.sin(dl/2)**2;return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))}
function filteredSpots(){const q=normalize($("#spot-search").value),c=$("#cuisine").value,city=$("#city-filter")?.value||"",radius=$("#radius-filter")?.value||"";return allSpots().filter(s=>(!q||normalize([s.name,s.city,s.address,s.cuisine].join(" ")).includes(q))&&(!c||s.cuisine===c)&&(!city||s.city===city)&&(spotFilter!=="favorites"||favorites.has(spotKey(s.id)))&&(!radius||!position||(distance(s)!==null&&distance(s)<=Number(radius)))).sort((a,b)=>position?(distance(a)??Infinity)-(distance(b)??Infinity):0)}
function refreshFilters(){const prev=$("#cuisine").value;$("#cuisine").innerHTML='<option value="">Cuisine</option>'+[...new Set(allSpots().map(s=>s.cuisine).filter(Boolean))].sort().map(v=>'<option>'+esc(v)+'</option>').join("");$("#cuisine").value=prev;const city=$("#city-filter");if(city){let old=city.value;city.innerHTML='<option value="">Toutes les villes</option>'+[...new Set(allSpots().map(s=>s.city).filter(Boolean))].sort().map(v=>'<option>'+esc(v)+'</option>').join("");city.value=old}}
function spotVideoThumb(s,variant="thumb"){
 const v=videosForSpot(s)[0];
 if(!v)return variant==="thumb"?'<span class="spot-thumb spot-thumb-placeholder" aria-hidden="true">'+icon("pin")+'</span>':"";
 const img=safeUrl(v.thumb)||(!v.instagram?asset("assets/"+encodeURIComponent(v.id)+".jpg"):"");
 const platform=v.instagram?"Instagram":"YouTube",label="Regarder "+s.name+" sur "+platform;
 return '<button type="button" class="spot-video-media spot-video-'+variant+'" data-play="'+esc(v.id)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+(img?'<img loading="lazy" src="'+esc(img)+'" alt="">':'<span class="spot-video-empty" aria-hidden="true">'+icon(v.instagram?"instagram":"youtube")+'</span>')+'<span class="spot-video-play" aria-hidden="true">'+icon("play")+'</span>'+(variant==="detail"?'<span class="spot-video-caption">'+esc(v.instagram?"Voir le Reel":"Voir la vidéo")+'</span>':'')+'</button>';
}
function spotCard(s){const v=videosForSpot(s)[0],d=distance(s),active=favorites.has(spotKey(s.id));return '<article class="spot-card '+(s.id===selectedId?"active":"")+'" data-spot-card="'+esc(s.id)+'"><div class="spot-card-top">'+spotVideoThumb(s,"thumb")+'<div style="flex:1;min-width:0"><button class="spot-name" data-select-spot="'+esc(s.id)+'">'+esc(s.name)+'</button><p>'+esc(s.cuisine||"Spot")+(s.city?" · "+esc(s.city):"")+'</p><p>'+esc(s.address)+'</p>'+(d!==null?'<p>'+d.toFixed(1).replace(".",",")+' km à vol d’oiseau</p>':'')+'</div><button class="small-heart '+(active?"active":"")+'" data-fav="'+esc(spotKey(s.id))+'" aria-pressed="'+active+'" aria-label="'+(active?"Retirer des":"Ajouter aux")+' favoris">'+icon("heart")+'</button></div><div class="spot-card-actions"><button class="tiny-btn" data-detail-spot="'+esc(s.id)+'">Voir le spot</button><button type="button" class="tiny-btn" data-route-spot="'+esc(s.id)+'">Y aller</button></div></article>'}
function routeUrl(s){return "https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(s.name+", "+s.address)}
function renderSpots(fit=false){const all=allSpots(),result=filteredSpots();$("#spot-count").textContent=result.length+" spot"+(result.length!==1?"s":"");$("#catalog-label").textContent=all.length?"Adresses recensées":"Catalogue à compléter";$("#clear-spot-search").hidden=!$("#spot-search").value;$("#spot-all").classList.toggle("active",spotFilter==="all");$("#spot-favorites").classList.toggle("active",spotFilter==="favorites");$("#spot-results").innerHTML=result.length?result.map(spotCard).join(""):empty(all.length?"Pas de spot ici":"Les adresses arrivent bientôt",all.length?"Modifie tes filtres ou ta recherche.":"Ajoute une adresse confirmée pour la voir sur la carte.");renderMarkers(result);if(routeDestinationId&&!result.some(s=>s.id===routeDestinationId))clearRoute();updateLocationInfo(result);if(fit)fitMarkers(result);if(map&&!map._loaded)map.invalidateSize()}
function markerIcon(active,count=1){return L.divIcon({className:"custom-pin",html:'<div class="map-marker '+(active?"active":"")+'"><span>'+(count>1?count:"●")+'</span></div>',iconSize:[35,35],iconAnchor:[17,33],popupAnchor:[0,-29]})}
function bindPopupVideos(el){el?.querySelectorAll("[data-play]").forEach(b=>b.onclick=e=>{e.stopPropagation();openVideo(b.dataset.play)});el?.querySelectorAll("[data-route-spot]").forEach(b=>b.onclick=e=>{e.stopPropagation();openRoutePlanner(b.dataset.routeSpot)})}
function renderMarkers(spots){if(!map||!markers)return;
 markers.clearLayers();markerById={};const groups=new Map();
 spots.forEach(s=>{if(!Number.isFinite(s.lat)||!Number.isFinite(s.lng))return;const key=s.lat.toFixed(5)+","+s.lng.toFixed(5);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s)});
 groups.forEach(group=>{const s=group[0],active=group.some(q=>q.id===selectedId),name=group.length>1?group.length+" établissements à cette adresse":s.name;
 const m=L.marker([s.lat,s.lng],{icon:markerIcon(active,group.length),title:name,alt:name,keyboard:true});m._spotIds=group.map(x=>x.id);m.addTo(markers);group.forEach(x=>markerById[x.id]=m);
 if(group.length>1){
  const heading=s.address.includes("Shopping Promenade Riviera")?"Shopping Promenade Riviera":name;
  m.bindPopup('<strong class="shared-popup-heading">'+esc(heading)+'</strong><span class="shared-popup-sub">'+group.length+' spots au même emplacement cartographique.</span><div class="map-popup-list">'+group.map(x=>'<div class="map-popup-row">'+spotVideoThumb(x,"mini")+'<button type="button" class="map-popup-spot-name" data-map-popup="'+esc(x.id)+'">'+esc(x.name)+' <span>Voir</span></button></div>').join("")+'</div>',{maxWidth:270});
  m.on("popupopen",e=>{const el=e.popup.getElement();el?.querySelectorAll("[data-map-popup]").forEach(b=>b.onclick=ev=>{ev.stopPropagation();openSpotDetail(b.dataset.mapPopup)});bindPopupVideos(el)});
 }else{
 m.bindPopup(spotVideoThumb(s,"popup")+'<strong>'+esc(s.name)+'</strong><br>'+esc(s.cuisine||"")+'<br>'+esc(s.address)+'<br><div class="leaflet-spot-actions"><button class="tiny-btn leaflet-detail" data-detail-spot="'+esc(s.id)+'">Voir le spot</button><button type="button" class="tiny-btn leaflet-detail" data-route-spot="'+esc(s.id)+'">Y aller</button></div>',{maxWidth:245});
 m.on("click",()=>selectSpot(s.id,false,false));
 m.on("popupopen",ev=>{const el=ev.popup.getElement(),b=el?.querySelector("[data-detail-spot]");if(b)b.onclick=e=>{e.stopPropagation();openSpotDetail(s.id)};bindPopupVideos(el)})}
 });$("#map-status").textContent=spots.length?spots.length+" adresse"+(spots.length===1?"":"s")+" · "+groups.size+" points de carte":position?"Ta position · aucun résultat":"Carte à explorer"}
function fitMarkers(spots=filteredSpots(),regional=false){if(!map)return;let located=spots.filter(s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng));if(regional){let near=located.filter(s=>s.lat>43&&s.lat<44&&s.lng>6&&s.lng<8);if(near.length)located=near}if(located.length>1){map.fitBounds(located.map(s=>[s.lat,s.lng]),{padding:[40,45],maxZoom:14,animate:motionAllowed()})}else if(located.length===1){map.setView([located[0].lat,located[0].lng],15,{animate:motionAllowed()})}else if(position){map.setView([position.lat,position.lng],13)}else{map.setView([43.68,7.20],12)}}
function selectSpot(id,center=true,scroll=true){let s=spotById(id);if(!s)return;selectedId=id;$$(".spot-card").forEach(c=>c.classList.toggle("active",c.dataset.spotCard===id));new Set(Object.values(markerById)).forEach(m=>m.setIcon(markerIcon(m._spotIds.includes(id),m._spotIds.length)));if(center&&map&&Number.isFinite(s.lat)&&Number.isFinite(s.lng)){if(motionAllowed()){map.flyTo([s.lat,s.lng],Math.max(map.getZoom(),15),{duration:.55});setTimeout(()=>{if(selectedId===id)markerById[id]?.openPopup()},620)}else{map.setView([s.lat,s.lng],Math.max(map.getZoom(),15),{animate:false});markerById[id]?.openPopup()}}if(scroll){const card=$('[data-spot-card="'+CSS.escape(id)+'"]');if(card){const list=$("#spot-results");list.scrollTo({top:card.offsetTop-list.offsetTop-8,behavior:motionAllowed()?"smooth":"auto"})}}}
let onlineTiles=null,onlineEnabled=false,onlineToken=0;
function installLocalBase(){
 const d=window.FOOD_MAP_DATA;
 if(!d)throw new Error("Données cartographiques intégrées absentes");
 const panes={offlineBase:140,offlineMunicipal:146,offlineRoads:158,offlineLabels:182};
 for(const [name,z] of Object.entries(panes)){const pane=map.createPane(name);pane.style.zIndex=z;pane.style.pointerEvents="none"}
 L.geoJSON(d.world,{pane:"offlineBase",interactive:false,style:{color:"#b0b9a2",weight:1,fillColor:"#e9eddf",fillOpacity:1}}).addTo(map);
 L.geoJSON(d.municipalities,{pane:"offlineMunicipal",interactive:false,style:{color:"#aaa99c",weight:0.65,fillColor:"#f3efdf",fillOpacity:1}}).addTo(map);
 const roads=L.geoJSON(d.roads,{pane:"offlineRoads",interactive:false,style:f=>({color:f.properties.importance==="1"?"#d39b51":f.properties.importance==="2"?"#d6b990":"#c4c0af",weight:f.properties.importance==="1"?2.4:f.properties.importance==="2"?1.5:0.84,opacity:f.properties.importance==="3"?0.6:0.9,lineCap:"round"})}).addTo(map);
 const labels=L.layerGroup().addTo(map);
 function zoomLabels(){
  const z=map.getZoom();labels.clearLayers();
  const national=[{name:"France",lat:46.58,lng:2.55,priority:1,country:true},{name:"Paris",lat:48.8566,lng:2.3522,priority:2},{name:"Lyon",lat:45.764,lng:4.8357,priority:2},{name:"Nice",lat:43.7102,lng:7.262,priority:2},{name:"Marseille",lat:43.2965,lng:5.3698,priority:2},{name:"Bordeaux",lat:44.8378,lng:-0.5792,priority:2},{name:"Toulouse",lat:43.6047,lng:1.4442,priority:2},{name:"Nantes",lat:47.2184,lng:-1.5536,priority:2},{name:"Lille",lat:50.6292,lng:3.0573,priority:2},{name:"Strasbourg",lat:48.5734,lng:7.7521,priority:2}];
  function addLabel(t){L.marker([t.lat,t.lng],{pane:"offlineLabels",interactive:false,keyboard:false,icon:L.divIcon({className:"offline-town-label p"+t.priority+(t.country?" country-label":""),html:"<span>"+esc(t.name)+"</span>",iconSize:[138,20],iconAnchor:[69,10]})}).addTo(labels)}
  if(z<=8){for(const t of national){if(t.country||z>=6)addLabel(t)}}
  else {for(const t of d.labels){if(t.priority===2&&z<12||t.priority===3&&z<13)continue;addLabel(t)}for(const t of national){if(!t.country&&!["Lyon","Nice"].includes(t.name))addLabel(t)}}
  if(z<9){if(map.hasLayer(roads))map.removeLayer(roads)}else if(!map.hasLayer(roads))roads.addTo(map)
 }
 map.on("zoomend",zoomLabels);zoomLabels();
 map.attributionControl.addAttribution('Routes : <a href="https://geoservices.ign.fr/bdtopo" target="_blank" rel="noopener">IGN — BD TOPO®</a> · Contours : <a href="https://geo.api.gouv.fr/" target="_blank" rel="noopener">API Géo</a> · <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>');
 L.control.scale({position:"bottomleft",imperial:false}).addTo(map);
}
const integratedStatus="Plan intégré · Routes principales autour de Nice et Lyon, vue générale de la France. Carte détaillée disponible en ligne.";
const mapProviders=[
 {name:"OpenStreetMap",url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",options:{maxZoom:19,maxNativeZoom:19,referrerPolicy:"strict-origin-when-cross-origin",attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Signaler</a>'}},
 {name:"IGN",url:"https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",options:{maxZoom:19,maxNativeZoom:19,attribution:'Plan IGN &copy; <a href="https://cartes.gouv.fr/" target="_blank" rel="noopener">IGN / Géoplateforme</a>'}}
];
function setMapMode(on,notice=""){
 if(!map||on&&onlineEnabled&&onlineTiles)return;
 onlineEnabled=on;const token=++onlineToken,local=$("#map-integrated"),detail=$("#map-mode"),s=$("#map-layer-status");
 if(onlineTiles){map.removeLayer(onlineTiles);onlineTiles=null}
 local.setAttribute("aria-pressed",String(!on));detail.setAttribute("aria-pressed",String(on));
 if(!on){s.textContent=notice||integratedStatus;return}
 s.textContent="Chargement de la carte détaillée… Le plan intégré reste visible.";
 // Prefer the worldwide OSM service; IGN supplies a second source for France.
 const c=map.getCenter(),inFrance=c.lat>=41&&c.lat<=52&&c.lng>=-6&&c.lng<=10;
 const providers=inFrance?mapProviders:[mapProviders[0]];
 function start(i){
  if(token!==onlineToken||!onlineEnabled)return;
  if(onlineTiles)map.removeLayer(onlineTiles);
  const p=providers[i],layer=L.tileLayer(p.url,{...p.options,opacity:0});onlineTiles=layer;
  let loads=0,errors=0,timer=null,ready=false,failed=false;
  const current=()=>token===onlineToken&&onlineTiles===layer&&onlineEnabled&&!failed;
  function fallback(){if(!current())return;failed=true;clearTimeout(timer);if(i+1<providers.length){s.textContent="Chargement du fond "+providers[i+1].name+"…";start(i+1)}else{setMapMode(false,"Carte détaillée indisponible : plan intégré activé.");toast("Fond en ligne indisponible : plan intégré conservé.")}}
  function arm(){clearTimeout(timer);timer=setTimeout(()=>{if(!current())return;if(!loads||errors>0||!ready)fallback()},10000)}
  layer.on("loading",()=>{if(current()){loads=0;errors=0;arm()}});
  layer.on("tileload",()=>{if(current())loads++});
  layer.on("tileerror",()=>{if(current()){errors++;if(errors>=3&&loads===0)fallback()}});
  layer.on("load",()=>{if(!current())return;clearTimeout(timer);if(loads===0||errors>0){fallback();return}ready=true;layer.setOpacity(1);s.textContent="Carte détaillée · "+p.name+" · Plan intégré disponible à tout moment."});
  arm();layer.addTo(map)
 }
 start(0)
}
function initMap(){
 if(!window.L){$("#map-fallback").hidden=false;return}
 try{
   map=L.map("map",{scrollWheelZoom:false,zoomControl:true,preferCanvas:true,maxZoom:19}).setView([43.68,7.20],12);
   installLocalBase();
   markers=L.layerGroup().addTo(map);userLayer=L.layerGroup().addTo(map);
   renderSpots(false);fitMarkers(filteredSpots(),true);
   $("#map-fallback").hidden=true;
   window.addEventListener("resize",()=>setTimeout(()=>map.invalidateSize(),150));
 }catch(e){console.error("Map",e);$("#map-fallback").hidden=false}
}
let routeLine=null,routeOutline=null,routeDestinationId=null,routeAbort=null,routeRequestId=0,routeBusy=false;
function routeMapsUrl(s,profile="car"){
 const q=new URLSearchParams({api:"1",destination:s.lat+","+s.lng,travelmode:profile==="pedestrian"?"walking":"driving"});
 return "https://www.google.com/maps/dir/?"+q.toString()
}
function routeAppleUrl(s,profile="car"){
 const q=new URLSearchParams({destination:s.lat+","+s.lng,mode:profile==="pedestrian"?"walking":"driving"});
 return "https://maps.apple.com/directions?"+q.toString()
}
function routeWazeUrl(s){
 const q=new URLSearchParams({ll:s.lat+","+s.lng,navigate:"yes",utm_source:"max-en-ville"});
 return "https://waze.com/ul?"+q.toString()
}
function updateNavigationLinks(prefix,s,profile){
 const driving=profile!=="pedestrian",links=[
  ["google",s?routeMapsUrl(s,profile):""],
  ["apple",s?routeAppleUrl(s,profile):""],
  ["waze",s&&driving?routeWazeUrl(s):""]
 ];
 for(const [name,url] of links){
  const a=$("#"+prefix+"-"+name);a.hidden=!s;
  if(url){a.href=url;a.removeAttribute("aria-disabled");a.removeAttribute("tabindex")}
  else{a.removeAttribute("href");a.setAttribute("aria-disabled","true");a.setAttribute("tabindex","-1")}
  if(name==="waze"){a.title=driving?"Ouvrir dans Waze":"Waze : voiture uniquement";a.setAttribute("aria-label",driving?"Ouvrir dans Waze":"Waze est disponible uniquement en voiture")}
 }
}
function clearRoute(){
 routeRequestId++;routeAbort?.abort();routeAbort=null;routeBusy=false;
 if(routeLine&&map)map.removeLayer(routeLine);if(routeOutline&&map)map.removeLayer(routeOutline);
 routeLine=null;routeOutline=null;routeDestinationId=null;$("#route-summary").hidden=true;
 if($("#route-dialog").open)refreshRouteControls()
}
function refreshRouteControls(){
 const s=spotById($("#route-destination").value),profile=$("#route-travel").value||"car";
 $("#route-origin").textContent=position?"Ma position actuelle":"Position non renseignée";
 $("#route-locate").textContent=position?"Actualiser":"Ma position";
 $("#route-locate").disabled=locating||routeBusy;
 $("#route-calculate").disabled=!map||!s||!position||routeBusy;
 $("#route-destination").disabled=routeBusy;
 $("#route-travel").disabled=routeBusy;
 $("#route-nav-choices").hidden=!s;updateNavigationLinks("route",s,profile);$("#route-nav-note").hidden=!s||profile!=="pedestrian";
 if(!routeBusy)$("#route-calculate").innerHTML=icon("route")+" Afficher le trajet";
}
function openRoutePlanner(preferredId){
 const explicit=typeof preferredId==="string"?spotById(preferredId):null;
 if($("#side-dialog").open)$("#side-dialog").close();
 const list=filteredSpots().slice(),sel=$("#route-destination");
 if(explicit&&!list.some(s=>s.id===explicit.id))list.unshift(explicit);
 sel.innerHTML=list.length?list.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name+" · "+s.city)+'</option>').join(""):'<option value="">Aucun restaurant correspondant</option>';
 const preferred=explicit||list.find(s=>s.id===selectedId)||list.find(s=>s.id===routeDestinationId)||list[0];
 sel.value=preferred?preferred.id:"";
 $("#route-state").textContent=list.length?(position?"Choisis le restaurant et le mode de déplacement.":"Autorise ta position pour tracer le trajet ici. Les applications de navigation restent accessibles sans géolocalisation sur ce site."):"Modifie les filtres pour choisir un restaurant.";
 refreshRouteControls();dialogOpen($("#route-dialog"))
}
function routeRequestUrl(origin,s,profile){
 const q=new URLSearchParams({resource:"bdtopo-osrm",start:origin.lng+","+origin.lat,end:s.lng+","+s.lat,profile,optimization:"fastest",geometryFormat:"geojson",getSteps:"false",getBbox:"true",distanceUnit:"kilometer",timeUnit:"minute",crs:"EPSG:4326"});
 return "https://data.geopf.fr/navigation/itineraire?"+q.toString()
}
function routeGeometry(data){
 const g=data.geometry;if(!g||g.type!=="LineString"||!Array.isArray(g.coordinates)||g.coordinates.length<2||g.coordinates.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90))throw new Error("Géométrie non valide");
 return g.coordinates.map(p=>[p[1],p[0]])
}
function routeMetrics(data){
 if(!Number.isFinite(data.distance)||!Number.isFinite(data.duration)||data.distance<0||data.duration<0)throw new Error("Distance ou durée absente");
 const km=data.distanceUnit==="meter"?data.distance/1000:data.distanceUnit==="kilometer"?data.distance:NaN;
 const min=data.timeUnit==="second"?data.duration/60:data.timeUnit==="hour"?data.duration*60:data.timeUnit==="minute"?data.duration:NaN;
 if(!Number.isFinite(km)||!Number.isFinite(min))throw new Error("Unités non valides");
 const distanceText=km<1?Math.round(km*1000)+" m":km.toFixed(1).replace(".",",")+" km";
 const minutes=Math.max(1,Math.round(min)),durationText=minutes>=60?Math.floor(minutes/60)+" h "+String(minutes%60).padStart(2,"0")+" min":minutes+" min";
 return distanceText+" · environ "+durationText
}
async function calculateRoute(){
 const s=spotById($("#route-destination").value),profile=$("#route-travel").value==="pedestrian"?"pedestrian":"car";
 if(!map||!position||!s||routeBusy)return;
 clearRoute();const id=++routeRequestId,controller=new AbortController();routeAbort=controller;routeBusy=true;
 refreshRouteControls();$("#route-calculate").textContent="Calcul en cours…";$("#route-state").textContent="Recherche du meilleur itinéraire auprès de l’IGN…";
 const timeout=setTimeout(()=>controller.abort(),18000);
 try{
  const res=await fetch(routeRequestUrl(position,s,profile),{signal:controller.signal,headers:{Accept:"application/json"}});
  if(!res.ok)throw new Error("Service indisponible");
  const data=await res.json();if(id!==routeRequestId)return;
  const points=routeGeometry(data),metrics=routeMetrics(data);
  routeOutline=L.polyline(points,{color:"#fffaf0",weight:9,opacity:.94,interactive:false,lineCap:"round"}).addTo(map);
  routeLine=L.polyline(points,{color:"#136cad",weight:5.5,opacity:.98,interactive:false,lineCap:"round"}).addTo(map);
  routeDestinationId=s.id;selectSpot(s.id,false,false);
  $("#route-summary-title").textContent=(profile==="pedestrian"?"À pied":"En voiture")+" · "+s.name;
  $("#route-summary-metrics").textContent=metrics+" (estimation IGN, hors trafic en temps réel)";
  updateNavigationLinks("route-summary",s,profile);$("#route-summary").hidden=false;
  $("#route-dialog").close();map.fitBounds(routeLine.getBounds(),{paddingTopLeft:[32,85],paddingBottomRight:[32,115],maxZoom:16,animate:motionAllowed()});toast("Itinéraire affiché sur la carte.")
 }catch(e){if(id===routeRequestId){if(routeLine)map.removeLayer(routeLine);if(routeOutline)map.removeLayer(routeOutline);routeLine=null;routeOutline=null;routeDestinationId=null;$("#route-summary").hidden=true;$("#route-state").textContent="Le calcul de l’itinéraire est indisponible ou le trajet est hors couverture. Ouvre le trajet dans Google Maps, Plans ou Waze (voiture).";toast("Itinéraire indisponible : les applications de navigation restent accessibles.")}}
 finally{clearTimeout(timeout);if(id===routeRequestId){routeBusy=false;routeAbort=null;refreshRouteControls()}}
}
function updateLocationInfo(spots=filteredSpots()){
 const box=$("#location-info"),message=$("#location-message");
 box.hidden=!position;
 if(!position)return;
 const nearest=spots.filter(s=>distance(s)!==null).sort((a,b)=>distance(a)-distance(b))[0];
 if(!nearest){message.textContent="Aucune adresse ne correspond aux filtres actuels. Élargis la recherche ou efface un filtre.";return}
 const km=distance(nearest),d=km<1?Math.round(km*1000)+" m":km.toFixed(1).replace(".",",")+" km";
 message.textContent=(km>60?"Les adresses recensées sont éloignées. ":"")+"Spot le plus proche : "+nearest.name+" · "+d+" à vol d’oiseau.";
}
function fitPositionAndSpots(spots=filteredSpots()){
 if(!map||!position)return;
 const located=spots.filter(s=>distance(s)!==null).sort((a,b)=>distance(a)-distance(b));
 if(!located.length){map.setView([position.lat,position.lng],10,{animate:motionAllowed()});return}
 const nearestDistance=distance(located[0]);
 // If nearby, show the user's surroundings. If far away, show the user AND
 // the closest distinct restaurant locations, rather than a blank local window.
 const close=located.filter(s=>distance(s)<=Math.max(25,nearestDistance+15));
 const source=nearestDistance<=60?close:located;
 const points=[[position.lat,position.lng]],seen=new Set();
 for(const s of source){
  const key=s.lat.toFixed(5)+","+s.lng.toFixed(5);if(seen.has(key))continue;seen.add(key);points.push([s.lat,s.lng]);
  if(seen.size>=(nearestDistance>60?5:12))break;
 }
 map.fitBounds(points,{paddingTopLeft:[36,60],paddingBottomRight:[38,42],maxZoom:14,animate:motionAllowed()});
}
function clearPosition(){
 clearRoute();position=null;$("#radius-filter").value="";$("#radius-filter").hidden=true;
 userLayer?.clearLayers();renderSpots(false);fitMarkers(filteredSpots(),true);toast("Position effacée.")
}
let locating=false;
function locate(){
 if(locating)return;
 if(!navigator.geolocation){toast("La géolocalisation n’est pas disponible.");return}
 locating=true;for(const b of [$("#hero-near"),$("#map-near")])b.disabled=true;if($("#route-dialog").open)refreshRouteControls();
 $("#map-status").textContent="Recherche de ta position…";
 function done(){locating=false;for(const b of [$("#hero-near"),$("#map-near")])b.disabled=false;if($("#route-dialog").open)refreshRouteControls()}
 navigator.geolocation.getCurrentPosition(p=>{
  done();clearRoute();position={lat:p.coords.latitude,lng:p.coords.longitude};if($("#route-dialog").open){refreshRouteControls();$("#route-state").textContent="Position trouvée. Tu peux calculer le trajet."}
  $("#radius-filter").hidden=false;$("#radius-filter").value="";
  if(map&&userLayer){userLayer.clearLayers();L.circleMarker([position.lat,position.lng],{radius:8,color:"#fff",weight:3,fillColor:"#1768e2",fillOpacity:1}).addTo(userLayer).bindPopup("Ta position")}
  renderSpots(false);fitPositionAndSpots();toast("Position trouvée. Spots triés par proximité.");
 },err=>{
  done();renderSpots(false);if($("#route-dialog").open)$("#route-state").textContent="Position indisponible. Tu peux choisir une application de navigation.";
  toast(err.code===1?"Localisation refusée. Tu peux rechercher une ville.":"Impossible de trouver ta position. Essaie une ville.");
 },{enableHighAccuracy:false,timeout:12000,maximumAge:60000})
}
function closeExpanded(){let panel=$("#explorer-panel");panel.classList.remove("map-expanded");document.body.classList.remove("map-overlay-lock");setTimeout(()=>map?.invalidateSize(),120)}
function dialogOpen(d){if(!d.open)d.showModal()}
function side(title,body){$("#side-title").textContent=title;$("#side-body").innerHTML=body;dialogOpen($("#side-dialog"))}
function share(url,title){if(navigator.share){navigator.share({title,url}).catch(e=>{if(e.name!=="AbortError")copy(url)})}else copy(url)}
function copy(url){if(navigator.clipboard?.writeText){navigator.clipboard.writeText(url).then(()=>toast("Lien copié")).catch(()=>copyFallback(url))}else copyFallback(url)}
function copyFallback(url){const box=document.createElement("textarea");box.value=url;document.body.appendChild(box);box.select();try{document.execCommand("copy");toast("Lien copié")}catch{toast("Impossible de copier le lien")}box.remove()}
function openVideo(id){
 const v=videoById(id);if(!v)return;
 if($("#side-dialog").open)$("#side-dialog").close();
 const platform=v.instagram?"Instagram":"YouTube",url=safeUrl(v.url,[v.instagram?"instagram.com":"youtube.com","youtu.be"]);
 if(!url){toast("Lien vidéo indisponible.");return}
 $("#player-title").textContent=v.title;
 $("#player-help").textContent=v.instagram?"Le Reel s’ouvre sur Instagram.":"Si la lecture ne démarre pas, ouvre directement la vidéo sur YouTube.";
 $("#player-actions").innerHTML='<a class="btn primary" href="'+esc(url)+'" target="_blank" rel="noopener">'+icon(v.instagram?"instagram":"youtube")+" Voir sur "+platform+'</a><button class="btn outline" data-share-video="'+esc(v.id)+'">'+icon("share")+' Partager</button>'+(spotsForVideo(v).length?'<button class="btn outline" data-video-spot="'+esc(v.id)+'">'+icon("pin")+' Carte</button>':'');
 dialogOpen($("#video-dialog"));
 if(!v.instagram&&/^[A-Za-z0-9_-]{11}$/.test(v.id)){
  $("#player-body").innerHTML='<iframe title="'+esc(v.title)+'" src="https://www.youtube-nocookie.com/embed/'+encodeURIComponent(v.id)+'?autoplay=1&amp;playsinline=1&amp;rel=0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
 }else{
  const thumb=safeUrl(v.thumb);
  $("#player-body").innerHTML='<div class="player-preview">'+(thumb?'<img src="'+esc(thumb)+'" alt="">':'')+'<div class="player-preview-inner"><a class="btn primary" href="'+esc(url)+'" target="_blank" rel="noopener">'+icon(v.instagram?"instagram":"youtube")+" Voir sur "+platform+'</a><p>Ouverture de la vidéo sur '+platform+'.</p></div></div>';
 }
}
function openSpotDetail(id){const s=spotById(id);if(!s)return;$("#video-dialog").open&&$("#video-dialog").close();closeExpanded();const vids=videosForSpot(s),d=distance(s),v=vids[0],local=s.local;side(s.name,spotVideoThumb(s,"detail")+'<div class="detail-chips"><span>'+esc(s.cuisine||"Food spot")+'</span><span>'+esc(s.city||"")+'</span></div><p><strong>Adresse</strong><br>'+esc(s.address)+'</p>'+(d!==null?'<p>'+d.toFixed(1).replace(".",",")+' km à vol d’oiseau</p>':'')+'<div class="choice-row"><button type="button" class="btn primary" data-route-spot="'+esc(s.id)+'">'+icon("route")+' Y aller</button><button class="btn outline" data-fav="'+esc(spotKey(s.id))+'">'+icon("heart")+(favorites.has(spotKey(s.id))?" Enregistré":" Favori")+'</button><button class="btn outline" data-share-spot="'+esc(s.id)+'">'+icon("share")+' Partager</button></div><div class="setting-block"><h3>Vu dans les vidéos de Max</h3>'+(vids.length?vids.map(v=>'<button class="list-row list-video-button" data-play="'+esc(v.id)+'"><span class="list-content"><strong>'+esc(v.title)+'</strong><small>Lire la vidéo</small></span>'+icon("play")+'</button>').join(""):'<p>Vidéo associée à renseigner.</p>')+'</div><p class="form-note">'+(local?'Adresse ajoutée sur cet appareil.':"Adresse recensée à partir de la chaîne et de sources publiques. Vérifie les informations avant ton déplacement.")+'</p>'+(s.mapPrecision?'<p class="form-note">'+esc(s.mapPrecision)+'</p>':'')+(s.evidence?'<p class="form-note">'+esc(s.evidence)+'</p>':'')+(s.source?'<a class="source-link" href="'+esc(safeUrl(s.source))+'" target="_blank" rel="noopener">Source de l’adresse</a>':'')+(local?'<div style="margin-top:15px"><button class="btn outline" data-remove-spot="'+esc(s.id)+'">Supprimer cette adresse locale</button></div>':''))}
function openVideoSpot(id){const v=videoById(id),spots=v?spotsForVideo(v):[];if(!spots.length){toast("Adresse exacte à confirmer.");return}if($("#video-dialog").open)$("#video-dialog").close();if($("#side-dialog").open)$("#side-dialog").close();$("#spot-search").value="";$("#cuisine").value="";$("#city-filter").value="";$("#radius-filter").value="";spotFilter="all";renderSpots(false);location.hash="explorer";selectSpot(spots[0].id,true)}
function renderFavoritePanel(){let ss=allSpots().filter(s=>favorites.has(spotKey(s.id))),vs=allVideos().filter(v=>favorites.has(videoKey(v.id)));$("#side-body").innerHTML=ss.length||vs.length?'<h3>Spots enregistrés</h3>'+(ss.length?ss.map(s=>'<div class="list-row"><div class="list-content"><strong>'+esc(s.name)+'</strong><small>'+esc(s.address)+'</small><br><button class="list-open" data-detail-spot="'+esc(s.id)+'">Voir le spot</button></div><button class="remove" data-fav="'+esc(spotKey(s.id))+'">Retirer</button></div>').join(""):'<p>Aucun spot enregistré.</p>')+'<h3 style="margin-top:22px">Vidéos enregistrées</h3>'+(vs.length?vs.map(v=>'<div class="list-row">'+(!v.instagram?'<img src="'+esc(asset("assets/"+v.id+".jpg"))+'" alt="">':'')+'<div class="list-content"><strong>'+esc(v.title)+'</strong><button class="list-open" data-play="'+esc(v.id)+'">Regarder</button></div><button class="remove" data-fav="'+esc(videoKey(v.id))+'">Retirer</button></div>').join(""):'<p>Aucune vidéo enregistrée.</p>'):'<div class="empty-state"><span class="empty-icon">'+icon("heart")+'</span><h3>Ta liste est vide</h3><p>Enregistre les spots et vidéos que tu veux retrouver.</p></div>'}
function openFavorites(){side("Mes favoris","");renderFavoritePanel()}
function openCart(){side("Mon panier",Object.keys(cart).filter(k=>cart[k]>0).length?Object.keys(cart).filter(k=>cart[k]>0).map(k=>'<div class="list-row"><div class="list-content"><strong>T-shirt Max en Ville</strong><small>Taille '+esc(k)+' · Quantité '+cart[k]+'</small></div><button class="remove" data-dec-cart="'+esc(k)+'">−</button><button class="remove" data-add-cart="'+esc(k)+'">+</button></div>').join("")+'<p style="margin-top:18px">Prix à confirmer. Ce panier est une démonstration ; vente et livraison ne sont pas configurées.</p><button class="btn primary wide" id="demo-checkout">Continuer</button>':'<div class="empty-state"><span class="empty-icon">'+icon("bag")+'</span><h3>Ton panier est vide</h3><p>Choisis la taille de ton T-shirt dans la boutique.</p></div><button class="btn primary wide" id="shop-link">Voir la boutique</button>')}
function updateCart(size,change){if(!["S","M","L","XL"].includes(size))return;cart[size]=Math.max(0,Number(cart[size]||0)+change);if(!cart[size])delete cart[size];save("cart",cart);updateCounts();if($("#side-dialog").open&&$("#side-title").textContent==="Mon panier")openCart()}
function openEditor(){side("Ajouter une adresse",'<p>Ajoute un lieu vraiment vérifié. Cette adresse est enregistrée uniquement sur cet appareil, pas publiée pour les autres visiteurs.</p><form id="spot-form"><label>Nom du restaurant<input name="name" required maxlength="100" placeholder="Nom exact"></label><label>Adresse complète<input name="address" required maxlength="180" placeholder="Rue, code postal, ville"></label><div class="form-row"><label>Ville<input name="city" required maxlength="80"></label><label>Cuisine<input name="cuisine" required maxlength="60"></label></div><div class="form-row"><label>Latitude<input name="lat" type="number" step="any" min="-90" max="90" required></label><label>Longitude<input name="lng" type="number" step="any" min="-180" max="180" required></label></div><button class="btn outline" id="geocode" type="button">'+icon("pin")+' Rechercher les coordonnées</button><p id="geocode-state" class="form-note">Les coordonnées peuvent être récupérées avec le service public de géocodage français ou saisies manuellement.</p><label>Short associé<select name="video"><option value="">Aucune vidéo pour le moment</option>'+allVideos().map(v=>'<option value="'+esc(v.id)+'">'+esc(v.title)+'</option>').join("")+'</select></label><label style="display:flex;align-items:center;font-size:13px"><input style="width:auto" type="checkbox" required> Je confirme que l’adresse et les coordonnées sont exactes.</label><button class="btn primary" type="submit">Enregistrer localement</button></form>')}
function openSettings(){side("Configuration du site",'<p>Paramètres enregistrés sur cet appareil. Pour les publier pour tous les visiteurs, une mise à jour du site est nécessaire.</p><div class="setting-block"><h3>Réseaux sociaux et visuels</h3><form id="settings-form"><label>URL officielle Instagram<input type="url" name="instagram" value="'+esc(config.instagram||officialInstagram)+'" placeholder="https://www.instagram.com/…"></label><label>URL du visuel officiel du T-shirt<input type="url" name="product" value="'+esc(config.product||"")+'" placeholder="https://…"></label><label>URL de la bannière officielle<input type="url" name="banner" value="'+esc(config.banner||"")+'" placeholder="https://…"></label><button class="btn primary" type="submit">Enregistrer</button></form></div><div class="setting-block"><h3>Ajouter un Reel</h3><form id="reel-form"><label>URL officielle du Reel<input type="url" name="url" required placeholder="https://www.instagram.com/reel/…"></label><label>Titre<input name="title" required maxlength="150"></label><label>Vignette autorisée (facultatif)<input type="url" name="thumb" placeholder="https://…"></label><button class="btn outline" type="submit">Ajouter le Reel</button></form></div><div class="setting-block"><h3>Catalogue local</h3><button class="btn outline" data-new-spot>'+icon("plus")+' Ajouter une adresse</button><p class="form-note" style="margin-top:12px">Les données ajoutées sont conservées dans le navigateur.</p><button class="btn outline" id="export-data">Exporter mes données</button></div>')}
const productViews={
 all:{rect:[75,33,1393,1023],label:"Collection complète"},
 front:{rect:[82,41,544,1009],label:"Vue de face"},
 back:{rect:[641,41,442,1009],label:"Vue de dos"},
 chest:{rect:[1096,42,365,388],label:"Détail du logo poitrine"},
 sleeve:{rect:[1096,442,365,309],label:"Détail du logo manche"},
 neck:{rect:[1096,755,365,295],label:"Détail du logo au col"}
};
let productView="all",hasSuppliedProduct=true;
function setProductView(key,animate=true){
 if(!hasSuppliedProduct)key="all";
 const view=productViews[key];if(!view)return;productView=key;
 for(const b of $$("[data-product-view]")){b.setAttribute("aria-pressed",String(b.dataset.productView===key));b.parentElement.hidden=!hasSuppliedProduct}
 for(const [cropId,imgId] of [["#shop-crop","#product-image"],["#preview-crop","#product-preview-image"]]){
  const frame=$(cropId),img=$(imgId);
  if(!hasSuppliedProduct){frame.style.cssText="";img.style.cssText="";continue}
  const [x,y,w,h]=view.rect,ratio=w/h,frameRatio=1393/1023;
  frame.style.width=(ratio<frameRatio?ratio/frameRatio*100:100)+"%";frame.style.height=(ratio>frameRatio?frameRatio/ratio*100:100)+"%";
  img.style.width=(1541/w*100)+"%";img.style.height=(1075/h*100)+"%";img.style.left=(-x/w*100)+"%";img.style.top=(-y/h*100)+"%";
  img.alt=view.label+" du T-shirt Max en Ville";
  if(animate&&motionAllowed()&&frame.animate)frame.animate([{opacity:.55,transform:"scale(.985)"},{opacity:1,transform:"scale(1)"}],{duration:280,easing:"ease-out"});
 }
}
function applyConfig(){const ig=safeUrl(config.instagram||officialInstagram,["instagram.com"]),product=safeUrl(config.product),banner=safeUrl(config.banner);$("#youtube-link").href=channel;$("#social-youtube").href=channel;$("#social-youtube").target="_blank";$("#social-youtube").rel="noopener";$("#social-youtube").textContent="Voir la chaîne";$("#social-instagram").textContent="Suivre Max";$("#social-instagram").href=ig||officialInstagram;$("#instagram-state").textContent=ig?"Retrouve les contenus et l’actualité de Max.":"Profil officiel et Reels à connecter.";const productImg=$("#product-image"),previewImg=$("#product-preview-image"),localProduct=asset("assets/tshirt-max-en-ville.webp");function showProduct(src,isLocal){$("#shop-crop").hidden=false;productImg.hidden=false;$("#shirt-placeholder").hidden=true;$("#shop-visual").classList.toggle("supplied-shot",isLocal);$("#product-preview-frame").classList.toggle("supplied-shot",isLocal);productImg.src=src;previewImg.src=src;hasSuppliedProduct=isLocal;setProductView("all",false)}productImg.onerror=()=>{if(product&&productImg.getAttribute("src")!==localProduct){showProduct(localProduct,true)}else{$("#shop-crop").hidden=true;productImg.hidden=true;$("#shirt-placeholder").hidden=false;$("#open-product-preview").disabled=true;hasSuppliedProduct=false;setProductView("all",false)}};$("#open-product-preview").disabled=false;showProduct(product||localProduct,!product);const bannerImg=$("#official-banner");if(bannerImg){bannerImg.src=banner||asset("assets/channel-banner.jpg");bannerImg.onerror=()=>{bannerImg.onerror=null;bannerImg.src=asset("assets/channel-banner.jpg")}}}
function privacy(){side("Confidentialité",'<p>Les favoris, le panier et les paramètres sont conservés dans le stockage local de ton navigateur. Aucune commande réelle n’est effectuée.</p><p>La position n’est demandée qu’après avoir appuyé sur « Autour de moi » ou « Ma position ». Elle sert à centrer la carte et à calculer la distance à vol d’oiseau ; elle n’est pas enregistrée.</p><p>Le plan principal est intégré au site. La carte détaillée charge des tuiles OpenStreetMap ou IGN uniquement si tu l’actives. Le calcul d’itinéraire transmet les coordonnées de départ et d’arrivée à l’IGN uniquement après demande de calcul ; ces coordonnées ne sont pas enregistrées par ce site. Le lecteur YouTube ne se charge qu’après avoir cliqué sur une photo ou un bouton de lecture vidéo. Les liens externes ouvrent leur service respectif.</p><p>Les mentions légales et les informations commerciales restent à compléter avant mise en vente.</p>')}
document.addEventListener("click",e=>{let b=e.target.closest("button,a[data-action]");if(!b)return;const d=b.dataset;
 if(d.fav){toggleFavorite(d.fav);if($("#side-dialog").open&&$("#side-title").textContent!=="Mes favoris"&&d.fav.startsWith("spot:")&&$("#side-title").textContent===spotById(d.fav.slice(5))?.name)openSpotDetail(d.fav.slice(5));return}
 if(d.routeSpot){openRoutePlanner(d.routeSpot);return}if(d.play){openVideo(d.play);return}if(d.selectSpot){selectSpot(d.selectSpot);return}if(d.detailSpot){openSpotDetail(d.detailSpot);return}if(d.videoSpot){openVideoSpot(d.videoSpot);return}if(d.shareVideo){let v=videoById(d.shareVideo);if(v)share(v.url,v.title);return}
 if(d.mapPopup){openSpotDetail(d.mapPopup);return}if(d.shareSpot){let s=spotById(d.shareSpot);if(s){const url=s.local?routeUrl(s):location.origin+location.pathname+"#spot="+encodeURIComponent(s.id);share(url,s.name)}return}
 if(d.removeSpot){localSpots=localSpots.filter(s=>s.id!==d.removeSpot);save("spots",localSpots);favorites.delete(spotKey(d.removeSpot));save("favorites",Array.from(favorites));$("#side-dialog").close();refreshFilters();renderSpots(true);updateCounts();toast("Adresse locale supprimée");return}
 if(d.decCart){updateCart(d.decCart,-1);return}if(d.addCart){updateCart(d.addCart,1);return}
 if("configure" in d){openSettings();return}if("newSpot" in d){openEditor();return}
 if(d.videoFilter){videoFilter=d.videoFilter;showAllVideos=false;renderVideos(true);return}
 if(d.productView){setProductView(d.productView);return}
 if(d.size){selectedSize=d.size;bounce(b);$$("[data-size]").forEach(el=>{el.classList.toggle("selected",el.dataset.size===selectedSize);el.setAttribute("aria-pressed",el.dataset.size===selectedSize)});$("#add-cart").disabled=false;return}
 if(b.classList.contains("close-dialog")){b.closest("dialog").close();return}
 if(b.id==="demo-checkout"){toast("Paiement indisponible : prix et conditions à confirmer.");return}
 if(b.id==="shop-link"){$("#side-dialog").close();location.hash="boutique";return}
 if(b.id==="export-data"){const blob=new Blob([JSON.stringify({spots:localSpots,reels,config},null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="max-en-ville-catalogue-local.json";a.click();URL.revokeObjectURL(a.href);return}
 if(b.id==="geocode"){const f=$("#spot-form"),s=$("#geocode-state");if(!f.address.value.trim()){s.textContent="Saisis d’abord une adresse complète.";return}b.disabled=true;s.textContent="Recherche de l’adresse…";fetch("https://data.geopf.fr/geocodage/search?q="+encodeURIComponent(f.address.value)+"&limit=1").then(r=>r.json()).then(j=>{const a=j.features?.[0];if(!a||a.properties.score<.6||a.properties.type!=="housenumber")throw new Error("Adresse non reconnue");f.lat.value=a.geometry.coordinates[1];f.lng.value=a.geometry.coordinates[0];s.textContent="Adresse trouvée : "+a.properties.label+". Vérifie avant d’enregistrer."}).catch(()=>s.textContent="Adresse exacte non trouvée. Saisis les coordonnées manuellement.").finally(()=>b.disabled=false);return}
});
document.addEventListener("submit",e=>{if(e.target.id==="spot-form"){e.preventDefault();const f=new FormData(e.target),s={id:"local-"+Date.now(),name:f.get("name").trim(),address:f.get("address").trim(),city:f.get("city").trim(),cuisine:f.get("cuisine").trim(),lat:Number(f.get("lat")),lng:Number(f.get("lng")),videoIds:f.get("video")?[f.get("video")]:[],local:true};if(!s.name||!s.city||!s.address||!Number.isFinite(s.lat)||!Number.isFinite(s.lng))return;localSpots.push(s);save("spots",localSpots);$("#side-dialog").close();refreshFilters();renderSpots(false);selectSpot(s.id,true);toast("Adresse enregistrée sur cet appareil.");location.hash="explorer"}
 if(e.target.id==="settings-form"){e.preventDefault();let f=new FormData(e.target),instagram=safeUrl(f.get("instagram"),["instagram.com"]),product=safeUrl(f.get("product")),banner=safeUrl(f.get("banner"));if(f.get("instagram")&&!instagram||f.get("product")&&!product||f.get("banner")&&!banner){toast("Utilise une URL HTTPS valide.");return}config={instagram,product,banner};save("config",config);applyConfig();toast("Paramètres enregistrés localement.")}
 if(e.target.id==="reel-form"){e.preventDefault();let f=new FormData(e.target),url=safeUrl(f.get("url"),["instagram.com"]);if(!url||!new URL(url).pathname.includes("/reel/")){toast("Renseigne l’URL originale d’un Reel Instagram.");return}if(reels.some(v=>v.url===url)){toast("Ce Reel existe déjà.");return}reels.push({id:"reel-"+Date.now(),title:f.get("title").trim(),url,thumb:safeUrl(f.get("thumb")),instagram:true});save("reels",reels);renderVideos();e.target.reset();toast("Reel enregistré localement.")}
});
$("#hero-search-form").addEventListener("submit",e=>{e.preventDefault();let q=$("#hero-search").value;$("#spot-search").value=q;$("#video-search").value=q;spotFilter="all";videoFilter="all";showAllVideos=false;renderSpots(true);renderVideos(true);location.hash=filteredSpots().length||!q?"explorer":"videos"});
$("#spot-search").addEventListener("input",()=>renderSpots(false));$("#clear-spot-search").onclick=()=>{$("#spot-search").value="";renderSpots(true)};$("#spot-all").onclick=()=>{spotFilter="all";renderSpots(true)};$("#spot-favorites").onclick=()=>{spotFilter="favorites";renderSpots(true)};$("#cuisine").onchange=()=>renderSpots(true);$("#city-filter").onchange=()=>renderSpots(true);$("#radius-filter").onchange=()=>renderSpots(true);$("#video-search").oninput=()=>{showAllVideos=false;renderVideos(true)};$("#video-more").onclick=()=>{showAllVideos=!showAllVideos;renderVideos(true)};$("#hero-near").onclick=()=>{location.hash="explorer";locate()};$("#map-near").onclick=locate;$("#clear-position").onclick=clearPosition;$("#map-mode").onclick=()=>setMapMode(true);$("#map-integrated").onclick=()=>setMapMode(false);$("#route-map").onclick=openRoutePlanner;$("#route-destination").onchange=refreshRouteControls;$("#route-travel").onchange=refreshRouteControls;$("#route-locate").onclick=locate;$("#route-calculate").onclick=calculateRoute;$("#clear-route").onclick=clearRoute;$("#open-product-preview").onclick=()=>dialogOpen($("#product-dialog"));$("#fit-map").onclick=()=>{if(routeLine&&map)map.fitBounds(routeLine.getBounds(),{paddingTopLeft:[32,85],paddingBottomRight:[32,115],maxZoom:16,animate:motionAllowed()});else if(position)fitPositionAndSpots();else fitMarkers()};$("#map-list-toggle").onclick=()=>$(".map-sidebar").scrollIntoView({behavior:motionAllowed()?"smooth":"auto",block:"center"});$("#expand-map").onclick=()=>{let panel=$("#explorer-panel");panel.classList.add("map-expanded");document.body.classList.add("map-overlay-lock");setTimeout(()=>map?.invalidateSize(),100)};$("#close-expanded-map").onclick=closeExpanded;$("#open-favorites").onclick=openFavorites;$("#mobile-favorites").onclick=openFavorites;$("#open-cart").onclick=openCart;$("#open-spot-editor").onclick=openEditor;$("#open-settings").onclick=openSettings;$("#open-privacy").onclick=privacy;$("#add-cart").onclick=()=>{if(!selectedSize)return;updateCart(selectedSize,1);bounce($("#open-cart"));toast("T-shirt taille "+selectedSize+" ajouté au panier")};
$("#route-dialog").addEventListener("close",()=>{if(routeBusy&&!routeDestinationId)clearRoute()});$("#video-dialog").addEventListener("close",()=>$("#player-body").innerHTML="");$$("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#explorer-panel").classList.contains("map-expanded"))closeExpanded()});
const onHash=()=>{const hash=location.hash;if(hash.startsWith("#spot=")){const s=spotById(decodeURIComponent(hash.slice(6)));if(s)openSpotDetail(s.id)}$$(".desktop-nav a,.mobile-nav a").forEach(a=>a.classList.toggle("active",a.getAttribute("href")===(hash||"#accueil")))};window.addEventListener("hashchange",onHash);
$("#video-grid").addEventListener("scroll",syncRail,{passive:true});window.addEventListener("resize",()=>requestAnimationFrame(syncRail));
 $("#video-prev").onclick=()=>moveRail(-1);$("#video-next").onclick=()=>moveRail(1);
 $("#video-grid").addEventListener("keydown",e=>{if(e.target!==$("#video-grid")||!$("#video-grid").classList.contains("is-carousel"))return;if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();moveRail(e.key==="ArrowLeft"?-1:1)}});
 $("#motion-toggle").onclick=()=>{motionOff=!motionOff;save("motion-off",motionOff);applyMotion()};
 motionMedia.addEventListener?.("change",applyMotion);
 applyMotion();refreshFilters();applyConfig();renderVideos();renderSpots();updateCounts();initMap();onHash();setupScrollExperience();
