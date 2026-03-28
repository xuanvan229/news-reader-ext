// ============================================================
// News Reader - Text Selection Translation + Highlight (Content Script)
// ============================================================

(() => {
  "use strict";

  // --- State ---
  let isEnabled = true;
  let isHighlightEnabled = true;
  let tooltip = null;
  let hideTimeout = null;
  let currentWord = "";
  let translationCache = new Map();
  let vocabList = [];
  let savedWordsSet = new Set();

  // Load saved state
  chrome.storage.local.get(["isEnabled", "isHighlightEnabled", "vocabList"], (data) => {
    if (data.isEnabled !== undefined) isEnabled = data.isEnabled;
    if (data.isHighlightEnabled !== undefined) isHighlightEnabled = data.isHighlightEnabled;
    if (data.vocabList) {
      vocabList = data.vocabList;
      savedWordsSet = new Set(vocabList.map((v) => v.word));
    }
    if (isHighlightEnabled && savedWordsSet.size > 0) {
      requestIdleCallback(() => highlightSavedWords());
    }
  });

  // Listen for changes from popup or other tabs
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.isEnabled) isEnabled = changes.isEnabled.newValue;
    if (changes.isHighlightEnabled) {
      isHighlightEnabled = changes.isHighlightEnabled.newValue;
      if (isHighlightEnabled) highlightSavedWords();
      else removeHighlights();
    }
    if (changes.vocabList) {
      vocabList = changes.vocabList.newValue || [];
      savedWordsSet = new Set(vocabList.map((v) => v.word));
      if (isHighlightEnabled) {
        removeHighlights();
        highlightSavedWords();
      }
    }
  });

  // ============================================================
  // HIGHLIGHT SAVED WORDS
  // ============================================================

  const HIGHLIGHT_CLASS = "vn-reader-highlight";

  function highlightSavedWords() {
    if (savedWordsSet.size === 0) return;

    const escaped = [...savedWordsSet].map((w) =>
      w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    );
    const regex = new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (
            parent.closest("#vn-reader-tooltip") ||
            parent.closest(`.${HIGHLIGHT_CLASS}`) ||
            ["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE"].includes(parent.tagName)
          ) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      }
    );

    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);

    let i = 0;
    const BATCH = 50;
    function processBatch() {
      const end = Math.min(i + BATCH, textNodes.length);
      for (; i < end; i++) wrapMatches(textNodes[i], regex);
      if (i < textNodes.length) requestAnimationFrame(processBatch);
    }
    processBatch();
  }

  function wrapMatches(textNode, regex) {
    const text = textNode.textContent;
    if (!regex.test(text)) return;
    regex.lastIndex = 0;

    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const span = document.createElement("span");
      span.className = HIGHLIGHT_CLASS;
      span.textContent = match[0];

      const wordLower = match[0].toLowerCase();
      const entry = vocabList.find((v) => v.word === wordLower);
      if (entry) {
        span.setAttribute("data-vn-word", entry.word);
        span.setAttribute("data-vn-trans", entry.translation);
      }
      frag.appendChild(span);
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    textNode.parentNode.replaceChild(frag, textNode);
  }

  function removeHighlights() {
    document.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((span) => {
      const text = document.createTextNode(span.textContent);
      span.parentNode.replaceChild(text, span);
    });
  }

  // Show translation on highlight hover
  document.addEventListener("mouseover", (e) => {
    if (!isEnabled) return;
    const hl = e.target.closest(`.${HIGHLIGHT_CLASS}`);
    if (!hl) return;
    const word = hl.getAttribute("data-vn-word");
    const trans = hl.getAttribute("data-vn-trans");
    if (word && trans) {
      currentWord = word;
      const rect = hl.getBoundingClientRect();
      showTooltip(rect.left + rect.width / 2, rect.top, word, trans);
    }
  });

  // Observe DOM for SPAs / infinite scroll
  const observer = new MutationObserver((mutations) => {
    if (!isHighlightEnabled || savedWordsSet.size === 0) return;
    let hasNew = false;
    for (const m of mutations) { if (m.addedNodes.length) { hasNew = true; break; } }
    if (hasNew) {
      clearTimeout(observer._timer);
      observer._timer = setTimeout(() => highlightSavedWords(), 500);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // ============================================================
  // TOOLTIP
  // ============================================================

  function createTooltip() {
    if (tooltip) return tooltip;
    tooltip = document.createElement("div");
    tooltip.id = "vn-reader-tooltip";
    tooltip.innerHTML = `
      <div class="vn-reader-word"></div>
      <div class="vn-reader-phonetic"></div>
      <div class="vn-reader-translation"></div>
      <div class="vn-reader-actions">
        <button class="vn-reader-save-btn" title="Lưu từ vựng">+ Lưu</button>
      </div>
    `;
    document.body.appendChild(tooltip);
    tooltip.querySelector(".vn-reader-save-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      saveWord();
    });
    tooltip.addEventListener("mouseenter", () => clearTimeout(hideTimeout));
    tooltip.addEventListener("mouseleave", () => scheduleHide());
    return tooltip;
  }

  async function translateWord(word) {
    if (translationCache.has(word)) return translationCache.get(word);
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=en|vi`;
      const res = await fetch(url);
      const data = await res.json();
      let translation = "";
      if (data.responseStatus === 200 && data.responseData) {
        translation = data.responseData.translatedText;
        if (data.matches && data.matches.length > 0) {
          const best = data.matches.reduce((a, b) =>
            (b.quality ? parseInt(b.quality) : 0) > (a.quality ? parseInt(a.quality) : 0) ? b : a
          );
          if (best.translation) translation = best.translation;
        }
      }
      const result = { word, translation: translation || "Không tìm thấy" };
      translationCache.set(word, result);
      return result;
    } catch (err) {
      return { word, translation: "Lỗi kết nối" };
    }
  }

  function showTooltip(x, y, word, translation) {
    clearTimeout(hideTimeout);
    const tip = createTooltip();
    tip.querySelector(".vn-reader-word").textContent = word;
    tip.querySelector(".vn-reader-translation").textContent = translation;
    tip.querySelector(".vn-reader-translation").classList.remove("vn-reader-loading");
    const isSaved = vocabList.some((v) => v.word === word);
    const btn = tip.querySelector(".vn-reader-save-btn");
    btn.textContent = isSaved ? "✓ Đã lưu" : "+ Lưu";
    btn.disabled = isSaved;
    tip.classList.add("vn-reader-visible");
    const rect = tip.getBoundingClientRect();
    const viewW = window.innerWidth;
    let left = x - rect.width / 2;
    let top = y - rect.height - 12;
    if (left < 8) left = 8;
    if (left + rect.width > viewW - 8) left = viewW - rect.width - 8;
    if (top < 8) top = y + 20;
    tip.style.left = `${left + window.scrollX}px`;
    tip.style.top = `${top + window.scrollY}px`;
  }

  function hideTooltip() {
    if (tooltip) tooltip.classList.remove("vn-reader-visible");
  }

  function scheduleHide() {
    clearTimeout(hideTimeout);
    hideTimeout = setTimeout(hideTooltip, 300);
  }

  function saveWord() {
    if (!currentWord) return;
    const translationText = tooltip?.querySelector(".vn-reader-translation")?.textContent;
    const entry = {
      word: currentWord,
      translation: translationText || "",
      savedAt: Date.now(),
      context: window.location.hostname,
    };
    if (!vocabList.some((v) => v.word === currentWord)) {
      vocabList.push(entry);
      savedWordsSet.add(currentWord);
      chrome.storage.local.set({ vocabList });
      const btn = tooltip?.querySelector(".vn-reader-save-btn");
      if (btn) { btn.textContent = "✓ Đã lưu"; btn.disabled = true; }
      if (isHighlightEnabled) setTimeout(() => highlightSavedWords(), 100);
    }
  }

  // ============================================================
  // EVENT HANDLERS
  // ============================================================

  document.addEventListener("mouseup", async (e) => {
    if (!isEnabled) return;
    if (e.target.closest("#vn-reader-tooltip")) return;

    const selection = window.getSelection();
    const selectedText = selection ? selection.toString().trim() : "";

    if (!selectedText || selectedText.length < 2 || !/[a-zA-Z]/.test(selectedText)) {
      if (!e.target.closest("#vn-reader-tooltip")) {
        hideTooltip();
        currentWord = "";
      }
      return;
    }

    const word = selectedText.toLowerCase();
    if (word === currentWord) return;

    currentWord = word;
    clearTimeout(hideTimeout);

    const tip = createTooltip();
    tip.querySelector(".vn-reader-word").textContent = word;
    tip.querySelector(".vn-reader-translation").textContent = "Đang dịch...";
    tip.querySelector(".vn-reader-translation").classList.add("vn-reader-loading");
    tip.classList.remove("vn-reader-visible");
    void tip.offsetWidth;
    tip.classList.add("vn-reader-visible");

    const rect = tip.getBoundingClientRect();
    const viewW = window.innerWidth;
    let left = e.clientX - rect.width / 2;
    let top = e.clientY - rect.height - 12;
    if (left < 8) left = 8;
    if (left + rect.width > viewW - 8) left = viewW - rect.width - 8;
    if (top < 8) top = e.clientY + 20;
    tip.style.left = `${left + window.scrollX}px`;
    tip.style.top = `${top + window.scrollY}px`;

    const result = await translateWord(word);
    if (currentWord === word) showTooltip(e.clientX, e.clientY, word, result.translation);
  });

  window.addEventListener("scroll", () => {
    hideTooltip();
    currentWord = "";
  });

  console.log("[News Reader] Extension loaded ✓");
})();
