# Selection-Based Translation

## Why

Hover-to-translate fires constantly during normal browsing, creating unwanted popups that interrupt reading. Translation should only happen when the user intentionally selects text.

## How

Minimal change approach: replace the mousemove trigger with a mouseup + selection check. Reuse all existing tooltip, API, and caching infrastructure.

## What

### Changes to `content.js`

1. **Remove** the `mousemove` event listener (~lines 279-302) that triggers translation on hover
2. **Add** a `mouseup` event listener:
   - Check `window.getSelection().toString().trim()`
   - If non-empty and different from `currentWord`, translate and show tooltip at mouse coordinates
   - If empty (just a click outside tooltip), hide the tooltip
   - Skip if mouseup is inside the tooltip itself
3. **Keep** the `mouseover` listener on `.vn-reader-highlight` elements (hovering saved words is still useful)

### Unchanged

- Tooltip UI, positioning, and styling
- Translation API (MyMemory) and caching
- Save word functionality
- Highlighted saved words behavior
- Popup UI, settings, and storage sync
- DOM mutation observer for dynamic content

### Edge Cases

- Selection inside tooltip: skip (existing `closest("#vn-reader-tooltip")` guard)
- Multi-word selections: send full text to API (already handles phrases)
- Re-selecting same text: skip if `word === currentWord`
- Keyboard-based selection: not covered (mouseup only) — acceptable trade-off for simplicity
