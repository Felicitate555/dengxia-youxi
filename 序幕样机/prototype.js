import { stageMarkup, drawStage } from "../stage.js";
import { startHandInput } from "../camera.js";

import { plays, loadRecord, saveRecord } from "./plays.js";
import { bindSound, openCurtain, scoreScene, firstStep, finishCue } from "./sound.js";
import { bindHeaven } from "./heaven.js";
import { resetPerformanceTools, updatePerformanceTools } from "./performance-tools.js";

const el = (id) => document.getElementById(id);
const play = el("play");
bindSound(el("sound"));
const video = el("video");
const handPanel = el("hand-panel");
const status = el("hand-status");
const canvas = el("skeleton");
const ctx = canvas.getContext("2d");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const sceneLabels = {
	title: "序幕 · 幕外",
	story: "序幕 · 一盏灯",
	setup: "后台 · 登台准备",
	practice: "后台 · 掌上练功房",
	act: "戏单 · 河灯三折",
	result: "落幕 · 演出手记",
	repertoire: "后台 · 戏案选本",
	legend: "戏帖 · 大闹天宫",
	battle: "正戏 · 鏖战通明殿",
	heavenEnd: "落幕 · 大闹天宫",
};
const story = [
	["戏班开场前，一阵河风吹灭了油灯。", "师傅摸出一支火折子，重新点亮灯幕。"],
	["“这折戏，你来演。”", "师傅把签杆递过来。先到幕后试试，让影人走起来。"],
];
const practiceStand = { mark: .33, target: "信台" };
const lessons = [
	{
		title: "让影人走到灯下",
		mark: 0.67,
		fingers: [1],
		action: "walk",
		camera: "五指自然张开就好。让食指尖在框里往右移，带影人走到灯下。",
		direct: "在幕上往右拖，或按住 →，让影人走到灯下。",
	},
	{
		title: "试着走回来",
		...practiceStand,
		fingers: [1],
		action: "walk",
		camera: "食指尖往左带一点，走到左边的台标后停一停。",
		direct: "往左拖，或按住 ←，走到左边的台标后停一停。",
	},
	{
		title: "把镜子举到眼前",
		mark: null,
		fingers: [1, 2],
		action: "mirror",
		camera: "食指仍能领着影人走。先弯一下中指，再慢慢伸直，影人就会举镜。",
		direct: "点「抬镜」或按 S，让影人把镜子举起来。",
	},
	{
		title: "接住这封信",
		station: practiceStand,
		fingers: [0, 1],
		action: "letter",
		camera: "拇指放松张开，再向掌心收拢。信一接住，拇指就可以放松。",
		direct: "点「接信」或按 D，接过师傅递来的信。",
	},
];
el("world").innerHTML = stageMarkup();
const stage = el("world").querySelector("svg");
const portraitStage = matchMedia("(max-width: 760px) and (orientation: portrait)");
const record = loadRecord();
let chapter = null;
let precise = 0;
let directSignal = false;
const cues = () => chapter === null ? lessons : plays[chapter].steps;
const cue = () => cues()[step];
const actionNames = { mirror: "抬镜", lamp: "举灯", procession: "举灯", lower: "落灯", letter: "接信", give: "递信" };
const lampActions = ["lamp", "procession", "lower"];
let scene = "title";
function frameStage() {
	const onStage = scene === "practice";
	const portraitBox = el("world").dataset.set === "ferry" ? "85 0 870 510" : "105 0 750 510";
	stage.setAttribute("viewBox", onStage && portraitStage.matches ? portraitBox : "0 0 960 510");
	stage.setAttribute("preserveAspectRatio", onStage ? "xMidYMid meet" : "xMidYMid slice");
}
portraitStage.addEventListener("change", frameStage);
frameStage();
let storyPage = 0;
let step = 0;
let mode = "direct";
let busy = false;
let cameraSession = null;
let cameraReady = false;
let hand = null;
let points = null;
let timeOfHand = 0;
let pinch = 1;
let pinchArmed = false;
let pinchHold = 0;
let position = 0.7;
let destination = position;
let lessonHold = 0;
let poseArmed = false;
let arm = 0;
let lift = false;
let letter = false;
let delivered = false;
let letterStand = null;
let dragId = null;
let dragX = 0;
let dragStart = 0.4;
let previous = performance.now();
const keys = new Set();
const heaven = bindHeaven(next => void enter(next));

