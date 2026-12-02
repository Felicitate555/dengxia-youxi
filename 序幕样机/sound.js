const sources = {
	music: "lotus-pond.mp3",
	water: "ferry-water.mp3",
	wood: "wood.wav",
	take: "take-letter.wav",
	give: "give-letter.wav",
	dragon: "dragon-dance.mp3",
	oath: "heaven-oath.mp3",
	challenge: "heaven-challenge.mp3",
	"swing-light": "staff-swing-light.wav",
	"swing-heavy": "staff-swing-heavy.wav",
	hit: "staff-hit-light.wav",
	heavy: "staff-hit-heavy.wav",
	miss: "staff-pass.wav",
	finisher: "heaven-finish-live.wav",
	bangu: "heaven-bangu.wav",
	mutedBoard: "heaven-bangu-muted.wav",
	gong: "heaven-daluo.wav",
	smallGong: "heaven-xiaoluo.wav",
	cymbal: "heaven-naobo.wav",
	flag: "heaven-flag.wav",
	armor: "heaven-armor.wav",
	thunder: "heaven-thunder.wav",
	seal: "heaven-seal.wav",
};
const attackLevels = { "swing-light": .52, "swing-heavy": .58, hit: .60, heavy: .62, miss: .39 };
const asset = (name) => new URL("../audio/" + sources[name], import.meta.url);
const tracks = { music: { volume: 0 }, water: { volume: 0 }, dragon: { volume: 0 }, seal: { volume: 0 } };
const buffers = new Map();
const effects = new Set();
const preference = "dengxia-muted-v1";
let muted = false;
try { muted = localStorage.getItem(preference) === "true"; } catch {}
let context;
let master;
let started = false;
let away = document.hidden;
let ferryWaiting = false;
let cueEpoch = 0;
let battleActive = false;
let nearBattle = false;
let oath = null;
let duckTimer = 0;
export const HEAVEN_FINISH_MS = { voiceStart: 450, line2: 3000, voiceEnd: 5630 };

