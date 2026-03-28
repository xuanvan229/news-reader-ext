chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    isEnabled: true,
    isHighlightEnabled: true,
    vocabList: [],
  });
  console.log("[News Reader] Extension installed ✓");
});
