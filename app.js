// Enhanced SafeGarden app
document.addEventListener('DOMContentLoaded', async () => {
  // Elements
  const views = $$('.view');
  const navBtns = $$('.nav-btn');
  const gardenVisual = $('#gardenVisual');
  const moodRange = $('#moodRange'), moodPreview = $('#moodPreview'), moodNote = $('#moodNote');
  const playSound = $('#playSound'), stopSound = $('#stopSound'), soundSelect = $('#soundSelect');

  // Persistence keys
  const STORAGE = {
    GARDEN: 'safeGarden:garden_v2',
    JOURNAL: 'safeGarden:journal_v2',
    STIGMA: 'safeGarden:stigma_v2',
    HOPE: 'safeGarden:hope_v2',
    SOS: 'safeGarden:sos_v2'
  };

  // In-memory
  let state = loadState();

  // --- NAV ---
  navBtns.forEach(b => b.addEventListener('click', () => {
    navBtns.forEach(n=>n.classList.remove('active'));
    b.classList.add('active');
    const view = b.dataset.view;
    views.forEach(v => {
      if (v.id === view) { v.hidden = false; v.classList.add('active'); }
      else { v.hidden = true; v.classList.remove('active'); }
    });
  }));

  // Dark mode
  $('#darkToggle').addEventListener('click', ()=>{
    document.body.classList.toggle('dark');
    try { localStorage.setItem('safeGarden:dark', document.body.classList.contains('dark')); } catch(e) {}
  });
  if (localStorage.getItem('safeGarden:dark') === 'true') document.body.classList.add('dark');

  // Mood preview
  const MOOD_EMOJI = ['😭','😔','😐','🙂','😄'];
  moodRange.addEventListener('input', ()=> moodPreview.textContent = MOOD_EMOJI[+moodRange.value]);

  // Plant mood
  $('#moodForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const entry = {id: uid(), mood: +moodRange.value, note: moodNote.value.trim(), createdAt: timeNowISO(), ts: Date.now()};
    state.garden.unshift(entry); saveState(); moodNote.value=''; renderGarden();
  });

  $('#clearGarden').addEventListener('click', ()=> {
    if (confirm('Clear garden?')) { state.garden = []; saveState(); renderGarden(); }
  });

  $('#exportData').addEventListener('click', ()=>{
    const blob = new Blob([JSON.stringify(state)], {type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download='safegarden.json'; a.click();
    URL.revokeObjectURL(a.href);
  });

  $('#importBtn').addEventListener('click', ()=> $('#importFile').click());
  $('#importFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if(!f) return;
    const txt = await f.text();
    try { const parsed = JSON.parse(txt); state = parsed; saveState(); renderAll(); alert('Imported'); }
    catch(err){ alert('Invalid import'); }
  });

  // Render garden
  function renderGarden(){
    gardenVisual.innerHTML = '';
    if (!state.garden.length){ gardenVisual.textContent = 'Your garden is empty. Plant a mood.'; return; }
    state.garden.forEach(entry => {
      const div = document.createElement('div'); div.className='plant';
      const emoji = document.createElement('div'); emoji.className='emoji'; emoji.textContent = MOOD_EMOJI[entry.mood];
      const note = document.createElement('div'); note.className='note'; note.textContent = entry.note || new Date(entry.createdAt).toLocaleString();
      const age = document.createElement('div'); age.className='meta'; age.textContent = new Date(entry.createdAt).toLocaleDateString();
      div.appendChild(emoji); div.appendChild(note); div.appendChild(age);
      // Plant click to play small tone (feedback)
      div.addEventListener('click', ()=> {
        playTinyTone(entry.mood);
      });
      gardenVisual.appendChild(div);
    });
  }

  // --- Music Garden (WebAudio) ---
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  let ambientNodes = [];
  function startSoundscape(type){
    stopSoundscape();
    // create simple generative sounds using oscillators / noise
    if (type === 'rain'){
      // white-noise + lowpass for rain-like
      const bufferSize = 2 * audioCtx.sampleRate;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i=0;i<bufferSize;i++) output[i] = Math.random()*2-1;
      const whiteNoise = audioCtx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      const lp = audioCtx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value = 3000;
      whiteNoise.loop = true;
      whiteNoise.connect(lp);
      lp.connect(audioCtx.destination);
      whiteNoise.start();
      ambientNodes.push(whiteNoise, lp);
    } else if (type === 'waves'){
      // slow sine + amplitude mod
      const osc = audioCtx.createOscillator(); osc.type='sine'; osc.frequency.value = 0.5;
      const gain = audioCtx.createGain(); gain.gain.value=0.5;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      ambientNodes.push(osc, gain);
    } else if (type === 'birds'){
      // quick bell-like plucks by scheduling multiple oscillators
      const now = audioCtx.currentTime;
      for (let i=0;i<6;i++){
        const o = audioCtx.createOscillator(); o.type='sine'; o.frequency.value = 1000 + Math.random()*2000;
        const g = audioCtx.createGain(); g.gain.value = 0.0001;
        o.connect(g); g.connect(audioCtx.destination);
        const t = now + (i * 0.6);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t+0.02); g.gain.exponentialRampToValueAtTime(0.0001, t+0.5);
        o.start(t); o.stop(t+0.6);
      }
    } else if (type === 'ambient'){
      const osc1 = audioCtx.createOscillator(); osc1.type='sine'; osc1.frequency.value=220;
      const osc2 = audioCtx.createOscillator(); osc2.type='sine'; osc2.frequency.value=440;
      const g = audioCtx.createGain(); g.gain.value=0.05;
      osc1.connect(g); osc2.connect(g); g.connect(audioCtx.destination);
      osc1.start(); osc2.start();
      ambientNodes.push(osc1, osc2, g);
    }
  }
  function stopSoundscape(){ ambientNodes.forEach(n=>{ try{ if(n.stop) n.stop(); else n.disconnect(); } catch(e){} }); ambientNodes=[]; }

  $('#playSound').addEventListener('click', ()=> {
    const v = soundSelect.value;
    try { audioCtx.resume(); } catch(e){}
    if (v !== 'none') startSoundscape(v);
  });
  $('#stopSound').addEventListener('click', ()=> stopSoundscape());

  function playTinyTone(mood){
    // small feedback tone mapped to mood
    const freq = 220 + mood * 120;
    const o = audioCtx.createOscillator(); o.type='sine'; o.frequency.value=freq;
    const g = audioCtx.createGain(); g.gain.value=0.001;
    o.connect(g); g.connect(audioCtx.destination);
    g.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.2);
    o.start(); o.stop(audioCtx.currentTime + 0.3);
  }

  // --- Microtools ---
  let breathInterval = null;
  $('#startBreath').addEventListener('click', ()=> {
    if (breathInterval) clearInterval(breathInterval);
    const phases = ['Inhale','Hold','Exhale','Hold']; let i=0; const display = $('#breathTimer');
    display.textContent = phases[i];
    document.getElementById('breathVisual').textContent = '🌱';
    breathInterval = setInterval(()=> {
      i++; if(i>=phases.length) i=0;
      display.textContent = phases[i];
      // visual pulse
      const vis = document.getElementById('breathVisual');
      vis.style.transform = (i%2===0)?'scale(1.05)':'scale(0.95)';
    }, 4000);
  });
  $('#stopBreath').addEventListener('click', ()=> { if(breathInterval) clearInterval(breathInterval); breathInterval=null; $('#breathTimer').textContent='00:00'; });

  $('#groundStart').addEventListener('click', ()=> {
    const prompts = ['5 things you can see','4 things you can touch','3 things you can hear','2 things you can smell','1 positive thing about yourself'];
    const list = $('#groundList'); list.innerHTML=''; prompts.forEach(p=>{ const li=document.createElement('li'); li.textContent=p; list.appendChild(li);}); list.hidden=false;
  });

  $('#cbtBtn').addEventListener('click', ()=> {
    const t = $('#cbtInput').value.trim();
    if(!t){ $('#cbtResult').textContent='Type a thought to reflect on.'; return; }
    $('#cbtResult').textContent = `Evidence for: ... | Evidence against: ... | Balanced thought: ... (try writing 1-2 lines)`;
  });

  // --- Journal (obfuscated storage) ---
  $('#journalForm').addEventListener('submit', (e)=>{
    e.preventDefault();
    const text = $('#journalText').value.trim();
    if(!text) return;
    state.journal.unshift({id: uid(), text: obfuscate(text), createdAt: timeNowISO()});
    saveState(); $('#journalText').value=''; renderJournal();
  });
  $('#journalClear').addEventListener('click', ()=>{ if(confirm('Clear all journal entries?')){ state.journal=[]; saveState(); renderJournal(); }});
  function renderJournal(){
    const out = $('#journalList'); out.innerHTML='';
    if(!state.journal.length){ out.textContent='No entries yet.'; return; }
    state.journal.forEach(e => {
      const div = document.createElement('div'); div.className='journal-entry';
      const meta = document.createElement('div'); meta.className='meta'; meta.textContent = new Date(e.createdAt).toLocaleString();
      const txt = document.createElement('div'); txt.textContent = deobfuscate(e.text);
      const del = document.createElement('button'); del.className='btn'; del.textContent='Delete';
      del.addEventListener('click', ()=> { if(confirm('Delete?')){ state.journal = state.journal.filter(x=>x.id!==e.id); saveState(); renderJournal(); }});
      div.appendChild(meta); div.appendChild(txt); div.appendChild(del); out.appendChild(div);
    });
  }

  // --- Stigma Wall ---
  $('#stigmaForm').addEventListener('submit', (e)=> {
    e.preventDefault();
    const val = $('#stigmaInput').value.trim(); if(!val) return;
    state.stigma.unshift({id:uid(), text: val, createdAt: timeNowISO()});
    saveState(); $('#stigmaInput').value=''; renderStigma();
  });
  $('#stigmaClear').addEventListener('click', ()=>{ if(confirm('Clear stigma wall?')){ state.stigma=[]; saveState(); renderStigma(); }});
  function renderStigma(){
    const list = $('#stigmaList'); list.innerHTML='';
    if(!state.stigma.length){ list.textContent='No posts yet.'; return; }
    state.stigma.forEach(p=>{ const li=document.createElement('li'); li.className='stigma-entry'; li.textContent = p.text + ' — ' + new Date(p.createdAt).toLocaleDateString(); list.appendChild(li);});
  }

  // --- Beacon (sample resources + geolocation) ---
  $('#sampleBtn').addEventListener('click', ()=> renderResources(sampleResources()));
  $('#locateBtn').addEventListener('click', ()=> {
    if(!navigator.geolocation){ alert('Geolocation not supported'); return; }
    $('#locateBtn').disabled=true;
    navigator.geolocation.getCurrentPosition(pos => {
      $('#locateBtn').disabled=false;
      renderResources(sampleResources(), {lat: pos.coords.latitude, lon: pos.coords.longitude});
    }, err => { $('#locateBtn').disabled=false; alert('Permission denied or unavailable'); }, {timeout:10000});
  });
  function renderResources(list, coords=null){
    const ul = $('#resourceList'); ul.innerHTML='';
    if(coords){ list.forEach(r => r._d = haversine(coords.lat, coords.lon, r.lat, r.lon)); list.sort((a,b)=>a._d - b._d); }
    list.forEach(r=>{ const li=document.createElement('li'); li.className='resource-item'; li.innerHTML = `<strong>${r.name}</strong> <div class="muted">${r.type}</div> ${r.phone? `<a href="tel:${r.phone}">Call</a>` : ''} ${r.url? `<a href="${r.url}" target="_blank">Visit</a>`:''}`; ul.appendChild(li);});
  }
  function sampleResources(){ return [
    {name:'Community Health Center', type:'Clinic', lat:28.6139, lon:77.2090, phone:'01112345678', url:'#'},
    {name:'Mindful Online Support', type:'Peer (online)', lat:0, lon:0, phone:'', url:'https://example.com'},
    {name:'Youth Counseling Hub', type:'Counseling', lat:19.0760, lon:72.8777, phone:'02212345678', url:'#'}
  ]; }
  function haversine(lat1,lon1,lat2,lon2){ function r(v){return v*Math.PI/180;} const R=6371; const dlat=r(lat2-lat1), dlon=r(lon2-lon1); const a=Math.sin(dlat/2)**2+Math.cos(r(lat1))*Math.cos(r(lat2))*Math.sin(dlon/2)**2; return 2*R*Math.asin(Math.sqrt(a)); }

  // --- HopeBox (encrypted local) ---
  // Use simple AES-GCM via WebCrypto (key derived from passphrase). Files (images/audio) stored as base64 in localStorage (for prototyping).
  async function deriveKey(passphrase, salt){
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey('raw', enc.encode(passphrase), {name:'PBKDF2'}, false, ['deriveKey']);
    return window.crypto.subtle.deriveKey({name:'PBKDF2', salt: salt, iterations: 150000, hash: 'SHA-256'}, keyMaterial, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
  }
  async function encryptWithKey(key, data){
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const ct = await window.crypto.subtle.encrypt({name:'AES-GCM', iv}, key, data);
    // return iv + ciphertext (base64)
    const combined = new Uint8Array(iv.byteLength + ct.byteLength);
    combined.set(iv,0); combined.set(new Uint8Array(ct), iv.byteLength);
    return btoa(String.fromCharCode(...combined));
  }
  async function decryptWithKey(key, b64){
    const combined = Uint8Array.from(atob(b64), c=>c.charCodeAt(0));
    const iv = combined.slice(0,12);
    const ct = combined.slice(12);
    const plain = await window.crypto.subtle.decrypt({name:'AES-GCM', iv}, key, ct);
    return new Uint8Array(plain);
  }

  $('#addHope').addEventListener('click', async ()=>{
    const pass = $('#hopePass').value;
    if(!pass){ alert('Set a passphrase to add/view HopeBox'); return; }
    const salt = new TextEncoder().encode('safeGardenHopeSalt');
    const key = await deriveKey(pass, salt);
    // collect inputs
    const text = $('#hopeText').value.trim();
    const imgFile = $('#hopeImage').files[0];
    const audioFile = $('#hopeAudio').files[0];
    const item = {id:uid(), createdAt: timeNowISO(), text: text || ''};
    // images -> base64
    if(imgFile){
      const b = await imgFile.arrayBuffer();
      const enc = new Uint8Array(b);
      const ct = await encryptWithKey(key, enc);
      item.image = {name: imgFile.name, data: ct};
    }
    if(audioFile){
      const b = await audioFile.arrayBuffer();
      const enc = new Uint8Array(b);
      const ct = await encryptWithKey(key, enc);
      item.audio = {name: audioFile.name, data: ct};
    }
    // encrypt text as well
    if(text){
      const tarr = new TextEncoder().encode(text);
      item.text = await encryptWithKey(key, tarr);
    }
    state.hope.unshift(item); saveState(); $('#hopeText').value=''; $('#hopeImage').value=''; $('#hopeAudio').value=''; alert('Saved to HopeBox (encrypted).');
  });

  $('#unlockHope').addEventListener('click', async ()=>{
    const pass = $('#hopePass').value;
    if(!pass){ alert('Enter passphrase'); return; }
    const salt = new TextEncoder().encode('safeGardenHopeSalt');
    const key = await deriveKey(pass, salt);
    const ul = $('#hopeList'); ul.innerHTML='';
    for (const item of state.hope){
      const li = document.createElement('li'); li.className='hope-item';
      const meta = document.createElement('div'); meta.className='meta'; meta.textContent = new Date(item.createdAt).toLocaleString();
      li.appendChild(meta);
      if(item.text){
        try {
          const dec = await decryptWithKey(key, item.text);
          li.appendChild(Object.assign(document.createElement('div'), {textContent: new TextDecoder().decode(dec)}));
        } catch(e){ li.appendChild(Object.assign(document.createElement('div'), {textContent: '[Unable to decrypt text - wrong passphrase]'})); }
      }
      if(item.image){
        try {
          const dec = await decryptWithKey(key, item.image.data);
          const blob = new Blob([dec], {type: 'image/*'});
          const url = URL.createObjectURL(blob);
          const img = document.createElement('img'); img.src = url; img.style.maxWidth='200px'; li.appendChild(img);
        } catch(e){ li.appendChild(Object.assign(document.createElement('div'), {textContent: '[Unable to decrypt image]'})); }
      }
      if(item.audio){
        try {
          const dec = await decryptWithKey(key, item.audio.data);
          const blob = new Blob([dec], {type: 'audio/*'});
          const url = URL.createObjectURL(blob);
          const a = document.createElement('audio'); a.controls=true; a.src=url; li.appendChild(a);
        } catch(e){ li.appendChild(Object.assign(document.createElement('div'), {textContent: '[Unable to decrypt audio]'})); }
      }
      ul.appendChild(li);
    }
  });

  // --- Insights (TF.js small linear regression) ---
  $('#trainBtn').addEventListener('click', async ()=> {
    $('#insightSummary').textContent = 'Training model...';
    const data = state.garden.slice().reverse(); // oldest -> newest
    if (data.length < 4){ $('#insightSummary').textContent = 'Need at least 4 mood entries for insights.'; return; }

    // prepare X: index (0..n-1), y: mood numeric
    const xs = tf.tensor2d(data.map((d,i)=>[i]));
    const ys = tf.tensor2d(data.map(d=>[d.mood]));
    const model = tf.sequential();
    model.add(tf.layers.dense({units:8, activation:'relu', inputShape:[1]}));
    model.add(tf.layers.dense({units:1}));
    model.compile({optimizer: tf.train.adam(0.1), loss:'meanSquaredError'});
    await model.fit(xs, ys, {epochs:70, verbose:0});
    // predict next 3 points
    const nextIdx = data.length;
    const predsTensor = model.predict(tf.tensor2d([[nextIdx],[nextIdx+1],[nextIdx+2]]));
    const preds = Array.from(predsTensor.dataSync()).map(v=>Math.min(Math.max(v,0),4));
    // simple trend detection
    const avgRecent = data.slice(-5).reduce((s,d)=>s+d.mood,0)/Math.min(5,data.length);
    const trend = preds[0] > avgRecent+0.2 ? 'improving' : preds[0] < avgRecent-0.2 ? 'declining' : 'stable';
    $('#insightSummary').innerHTML = `<strong>Trend:</strong> ${trend}. Predicted next moods: ${preds.map(p=>p.toFixed(2)).join(', ')}`;
    // small chart (ASCII-like)
    const chart = $('#insightChart'); chart.innerHTML = ''; data.forEach((d,i)=>{
      const bar = document.createElement('div'); bar.textContent = `${i}: ${MOOD_EMOJI[d.mood]} (${d.mood})`; chart.appendChild(bar);
    });
    chart.appendChild(Object.assign(document.createElement('div'), {textContent: 'Predictions: ' + preds.map(p=>p.toFixed(2)).join(', ')}));
    xs.dispose(); ys.dispose(); predsTensor.dispose();
  });

  // --- HopeBox and other renderers ---
  function renderAll(){ renderGarden(); renderJournal(); renderStigma(); }
  function loadState(){
    try { const raw = localStorage.getItem('safeGarden:state_v3'); return raw ? JSON.parse(raw) : {garden:[], journal:[], stigma:[], hope:[], sos:{phone:''}}; } catch(e){ return {garden:[], journal:[], stigma:[], hope:[], sos:{phone:''}}; }
  }
  function saveState(){ try { localStorage.setItem('safeGarden:state_v3', JSON.stringify(state)); } catch(e){} }
  function renderJournal(){ /* implemented above by renderJournal call */ }
  function renderStigma(){ /* implemented above */ renderStigma = ()=>{} } // placeholder (already defined earlier)
  // but call actual versions:
  function renderStigma(){ const list = $('#stigmaList'); list.innerHTML=''; if(!state.stigma.length) { list.textContent='No posts yet.'; return; } state.stigma.forEach(p=>{ const li=document.createElement('li'); li.textContent = p.text; list.appendChild(li); }); }

  // initial render
  renderAll();

  // --- Crisis modal (robust) ---
  const modal = $('#modal'); const crisisBtn = $('#crisisBtn'); const modalClose = $('#modalClose');
  function closeModal(){ modal.removeAttribute('data-open'); modal.hidden = true; }
  function openModal(){ modal.setAttribute('data-open','true'); modal.hidden = false; }
  crisisBtn.addEventListener('click', openModal);
  modalClose.addEventListener('click', closeModal);
  modal.addEventListener('click', (e)=> { if(e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e)=> { if(e.key === 'Escape' && modal.getAttribute('data-open')==='true') closeModal(); });

  // --- SOS Mode: double-tap header to show dialog with prefilled message ---
  const header = document.getElementById('header'); let lastTap = 0;
  header.addEventListener('click', (e)=> {
    const now = Date.now();
    if (now - lastTap < 400){
      // double-tap detected
      const phone = state.sos?.phone || '';
      if(!phone){ alert('No SOS contact set. Click flag icon to set one.'); return; }
      // show options: WhatsApp prefilled or SMS link
      const sms = `sms:${phone}?&body=${encodeURIComponent('I need help. My approximate location: [share manually].')}`;
      const wa = `https://wa.me/${phone.replace(/[^0-9]/g,'')}?text=${encodeURIComponent('I need help. Please check on me.')}`;
      const ok = confirm('Open SOS options? (OK -> SMS, Cancel -> WhatsApp)');
      if(ok) window.location.href = sms; else window.open(wa,'_blank');
    }
    lastTap = now;
  });

  // small sos config modal
  $('#sosConfigBtn').addEventListener('click', ()=> $('#sosModal').hidden = false);
  $('#sosModal .modal-close').addEventListener('click', ()=> $('#sosModal').hidden = true);
  $('#saveSos').addEventListener('click', ()=> {
    const phone = $('#sosPhone').value.trim();
    state.sos = {phone}; saveState(); $('#sosModal').hidden = true; alert('SOS saved.');
  });

  // sosModal escape closure
  $('#sosModal').addEventListener('click', e=> { if(e.target === $('#sosModal')) $('#sosModal').hidden = true; });

  // --- Tiny helpers/tone ---
  function playTinyTone(mood){
    try {
      const ctx = audioCtx;
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type='sine';
      o.frequency.value = 240 + mood * 100;
      g.gain.value = 0.0001; o.connect(g); g.connect(ctx.destination);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      o.start(); o.stop(ctx.currentTime + 0.25);
    } catch(e){}
  }

  // --- Small utility (already in utils but safe) ---
  function obfuscate(text){ try { return btoa(unescape(encodeURIComponent(text))); } catch(e){ return text; } }
  function deobfuscate(text){ try { return decodeURIComponent(escape(atob(text))); } catch(e){ return text; } }

  // --- render helpers used earlier ---
  function renderJournal(){
    const out = $('#journalList'); out.innerHTML='';
    if(!state.journal.length){ out.textContent='No entries yet.'; return; }
    state.journal.forEach(e => {
      const div = document.createElement('div'); div.className='journal-entry';
      const meta = document.createElement('div'); meta.className='meta'; meta.textContent = new Date(e.createdAt).toLocaleString();
      const txt = document.createElement('div'); txt.textContent = deobfuscate(e.text);
      const del = document.createElement('button'); del.className='btn'; del.textContent='Delete';
      del.addEventListener('click', ()=> { if(confirm('Delete?')){ state.journal = state.journal.filter(x=>x.id!==e.id); saveState(); renderJournal(); }});
      div.appendChild(meta); div.appendChild(txt); div.appendChild(del); out.appendChild(div);
    });
  }

  function renderGarden(){ gardenVisual.innerHTML=''; if(!state.garden.length){ gardenVisual.textContent='Your garden is empty.'; return; }
    state.garden.forEach(entry => {
      const div = document.createElement('div'); div.className='plant';
      const emoji = document.createElement('div'); emoji.className='emoji'; emoji.textContent = MOOD_EMOJI[entry.mood];
      const note = document.createElement('div'); note.className='note'; note.textContent = entry.note || new Date(entry.createdAt).toLocaleString();
      const age = document.createElement('div'); age.className='meta'; age.textContent = new Date(entry.createdAt).toLocaleDateString();
      div.appendChild(emoji); div.appendChild(note); div.appendChild(age);
      div.addEventListener('click', ()=> playTinyTone(entry.mood));
      gardenVisual.appendChild(div);
    });
  }

  function renderStigma(){ const list = $('#stigmaList'); list.innerHTML=''; if(!state.stigma.length){ list.textContent='No posts yet.'; return; }
    state.stigma.forEach(p=>{ const li=document.createElement('li'); li.className='stigma-entry'; li.textContent = p.text; list.appendChild(li);});
  }

  // initial render call (ensure functions used are the correct ones)
  renderGarden(); renderJournal(); renderStigma();

  // --- load/save wrapper using unified key ---
  function loadState(){
    try { const raw = localStorage.getItem('safeGarden:state_v3'); return raw ? JSON.parse(raw) : {garden:[], journal:[], stigma:[], hope:[], sos:{phone:''}}; } catch(e){ return {garden:[], journal:[], stigma:[], hope:[], sos:{phone:''}}; }
  }
  function saveState(){ try { localStorage.setItem('safeGarden:state_v3', JSON.stringify(state)); } catch(e){} }

}); // DOMContentLoaded end