const clamp = (value, low = 0, high = 1) =>
	Math.min(high, Math.max(low, value));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const mappedX = (value) => 0.15 + 0.7 * clamp((value - 0.28) / 0.44);
function fullscreen() {
	if (document.fullscreenElement) return document.exitFullscreen?.();
	return play.requestFullscreen?.();
}
function tryFullscreen() {
	Promise.resolve(fullscreen()).catch(() => {});
}
el("fullscreen").addEventListener("click", tryFullscreen);
document.addEventListener("fullscreenchange", () => {
	el("fullscreen").querySelector("span").textContent =
		document.fullscreenElement ? "退出全屏" : "全屏";
});

function refreshInput() {
	const usingCamera = mode === "camera";
	const dock = scene === "setup" ? el("setup-feed") : play;
	if (handPanel.parentElement !== dock) dock.append(handPanel);
	el("choose-camera").setAttribute("aria-pressed", String(usingCamera));
	el("choose-direct").setAttribute("aria-pressed", String(!usingCamera));
	handPanel.hidden =
		!usingCamera || !["setup", "practice"].includes(scene);
	el("start").disabled = usingCamera && !cameraReady;
	el("resume").hidden = !record.trained;
	el("resume").disabled = el("start").disabled;
	el("start-hint").textContent = usingCamera
		? "掌心向前。双指分开后，拇指和食指轻捏片刻即可开场，也可以点按钮。"
		: "用指尖拖动灯幕，也可按左右方向键。";
	el("alternate").textContent = usingCamera ? "改用触控 / 鼠标" : "改用摄像头";
	el("direct-action").hidden =
		usingCamera || !actionNames[cue()?.action];
}
function showStory(focus = true) {
	el("story-line").textContent = story[storyPage][0];
	el("story-detail").textContent = story[storyPage][1];
	el("next-story").textContent =
		storyPage === story.length - 1 ? "去后台" : "继续";
	if (focus) el("story-line").focus();
}
async function turnStoryPage() {
	if (busy) return;
	if (storyPage === story.length - 1) return enter("setup");
	busy = true;
	const card = el("story").querySelector(".intertitle");
	card.classList.add("turn-page");
	await pause(reducedMotion.matches ? 0 : 180);
	storyPage++;
	showStory();
	card.classList.remove("turn-page");
	busy = false;
}
async function enter(next, curtainCall = false) {
	if (busy || next === scene) return;
	busy = true;
	if (curtainCall && !reducedMotion.matches) await pause(1000);
	const shutter = el("shutter");
	shutter.classList.add("closed");
	await pause(reducedMotion.matches ? 0 : 470);
	el(scene).hidden = true;
	scene = next;
	resetPerformanceTools();
	if (scene !== "practice") el("world").dataset.set = scene === "result" ? plays[chapter].set : "ferry";
	play.dataset.scene = scene;
	el(scene).hidden = false;
	el("location").textContent = sceneLabels[scene];
	keys.clear();
	dragId = null;
	pinchArmed = false;
	pinchHold = 0;
	if (scene === "title") position = destination = 0.7;
	if (scene === "story") showStory();
	if (scene === "practice") resetPractice();
	if (scene === "act") { position = destination = 0.72; showBill(); }
	if (scene === "result") showResult();
	if (scene === "repertoire") {
		cameraSession?.abort(); cameraSession = null; cameraReady = false; points = hand = null;
		el("river-book-state").textContent = record.best.length === 3 ? "重演 ↗" : record.best.length ? "续演第" + (record.best.length + 1) + "折 ↗" : "翻开戏本 ↗";
	}
	if (scene === "practice" && mode === "camera" && !cameraSession) void chooseCamera();
	scoreScene(scene, el("world").dataset.set);
	heaven.change(scene,mode);
	frameStage();
	refreshInput();
	await pause(reducedMotion.matches ? 0 : 95);
	shutter.classList.remove("closed");
	if (scene !== "story")
		el(scene).querySelector("[tabindex='-1'], button")?.focus();
	busy = false;
}
el("enter").addEventListener("click", () => {
	if (busy || scene !== "title") return;
	openCurtain();
	if (!document.fullscreenElement) tryFullscreen();
	storyPage = 0;
	void enter("story");
});
el("next-story").addEventListener("click", () => void turnStoryPage());
el("skip-story").addEventListener("click", () => void enter("setup"));
el("home").addEventListener("click", () => {
	if (busy) return;
	chooseDirect();
	void enter("title");
});
function startPlay(index) {
	if (busy) return;
	chapter = index;
	void enter("practice");
}
el("start").addEventListener("click", () => startPlay(null));
el("resume").addEventListener("click", () => void enter("repertoire"));
el("leave-act").addEventListener("click", () => void enter("act"));
el("open-act").addEventListener("click", () => void enter("repertoire"));
el("book-river").addEventListener("click", () => void enter("act"));
el("book-heaven").addEventListener("click", () => void enter("legend"));
el("river-back").addEventListener("click", () => void enter("repertoire"));
el("shelf-practice").addEventListener("click", () => startPlay(null));
el("rehearse").addEventListener("click", () => startPlay(null));
el("encore").addEventListener("click", () => startPlay(chapter));
el("next-act").addEventListener("click", () => {
	if (chapter + 1 < plays.length) startPlay(chapter + 1);
	else void enter("act");
});
function showBill() {
	el("bill-note").textContent = "每过一折，揭开下一页。走位停在亮圈正中，可得一枚台印。";
	const buttons = plays.map((item, i) => {
		const button = document.createElement("button");
		button.className = "bill-item";
		button.dataset.set = item.set;
		button.disabled = i > record.best.length;
		const earned = record.best[i];
		const tally = item.steps.filter(s => s.mark != null).length;
		const state = button.disabled ? "前折落幕后揭开" : earned == null ? "登台演出 ↗" : "重演 · 台印 " + earned + "/" + tally;
		button.innerHTML = '<small>' + item.part + ' · ' + item.skill + '</small><strong>' + item.name + '</strong><span>' + item.story + '</span><b>' + state + '</b>';
		button.onclick = () => startPlay(i);
		return button;
	});
	el("playbill").replaceChildren(...buttons);
}
function showResult() {
	const item = plays[chapter];
	const total = item.steps.filter(s => s.mark != null).length;
	el("result-part").textContent = item.part + " · 落幕";
	el("result-title").textContent = item.name;
	el("result-story").textContent = item.ending;
	el("result-score").textContent = "本场台印 " + precise + " / " + total + "　·　最佳 " + record.best[chapter] + " / " + total;
	el("next-act").textContent = chapter + 1 < plays.length ? "接演《" + plays[chapter + 1].name + "》" : "看全本戏单";
}

