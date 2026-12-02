import { stageMarkup, drawStage } from "./stage.js";
import { startHandInput } from "./camera.js";

const el = (id) => document.getElementById(id);
el("stage").innerHTML = stageMarkup();
const cameraPreview = el("cameraPreview");
const cameraPoint = el("cameraPoint");
const cameraTracking = el("cameraTracking");
const cameraLeft = 0.28;
const cameraRight = 1 - cameraLeft;
cameraPreview.style.setProperty("--camera-rail-inset", `${cameraLeft * 100}%`);
const lessons = [
	{
		name: "走台步",
		intro: "师傅敲了两下台板。先把送信人牵到灯下，再走回桥头。",
		steps: [
			["walk", 0.67, "走到右侧台标，停稳一拍"],
			["walk", 0.34, "回到左侧台标，停稳一拍"],
		],
	},
	{
		name: "举镜照面",
		intro: "用食指领住影人，再伸出中指取镜。让他慢慢抬眼，看清镜中人。",
		steps: [
			["readyMirror", null, "伸食指和中指，停稳取镜"],
			["lower", null, "落臂，镜子垂在胸前"],
			["raise", null, "抬臂，将镜子举至眼前"],
			["lower", null, "看清了，再缓缓落臂"],
		],
	},
	{
		name: "接信递信",
		intro: "师傅递来一封信。让拇指参加操纵，等对面接稳才松手。",
		steps: [
			["walk", 0.3, "到左侧信台前"],
			["open", null, "食指、中指伸出，张拇指准备"],
			["take", 0.3, "合拢拇指，接住书信"],
			["carry", 0.72, "持信走到右侧台标，停稳半拍"],
			["give", 0.72, "张开拇指交信。若已张开，先合再开"],
		],
	},
	{
		name: "夜渡送信",
		intro:
			"师傅退到锣边。渡船迟迟未归，桥边的孩子在找家人。你要照亮水面，再把平安信送到对岸。",
		steps: [
			["walk", 0.38, "来到渡口，寻一处能照到水面的地方"],
			["readyMirror", null, "取出铜镜"],
			["lower", null, "放低镜面，寻找水上的船影"],
			["raise", null, "抬镜引光，让船家看见岸边的孩子"],
			["walk", 0.3, "回到信台，带上平安信"],
			["open", null, "张拇指准备接信"],
			["take", 0.3, "合手接信"],
			["carry", 0.72, "持信走到右侧台标，停稳半拍"],
			["give", 0.72, "张开拇指交信。若已张开，先合再开"],
			["ending", null, "选一个收场身段，演到落幕"],
		],
	},
];
let chapter = 0,
	phase = 0,
	mode = "",
	pending = false,
	stopCamera = null,
	controller = null;
let x = 0.4,
	desiredX = x,
	arm = 0,
	desiredArm = 0,
	thumb = 1,
	folio = false,
	mirror = false,
	bow = false;
let releaseReady = false;
let audio = null,
	sound = false,
	ready = false,
	hand = null,
	lastHand = 0,
	acquiredAt = 0,
	held = 0;
let done = false,
	ending = "",
	previous = performance.now(),
	handHint = "",
	paused = false;
let keys = new Set();
function cameraStageX(frameX) {
	const travel = (frameX - cameraLeft) / (cameraRight - cameraLeft);
	return 0.1 + 0.8 * Math.max(0, Math.min(1, travel));
}
const near = (target) =>
	Math.abs(x - target) < 0.057 &&
	(mode !== "camera" ||
		(hand && Math.abs(cameraStageX(hand.rawX) - target) < 0.06));
const current = () => lessons[chapter].steps[phase];
const modeText = () =>
	mode === "camera"
		? "掌心朝前，完整露出指尖和手腕。"
		: mode === "touch"
			? "点灯幕走位，或用方向键、S、D 操纵。"
			: "选一种操纵方式开始。";
