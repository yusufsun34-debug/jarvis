import { runCommand } from "./commands.js";

const $ = (id) => document.getElementById(id);

const els = {
  reactor: $("reactor"),
  core: $("core"),
  coreLabel: $("coreLabel"),
  transcript: $("transcript"),
  hint: $("hint"),
  logEntries: $("logEntries"),
  clock: $("clock"),
  micState: $("micState"),
  ttsState: $("ttsState"),
  talkBtn: $("talkBtn"),
  continuousBtn: $("continuousBtn"),
  stopBtn: $("stopBtn"),
};

const STATE_LABELS = {
  idle: "BEREIT",
  listening: "HÖRE ZU",
  thinking: "DENKE NACH",
  speaking: "SPRICHT",
};

let state = "idle";
let continuousMode = false;
let shouldRestart = false;

function setState(next) {
  state = next;
  document.body.classList.remove("is-listening", "is-thinking", "is-speaking");
  if (next !== "idle") document.body.classList.add(`is-${next}`);
  els.coreLabel.textContent = STATE_LABELS[next] ?? "BEREIT";
}

function logEntry(who, text) {
  const entry = document.createElement("div");
  entry.className = `entry entry--${who === "DU" ? "user" : "jarvis"}`;
  const meta = document.createElement("div");
  meta.className = "entry__meta";
  const time = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  meta.textContent = `${who} · ${time}`;
  const body = document.createElement("div");
  body.className = "entry__text";
  body.textContent = text;
  entry.append(meta, body);
  els.logEntries.append(entry);
  els.logEntries.scrollTop = els.logEntries.scrollHeight;
  while (els.logEntries.children.length > 60) {
    els.logEntries.removeChild(els.logEntries.firstChild);
  }
}

// ---------- clock ----------
function tickClock() {
  els.clock.textContent = new Date().toLocaleTimeString("de-DE");
}
tickClock();
setInterval(tickClock, 1000);

// ---------- mic level visualizer ----------
let audioCtx, analyser, micSource, levelRAF;

async function ensureAudioGraph() {
  if (audioCtx) return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    micSource = audioCtx.createMediaStreamSource(stream);
    micSource.connect(analyser);
    els.micState.textContent = "AKTIV";
    return true;
  } catch (err) {
    els.micState.textContent = "VERWEIGERT";
    return false;
  }
}

function startLevelLoop() {
  const data = new Uint8Array(analyser.frequencyBinCount);
  const loop = () => {
    analyser.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    const level = Math.min(1, avg / 90);
    document.documentElement.style.setProperty("--level", level.toFixed(3));
    levelRAF = requestAnimationFrame(loop);
  };
  loop();
}

function stopLevelLoop() {
  if (levelRAF) cancelAnimationFrame(levelRAF);
  levelRAF = null;
  document.documentElement.style.setProperty("--level", 0);
}

// ---------- speech synthesis ----------
function pickGermanVoice() {
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.lang?.toLowerCase().startsWith("de")) ?? voices[0];
}

function speak(text) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window) || !text) {
      resolve();
      return;
    }
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "de-DE";
    const voice = pickGermanVoice();
    if (voice) utter.voice = voice;
    utter.rate = 1.02;

    setState("speaking");
    els.ttsState.textContent = "SPRICHT";

    let pulse;
    utter.onstart = () => {
      pulse = setInterval(() => {
        document.documentElement.style.setProperty("--level", (0.15 + Math.random() * 0.35).toFixed(3));
      }, 90);
    };
    utter.onend = utter.onerror = () => {
      clearInterval(pulse);
      document.documentElement.style.setProperty("--level", 0);
      els.ttsState.textContent = "BEREIT";
      setState("idle");
      resolve();
    };
    speechSynthesis.speak(utter);
  });
}

// ---------- speech recognition ----------
const SpeechRecognitionImpl = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition;
let recognizing = false;

function initRecognition() {
  if (!SpeechRecognitionImpl) return null;
  const rec = new SpeechRecognitionImpl();
  rec.lang = "de-DE";
  rec.continuous = false;
  rec.interimResults = true;

  rec.onstart = () => {
    recognizing = true;
    setState("listening");
    els.transcript.textContent = "";
  };

  rec.onresult = (event) => {
    let interim = "";
    let final = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const chunk = event.results[i][0].transcript;
      if (event.results[i].isFinal) final += chunk;
      else interim += chunk;
    }
    els.transcript.textContent = final || interim;
    if (final.trim()) handleUtterance(final.trim());
  };

  rec.onerror = (event) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      els.hint.textContent = "Mikrofonzugriff verweigert. Bitte in den Browser-Einstellungen erlauben.";
      shouldRestart = false;
      continuousMode = false;
      setContinuousUI(false);
    }
  };

  rec.onend = () => {
    recognizing = false;
    stopLevelLoop();
    if (shouldRestart) {
      setTimeout(() => startListening(), 300);
    } else if (state === "listening") {
      setState("idle");
    }
  };

  return rec;
}

async function startListening() {
  if (!recognition) recognition = initRecognition();
  if (!recognition) {
    els.hint.textContent = "Spracherkennung wird von diesem Browser nicht unterstützt. Bitte Chrome oder Edge verwenden.";
    return;
  }
  if (recognizing) return;
  const ok = await ensureAudioGraph();
  if (ok) startLevelLoop();
  try {
    recognition.start();
  } catch {
    /* already started */
  }
}

function stopListening() {
  shouldRestart = false;
  if (recognition && recognizing) recognition.stop();
  stopLevelLoop();
}

async function handleUtterance(text) {
  logEntry("DU", text);
  setState("thinking");
  const result = await runCommand(text);
  const spokenLog = result.lines ? `${result.speak}\n${result.lines.join("\n")}` : result.speak;
  logEntry("JARVIS", spokenLog);
  await speak(result.speak);
}

// ---------- UI wiring ----------
function setContinuousUI(on) {
  els.continuousBtn.textContent = `Dauerlauschen: ${on ? "An" : "Aus"}`;
  els.continuousBtn.setAttribute("aria-pressed", String(on));
}

els.reactor.addEventListener("click", () => {
  if (state === "idle") startListening();
});

els.talkBtn.addEventListener("click", () => {
  if (state === "idle") startListening();
});

els.continuousBtn.addEventListener("click", () => {
  continuousMode = !continuousMode;
  shouldRestart = continuousMode;
  setContinuousUI(continuousMode);
  if (continuousMode && state === "idle") startListening();
  if (!continuousMode) stopListening();
});

els.stopBtn.addEventListener("click", () => {
  speechSynthesis.cancel();
  stopListening();
  setState("idle");
  els.ttsState.textContent = "BEREIT";
});

document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && state === "idle" && !e.repeat) {
    e.preventDefault();
    startListening();
  }
});

if (!SpeechRecognitionImpl) {
  els.hint.textContent = "Spracherkennung wird von diesem Browser nicht unterstützt. Bitte Chrome oder Edge verwenden.";
  els.talkBtn.disabled = true;
}

logEntry("JARVIS", "System online. Tippe auf den Kern oder drücke die Leertaste, um zu sprechen.");