function chooseDirect(message = "") {
	cameraSession?.abort();
	cameraSession = null;
	cameraReady = false;
	hand = points = null;
	pinch = 1;
	pinchArmed = false;
	mode = "direct";
	refreshInput();
	if (message) el("start-hint").textContent = message + "。可以先用触控。";
}
async function chooseCamera() {
	if (cameraSession) return;
	const session = new AbortController();
	cameraSession = session;
	mode = "camera";
	status.textContent = "等待摄像头";
	refreshInput();
	try {
		const stop = await startHandInput({
			video,
			signal: session.signal,
			onFrame(frame) {
				if (cameraSession !== session) return;
				hand = frame.quality >= 0.47 ? frame : null;
				if (hand) timeOfHand = performance.now();
			},
			onLandmarks(landmarks) {
				if (cameraSession !== session) return;
				points = landmarks;
				if (!points) return;
				const aspect = video.videoHeight / video.videoWidth || 0.75;
				const distance = (a, b) =>
					Math.hypot(
						points[a].x - points[b].x,
						(points[a].y - points[b].y) * aspect,
					);
				pinch = distance(4, 8) / Math.max(distance(5, 17), 0.01);
			},
			onStatus(message) {
				if (cameraSession === session) status.textContent = message;
			},
			onDisconnect(message) {
				if (cameraSession !== session) return;
				chooseDirect(message);
				if (scene === "practice") showCoach();
			},
		});
		if (cameraSession !== session) return stop();
		cameraReady = true;
		refreshInput();
	} catch (error) {
		if (cameraSession !== session) return;
		chooseDirect(error.message);
		if (scene === "practice") showCoach();
	}
}
el("choose-camera").addEventListener("click", () => void chooseCamera());
el("choose-direct").addEventListener("click", () => chooseDirect());
el("alternate").addEventListener("click", () => {
	if (busy) return;
	if (mode === "camera") chooseDirect();
	else void chooseCamera();
	lessonHold = 0;
	poseArmed = directSignal = false;
	keys.clear();
	showCoach();
});
window.addEventListener("pagehide", () => chooseDirect());