function buffer(name) {
	if (!buffers.has(name)) {
		// Request the complete media range. Some desktop download handlers consume
		// a plain audio GET and return an empty 204 to the browser.
		const pending = fetch(asset(name), { headers: { Range: "bytes=0-" } }).then(response => {
			if (!response.ok) throw new Error(response.statusText);
			return response.arrayBuffer();
		}).then(bytes => context.decodeAudioData(bytes)).catch(() => {
			buffers.delete(name);
			return null;
		});
		buffers.set(name, pending);
	}
	return buffers.get(name);
}
function audible() {
	return started && context && !muted && !away;
}
function warmBattleAudio() {
	if (!nearBattle || !audible()) return;
	for (const name of Object.keys(sources)) {
		if (!["music", "water", "take", "give"].includes(name)) void buffer(name);
	}
}
function stopOathVoices() {
	for (const stem of oath?.stems || []) {
		if (stem.source) {
			stem.source.stop();
			stem.source = null;
		}
	}
}
function voice(sample, loop = false) {
	const source = context.createBufferSource();
	const gain = context.createGain();
	source.buffer = sample;
	source.loop = loop;
	source.connect(gain).connect(master);
	source.onended = () => {
		effects.delete(source);
		source.disconnect();
		gain.disconnect();
	};
	return { source, gain };
}
function ramp(gain, value, seconds) {
	const now = context.currentTime;
	const param = gain.gain;
	// Restart a fade at its current level if the player changes scenes mid-fade.
	const from = param.value;
	param.cancelScheduledValues(now);
	param.setValueAtTime(from, now);
	param.linearRampToValueAtTime(value, now + seconds);
}
function mix(name, volume, seconds = volume ? .9 : .36) {
	const track = tracks[name];
	track.volume = volume;
	if (track.voice) {
		ramp(track.voice.gain, volume, seconds);
		if (!volume) {
			track.voice.source.stop(context.currentTime + seconds + .01);
			track.voice = null;
		}
	} else if (volume && audible() && !track.loading) {
		track.loading = true;
		void buffer(name).then(sample => {
			track.loading = false;
			if (!sample || !audible() || !track.volume) return;
			const player = voice(sample, true);
			player.gain.gain.value = 0;
			player.source.start();
			ramp(player.gain, track.volume, seconds);
			track.voice = player;
		});
	}
}
function refresh() {
	if (!context) return;
	if (audible()) {
		master.gain.value = 0.86;
		void context.resume().catch(() => {});
		warmBattleAudio();
		for (const [name, track] of Object.entries(tracks)) mix(name, track.volume);
	} else {
		master.gain.value = 0;
		stopOathVoices();
		cueEpoch++;
		for (const source of effects) source.stop();
		void context.suspend().then(() => {
			if (audible() && context.state === "suspended") refresh();
		}).catch(() => {});
	}
}
function unlock() {
	if (!context && !muted) {
		const Audio = window.AudioContext || window.webkitAudioContext;
		if (!Audio) return;
		try { context = new Audio(); } catch { return; }
		master = context.createGain();
		master.connect(context.destination);
	}
	refresh();
}
function hit(name, volume, rate = 1, delay = 0, maxLag = Infinity) {
	if (!audible()) return;
	const epoch = cueEpoch;
	const requested = performance.now();
	void buffer(name).then(sample => {
		if (!sample || !audible() || epoch !== cueEpoch || performance.now() - requested > maxLag) return;
		const { source, gain } = voice(sample);
		gain.gain.value = volume;
		source.playbackRate.value = rate;
		effects.add(source);
		source.start(context.currentTime + delay);
	});
}
export function bindSound(button) {
	function label() {
		button.setAttribute("aria-pressed", String(!muted));
		button.querySelector("span").textContent = muted ? "静音" : "有声";
		button.title = muted ? "开启游戏声音" : "关闭游戏声音";
	}
	button.addEventListener("click", () => {
		muted = !muted;
		try { localStorage.setItem(preference, String(muted)); } catch {}
		label();
		if (started) unlock();
	});
	label();
	const visibility = (hidden) => { away = hidden; refresh(); };
	document.addEventListener("visibilitychange", () => visibility(document.hidden));
	window.addEventListener("pagehide", () => visibility(true));
	window.addEventListener("pageshow", () => visibility(document.hidden));
	const resume = () => {
		if (audible() && context.state !== "running") void context.resume().catch(() => {});
	};
	document.addEventListener("pointerup", resume);
	document.addEventListener("keydown", resume);
}
export function openCurtain() {
	started = true;
	unlock();
	hit("wood", 0.46, 1.15);
	hit("wood", 0.77, 0.91, 0.48);
}
export function scoreScene(scene, set) {
	if (scene !== "story") cueEpoch++;
	clearTimeout(duckTimer);
	if (battleActive) battleSound("cancel");
	battleActive = scene === "battle";
	nearBattle = ["repertoire", "legend", "battle"].includes(scene);
	ferryWaiting = scene === "practice" && set === "ferry";
	const volume = { title: 0, story: 0.32, setup: 0.26, practice: set === "studio" ? 0.23 : 0.4, act: 0.34, result: 0.31, repertoire:.32, legend:.21,battle:0,heavenEnd:.26 };
	mix("music", ferryWaiting ? 0 : volume[scene]);
	mix("water", ferryWaiting ? 0.63 : 0);
	mix("dragon", 0);
	warmBattleAudio();
	if (scene === "legend") hit("wood", .39, 1.09, 0, 140);
	if (scene === "heavenEnd") hit("smallGong", .52, 1.02, 0, 120);
	if (scene === "practice" && audible()) {
		void buffer("take");
		void buffer("give");
	}
	if (scene === "title") {
		for (const source of effects) source.stop();
	}
}
export function battleSound(event, fight) {
	if (event === "cancel") {
		stopOathVoices();
		oath = null;
		clearTimeout(duckTimer);
		mix("seal", 0, .05);
		cueEpoch++;
		for (const source of effects) source.stop();
		return;
	}
	if (!battleActive) return;
	if (event === "ultimate") {
		battleSound("cancel");
		oath = {
			ms: 0, loadAt: performance.now(),
			stems: [
				{ name: "finisher", start: 0, level: .87 },
				{ name: "oath", start: 300, level: .96 },
			],
		};
		mix("dragon", 0, .12);
		return;
	}
	if (oath) return;
	const cue = (name, level, rate = 1, delay = 0) => hit(name, level, rate, delay, 95);
	if (event === "begin") {
		battleSound("cancel");
		mix("dragon", fight.act === 1 ? .065 : .27, .45);
		cue("gong", fight.act === 1 ? .16 : .38, .9);
		if (fight.act === 1) {
			cue("challenge", .94);
			duckTimer = setTimeout(() => { if (battleActive && !oath) mix("dragon", .27); }, 4240);
		}
		if (fight.act === 2) cue("thunder", .49);
		return;
	}
	if (Object.hasOwn(attackLevels, event)) {
		cue(event, attackLevels[event], .974 + Math.random() * .052);
		if (event === "hit" && fight?.state === "play") cue("mutedBoard", .35, 1.12);
		return;
	}
	if (event === "warn") {
		cue("flag", fight?.act === 1 && fight.count === 0 ? .26 : .49);
		if (fight?.guarded) cue("mutedBoard", .49, .87);
	} else if (event === "open") cue("bangu", .55, 1.04);
	else if (event === "shield-echo") cue("mutedBoard", .52, .94);
	else if (event === "pulse") cue("bangu", .25, .88);
	else if (event === "block") {
		cue("mutedBoard", .77, .69);
		cue("armor", .29, .86);
	} else if (event === "break") {
		cue("gong", .64, .86);
		cue("cymbal", .31, .93);
	} else if (event === "seal") mix("seal", .27, .18);
	else if (event === "unseal") mix("seal", 0, .065);
	else if (event === "damage") cue("mutedBoard", .74, .59);
	else if (event === "failed" || event === "act" || event === "ready") {
		battleSound("cancel");
		clearTimeout(duckTimer);
		mix("dragon", event === "act" ? .09 : 0, .12);
		if (event === "act") cue("smallGong", .55);
		else if (event === "failed") cue("mutedBoard", .82, .54);
		else { cue("bangu", .46, .94); cue("bangu", .61, 1.06, .15); }
	}
}
// Both recordings follow the scene clock, including after mute or tab restore.
// A replay gets a fresh session so a late decode cannot restart its predecessor.
export function syncOath(ms) {
	const session = oath;
	if (!session) return;
	session.ms = ms;
	if (!audible()) return;
	for (const stem of session.stems) {
		if (ms < stem.start || stem.source || stem.loading || stem.done) continue;
		stem.loading = true;
		void buffer(stem.name).then(sample => {
			stem.loading = false;
			if (oath !== session || !audible()) return;
			const offset = (session.ms - stem.start) / 1000;
			if (!sample || offset >= sample.duration) {
				stem.done = true;
				return;
			}
			const { source, gain } = voice(sample);
			stem.source = source;
			gain.gain.value = stem.level;
			source.addEventListener("ended", () => {
				if (stem.source === source) {
					stem.source = null;
					stem.done = true;
				}
			});
			source.start(0, offset);
		});
	}
}
export function firstStep() {
	if (!ferryWaiting) return;
	ferryWaiting = false;
	mix("water", 0.34);
	mix("music", 0.37);
}
export function finishCue(action, rehearsal = false) {
	if (action === "procession" || (action === "walk" && !rehearsal)) return;
	if (action === "letter") hit("take", 0.85);
	else if (action === "give") hit("give", 0.92);
	else if (action === "mirror" || action === "lamp") hit("wood", 0.38, 1.28);
	else if (action === "lower") hit("wood", 0.48, 0.82);
	else hit("wood", 0.28, 1.04);
}
