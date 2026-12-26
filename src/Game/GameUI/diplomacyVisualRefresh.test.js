import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./chat.jsx", import.meta.url), "utf8");
const correspondence = fs.readFileSync(new URL("./conversation.css", import.meta.url), "utf8");
const main = fs.readFileSync(new URL("./main.jsx", import.meta.url), "utf8");

test("diplomacy refresh keeps counterpart-first titles and modern thread rows", () => {
  assert.match(source, /const diplomaticCounterparts =/);
  assert.match(source, /summarizeDiplomaticParticipants/);
  assert.match(source, /data-diplomacy-thread-row="modern"/);
  assert.doesNotMatch(source, /Chat with \$\{countries\.map/);
});

test("open diplomacy has a participant header instead of the old text-only title", () => {
  assert.match(source, /data-diplomacy-header="modern"/);
  assert.match(source, /Direct diplomatic channel/);
  assert.match(source, /-party diplomatic channel/);
  assert.match(source, /headerFlagUrls/);
});

test("both chat modes have a full list and a visible way back on wide and narrow panels", () => {
  const personal = fs.readFileSync(new URL("./lifeChat.jsx", import.meta.url), "utf8");
  assert.match(personal, /\{one && <Talk /);
  assert.doesNotMatch(personal, /one \?\? groups\[0\]/);
  assert.match(personal, /onBack=\{one \? backToChats : null\}/);
  assert.match(source, /onBack=\{inThread \? leaveActiveChat : null\}/);
  assert.match(source, /backLabel = "Back to chats"/);
  assert.match(source, /className="talk-back" onClick=\{onBack\}.*<span>\{backLabel\}<\/span>/);
  assert.match(correspondence, /\.talk-split\[data-picked="false"\] \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.doesNotMatch(correspondence, /(?:\.talk-back|\.talk-bar > button)[^{]*\{[^}]*display: none/);
});

test("messages use bounded width, grouping, subtle accents and hover copy", () => {
  assert.match(correspondence, /\.talk-entry \{[^}]*max-width: min\(84%, 42rem\)/);
  assert.match(source, /compact = false/);
  assert.match(source, /groupedWithNext/);
  assert.match(source, /CopyIcon/);
  assert.match(correspondence, /\.talk-words \{[^}]*border: 1px solid var\(--orb-brass-deep\)/);
  assert.match(correspondence, /:focus-within\) \.talk-copy/);
});

test("reactions render as a multi-reaction strip rather than one floating badge", () => {
  assert.match(source, /data-diplomacy-reactions="multi"/);
  assert.match(source, /ReactionStrip/);
  assert.match(source, /ReactionChip/);
  assert.doesNotMatch(source, /const ReactionBubble/);
});

test("composer uses the modern send icon and preserves auto-growing textarea behavior", () => {
  assert.match(source, /data-diplomacy-composer="modern"/);
  assert.match(source, /<SendIcon \/>/);
  assert.match(source, /onInput=\{fitComposer\}/);
  assert.doesNotMatch(source, /🚀/);
});

test("diplomacy yields space to the live desktop right drawer", () => {
  const frame = fs.readFileSync(new URL("./orbis/MapPanel.jsx", import.meta.url), "utf8");
  assert.match(frame, /sizeKey === "chat" && !mobile \? "var\(--oh-right-drawer-safe-offset, 0px\)"/);
  assert.match(source, /<MapPanel title=\{title\}.*sizeKey="chat"/);
  assert.match(main, /const RIGHT_DRAWER_SAFE_OFFSET_VAR = "--oh-right-drawer-safe-offset"/);
  assert.match(main, /const rightDrawerSafeOffset = rightDrawerOpen && !isMobile/);
  assert.match(main, /style\.setProperty\(RIGHT_DRAWER_SAFE_OFFSET_VAR, rightDrawerSafeOffset\)/);
  assert.match(main, /`var\(\$\{ADVISOR_WIDTH_VAR\}, \$\{advisorWidth\}px\)`/);
});