function showCoach(animate = false) {
	const lesson = cue();
	el("progress").textContent = lesson
		? `${chapter === null ? '练习' : '身段'} ${step + 1} / ${cues().length}`
		: "试影完成";
	const beats = cues().map((_, i) => {
		const beat = document.createElement("i");
		beat.className = i < step ? "done" : i === step ? "current" : "";
		return beat;
	});
	el("cue-beats").replaceChildren(...beats);
	el("coach-title").textContent = lesson?.title ?? "可以登台了";
	updateInstruction(lesson);
	el("open-act").hidden = Boolean(lesson);
	const action = el("direct-action");
	action.hidden =
		mode === "camera" || !actionNames[lesson?.action];
	action.textContent = lesson?.label || actionNames[lesson?.action] || "";
	if (animate) {
		el("coach").classList.remove("pop");
		requestAnimationFrame(() => el("coach").classList.add("pop"));
	}
}
function nearMark(mark) {
	return Math.abs(position - mark) < .06 && Math.abs(destination - mark) < .06 &&
		(mode !== "camera" || !hand || hand.index <= .55 || Math.abs(mappedX(hand.rawX) - mark) < .067);
}
function updateInstruction(lesson) {
	const away = lesson?.station && !nearMark(lesson.station.mark);
	const line = el("coach-line");
	const instruction = away
		? `${mode === "camera" ? "用食指" : "拖动或用方向键"}回到「${lesson.station.target}」亮圈，再${lesson.label || actionNames[lesson.action]}。`
		: lesson ? lesson[mode] : mode === "camera"
			? "点「去选戏」，也可以重新轻捏拇指和食指。"
			: "签子拿稳了。去戏案挑一本，你来掌影。";
	if (line.textContent !== instruction) line.textContent = instruction;
	el("direct-action").disabled = Boolean(away);
}
function resetPractice() {
	const item = plays[chapter];
	el("scene-part").textContent = item ? item.part + " · " + item.place : "幕后试影";
	el("scene-name").textContent = item?.name ?? "掌上练功房";
	el("location").textContent = item ? "正戏 · " + item.name : sceneLabels.practice;
	el("leave-act").hidden = !item;
	el("world").dataset.set = item?.set || "studio";
	precise = 0;
	directSignal = false;
	step = 0;
	el("world").dataset.lit = "false";
	el("world").dataset.finale = "false";
	lessonHold = 0;
	poseArmed = false;
	position = destination = 0.42;
	arm = 0;
	lift = false;
	letter = false;
	delivered = false;
	letterStand = cues().find(item => item.action === "letter")?.station.mark ?? null;
	showCoach(true);
}
function doDirectAction(code) {
	if (mode !== "direct" || scene !== "practice" || busy) return;
	const lesson = cue();
	const action = lesson?.action;
	if (!actionNames[action]) return;
	if (lesson.station && !nearMark(lesson.station.mark)) return;
	const isTransfer = action === "letter" || action === "give";
	if (code && code !== (isTransfer ? "KeyD" : "KeyS")) return;
	directSignal = true;
	lift = !isTransfer && action !== "lower";
}
el("direct-action").addEventListener("click", () => doDirectAction());
function beginDrag(event) {
	if (
		mode !== "direct" ||
		scene !== "practice" ||
		busy ||
		event.button !== 0
	)
		return;
	if (event.target.closest("button, #coach, .scene-heading, #act-heading"))
		return;
	event.currentTarget.setPointerCapture(event.pointerId);
	dragId = event.pointerId;
	dragX = event.clientX;
	dragStart = position;
}
function moveDrag(event) {
	if (event.pointerId !== dragId) return;
	const width = Math.min(play.clientWidth, 1200);
	destination = clamp(
		dragStart + (event.clientX - dragX) / (width * 0.65),
		0.15,
		0.85,
	);
}
{
	const surface = el("touch-pad");
	surface.addEventListener("pointerdown", beginDrag);
	surface.addEventListener("pointermove", moveDrag);
	surface.addEventListener("lostpointercapture", () => {
		dragId = null;
	});
}
window.addEventListener("keydown", (event) => {
	if (mode !== "direct" || scene !== "practice") return;
	if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
		event.preventDefault();
		keys.add(event.key);
	}
	if (!event.repeat && ["KeyS", "KeyD"].includes(event.code)) doDirectAction(event.code);
});
window.addEventListener("keyup", (event) => {
	keys.delete(event.key);
	if (mode === "direct" && event.code === "KeyS" && cue()?.action === "procession") lift = false;
});
window.addEventListener("blur", () => keys.clear());

