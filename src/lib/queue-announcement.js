const FEMALE_VOICE_HINTS =
  /female|woman|zira|aria|jenny|samantha|susan|heera|hira|sara|sonia|ava/i;

function getPreferredVoice(language) {
  const voices = window.speechSynthesis.getVoices();

  const languageVoices = voices.filter((voice) =>
    language === "ur"
      ? voice.lang.toLowerCase().startsWith("ur")
      : voice.lang.toLowerCase().startsWith("en"),
  );

  // Prefer a voice identified as female by its metadata or name.
  const femaleVoice = languageVoices.find(
    (voice) =>
      voice.gender?.toLowerCase() === "female" ||
      FEMALE_VOICE_HINTS.test(voice.name),
  );

  return femaleVoice || languageVoices[0] || null;
}


async function playQueueTune() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) return;

  let audioContext;

  try {
    audioContext = new AudioContextClass();

    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const now = audioContext.currentTime;

    // Classic two-tone announcement chime: Ding-Dong
    const notes = [
      { frequency: 880, start: 0, duration: 0.65 },
      { frequency: 659.25, start: 0.48, duration: 0.85 },
    ];

    notes.forEach(({ frequency, start, duration }) => {
      const startTime = now + start;

      // Main bell tone
      [1, 2, 3].forEach((harmonic, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = "sine";
        oscillator.frequency.value = frequency * harmonic;

        const volume = [0.13, 0.035, 0.012][index];

        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start(startTime);
        oscillator.stop(startTime + duration + 0.02);
      });
    });

    await new Promise((resolve) => setTimeout(resolve, 1450));
  } catch (error) {
    console.warn("Queue announcement chime unavailable:", error);
  } finally {
    if (audioContext && audioContext.state !== "closed") {
      await audioContext.close().catch(() => {});
    }
  }
}


export async function announceQueueToken({
  token_number,
  patient_name,
  language = "en",
}) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return;
  }

  const selectedLanguage = language === "ur" ? "ur" : "en";

  const announcement =
    selectedLanguage === "ur"
      ? `ٹوکن نمبر ${token_number}، ${patient_name}، براہِ کرم ڈاکٹر کے کمرے میں تشریف لائیں۔`
      : `Token number ${token_number}, ${patient_name}. Please proceed to the doctor's room.`;

  // Play the same notification tune before every announcement.
  await playQueueTune();

  // Prevent overlapping announcements.
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(announcement);

  utterance.lang = selectedLanguage === "ur" ? "ur-PK" : "en-US";

  utterance.rate = 0.9;
  utterance.pitch = 1.05;
  utterance.volume = 1;

  // Wait briefly for browser voices to load.
  let voices = window.speechSynthesis.getVoices();

  if (!voices.length) {
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 700);

      window.speechSynthesis.addEventListener(
        "voiceschanged",
        () => {
          clearTimeout(timeout);
          resolve();
        },
        { once: true },
      );
    });
  }

  const preferredVoice = getPreferredVoice(selectedLanguage);

  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  window.speechSynthesis.speak(utterance);
}
