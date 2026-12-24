"use strict";
document.addEventListener("DOMContentLoaded", () => {
  const $ = (s, p = document) => p.querySelector(s);
  const $$ = (s, p = document) => [...p.querySelectorAll(s)];
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const menuToggle = $("#menuToggle"), navLinks = $("#navLinks");
  if (menuToggle && navLinks) {
    const closeMenu = () => { navLinks.classList.remove("open"); menuToggle.classList.remove("active"); menuToggle.setAttribute("aria-expanded", "false"); document.body.classList.remove("menu-open"); };
    menuToggle.addEventListener("click", () => {
      const isOpen = !navLinks.classList.contains("open");
      navLinks.classList.toggle("open", isOpen); menuToggle.classList.toggle("active", isOpen);
      menuToggle.setAttribute("aria-expanded", String(isOpen)); document.body.classList.toggle("menu-open", isOpen);
    });
    $$("a", navLinks).forEach(a => a.addEventListener("click", closeMenu));
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
    window.addEventListener("resize", () => { if (window.innerWidth > 760) closeMenu(); });
  }

  const tagEl = $("#rotatingTag");
  if (tagEl && !prefersReducedMotion) {
    const phrases = ["One Band, One Sound", "Serve The Song", "Trombonist · NADAMB"];
    let pi = 0, ci = phrases[0].length, deleting = false;
    const typeLoop = () => {
      const word = phrases[pi]; ci += deleting ? -1 : 1;
      tagEl.textContent = word.slice(0, ci);
      let delay = deleting ? 40 : 90;
      if (!deleting && ci === word.length) { delay = 1600; deleting = true; }
      else if (deleting && ci === 0) { deleting = false; pi = (pi + 1) % phrases.length; delay = 300; }
      setTimeout(typeLoop, delay);
    };
    setTimeout(typeLoop, 1600);
  }

  const progress = $("#progress"), toTop = $("#toTop");
  const updateUI = () => {
    const st = window.scrollY || document.documentElement.scrollTop;
    const sh = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.width = `${sh > 0 ? (st / sh) * 100 : 0}%`;
    if (toTop) toTop.classList.toggle("show", st > 400);
  };
  window.addEventListener("scroll", updateUI, { passive: true }); updateUI();
  if (toTop) toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" }));
  const cards = $$(".card");
  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    const obs = new IntersectionObserver(es => { es.forEach(en => { if (en.isIntersecting) { en.target.classList.add("visible"); obs.unobserve(en.target); } }); }, { threshold: 0.12 });
    cards.forEach(c => obs.observe(c));
  } else cards.forEach(c => c.classList.add("visible"));
  const sections = $$("main section[id]"), navAs = $$("#navLinks a[href^='#']");
  if ("IntersectionObserver" in window && sections.length) {
    const secObs = new IntersectionObserver(es => { es.forEach(en => { if (!en.isIntersecting) return; navAs.forEach(a => a.classList.toggle("active", a.getAttribute("href") === `#${en.target.id}`)); }); }, { rootMargin: "-30% 0px -60% 0px", threshold: 0 });
    sections.forEach(s => secObs.observe(s));
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let actx = null, limiter = null, currentTone = "warm";
  const toneSettings = { warm: { vol: 0.22, filterMult: 3, q: 0.8, vibrato: 3 }, bright: { vol: 0.18, filterMult: 5, q: 0.7, vibrato: 4 }, soft: { vol: 0.16, filterMult: 2, q: 1.2, vibrato: 2 } };
  function ctx() {
    if (!actx) { actx = new AudioCtx(); limiter = actx.createDynamicsCompressor(); limiter.threshold.value = -8; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.2; limiter.connect(actx.destination); }
    if (actx.state === "suspended") actx.resume(); return actx;
  }
  const activePads = {};
  function startPad(padEl, freq) {
    const c = ctx(), t = c.currentTime, settings = toneSettings[currentTone] || toneSettings.warm;
    const master = c.createGain(); master.gain.setValueAtTime(0, t); master.gain.linearRampToValueAtTime(settings.vol, t + 0.15);
    const filter = c.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = freq * settings.filterMult; filter.Q.value = settings.q;
    master.connect(filter); filter.connect(limiter);
    const lfo = c.createOscillator(); lfo.frequency.value = 5.5; const lfoGain = c.createGain(); lfoGain.gain.value = settings.vibrato; lfo.connect(lfoGain); lfo.start(t);
    const oscillators = [];
    [0, -4, 4].forEach((detune, i) => {
      const osc = c.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = freq; osc.detune.value = detune; lfoGain.connect(osc.detune);
      const g = c.createGain(); g.gain.value = i === 0 ? 0.7 : 0.3; osc.connect(g); g.connect(master); osc.start(t); oscillators.push(osc);
    });
    activePads[padEl.dataset.padId] = { master, oscillators, lfo };
    if (padEl.classList) padEl.classList.add("playing");
  }
  function stopPad(padEl) {
    const active = activePads[padEl.dataset.padId]; if (!active) return;
    const c = ctx(), t = c.currentTime;
    active.master.gain.cancelScheduledValues(t); active.master.gain.setValueAtTime(active.master.gain.value, t); active.master.gain.linearRampToValueAtTime(0, t + 0.4);
    active.oscillators.forEach(o => o.stop(t + 0.5)); active.lfo.stop(t + 0.5);
    delete activePads[padEl.dataset.padId]; if (padEl.classList) padEl.classList.remove("playing");
  }
  function stopAllPads() { Object.keys(activePads).forEach(id => { const p = document.querySelector(`[data-pad-id="${id}"]`); if (p) stopPad(p); }); }
  const toneButtons = $$(".tone-btn");
  toneButtons.forEach(btn => btn.addEventListener("click", () => {
    if (!toneSettings[btn.dataset.tone]) return; currentTone = btn.dataset.tone;
    toneButtons.forEach(b => b.classList.toggle("active", b === btn)); stopAllPads();
  }));
  $$(".horn-pads .pad").forEach((pad, i) => {
    pad.dataset.padId = "pad" + i;
    pad.addEventListener("pointerdown", e => {
      e.preventDefault(); const freq = Number(pad.getAttribute("data-freq")); if (!freq) return;
      if (activePads[pad.dataset.padId]) { stopPad(pad); return; }
      stopAllPads(); startPad(pad, freq);
    });
  });

  /* TRAINED BOT v2 — pocket jie */
  const assistantButton = $("#pj-ai-btn"), assistantBox = $("#pj-ai-box"), assistantClose = $("#pj-ai-close"), assistantMessages = $("#pj-ai-messages"), assistantInput = $("#pj-ai-text"), assistantSend = $("#pj-ai-send");
  const booking = { event: "", date: "", location: "", details: "" };
  let bookingStep = 0, assistantStarted = false, awaitingBooking = false;
  const whatsappNumber = "233534749409";
  const ADOM_KNOWLEDGE = [
    { keys: ["price","how much","cost","charge","fee","quote","amount"], answer: "Price depends on event type, location and hours. Use the Instant Quote Calculator on this page for an estimate — Within Accra is lowest travel, Cape Coast / Kumasi adds transport. For final price, I go collect your details and send to Adom on WhatsApp. Want to start booking?" },
    { keys: ["where","location","based","accra","taifa","wakiiki"], answer: "Adom is based in Taifa–Wakiiki, Accra, Ghana. He travels for events — Accra, Cape Coast (CCTU), Kumasi and other towns. Where is your event?" },
    { keys: ["when","available","free","date","friday","saturday","sunday"], answer: "Adom is available Friday to Sunday for church programmes and live events. Tell me your date and I will check with him. What date is your event?" },
    { keys: ["teach","lesson","learn","training","student","beginner","brigade"], answer: "Yes! Adom trains others — Beginners, Brigade players and Church players. Breathing, embouchure, reading and playing with a band. Use the Lesson Quiz on this page to find your plan, or tell me: are you a beginner, brigade or church player?" },
    { keys: ["studio","record","stem","track","beat","producer"], answer: "Yes! For studio, send your MP3/WAV demo via Google Drive link. Adom records real trombone stems — Highlife Brass, Gospel Worship Pads or Brigade Fanfare. What style do you want?" },
    { keys: ["wedding","marriage","bridal"], answer: "Perfect for weddings! Adom plays Bridal Processional, Offertory, Praise Medley and Recessional. Use the Event Timeline Builder on this page to pick where you want trombone. What date is your wedding?" },
    { keys: ["church","worship","programme","program","crusade","convention"], answer: "Adom plays for NADAMB — Northern Accra Diocese — and Methodist Brigade. Church programmes, conventions, crusades and parades na him main work. What church / programme be this?" },
    { keys: ["who","about","adom","yourself","bio"], answer: "Adom Nyarko-Yeboah — Professional Trombonist, NADAMB, member of Association of Methodist Brigade, Civil Engineering student at CCTU. Focus: training others and serving. One Band, One Sound." },
    { keys: ["tiktok","instagram","facebook","social","follow"], answer: "Follow am: TikTok @nanakwadwo211, Instagram @nanakwadwo_573, Facebook Adom Nyarko-Yeboah. Links dey for Contact section too." },
    { keys: ["phone","call","number","contact","whatsapp"], answer: "You fit call / WhatsApp Adom direct on 053 474 9409. Or I fit collect your booking here and send am to him for WhatsApp. Want to book?" },
    { keys: ["hello","hi","hey","good morning","good afternoon","good evening","merry christmas","christmas"], answer: "Hello! Merry Christmas! Welcome to Adom's page. I fit help you book Adom, ask about lessons, studio or quote. What do you want to do today?" },
    { keys: ["thank","thanks","great","nice"], answer: "You are welcome! Anything else? You fit ask about booking, lessons, studio or price." },
  ];
  function findKnowledge(msg){ const n = msg.toLowerCase(); for(const item of ADOM_KNOWLEDGE){ if(item.keys.some(k => n.includes(k))) return item.answer; } return null; }
  function openAssistant() {
    if (!assistantBox || !assistantButton) return;
    assistantBox.classList.add("open"); assistantBox.setAttribute("aria-hidden", "false"); assistantButton.setAttribute("aria-expanded", "true");
    if (!assistantStarted) { assistantStarted = true; addBotMessage("Hello! Merry Christmas! Welcome to Adom's booking assistant."); addBotMessage("I sabi answer questions about booking, price, lessons, studio, location and availability. Ask me anything, or tap one:"); showQuickOptions(["Book Adom","How much?","Trombone Lessons","Studio Recording","Where are you?","When are you free?"]); }
    setTimeout(() => { if (assistantInput) assistantInput.focus(); }, 200);
  }
  function closeAssistant() { if (!assistantBox || !assistantButton) return; assistantBox.classList.remove("open"); assistantBox.setAttribute("aria-hidden", "true"); assistantButton.setAttribute("aria-expanded", "false"); }
  function addMessage(msg, type = "bot") { if (!assistantMessages) return null; const el = document.createElement("div"); el.className = `pj-msg ${type === "user" ? "pj-user" : "pj-bot"}`; el.textContent = msg; assistantMessages.appendChild(el); assistantMessages.scrollTop = assistantMessages.scrollHeight; return el; }
  function addBotMessage(m) { return addMessage(m, "bot"); }
  function addUserMessage(m) { return addMessage(m, "user"); }
  function showQuickOptions(options) { if (!assistantMessages) return; const c = document.createElement("div"); c.className = "pj-quick"; options.forEach(opt => { const b = document.createElement("button"); b.type = "button"; b.textContent = opt; b.addEventListener("click", () => { c.remove(); handleAssistantMessage(opt); }); c.appendChild(b); }); assistantMessages.appendChild(c); assistantMessages.scrollTop = assistantMessages.scrollHeight; }
  function showWhatsAppLink() { if (!assistantMessages) return; const msg = ["Hello Adom, I would like to make a booking enquiry.", "", `Event: ${booking.event}`, `Date: ${booking.date}`, `Location: ${booking.location}`, `Additional details: ${booking.details || "Not provided"}`, "", "Please let me know your availability and booking details."].join("\n"); const link = document.createElement("a"); link.className = "pj-wa-link"; link.href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "Continue to WhatsApp ↗"; assistantMessages.appendChild(link); assistantMessages.scrollTop = assistantMessages.scrollHeight; }
  function restartBooking() { booking.event = ""; booking.date = ""; booking.location = ""; booking.details = ""; bookingStep = 0; awaitingBooking = true; addBotMessage("Okay, let's start again. What kind of event are you planning?"); showQuickOptions(["Church Programme", "Wedding / Event", "Studio Recording", "Concert / Live Show", "Trombone Training", "Other"]); }
  function handleAssistantMessage(raw) {
    const msg = raw.trim(); if (!msg) return; addUserMessage(msg); const n = msg.toLowerCase();
    if (n === "restart" || n === "start again") { restartBooking(); return; }
    if (awaitingBooking) {
      if (bookingStep === 0) { booking.event = msg; bookingStep = 1; addBotMessage("Great! What date is the event? You can say not yet confirmed."); return; }
      if (bookingStep === 1) { booking.date = msg; bookingStep = 2; addBotMessage("Where will the event take place? Town or venue?"); return; }
      if (bookingStep === 2) { booking.location = msg; bookingStep = 3; addBotMessage("Any extra details? Time, music, etc. Type 'None' if none."); return; }
      if (bookingStep === 3) { booking.details = n === "none" ? "None" : msg; bookingStep = 4; awaitingBooking = false; addBotMessage("Thank you! Your enquiry ready. Continue to WhatsApp to send to Adom. He go confirm himself."); showWhatsAppLink(); showQuickOptions(["Start again","Ask another question"]); return; }
    }
    if (n.includes("book") || n.includes("hire") || n.includes("want adom") || n.includes("church programme") || n.includes("wedding / event") || n.includes("concert")) {
      awaitingBooking = true; bookingStep = 0;
      addBotMessage("Let's book Adom. What kind of event be this?");
      showQuickOptions(["Church Programme", "Wedding / Event", "Studio Recording", "Concert / Live Show", "Trombone Training", "Other"]);
      return;
    }
    const trained = findKnowledge(msg);
    if (trained) { addBotMessage(trained); if (n.includes("price") || n.includes("how much") || n.includes("lesson") || n.includes("teach")) { showQuickOptions(["Book Adom","Get Quote","Ask another question"]); } return; }
    addBotMessage("I no fully understand that one, but I fit help with booking, price, lessons, studio, location or availability. Which one you want?");
    showQuickOptions(["Book Adom","How much?","Trombone Lessons","Studio Recording"]);
  }
  function sendAssistantMessage() { if (!assistantInput) return; const m = assistantInput.value.trim(); if (!m) return; assistantInput.value = ""; handleAssistantMessage(m); }
  if (assistantButton) assistantButton.addEventListener("click", () => { if (assistantBox && assistantBox.classList.contains("open")) closeAssistant(); else openAssistant(); });
  if (assistantClose) assistantClose.addEventListener("click", closeAssistant);
  if (assistantSend) assistantSend.addEventListener("click", sendAssistantMessage);
  if (assistantInput) assistantInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); sendAssistantMessage(); } });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && assistantBox?.classList.contains("open")) closeAssistant(); });
  document.addEventListener("click", (e) => { if (!assistantBox || !assistantBox.classList.contains("open")) return; if (assistantBox.contains(e.target) || assistantButton.contains(e.target)) return; closeAssistant(); });

  $$('a[href*="wa.me/"]').forEach(link => link.addEventListener("click", () => { if (typeof window.gtag === "function") window.gtag("event", "whatsapp_booking_click", { event_category: "booking", event_label: link.textContent.trim() }); }));

  let grooveTimer = null, grooveStep = 0, grooveBpm = 92;
  const grooveStyle = $("#grooveStyle"), metroBpm2 = $("#metroBpm2"), metroLabel2 = $("#metroBpmLabel2"), metroToggle2 = $("#metroToggle2");
  function grooveTick() { const c = ctx(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = "square"; o.frequency.value = (grooveStep % 4 === 0) ? 1800 : 1200; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.connect(g); g.connect(limiter); o.start(); o.stop(t + 0.06); grooveStep++; }
  if (metroBpm2) metroBpm2.addEventListener("input", () => { grooveBpm = Number(metroBpm2.value); if (metroLabel2) metroLabel2.textContent = `${grooveBpm} BPM`; if (grooveTimer) { clearInterval(grooveTimer); grooveTimer = setInterval(grooveTick, 60000 / grooveBpm); } });
  if (metroToggle2) metroToggle2.addEventListener("click", () => { if (grooveTimer) { clearInterval(grooveTimer); grooveTimer = null; metroToggle2.textContent = "Start Groove"; } else { grooveStep = 0; grooveTick(); grooveTimer = setInterval(grooveTick, 60000 / grooveBpm); metroToggle2.textContent = "Stop Groove"; } });

  const notes = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const transposeBtn = $("#transposeBtn");
  if (transposeBtn) transposeBtn.addEventListener("click", () => { const idx = notes.indexOf($("#concertNote").value); const trom = notes[(idx - 2 + 12) % 12]; const chord = $("#concertChord").value; $("#transposeResult").textContent = `Piano ${$("#concertNote").value}${chord} → Trombone (Bb): ${trom}${chord} — Bass Clef`; });

  let earTarget = null, earCorrect = 0, earTotal = 0;
  const earFreq = { C: 130.81, D: 146.83, E: 164.81, F: 174.61, G: 196, A: 220, B: 246.94 };
  const earPlay = $("#earPlay");
  if (earPlay) earPlay.addEventListener("click", () => { const keys = Object.keys(earFreq); earTarget = keys[Math.floor(Math.random() * keys.length)]; const fake = { dataset: { padId: "ear" }, classList: { add() {}, remove() {} } }; startPad(fake, earFreq[earTarget]); setTimeout(() => { try { stopPad(fake); } catch (_) {} }, 900); const fb = $("#earFeedback"); if (fb) fb.textContent = "Listen... now guess the note."; });
  $$(".pad[data-ear]").forEach(b => b.addEventListener("click", () => { if (!earTarget) return; earTotal++; if (b.dataset.ear === earTarget) { earCorrect++; $("#earFeedback").textContent = `Correct! That was ${earTarget}. Well done.`; } else $("#earFeedback").textContent = `Not quite. That was ${earTarget}, you picked ${b.dataset.ear}. Try again.`; $("#earScore").textContent = `Score: ${earCorrect} / ${earTotal}`; earTarget = null; }));

  let lastQuote = "";
  const quoteBtn = $("#quoteBtn");
  if (quoteBtn) quoteBtn.addEventListener("click", () => { const loc = $("#quoteLocation").value, hrs = $("#quoteHours").value; const travel = { accra: "Within Accra — low travel", cape: "Cape Coast / CCTU — transport + time", kumasi: "Kumasi — transport + accommodation may apply", other: "Other town — to confirm" }[loc]; lastQuote = `${travel} · Duration: ${hrs} hour(s)`; $("#quoteResult").textContent = `Estimate: ${lastQuote}. Send this on WhatsApp for final quote.`; });
  const quoteSend = $("#quoteSend");
  if (quoteSend) quoteSend.addEventListener("click", () => { window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Adom, I want a quote.\n\nEstimate: ${lastQuote || "Not calculated yet"}\n\nPlease confirm final price and availability.`)}`, "_blank"); });
  const timelineBtn = $("#timelineBtn");
  if (timelineBtn) timelineBtn.addEventListener("click", () => { const picked = [...$$(".timeline-item:checked")].map(i => i.value).join(", ") || "Not selected"; window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Adom, I want to plan my event timeline.\n\nTrombone moments: ${picked}\n\nPlease confirm availability and quote.`)}`, "_blank"); });
  $$(".vote-btn").forEach(btn => btn.addEventListener("click", () => { const span = btn.querySelector("span"); span.textContent = Number(span.textContent) + 1; btn.style.borderColor = "var(--brass)"; }));
  const coverBtn = $("#coverBtn");
  if (coverBtn) coverBtn.addEventListener("click", () => { const s = $("#coverSuggest").value || "No suggestion yet"; window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Adom, I suggest this cover: ${s}`)}`, "_blank"); });

  const slideMap = { C: "Position 1", D: "Position 4", E: "Position 2", F: "Position 1", G: "Position 4", A: "Position 2", B: "Position 4" };
  const slidePlay = $("#slidePlay");
  if (slidePlay) slidePlay.addEventListener("click", () => { const n = $("#slideNote").value; $("#slideResult").textContent = `Position: ${slideMap[n]} — ${n}`; const fake = { dataset: { padId: "slide" }, classList: { add() {}, remove() {} } }; const f = { C: 130.81, D: 146.83, E: 164.81, F: 174.61, G: 196, A: 220, B: 246.94 }[n]; startPad(fake, f); setTimeout(() => { try { stopPad(fake); } catch (_) {} }, 900); });
  let breathTimer = null, breathSec = 8, breathPhase = "Long Tone";
  const breathStart = $("#breathStart");
  if (breathStart) breathStart.addEventListener("click", () => {
    if (breathTimer) { clearInterval(breathTimer); breathTimer = null; breathStart.textContent = "Start Routine"; $("#breathLabel").textContent = "Ready"; return; }
    breathPhase = "Long Tone"; breathSec = 8; breathStart.textContent = "Stop";
    breathTimer = setInterval(() => { breathSec--; $("#breathLabel").textContent = breathPhase; $("#breathCount").textContent = breathSec; if (breathSec <= 0) { breathPhase = breathPhase === "Long Tone" ? "Rest" : "Long Tone"; breathSec = breathPhase === "Rest" ? 4 : 8; } }, 1000);
  });
  let lastQuiz = "";
  const quizBtn = $("#quizBtn");
  if (quizBtn) quizBtn.addEventListener("click", () => { const exp = $("#quizExp").value, horn = $("#quizHorn").value, goal = $("#quizGoal").value; lastQuiz = `Experience: ${exp}, Own horn: ${horn}, Goal: ${goal} — Recommended: ${exp === "beginner" ? "1-on-1 Beginner (8 weeks)" : exp === "brigade" ? "Brigade Group + Parade Prep" : "Church Worship Training"}`; $("#quizResult").textContent = lastQuiz; $("#quizSend").style.display = "inline-flex"; });
  const quizSend = $("#quizSend");
  if (quizSend) quizSend.addEventListener("click", () => { window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Adom, my lesson quiz: ${lastQuiz}. I want to start lessons.`)}`, "_blank"); });

  const studioForm = $("#studioForm");
  if (studioForm) studioForm.addEventListener("submit", (e) => { e.preventDefault(); const msg = `Hello Adom, I want remote trombone stems.\n\nName: ${$("#studioName").value}\nTrack: ${$("#studioLink").value}\nStyle: ${$("#studioStyle").value}\n\nPlease send quote.`; window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`, "_blank"); });
  const beforeBtn = $("#beforeBtn");
  if (beforeBtn) beforeBtn.addEventListener("click", () => { const fake = { dataset: { padId: "before" }, classList: { add() {}, remove() {} } }; startPad(fake, 196); setTimeout(() => { try { stopPad(fake); } catch (_) {} }, 600); });
  const afterBtn = $("#afterBtn");
  if (afterBtn) afterBtn.addEventListener("click", () => { const fake = { dataset: { padId: "after" }, classList: { add() {}, remove() {} } }; startPad(fake, 196); setTimeout(() => { const f2 = { dataset: { padId: "after2" }, classList: { add() {}, remove() {} } }; startPad(f2, 246.94); setTimeout(() => { try { stopPad(f2); } catch (_) {} }, 700); }, 300); setTimeout(() => { try { stopPad(fake); } catch (_) {} }, 1000); });
  const bandBtn = $("#bandBtn");
  if (bandBtn) bandBtn.addEventListener("click", () => { const v = $("#bandSize").value; const txt = { solo: "Solo Trombone — lowest travel, ideal for church", duo: "Duo — Trombone + Trumpet — fuller brass", full: "Full Band — Trombone + Trumpet + Drums + Keys — full live sound" }[v]; $("#bandResult").textContent = `Estimate: ${txt}. Final price to confirm on WhatsApp.`; });
  const setlistBtn = $("#setlistBtn");
  if (setlistBtn) setlistBtn.addEventListener("click", () => { const picked = [...$$(".setlist-item:checked")].map(i => i.value).join(", "); const custom = $("#setlistCustom").value; window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Adom, my setlist request: ${picked}${custom ? `, Custom: ${custom}` : ""}\n\nPlease prepare these songs.`)}`, "_blank"); });
  const riderBtn = $("#riderBtn");
  if (riderBtn) riderBtn.addEventListener("click", () => { window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Adom, please send your Technical Rider: Mic preference clip-on condenser or dynamic stand mic, Monitor: trombone + keys.`)}`, "_blank"); });

  $$(".sound-btn").forEach(b => b.addEventListener("click", () => { const f = { wah: 174.61, fanfare: 196, shout: 220, jazz: 196 }[b.dataset.sound] || 196; const fake = { dataset: { padId: "sb" + Date.now() }, classList: { add() {}, remove() {} } }; startPad(fake, f); setTimeout(() => { try { stopPad(fake); } catch (_) {} }, 800); }));
  const shoutBtn = $("#shoutBtn");
  if (shoutBtn) shoutBtn.addEventListener("click", () => { const n = $("#shoutName").value.trim(), m = $("#shoutMsg").value.trim(); if (!n || !m) return; const p = document.createElement("p"); const s = document.createElement("strong"); s.textContent = n; p.appendChild(s); p.appendChild(document.createTextNode(m)); $("#shoutWall").prepend(p); $("#shoutName").value = ""; $("#shoutMsg").value = ""; });
  const duetBtn = $("#duetBtn");
  if (duetBtn) duetBtn.addEventListener("click", () => { [196, 220, 196, 164.81].forEach((f, i) => { setTimeout(() => { const fake = { dataset: { padId: "duet" + i }, classList: { add() {}, remove() {} } }; startPad(fake, f); setTimeout(() => { try { stopPad(fake); } catch (_) {} }, 600); }, i * 700); }); });
  $$(".sample-btn").forEach(b => b.addEventListener("click", () => { const f = b.dataset.pack === "swells" ? 130.81 : 196; const fake = { dataset: { padId: "samp" }, classList: { add() {}, remove() {} } }; startPad(fake, f); setTimeout(() => { try { stopPad(fake); } catch (_) {} }, 900); }));
  const sampleBtn = $("#sampleBtn");
  if (sampleBtn) sampleBtn.addEventListener("click", () => { window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Adom, I want your Brass Sample Pack (WAV). Please send price.`)}`, "_blank"); });
  const voiceBtn = $("#voiceBtn");
  if (voiceBtn) voiceBtn.addEventListener("click", () => { const v = $("#voiceChord").value; const map = { C: "Trombone: E · Trumpet: G · Sax: B (C Maj7)", F: "Trombone: A · Trumpet: C · Sax: E (F Maj7)", G: "Trombone: B · Trumpet: D · Sax: F# (G Maj7)" }; $("#voiceResult").textContent = map[v]; });

  document.documentElement.classList.add("js-ready");
});