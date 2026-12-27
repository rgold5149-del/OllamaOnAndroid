(() => {
  "use strict";

  const STORAGE_KEY = "muse-prototype-tracks-v1";
  const promptInput = document.querySelector("#song-prompt");
  const charCount = document.querySelector("#char-count");
  const generateButton = document.querySelector("#generate-button");
  const formMessage = document.querySelector("#form-message");
  const trackList = document.querySelector("#track-list");
  const emptyState = document.querySelector("#empty-state");
  const trackCount = document.querySelector("#track-count");
  const vocalToggle = document.querySelector("#vocal-toggle");
  const vocalLabel = document.querySelector("#vocal-label");
  const toast = document.querySelector("#toast");
  const filterButton = document.querySelector("#filter-button");
  let tracks = loadTracks();
  let favoritesOnly = false;
  let toastTimer;
  let activePlayer = null;
  let audioContext;

  const notes = {
    "Dream pop": [261.63, 329.63, 392, 493.88, 392, 329.63, 293.66, 349.23],
    "Indie folk": [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 196],
    "Lo-fi": [196, 233.08, 293.66, 349.23, 293.66, 261.63, 233.08, 174.61],
    "Cinematic": [174.61, 220, 261.63, 349.23, 392, 349.23, 261.63, 220],
    "R&B": [220, 261.63, 329.63, 392, 440, 392, 329.63, 261.63],
    "Electronic": [130.81, 164.81, 196, 261.63, 293.66, 261.63, 196, 164.81],
    "Acoustic": [196, 246.94, 293.66, 392, 329.63, 293.66, 246.94, 220],
    "Jazz": [174.61, 220, 261.63, 311.13, 349.23, 311.13, 261.63, 220]
  };
  const moods = {
    Hopeful: 1.08, Nostalgic: 0.87, Peaceful: 0.78, Playful: 1.16,
    Melancholy: 0.8, Confident: 1.04, Mysterious: 0.9
  };

  function loadTracks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter(track => track && typeof track.id === "string" && typeof track.title === "string") : [];
    } catch {
      return [];
    }
  }

  function saveTracks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
    } catch {
      showToast("Your browser storage is full; this song won't persist after refresh.");
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function titleFromPrompt(prompt) {
    const cleaned = prompt.replace(/^(a|an|the)\s+/i, "").replace(/[.!?].*$/, "").trim();
    const words = cleaned.split(/\s+/).slice(0, 6);
    if (!words.length) return "A little song";
    return words.map((word, index) => index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word).join(" ");
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
  }

  function renderTracks() {
    const visible = favoritesOnly ? tracks.filter(track => track.favorite) : tracks;
    trackCount.textContent = String(tracks.length);
    emptyState.hidden = visible.length > 0;
    trackList.innerHTML = visible.map((track, index) => {
      const playing = activePlayer && activePlayer.id === track.id;
      const style = escapeHTML(track.style);
      const mood = escapeHTML(track.mood);
      return `<article class="track-card${playing ? " is-playing" : ""}" data-track-id="${escapeHTML(track.id)}">
        <div class="track-art art-${index % 4}"><span>${index % 2 ? "◈" : "✳"}</span></div>
        <div class="track-info"><div class="track-title">${escapeHTML(track.title)}</div><div class="track-meta">${style} · ${mood}${track.instrumental ? " · Instrumental" : ""}</div></div>
        <div class="track-wave" aria-label="Audio waveform">${"<i></i>".repeat(20)}</div>
        <span class="track-duration">0:12</span>
        <button class="play-button" data-action="play" aria-label="${playing ? "Pause" : "Play"} ${escapeHTML(track.title)}">${playing ? "Ⅱ" : "▶"}</button>
        <button class="icon-button${track.favorite ? " saved" : ""}" data-action="favorite" aria-label="${track.favorite ? "Remove from" : "Add to"} favorites">${track.favorite ? "♥" : "♡"}</button>
      </article>`;
    }).join("");
  }

  function setVocalState(enabled) {
    vocalToggle.setAttribute("aria-checked", String(enabled));
    vocalLabel.textContent = enabled ? "With vocals" : "Instrumental";
  }

  function stopPlayback() {
    if (!activePlayer) return;
    clearTimeout(activePlayer.timer);
    activePlayer.oscillators.forEach(oscillator => {
      try { oscillator.stop(); } catch { /* An oscillator may already have ended. */ }
    });
    activePlayer = null;
    renderTracks();
  }

  async function playTrack(track) {
    if (activePlayer && activePlayer.id === track.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Web Audio is not supported in this browser.");
      audioContext ||= new AudioContextClass();
      if (audioContext.state === "suspended") await audioContext.resume();
      const oscillatorNodes = [];
      const sequence = notes[track.style] || notes["Dream pop"];
      const tempo = moods[track.mood] || 1;
      const startAt = audioContext.currentTime + 0.08;
      const totalBeats = 24;

      for (let beat = 0; beat < totalBeats; beat++) {
        const when = startAt + beat * (0.48 / tempo);
        const base = sequence[(beat + track.id.charCodeAt(0)) % sequence.length];
        const frequencies = beat % 4 === 0 ? [base, base * 1.25, base * 1.5] : [base];
        frequencies.forEach((frequency, voice) => {
          const oscillator = audioContext.createOscillator();
          const gain = audioContext.createGain();
          oscillator.type = voice === 0 ? "triangle" : "sine";
          oscillator.frequency.setValueAtTime(frequency, when);
          gain.gain.setValueAtTime(0.0001, when);
          gain.gain.exponentialRampToValueAtTime(voice === 0 ? 0.075 : 0.023, when + 0.035);
          gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.43 / tempo);
          oscillator.connect(gain);
          gain.connect(audioContext.destination);
          oscillator.start(when);
          oscillator.stop(when + 0.45 / tempo);
          oscillatorNodes.push(oscillator);
        });
      }
      activePlayer = {
        id: track.id,
        oscillators: oscillatorNodes,
        timer: setTimeout(stopPlayback, totalBeats * 0.48 / tempo * 1000 + 150)
      };
      renderTracks();
    } catch (error) {
      showToast(error.message || "Couldn't start audio playback.");
    }
  }

  document.querySelectorAll(".suggestion-chip").forEach(button => {
    button.addEventListener("click", () => {
      promptInput.value = button.dataset.prompt || "";
      charCount.textContent = `${promptInput.value.length} / 240`;
      formMessage.textContent = "";
      promptInput.focus();
    });
  });

  promptInput.addEventListener("input", () => {
    charCount.textContent = `${promptInput.value.length} / 240`;
    formMessage.textContent = "";
  });

  vocalToggle.addEventListener("click", () => {
    setVocalState(vocalToggle.getAttribute("aria-checked") !== "true");
  });

  document.querySelector(".main-nav").addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link) return;
    if (link.getAttribute("href") === "#inspiration") {
      event.preventDefault();
      document.querySelector("#composer-title").scrollIntoView({ behavior: "smooth", block: "center" });
      showToast("Your next idea is the best place to start.");
    }
  });

  document.querySelector(".tiny-add").addEventListener("click", () => showToast("Playlists are coming soon."));
  document.querySelector(".profile-button").addEventListener("click", () => showToast("You're exploring as a studio guest."));
  document.querySelector(".help-button").addEventListener("click", () => showToast("This demo makes short synthesized previews in your browser. No AI audio service is connected."));

  filterButton.addEventListener("click", () => {
    favoritesOnly = !favoritesOnly;
    filterButton.innerHTML = `${favoritesOnly ? "Favorites" : "All songs"} <span>⌄</span>`;
    renderTracks();
  });

  trackList.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const card = button.closest("[data-track-id]");
    const track = tracks.find(item => item.id === card?.dataset.trackId);
    if (!track) return;
    if (button.dataset.action === "play") {
      playTrack(track);
    } else if (button.dataset.action === "favorite") {
      track.favorite = !track.favorite;
      saveTracks();
      renderTracks();
    }
  });

  generateButton.addEventListener("click", () => {
    const prompt = promptInput.value.trim();
    if (!prompt) {
      formMessage.textContent = "Add a few words about the song you have in mind.";
      promptInput.focus();
      return;
    }
    const style = document.querySelector("#genre-select").value;
    const mood = document.querySelector("#mood-select").value;
    const instrumental = vocalToggle.getAttribute("aria-checked") !== "true";
    const track = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      title: titleFromPrompt(prompt),
      style,
      mood,
      instrumental,
      favorite: false
    };
    generateButton.disabled = true;
    generateButton.querySelector("span:nth-child(2)").textContent = "Composing...";
    formMessage.textContent = "Finding a melody for that feeling...";
    setTimeout(() => {
      tracks.unshift(track);
      tracks = tracks.slice(0, 30);
      saveTracks();
      favoritesOnly = false;
      filterButton.innerHTML = 'All songs <span>⌄</span>';
      renderTracks();
      generateButton.disabled = false;
      generateButton.querySelector("span:nth-child(2)").textContent = "Make my song";
      formMessage.textContent = "";
      promptInput.value = "";
      charCount.textContent = "0 / 240";
      showToast("Your song is ready. Press play to hear the preview.");
      document.querySelector("#track-list").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 1100);
  });

  const hour = new Date().getHours();
  document.querySelector("#greeting").textContent = hour < 12 ? "A fresh start." : hour < 18 ? "A little afternoon magic." : "The night is yours.";
  renderTracks();
})();
