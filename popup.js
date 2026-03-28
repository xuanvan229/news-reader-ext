// ============================================================
// Popup — Vocab + Flashcard
// ============================================================

// --- Tabs ---
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    if (btn.dataset.tab === "flashcard") initFlashcards();
  });
});

// --- Elements ---
const toggleEl = document.getElementById("toggleEnabled");
const toggleHighlightEl = document.getElementById("toggleHighlight");
const vocabListEl = document.getElementById("vocabList");
const vocabCountEl = document.getElementById("vocabCount");
const todayCountEl = document.getElementById("todayCount");
const exportBtn = document.getElementById("exportBtn");

// --- Load State ---
chrome.storage.local.get(["isEnabled", "isHighlightEnabled", "vocabList"], (data) => {
  toggleEl.checked = data.isEnabled !== false;
  toggleHighlightEl.checked = data.isHighlightEnabled !== false;
  renderVocab(data.vocabList || []);
});

// --- Toggles ---
toggleEl.addEventListener("change", () => {
  chrome.storage.local.set({ isEnabled: toggleEl.checked });
});

toggleHighlightEl.addEventListener("change", () => {
  chrome.storage.local.set({ isHighlightEnabled: toggleHighlightEl.checked });
});

// --- Render Vocab ---
function renderVocab(list) {
  vocabCountEl.textContent = list.length;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  todayCountEl.textContent = list.filter((v) => v.savedAt >= todayStart.getTime()).length;

  if (list.length === 0) {
    vocabListEl.innerHTML = '<div class="empty-state">Chưa có từ nào. Hover lên từ tiếng Anh và bấm "+ Lưu"!</div>';
    return;
  }

  const sorted = [...list].sort((a, b) => b.savedAt - a.savedAt);
  vocabListEl.innerHTML = sorted
    .map(
      (v) => `
    <div class="vocab-item">
      <div>
        <span class="vocab-word">${v.word}</span>
        <span class="vocab-trans"> — ${v.translation}</span>
      </div>
      <button class="vocab-delete" data-word="${v.word}" title="Xóa">✕</button>
    </div>`
    )
    .join("");

  vocabListEl.querySelectorAll(".vocab-delete").forEach((btn) => {
    btn.addEventListener("click", () => {
      chrome.storage.local.get(["vocabList"], (data) => {
        const updated = (data.vocabList || []).filter((v) => v.word !== btn.dataset.word);
        chrome.storage.local.set({ vocabList: updated }, () => renderVocab(updated));
      });
    });
  });
}

// --- Export CSV ---
exportBtn.addEventListener("click", () => {
  chrome.storage.local.get(["vocabList"], (data) => {
    const list = data.vocabList || [];
    if (!list.length) return;
    const csv = [
      "Word,Translation,Date,Source",
      ...list.map((v) => {
        const d = new Date(v.savedAt).toLocaleDateString("vi-VN");
        return `"${v.word}","${v.translation}","${d}","${v.context || ""}"`;
      }),
    ].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vocab_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });
});

// ============================================================
// FLASHCARD
// ============================================================

let fcDeck = [];
let fcIndex = 0;
let fcKnown = 0;
let fcAgain = 0;
let fcMode = "all";

const flashcardEl = document.getElementById("flashcard");
const fcWordEl = document.getElementById("fcWord");
const fcTransEl = document.getElementById("fcTrans");
const fcSourceEl = document.getElementById("fcSource");
const fcProgressEl = document.getElementById("fcProgress");
const fcKnowCountEl = document.getElementById("fcKnowCount");
const fcAgainCountEl = document.getElementById("fcAgainCount");
const fcEmptyEl = document.getElementById("fcEmpty");
const fcKnowBtn = document.getElementById("fcKnow");
const fcAgainBtn = document.getElementById("fcAgain");

// Mode buttons
document.querySelectorAll(".fc-mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".fc-mode-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    fcMode = btn.dataset.mode;
    initFlashcards();
  });
});

// Flip card
flashcardEl.addEventListener("click", () => {
  flashcardEl.classList.toggle("flipped");
});

// Know button
fcKnowBtn.addEventListener("click", () => {
  fcKnown++;
  fcKnowCountEl.textContent = fcKnown;
  nextCard();
});

// Again button
fcAgainBtn.addEventListener("click", () => {
  fcAgain++;
  fcAgainCountEl.textContent = fcAgain;
  // Push to end of deck for review
  if (fcIndex < fcDeck.length) {
    fcDeck.push(fcDeck[fcIndex - 1] || fcDeck[0]);
  }
  nextCard();
});

function initFlashcards() {
  chrome.storage.local.get(["vocabList"], (data) => {
    let list = data.vocabList || [];

    if (fcMode === "recent") {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      list = list.filter((v) => v.savedAt >= todayStart.getTime());
    }

    if (list.length === 0) {
      fcEmptyEl.style.display = "block";
      flashcardEl.style.display = "none";
      document.querySelector(".flashcard-controls").style.display = "none";
      document.querySelector(".fc-score").style.display = "none";
      fcProgressEl.style.display = "none";
      return;
    }

    fcEmptyEl.style.display = "none";
    flashcardEl.style.display = "block";
    document.querySelector(".flashcard-controls").style.display = "flex";
    document.querySelector(".fc-score").style.display = "flex";
    fcProgressEl.style.display = "block";

    // Shuffle for "shuffle" and "all" modes
    fcDeck = [...list];
    if (fcMode === "shuffle" || fcMode === "all") {
      fcDeck = shuffle(fcDeck);
    }

    fcIndex = 0;
    fcKnown = 0;
    fcAgain = 0;
    fcKnowCountEl.textContent = "0";
    fcAgainCountEl.textContent = "0";

    showCard();
  });
}

function showCard() {
  if (fcIndex >= fcDeck.length) {
    // Session complete
    fcWordEl.textContent = "🎉";
    fcTransEl.textContent = "Hoàn thành!";
    fcSourceEl.textContent = `Đã biết: ${fcKnown} | Học lại: ${fcAgain}`;
    flashcardEl.classList.remove("flipped");
    return;
  }

  const card = fcDeck[fcIndex];
  flashcardEl.classList.remove("flipped");
  fcWordEl.textContent = card.word;
  fcTransEl.textContent = card.translation;
  fcSourceEl.textContent = card.context ? `từ ${card.context}` : "";
  fcProgressEl.textContent = `${fcIndex + 1} / ${fcDeck.length}`;
}

function nextCard() {
  fcIndex++;
  showCard();
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
