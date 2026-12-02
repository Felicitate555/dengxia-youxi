import assert from "node:assert/strict";
import test from "node:test";
import { createDualGesture } from "../dual-gesture.js";
import { HeavenFight } from "../heaven-fight.js";

// Synthetic MediaPipe sequences. Positions are in mm before camera projection,
// with a 68 mm knuckle span and z increasing away from the camera.
const open = [
	[0,0,0], [-21,22,-5], [-42,41,-11], [-58,59,-14], [-73,73,-17],
	[-31,82,-4], [-38,116,-9], [-43,138,-13], [-46,155,-16],
	[-9,88,-5], [-8,126,-10], [-8,150,-14], [-8,168,-17],
	[14,82,-3], [18,117,-7], [22,140,-11], [25,155,-13],
	[35,66,0], [45,91,-4], [51,108,-6], [55,121,-8],
];

function pose(changes) {
	return Object.assign(open.slice(), changes);
}

// Thumb and index are bent toward one another. The pads meet behind their
// tips, which pass each other sideways with an additional depth offset.
const pads = pose({
	2: [-45,54,-23], 3: [-50,94,-41], 4: [-27,106,-39],
	6: [-35,113,-17], 7: [-39,122,-24], 8: [-52,105,-27],
});
const relaxedMiddle = Object.assign(pads.slice(), {
	10: [-10,124,-12], 11: [-15,139,-20], 12: [-20,125,-15],
});
const seal = Object.assign(pads.slice(), {4: [-49,108,-30], 12: [-43,110,-30]});
const partialRelease = Object.assign(pads.slice(), {3: [-68,88,-40], 4: [-79,107,-40]});
const released = Object.assign(pads.slice(), {3: [-65,68,-23], 4: [-80,72,-25]});

function project(points, { yaw = 0, scale = 0.00145, yScale = 0.75 } = {}) {
	const c = Math.cos(yaw), s = Math.sin(yaw);
	return { yScale, points: points.map(([x,y,z]) => ({
		x: 0.76 + (c*x + s*z)*scale,
		y: 0.72 - y*scale/yScale,
		z: (-s*x + c*z)*scale,
	})) };
}

function camera(settings, onSample = () => {}) {
	const gesture = createDualGesture();
	const left = project(open);
	left.points[8].x = 0.325;
	let now = 0;
	return function frames(right, count = 5, step = 33) {
		const events = [];
		for (let i = 0; i < count; i++) {
			const sample = gesture.read({ left, right: right && project(right, settings) }, now += step);
			assert.ok(Math.abs(sample.x - 0.5) < 1e-8, "the stationary left hand moved");
			if (sample.event) events.push(sample.event);
			onSample(sample, step / 1000);
		}
		return events;
	};
}

test("side-by-side finger pads trigger a single press at different hand sizes and camera angles", () => {
	for (const settings of [{}, {yaw: 0.52, scale: 0.0011, yScale: 9/16}, {yaw: -0.65, scale: 0.0018}]) {
		const frames = camera(settings);
		assert.deepEqual(frames(open), []);
		assert.deepEqual(frames(pads, 30), ["press"]);
		assert.deepEqual(frames(partialRelease, 6), []);
		assert.deepEqual(frames(released, 8), ["release"]);
		assert.deepEqual(frames(pads), ["press"]);
		assert.deepEqual(frames(released), ["release"]);
	}
});

test("short and long pad contacts produce one light and one heavy swing in the trial", () => {
	const sounds = [];
	const fight = new HeavenFight(0, sound => sounds.push(sound));
	const frames = camera({}, (sample, elapsed) => {
		if (!sample.tracked) return;
		fight.move(0.14 + 0.72 * sample.x);
		if (sample.event) fight[sample.event]();
		fight.tick(elapsed);
	});
	frames(open);
	frames(pads, 5);
	frames(open, 50);
	frames(pads, 24);
	frames(open, 50);
	assert.deepEqual(sounds.filter(sound => sound.startsWith("swing-")), ["swing-light", "swing-heavy"]);
	assert.equal(fight.trialHit, true);
	assert.equal(fight.trialMoved, false);
});

test("the middle finger can relax alongside the pinch while remaining separate", () => {
	const frames = camera();
	frames(open);
	assert.deepEqual(frames(relaxedMiddle), ["press"]);
	assert.deepEqual(frames(open), ["release"]);
});

test("tip-to-tip pinches and small depth fluctuations keep one press held", () => {
	const frames = camera();
	frames(open);
	assert.deepEqual(frames(Object.assign(pads.slice(), {4: [-49,108,-30]})), ["press"]);
	for (const depth of [-47, -36, -48, -34]) {
		assert.deepEqual(frames(Object.assign(pads.slice(), {4: [-27,106,depth]})), []);
	}
	assert.deepEqual(frames(open), ["release"]);
});

test("a stable three-finger seal takes priority and opens once", () => {
	const frames = camera();
	frames(open);
	assert.deepEqual(frames(seal, 12), ["seal"]);
	assert.deepEqual(frames(open, 12), ["unseal"]);
	assert.deepEqual(frames(pads), ["press"]);
	assert.deepEqual(frames(seal, 12), ["cancel", "seal"]);
	assert.deepEqual(frames(pads), []);
	assert.deepEqual(frames(open), ["unseal"]);
});

test("depth crossings, a fist, a hovering thumb and one-frame contacts do not swing", () => {
	const frames = camera();
	frames(open);
	for (const hand of [
		Object.assign(pads.slice(), {3: [-55,88,-70], 4: [-52,106,-84]}),
		pose({4: [-22,56,-32], 8: [-23,60,-28], 12: [-8,58,-27]}),
		Object.assign(pads.slice(), {3: [-77,99,-33], 4: [-86,117,-31]}),
		Object.assign(pads.slice(), {12: [-39,111,-29]}),
		open,
	]) assert.deepEqual(frames(hand, 12), []);
	assert.deepEqual(frames(pads, 1), []);
	assert.deepEqual(frames(open), []);
});

test("a tracking gap cancels a press and requires an open hand before another", () => {
	const frames = camera();
	assert.deepEqual(frames(pads), []);
	frames(open);
	assert.deepEqual(frames(pads), ["press"]);
	assert.deepEqual(frames(null), ["cancel"]);
	assert.deepEqual(frames(pads), []);
	frames(open);
	assert.deepEqual(frames(pads), ["press"]);
	assert.deepEqual(frames(pads, 1, 300), ["cancel"]);
	assert.deepEqual(frames(pads), []);
});