const fingers = [
	[0, 1, 2, 3, 4],
	[0, 5, 6, 7, 8],
	[0, 9, 10, 11, 12],
	[0, 13, 14, 15, 16],
	[0, 17, 18, 19, 20],
];
function paintHand(tracked) {
	if (handPanel.hidden) return;
	const width = video.videoWidth || 640;
	const height = video.videoHeight || 480;
	if (canvas.width !== width) canvas.width = width;
	if (canvas.height !== height) canvas.height = height;
	ctx.clearRect(0, 0, width, height);
	handPanel.dataset.live = String(tracked);
	if (!tracked || !points) return;
	const active = scene === "setup" ? [0, 1] : (cue()?.fingers ?? [1]);
	for (const [finger, joints] of fingers.entries()) {
		const lit = active.includes(finger);
		ctx.strokeStyle = lit ? "#ffd28a" : "#c9d9d7aa";
		ctx.fillStyle = lit ? "#ffe3a9" : "#d7e5e1ba";
		ctx.lineWidth = lit ? width * 0.007 : width * 0.0035;
		ctx.shadowColor = "#ffb44a";
		ctx.shadowBlur = lit ? 10 : 0;
		ctx.beginPath();
		for (const [j, joint] of joints.entries()) {
			const x = (1 - points[joint].x) * width;
			const y = points[joint].y * height;
			if (j === 0) ctx.moveTo(x, y);
			else ctx.lineTo(x, y);
		}
		ctx.stroke();
		for (const joint of joints) {
			ctx.beginPath();
			ctx.arc(
				(1 - points[joint].x) * width,
				points[joint].y * height,
				width * (lit ? 0.007 : 0.0045),
				0,
				Math.PI * 2,
			);
			ctx.fill();
		}
	}
}
function gestureClick(dt, tracked) {
	const button = scene === "setup" ? el("start") : el("open-act");
	const available =
		cameraReady &&
		!busy &&
		(scene === "setup" || (scene === "practice" && !cue()));
	if (!available || !tracked) {
		pinchArmed = false;
		pinchHold = 0;
	} else if (pinch > 0.57) {
		pinchArmed = true;
		pinchHold = 0;
	} else if (pinchArmed && pinch < 0.28) {
		pinchHold += dt;
		if (pinchHold >= 0.34) {
			pinchArmed = false;
			pinchHold = 0;
			button.click();
		}
	} else {
		pinchHold = 0;
	}
	button.style.setProperty("--pinch", clamp(pinchHold / 0.34));
}
function followLesson(dt, tracked) {
	const lesson = cue();
	if (!lesson || busy || (mode === "camera" && !tracked) ||
		(lesson.station && !nearMark(lesson.station.mark))) {
		lessonHold = 0;
		directSignal = poseArmed = false;
		return;
	}
	let achieved = false;
	if (lesson.mark != null) {
		achieved = nearMark(lesson.mark) && (!tracked || hand.index > .55);
		if (lesson.action === "procession") achieved &&= arm > .68;
	} else if (lesson.action === "mirror" || lesson.action === "lamp") {
		if (tracked && hand.middle < 0.42) poseArmed = true;
		achieved = tracked
			? poseArmed && hand.middle > 0.75 && arm > 0.64
			: directSignal && lift && arm > 0.7;
	} else if (lesson.action === "lower") {
		if (tracked && hand.middle > .68) poseArmed = true;
		achieved = tracked ? poseArmed && hand.middle < .42 && arm < .45 : directSignal && arm < .45;
	} else if (lesson.action === "give") {
		if (tracked && hand.thumb < .42) poseArmed = true;
		achieved = tracked ? poseArmed && hand.thumb > .64 : directSignal;
	} else {
		if (tracked && hand.thumb > 0.64) poseArmed = true;
		achieved = tracked ? poseArmed && hand.thumb < 0.38 : directSignal;
	}
	lessonHold = achieved ? lessonHold + dt : 0;
	if (lessonHold < 0.45) return;
	if (lesson.action === "lamp") el("world").dataset.lit = "true";
	if (lesson.action === "letter") letter = true;
	if (lesson.action === "give") { letter = false; delivered = true; }
	finishCue(lesson.action, chapter === null);
	if (lesson.mark != null && Math.abs(position - lesson.mark) <= .026) precise++;
	directSignal = false;
	step++;
	lessonHold = 0;
	poseArmed = false;
	pinchArmed = false;
	if (!cue()) {
		record.trained = true;
		if (chapter !== null) record.best[chapter] = Math.max(record.best[chapter] ?? 0, precise);
		saveRecord(record);
		if (chapter !== null) {
			el("world").dataset.finale = "true";
			el("coach-title").textContent = "收势，谢幕";
			el("coach-line").textContent = plays[chapter].ending.split("。")[0] + "。";
			el("direct-action").hidden = true;
			void enter("result", true);
			return;
		}
	}
	showCoach(true);
}
function tick(now) {
	const dt = Math.min((now - previous) / 1000, 0.05);
	previous = now;
	if (["repertoire","legend","battle","heavenEnd"].includes(scene)) {
		requestAnimationFrame(tick);
		return;
	}
	const tracked = mode === "camera" && Boolean(hand && now - timeOfHand < 240);
	const playable = !busy && scene === "practice";
	if (playable && tracked && hand.index > 0.55) destination = mappedX(hand.x);
	if (playable && mode === "direct" && keys.size) {
		destination = clamp(
			destination +
				dt *
					0.46 *
					(Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"))),
			0.15,
			0.85,
		);
	}
	const delta = (destination - position) * (1 - Math.exp(-dt * 12));
	position += delta;
	if (playable && step === 0 && Math.abs(position - 0.42) > 0.018) firstStep();
	const lesson = cue();
	const atStation = !lesson?.station || nearMark(lesson.station.mark);
	if (playable && lesson?.station) updateInstruction(lesson);
	const mirror = scene === "practice" && lesson?.action === "mirror";
	const holdingLamp = scene === "practice" && lampActions.includes(lesson?.action);
	const armTarget = mirror || holdingLamp
		? mode === "camera"
			? tracked
				? hand.middle
				: arm
			: Number(lift)
		: scene === "act"
			? 0.57
			: 0;
	arm += (armTarget - arm) * (1 - Math.exp(-dt * 13));
	if (scene === "practice") {
		updatePerformanceTools(scene, now, position, arm,
			directSignal || lessonHold > .09, busy || !lesson || (mode === "camera" && !tracked));
	}
	drawStage({
		x: position,
		bow: scene === "practice" && chapter !== null && !lesson,
		arm,
		pose: scene === "practice" && atStation ? lesson?.action : "",
		cueProgress: atStation ? clamp(lessonHold / .45) : 0,
		mirror,
		lantern: holdingLamp || scene === "act" || scene === "title" || scene === "story",
		scene: scene === "practice" && chapter === null ? 0 : 3,
		stand: scene === "practice" ? letterStand : null,
		standHasLetter: !letter && !delivered,
		delivered: scene === "practice" && delivered,
		letter: scene === "practice" && letter,
		target: scene === "practice" ? lesson?.station?.mark ?? lesson?.mark : null,
		targetText: lesson?.station?.target || lesson?.target || "台标",
		beat: atStation && lessonHold > 0.14,
	});
	paintHand(tracked);
	gestureClick(dt, tracked);
	if (scene === "practice") followLesson(dt, tracked);
	requestAnimationFrame(tick);
}
refreshInput();
el("enter").disabled = false;
requestAnimationFrame(tick);
