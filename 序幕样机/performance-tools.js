// Input activity is measured on the puppet, after hand filtering. A stationary
// palm can keep reporting landmarks without counting as a performing player.
const play = document.getElementById("play");
let previousScene, anchorX, anchorArm, lastAction = -Infinity, pointerUntil = 0;
let keyboardFocus = false;
function reveal(now = performance.now()) {
	pointerUntil = now + 1450;
	play.classList.remove("performing");
}
play.addEventListener("pointermove", event => {
	if (event.pointerType === "mouse" && !event.buttons) reveal();
});
play.addEventListener("pointerdown", event => {
	keyboardFocus = false;
	if (event.pointerType !== "mouse" && !event.target.closest("#direct-duel, #touch-pad, #direct-action")) reveal();
});
window.addEventListener("keydown", event => {
	if (event.key === "Tab" || event.key === "Escape") {keyboardFocus = true; reveal();}
});
play.addEventListener("focusin", event => {
	if (keyboardFocus && event.target.closest(".performance-tools")) reveal();
});
export function updatePerformanceTools(scene, now, x, arm, acting, show, cinematic = false) {
	if (scene !== previousScene) {
		previousScene = scene; anchorX = x; anchorArm = arm; lastAction = -Infinity; reveal(now);
	}
	if (Math.abs(x - anchorX) >= .014 || Math.abs(arm - anchorArm) >= .08 || acting) {
		lastAction = now; anchorX = x; anchorArm = arm;
	}
	const keepFocus = keyboardFocus && document.activeElement?.closest(".performance-tools");
	const active = !show && now - lastAction < 1250 && (cinematic || (now > pointerUntil && !keepFocus));
	play.classList.toggle("performing", active);
}
export function resetPerformanceTools() {
	previousScene = null; keyboardFocus = false; reveal();
}
