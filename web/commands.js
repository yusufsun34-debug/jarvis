// Intent matching + skill dispatch for JARVIS.
// Add new skills by pushing onto SKILLS: { test(text) -> bool, run(text) -> {speak, lines?} }

async function newsSkill() {
  const res = await fetch(`/api/news?limit=5`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Die Nachrichten konnten nicht geladen werden.");
  }
  const headlines = data.items.map((i) => i.title).filter(Boolean);
  if (!headlines.length) {
    return { speak: "Ich konnte gerade keine Nachrichten finden." };
  }
  const spoken = `Hier sind die neuesten Nachrichten von ${data.source}. ${headlines
    .map((h, i) => `${i + 1}. ${h}.`)
    .join(" ")}`;
  const lines = headlines.map((h, i) => `${i + 1}. ${h}`);
  return { speak: spoken, lines };
}

function timeSkill() {
  const now = new Date();
  const time = now.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return { speak: `Es ist ${time} Uhr.` };
}

function dateSkill() {
  const now = new Date();
  const date = now.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return { speak: `Heute ist ${date}.` };
}

function greetingSkill() {
  const greetings = [
    "Hallo. Wie kann ich helfen?",
    "Ich höre. Was brauchst du?",
    "Bereit. Nenn mir dein Ziel.",
  ];
  return { speak: greetings[Math.floor(Math.random() * greetings.length)] };
}

function helpSkill() {
  return {
    speak:
      "Du kannst zum Beispiel sagen: Nenn mir die neuesten Nachrichten. Wie spät ist es. Oder: welches Datum haben wir heute.",
  };
}

const SKILLS = [
  { test: (t) => /nachrichten|news|neuigkeiten/.test(t), run: newsSkill, name: "news" },
  { test: (t) => /wie spät|uhrzeit|zeit/.test(t), run: timeSkill, name: "time" },
  { test: (t) => /datum|welcher tag|welches datum/.test(t), run: dateSkill, name: "date" },
  { test: (t) => /^(hallo|hey|hi|guten (morgen|tag|abend)).{0,20}(jarvis)?$/.test(t), run: greetingSkill, name: "greeting" },
  { test: (t) => /hilfe|was kannst du|befehle/.test(t), run: helpSkill, name: "help" },
];

export async function runCommand(rawText) {
  const text = rawText.toLowerCase().trim();
  const skill = SKILLS.find((s) => s.test(text));
  if (!skill) {
    return { speak: "Das habe ich nicht verstanden. Sag zum Beispiel: Nenn mir die neuesten Nachrichten." };
  }
  try {
    return await skill.run(text);
  } catch (err) {
    return { speak: err.message || "Dabei ist ein Fehler aufgetreten." };
  }
}
