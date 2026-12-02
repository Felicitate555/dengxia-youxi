const clamp = (n) => Math.max(0, Math.min(1, n));

function rightPose(hand) {
	const p = hand.points;
	// MediaPipe expresses depth in image-width units. Normalize all distances
	// to this player's palm, so moving toward the webcam preserves the gesture.
	const distance = (a, b) => Math.hypot(
		p[a].x - p[b].x,
		(p[a].y - p[b].y) * hand.yScale,
		p[a].z - p[b].z,
	);
	const palm = Math.max(0.025, distance(5, 17));
	const thumbIndex = distance(4, 8) / palm;
	const thumbMiddle = distance(4, 12) / palm;
	const indexMiddle = distance(8, 12) / palm;

	// The detector marks the fingertips. The pads can meet slightly
	// behind those points, especially when the thumb crosses the index at an angle.
	function pad(tip) {
		const end = p[tip], joint = p[tip - 1];
		const fraction = Math.min(0.34, palm * 0.12 / Math.max(distance(tip, tip - 1), 1e-6));
		return {
			x: end.x + (joint.x - end.x) * fraction,
			y: end.y + (joint.y - end.y) * fraction,
			z: end.z + (joint.z - end.z) * fraction,
		};
	}
	function contactGap(a, b) {
		const projected = Math.hypot(a.x - b.x, (a.y - b.y) * hand.yScale) / palm;
		const spatial = Math.hypot(projected, (a.z - b.z) / palm);
		// Allow a little extra uncertainty in estimated depth. Fingers crossing
		// in the preview still need to be close in 3D.
		return Math.max(projected / 0.34, spatial / 0.46);
	}
	const thumbPad = pad(4), indexPad = pad(8);
	const gap = Math.min(contactGap(p[4], p[8]), contactGap(thumbPad, p[8]),
		contactGap(p[4], indexPad), contactGap(thumbPad, indexPad));
	const middleApart = Math.min(thumbMiddle, indexMiddle) > 0.38 && Math.max(thumbMiddle, indexMiddle) > 0.5;

	function extended(base) {
		const length = distance(base, base + 1) + distance(base + 1, base + 2) + distance(base + 2, base + 3);
		return distance(base, base + 3) > length * 0.78 &&
			distance(0, base + 3) > distance(0, base) * 1.18;
	}
	// A fist can bring all three tips together against the palm.
	const inFront = distance(0, 8) > distance(0, 5) * 0.94;
	const open = thumbIndex > 0.58 && thumbMiddle > 0.65 && indexMiddle > 0.24 && extended(5) && extended(9);
	return {
		two: inFront && !open && middleApart && gap < 1,
		three: inFront && Math.max(thumbIndex, thumbMiddle, indexMiddle) < 0.36,
		released: open || (gap > 1.3 && thumbIndex > 0.53 && thumbMiddle > 0.55),
		open,
	};
}

/** Consume each camera sample once. Points are already mirrored for the preview. */
export function createDualGesture() {
	let phase, candidate, candidateSince, lastAt, x, moveTarget;

	function reset() {
		phase = "blocked";
		candidate = null;
		candidateSince = 0;
		lastAt = null;
		x = 0.5;
		moveTarget = null;
	}
	reset();

	function read(pair, nowMs) {
		const leftPoints = pair?.left?.points ?? null;
		const rightPoints = pair?.right?.points ?? null;
		const dt = lastAt === null ? 0 : nowMs - lastAt;
		lastAt = nowMs;
		let event = null;
		if (!leftPoints || !rightPoints || dt > 240 || dt < 0) {
			if (phase === "pressed" || phase === "sealed") event = "cancel";
			phase = "blocked";
			candidate = null;
			moveTarget = null;
			return { tracked: false, x, event, leftPoints, rightPoints };
		}

		const pose = rightPose(pair.right);
		let next = null;
		switch (phase) {
			case "blocked":
				if (pose.open) next = "arm";
				break;
			case "idle":
				if (pose.three) next = "seal";
				else if (pose.two) next = "press";
				break;
			case "pressed":
				if (pose.three) {
					// Supersede the pending short/long press before entering the seal.
					event = "cancel";
					phase = "joining";
					next = "seal";
				} else if (pose.released) next = "release";
				break;
			case "joining":
				if (pose.three) next = "seal";
				else phase = "blocked";
				break;
			case "sealed":
				if (pose.open) next = "unseal";
				break;
		}

		if (next !== candidate) {
			candidate = next;
			candidateSince = nowMs;
		} else if (next && nowMs - candidateSince >= (next === "arm" || next === "seal" ? 75 : 45)) {
			phase = next === "press" ? "pressed" : next === "seal" ? "sealed" : "idle";
			if (next !== "arm") event = next;
			candidate = null;
		}
		const tracked = phase !== "blocked";
		if (tracked) {
			// The right hand keeps its own half of the frame. A comfortable sweep
			// of the left index finger within its half spans the entire stage.
			const target = clamp((leftPoints[8].x - 0.16) / 0.33);
			// Compare with the last accepted position so slow deliberate travel
			// accumulates while a stationary fingertip can wobble in place.
			if (moveTarget === null || Math.abs(target - moveTarget) >= 0.028) moveTarget = target;
			x += (moveTarget - x) * (1 - Math.exp(-dt / 42));
		}
		return { tracked, x, event, leftPoints, rightPoints };
	}

	return { read, reset };
}