function ring() {
	if (!sound || !audio) return;
	const osc = audio.createOscillator(),
		gain = audio.createGain(),
		now = audio.currentTime;
	osc.type = "sine";
	osc.frequency.setValueAtTime(590, now);
	osc.frequency.exponentialRampToValueAtTime(262, now + 0.18);
	gain.gain.setValueAtTime(0.07, now);
	gain.gain.exponentialRampToValueAtTime(0.001, now + 0.33);
	osc.connect(gain).connect(audio.destination);
	osc.start();
	osc.stop(now + 0.35);
}
function refresh() {
	cameraPreview.hidden = mode !== "camera" && !pending;
	const l = lessons[chapter],
		action = current()?.[0];
	el("lesson").textContent = l.name;
	el("lessonIntro").textContent = l.intro;
	el("chapter").textContent = ["第一折", "第二折", "第三折", "登台"][chapter];
	el("stageScene").textContent = l.name;
	el("progressCount").textContent = chapter + (done ? 1 : 0) + " / 4";
	el("stageStatus").textContent = paused
		? "暂歇"
		: done
			? "这一折已收场"
			: chapter === 3
				? "开锣演出"
				: "幕后台步";
	el("steps").replaceChildren(
		...l.steps.map((s, i) => {
			const box = document.createElement("div");
			box.className =
				"step " + (i < phase || done ? "done" : i === phase ? "active" : "");
			const tick = document.createElement("i");
			tick.textContent = i < phase || done ? "✓" : String(i + 1);
			const text = document.createElement("span");
			text.textContent = s[2];
			box.append(tick, text);
			return box;
		}),
	);
	const stepHint =
		mode === "touch" && action === "readyMirror"
			? "按「抬臂」或 S，稳住取镜。"
			: mode === "touch" && action === "open"
				? "放开手，准备接信。"
				: mode === "camera" && action === "carry"
					? "信已拿稳。伸食指走到右侧台标，停半拍。拇指可以放松。"
					: mode === "touch" && action === "give"
						? "在台标处按「合手」或 D 松开。若已松开，先合手再松开。"
						: current()[2];
	el("cue").textContent = done
		? ending || "这一折练成了。"
		: !mode
			? "选好操纵方式，便可开练。"
			: stepHint;
	el("next").hidden = !done;
	el("next").textContent = chapter === 3 ? "再演一回" : "学下一折";
	el("modeHint").textContent = handHint || modeText();
	el("touch").setAttribute("aria-pressed", String(mode === "touch"));
	el("camera").setAttribute("aria-pressed", String(mode === "camera"));
	el("camera").disabled = pending;
	for (const id of ["left", "right", "middle", "thumb"])
		el(id).disabled =
			mode !== "touch" ||
			done ||
			(id === "middle" && chapter < 1) ||
			(id === "thumb" && chapter < 2);
	el("controlHint").textContent = done
		? "按戏谱继续"
		: mode === "touch"
			? "点按或拖动灯幕，按钮控制影人的手。"
			: mode === "camera"
				? "姿态稳定后确认，丢手会暂停。"
				: "开练后解锁操杆";
	el("repertoire").replaceChildren(
		...lessons.map((a, i) => {
			const n = document.createElement("li");
			n.className = i === chapter ? "current" : i < chapter ? "complete" : "";
			n.textContent = a.name;
			return n;
		}),
	);
	el("endingButtons").hidden = action !== "ending" || done;
}
function resetScene(c) {
	chapter = c;
	phase = 0;
	done = false;
	folio = false;
	releaseReady = false;
	mirror = false;
	ending = "";
	bow = false;
	x = 0.43;
	desiredX = x;
	desiredArm = 0;
	arm = 0;
	thumb = 1;
	held = 0;
	keys.clear();
	refresh();
}
function advance() {
	const [action] = current();
	if (action === "readyMirror") mirror = true;
	if (action === "take") {
		folio = true;
		mirror = false;
	}
	if (action === "give") folio = false;
	releaseReady = false;
	held = 0;
	ring();
	if (phase + 1 === lessons[chapter].steps.length) done = true;
	else phase++;
	refresh();
}
function chooseEnding(low) {
	if (done || current()?.[0] !== "ending" || paused || !mode) return;
	bow = low;
	desiredArm = low ? 0 : 1;
	ending = low
		? "你向船家还了一礼。孩子接过信，岸上有人回应。"
		: "你高高举灯。孩子挥手，渡船认出了归路。";
	advance();
}
const endings = document.createElement("div");
endings.id = "endingButtons";
endings.hidden = true;
for (const [label, b] of [
	["俯身还礼", true],
	["举灯相送", false],
]) {
	const btn = document.createElement("button");
	btn.textContent = label;
	btn.type = "button";
	btn.onclick = () => chooseEnding(b);
	endings.append(btn);
}
el("next").before(endings);
function useTouch() {
	controller?.abort();
	stopCamera?.();
	stopCamera = null;
	controller = null;
	pending = false;
	hand = null;
	held = 0;
	releaseReady = false;
	ready = false;
	mode = "touch";
	desiredX = x;
	desiredArm = arm;
	thumb = folio ? 0 : 1;
	handHint = "";
	refresh();
}
async function useCamera() {
	if (pending || mode === "camera") return;
	const session = new AbortController();
	controller = session;
	pending = true;
	held = 0;
	releaseReady = false;
	mode = "";
	cameraPoint.hidden = true;
	cameraTracking.textContent = "等待画面";
	handHint = "等待相机权限，也可切换触控。";
	refresh();
	try {
		const stop = await startHandInput({
			video: el("cameraVideo"),
			signal: session.signal,
			onDisconnect: (message) => {
				if (controller !== session) return;
				useTouch();
				handHint = message + "，也可用触控继续。";
				refresh();
			},
			onStatus: (message) => {
				if (controller !== session) return;
				handHint = message;
				cameraTracking.textContent = message;
				el("modeHint").textContent = message;
			},
			onFrame: (frame) => {
				if (controller !== session) return;
				const now = performance.now();
				if (!frame.quality || frame.quality < 0.47) {
					cameraPoint.hidden = true;
					hand = null;
					held = 0;
					ready = false;
					acquiredAt = 0;
					releaseReady = false;
					return;
				}
				if (!hand || now - lastHand > 250) {
					acquiredAt = now;
					ready = false;
					held = 0;
					releaseReady = false;
				}
				hand = frame;
				cameraPoint.style.left = `${frame.rawX * 100}%`;
				cameraPoint.style.top = `${frame.rawY * 100}%`;
				cameraPoint.hidden = false;
				lastHand = now;
				ready = now - acquiredAt >= 300;
			},
		});
		if (controller !== session) {
			stop();
			return;
		}
		stopCamera = stop;
		mode = "camera";
		pending = false;
		refresh();
	} catch (error) {
		if (controller !== session) return;
		useTouch();
		handHint = error.message + "，可用触控继续。";
		refresh();
	}
}
el("touch").onclick = useTouch;
el("camera").onclick = useCamera;
el("next").onclick = () => resetScene(chapter === 3 ? 0 : chapter + 1);
el("sound").onclick = async () => {
	try {
		audio ??= new AudioContext();
		await audio.resume();
		sound = !sound;
		el("soundLabel").textContent = sound ? "音效开" : "音效关";
		el("sound").setAttribute("aria-pressed", String(sound));
		ring();
	} catch {
		el("soundLabel").textContent = "音频不可用";
	}
};
function setPause(v) {
	paused = v;
	keys.clear();
	held = 0;
	ready = false;
	acquiredAt = performance.now();
	desiredX = x;
	refresh();
}
el("help").onclick = () => {
	el("manual").showModal();
	setPause(true);
};
el("closeHelp").onclick = () => el("manual").close();
el("manual").onclose = () => setPause(false);
function toggleArm() {
	desiredArm = desiredArm > 0.5 ? 0 : 1;
	el("middle").setAttribute("aria-pressed", String(desiredArm > 0.5));
}
function toggleGrip() {
	thumb = thumb > 0.5 ? 0 : 1;
	el("thumb").setAttribute("aria-pressed", String(thumb < 0.5));
}
el("middle").onclick = toggleArm;
el("thumb").onclick = toggleGrip;
function point(e) {
	if (mode !== "touch" || done || paused) return;
	const rect = el("stage").querySelector("svg").getBoundingClientRect();
	desiredX = Math.max(0.1, Math.min(0.9, (e.clientX - rect.left) / rect.width));
}
el("stage").onpointerdown = (e) => {
	el("stage").setPointerCapture(e.pointerId);
	point(e);
};
el("stage").onpointermove = (e) => {
	if (el("stage").hasPointerCapture(e.pointerId)) point(e);
};
for (const [id, code] of [
	["left", "ArrowLeft"],
	["right", "ArrowRight"],
]) {
	el(id).onpointerdown = (e) => {
		el(id).setPointerCapture(e.pointerId);
		keys.add(code);
	};
	el(id).onlostpointercapture = () => keys.delete(code);
}
window.addEventListener("keydown", (e) => {
	if (mode !== "touch" || paused || done) return;
	if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
		e.preventDefault();
		keys.add(e.key);
	}
	if (!e.repeat && e.code === "KeyS" && chapter >= 1) toggleArm();
	if (!e.repeat && e.code === "KeyD" && chapter >= 2) toggleGrip();
});
window.addEventListener("keyup", (e) => keys.delete(e.key));
window.addEventListener("blur", () => {
	keys.clear();
	held = 0;
});
document.addEventListener("visibilitychange", () => {
	keys.clear();
	held = 0;
	releaseReady = false;
	hand = null;
	cameraPoint.hidden = true;
	ready = false;
	acquiredAt = 0;
	previous = performance.now();
});
window.addEventListener("pagehide", () => {
	controller?.abort();
	stopCamera?.();
});
function matches(action, t) {
	switch (action) {
		case "walk":
		case "carry":
			return (
				(action === "walk" || folio) &&
				near(t) &&
				(mode === "touch" || hand.index > 0.62)
			);
		case "readyMirror":
			return mode === "touch"
				? desiredArm > 0.75
				: hand.index > 0.64 && hand.middle > 0.68;
		case "raise":
			return arm > 0.77;
		case "lower":
			return arm < 0.21;
		case "open":
			return (
				thumb > 0.7 &&
				(mode === "touch" || (hand.index > 0.57 && hand.middle > 0.57))
			);
		case "take":
			return near(t) && thumb < 0.36;
		case "give":
			if (!folio || !near(t)) {
				releaseReady = false;
				return false;
			}
			// An open thumb on arrival should not hand over the letter.
			if (thumb <= 0.6) releaseReady = true;
			return releaseReady && thumb > 0.7;
		default:
			return false;
	}
}
function tick(now) {
	const dt = Math.min(0.055, (now - previous) / 1000);
	previous = now;
	const [action, t] = current();
	const tracked = mode === "camera" && hand && ready && now - lastHand < 250;
	const active =
		!done && !paused && !document.hidden && (mode === "touch" || tracked);
	let delta = 0;
	if (active) {
		if (tracked) {
			desiredX = hand.index > 0.62 ? cameraStageX(hand.x) : x;
			desiredArm = chapter >= 1 ? hand.middle : 0;
			thumb = chapter >= 2 ? hand.thumb : 1;
		} else if (keys.size) {
			desiredX = Math.max(
				0.1,
				Math.min(
					0.9,
					desiredX +
						dt *
							0.44 *
							(Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"))),
				),
			);
		}
		delta = (desiredX - x) * (1 - Math.exp(-dt * 13));
		x += delta;
		arm += (desiredArm - arm) * (1 - Math.exp(-dt * 15));
		const valid = matches(action, t);
		held = valid ? held + dt : 0;
		const requiredHold = ["walk", "carry"].includes(action) ? 0.48 : 0.35;
		if (held >= requiredHold) advance();
	} else held = 0;
	if (done) arm += (desiredArm - arm) * (1 - Math.exp(-dt * 15));
	const [a, destination] = current();
	drawStage({
		x,
		arm,
		pose: a,
		cueProgress: Math.min(1, held / .35),
		letter: folio,
		mirror,
		target: done ? null : destination,
		targetText:
			a === "take" ? "信台" : a === "give" || a === "carry" ? "接信处" : "台标",
		stand:
			a === "take" || a === "open" || (a === "walk" && destination === 0.3)
				? 0.3
				: null,
		beat: held > 0.18,
		scene: chapter,
		lantern: done && chapter === 3 && !bow,
		bow,
	});
	requestAnimationFrame(tick);
}
resetScene(0);
requestAnimationFrame(tick);
