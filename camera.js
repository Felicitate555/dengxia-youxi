const asset = (name) =>
	new URL(`./vendor/mediapipe/${name}`, import.meta.url).href;
const clamp = (n) => Math.max(0, Math.min(1, n));
const scale = (n, low, high) => clamp((n - low) / (high - low));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a) => Math.hypot(...a);
const cosine = (a, b) => dot(a, b) / Math.max(1e-8, length(a) * length(b));

// Use local joint angles so turning the hand in its own plane preserves each bend.
function extension(points, mcp) {
	const palm = sub(points[mcp], points[0]);
	const proximal = sub(points[mcp + 1], points[mcp]);
	const middle = sub(points[mcp + 2], points[mcp + 1]);
	const distal = sub(points[mcp + 3], points[mcp + 2]);
	return Math.min(
		scale(cosine(palm, proximal), -0.15, 0.86),
		scale(cosine(proximal, middle), -0.27, 0.94),
		scale(cosine(middle, distal), -0.25, 0.86),
	);
}

function readHand(result, video) {
	const lm = result.landmarks[0];
	if (!lm) return { hint: "请将一只手放进画面，掌心朝向镜头" };
	if (
		lm.length !== 21 ||
		lm.some(
			(p) =>
				![p.x, p.y, p.z].every(Number.isFinite) ||
				p.x < 0.005 ||
				p.y < 0.005 ||
				p.x > 0.995 ||
				p.y > 0.995,
		)
	) {
		return { hint: "手稍微后移，让指尖和手腕都留在画面内" };
	}

	// MediaPipe z uses image-width units. Bring y into the same coordinate system.
	const p = lm.map(({ x, y, z }) => [
		x,
		(y * video.videoHeight) / video.videoWidth,
		z,
	]);
	const a = sub(p[5], p[0]);
	const b = sub(p[17], p[0]);
	const across = sub(p[5], p[17]);
	const palmWidth = length(across);
	if (palmWidth < 0.052) return { hint: "将手稍微靠近镜头" };
	const normal = [
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0],
	];
	const hand = result.handedness[0]?.[0];
	// Signs match the bundled model on raw video pixels before display mirroring.
	const sign =
		hand?.categoryName === "Right" ? -1 : hand?.categoryName === "Left" ? 1 : 0;
	const facing = (sign * normal[2]) / Math.max(1e-8, length(normal));
	const projectedWidth =
		Math.hypot(across[0], across[1]) / Math.max(1e-8, length(a));
	if (!hand || hand.score < 0.65 || facing < 0.48 || projectedWidth < 0.34) {
		return { hint: "把掌心转向镜头，略微分开手指" };
	}

	// Project thumb tip away from the index knuckle along the palm's lateral axis.
	const thumbReach = dot(sub(p[4], p[5]), across) / (palmWidth * palmWidth);
	return {
		x: clamp(1 - lm[8].x),
		y: clamp(lm[8].y),
		index: extension(p, 5),
		middle: extension(p, 9),
		thumb: scale(thumbReach, -0.16, 0.76),
		quality: Math.min(hand.score, 0.55 + 0.45 * scale(facing, 0.48, 0.88)),
	};
}

// Pair mode uses the mirrored preview for screen positions. Learn the model's
// label convention once, with each hand on its own side of the player's body.
function createPairTracker() {
	let leftLabel = null, candidateLabel = null, candidateSince = 0;
	let previous = null, previousAt = 0;
	const empty = () => ({ left: null, right: null });

	function sample(result, i, yScale) {
		const lm = result.landmarks[i];
		const label = result.handedness[i]?.[0];
		if (!label || !["Left", "Right"].includes(label.categoryName) || label.score < 0.68) return null;
		if (lm.length !== 21 || lm.some(p => ![p.x, p.y, p.z].every(Number.isFinite))) return null;
		if ([0, 4, 5, 8, 9, 12, 17].some(j => lm[j].x <= 0.005 || lm[j].x >= 0.995 || lm[j].y <= 0.005 || lm[j].y >= 0.995)) return null;
		const points = lm.map(({ x, y, z }) => ({ x: 1 - x, y, z }));
		const width = Math.hypot(points[5].x - points[17].x, (points[5].y - points[17].y) * yScale);
		if (width < 0.035) return null;
		const center = {
			x: (points[0].x + points[5].x + points[17].x) / 3,
			y: (points[0].y + points[5].y + points[17].y) * yScale / 3,
		};
		return { label: label.categoryName, points, width, center, yScale };
	}

	function clear() {
		previous = candidateLabel = null;
		return empty();
	}

	function read(result, video, now) {
		const hands = result.landmarks.map((_, i) => sample(result, i, video.videoHeight / video.videoWidth)).filter(Boolean);
		if (hands.length < 2) {
			candidateLabel = null;
			const single = hands[0];
			if (!single) return empty();
			// A lone hand is preview-only. Before calibration, show it on its screen side.
			const isLeft = leftLabel ? single.label === leftLabel : single.center.x < 0.5;
			return isLeft ? { left: single, right: null } : { left: null, right: single };
		}
		hands.sort((a, b) => a.center.x - b.center.x);
		const [left, right] = hands;
		const gap = right.center.x - left.center.x;
		if (left.label === right.label || gap < Math.max(0.07, (left.width + right.width) * 0.48)) {
			candidateLabel = null;
			return empty();
		}
		if (!leftLabel) {
			if (left.center.x > 0.46 || right.center.x < 0.54) {
				candidateLabel = null;
				return empty();
			}
			if (candidateLabel !== left.label) {
				candidateLabel = left.label;
				candidateSince = now;
			}
			if (now - candidateSince < 80) return empty();
			leftLabel = left.label;
		}
		// Keep roles locked through occlusion, order changes and crossing.
		if (left.label !== leftLabel) return empty();
		const pair = { left, right };
		const elapsed = now - previousAt;
		if (previous && elapsed < 240) {
			for (const side of ["left", "right"]) {
				const from = previous[side].center, to = pair[side].center;
				if (Math.hypot(from.x - to.x, from.y - to.y) > 0.075 + elapsed * 0.0015) return empty();
			}
		}
		previous = pair;
		previousAt = now;
		return pair;
	}
	return { read, clear };
}

const cameraErrors = {
	NotAllowedError: "浏览器未授权摄像头，可在地址栏允许访问后重试",
	NotFoundError: "没有找到摄像头，请连接设备后重试",
	NotReadableError: "摄像头暂时无法读取，请关闭占用摄像头的应用后重试",
	SecurityError: "浏览器限制了摄像头访问，请使用本机网页或 HTTPS 打开",
};

/** Resolves to an idempotent stop function. An optional signal cancels pending start. */
export async function startHandInput({
	video = document.createElement("video"),
	onFrame,
	onLandmarks,
	onPair,
	onStatus = () => {},
	onDisconnect = () => {},
	signal,
}) {
	video.muted = true;
	video.playsInline = true;
	const lifecycle = new AbortController();
	let stream, detector, createDetector, delegate;
	let stopped = false,
		raf = 0,
		lastTime = -1,
		lastScan = -Infinity,
		freshAt = 0;
	let filtered = null,
		filteredAt = 0,
		previousStatus = "";
	let position = { x: 0.5, y: 0.5 };
	const pairTracker = onPair ? createPairTracker() : null;
	const pairHint = "双手分别放在画面左右两侧，右手自然张开";

	function status(message) {
		if (message !== previousStatus) {
			previousStatus = message;
			onStatus(message);
		}
	}

	function clearSingle() {
		filtered = null;
		onFrame?.({ ...position, index: 0, middle: 0, thumb: 0, quality: 0 });
	}

	function lost(message) {
		clearSingle();
		if (pairTracker) onPair(pairTracker.clear());
		status(message);
	}

	function disconnect(message) {
		stop();
		lost(message);
		onDisconnect(message);
	}

	function stop() {
		if (stopped) return;
		stopped = true;
		lifecycle.abort();
		cancelAnimationFrame(raf);
		stream?.getTracks().forEach((track) => track.stop());
		video.pause();
		video.srcObject = null;
		detector?.close();
	}

	// Release resources even when the browser fulfills a permission request after cancellation.
	function own(promise, release) {
		const life = lifecycle.signal;
		return new Promise((resolve, reject) => {
			const cancel = () =>
				reject(new DOMException("已关闭摄像头", "AbortError"));
			life.addEventListener("abort", cancel, { once: true });
			if (life.aborted) cancel();
			promise
				.then((value) => {
					if (life.aborted) release?.(value);
					else resolve(value);
				}, reject)
				.finally(() => life.removeEventListener("abort", cancel));
		});
	}

	function deliver(sample, now) {
		if (sample.hint) {
			clearSingle();
			if (!pairTracker) status(sample.hint);
			return;
		}
		if (!filtered || now - filteredAt > 250) filtered = { ...sample };
		else {
			const dt = now - filteredAt;
			for (const key of ["x", "y", "index", "middle", "thumb"]) {
				const alpha =
					1 - Math.exp(-dt / (key === "x" || key === "y" ? 48 : 72));
				filtered[key] += (sample[key] - filtered[key]) * alpha;
			}
			filtered.quality = sample.quality;
		}
		filteredAt = now;
		position = { x: filtered.x, y: filtered.y };
		onFrame?.({ ...filtered, rawX: sample.x, rawY: sample.y });
		if (!pairTracker) status("已跟踪手势");
	}

	async function tick(now) {
		if (stopped) return;
		if (
			video.readyState >= 2 &&
			video.currentTime !== lastTime &&
			now - lastScan >= 32
		) {
			lastScan = freshAt = now;
			lastTime = video.currentTime;
			try {
				const result = detector.detectForVideo(video, now);
				if (!pairTracker || onLandmarks || onFrame) {
					const sample = readHand(result, video);
					onLandmarks?.(sample.hint ? null : result.landmarks[0]);
					deliver(sample, now);
				}
				if (pairTracker) {
					const pair = document.hidden ? pairTracker.clear() : pairTracker.read(result, video, now);
					onPair(pair);
					status(pair.left && pair.right ? "已跟踪双手" : pairHint);
				}
			} catch {
				if (delegate === "GPU") {
					lost("正在切换到 CPU 手势识别");
					detector.close();
					detector = null;
					try {
						delegate = "CPU";
						detector = await own(createDetector(delegate), (value) =>
							value.close(),
						);
					} catch {
						if (!stopped) {
							disconnect("手势识别中断，请重新启用摄像头");
						}
					}
				} else {
					disconnect("手势识别中断，请重新启用摄像头");
				}
			}
		} else if (now - freshAt > (pairTracker ? 240 : 450) && !document.hidden) {
			lost("等待摄像头画面");
		}
		if (!stopped) raf = requestAnimationFrame(tick);
	}

	let phase = "摄像头启动失败，请重新启用";
	try {
		if (signal?.aborted) throw new DOMException("已关闭摄像头", "AbortError");
		const events = { signal: lifecycle.signal };
		signal?.addEventListener("abort", stop, events);
		window.addEventListener("pagehide", stop, events);
		if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
			phase = "请用支持摄像头的浏览器通过 localhost 或 HTTPS 打开";
			throw new Error(phase);
		}
		status("请允许浏览器使用摄像头");
		stream = await own(
			navigator.mediaDevices.getUserMedia({
				audio: false,
				video: {
					facingMode: { ideal: "user" },
					width: { ideal: 640 },
					height: { ideal: 480 },
					frameRate: { ideal: 30 },
				},
			}),
			(value) => value.getTracks().forEach((track) => track.stop()),
		);
		stream.getVideoTracks()[0].addEventListener(
			"ended",
			() => {
				disconnect("摄像头已断开，请重新启用");
			},
			events,
		);
		video.srcObject = stream;
		await own(video.play());
		phase = "本地手势模型加载失败，请刷新页面后重试";
		status("正在加载本地手势模型");
		const { FilesetResolver, HandLandmarker } = await own(
			import("./vendor/mediapipe/vision_bundle.js"),
		);
		const files = await own(FilesetResolver.forVisionTasks(asset("wasm")));
		createDetector = (engine) =>
			HandLandmarker.createFromOptions(files, {
				baseOptions: {
					modelAssetPath: asset("hand_landmarker.task"),
					delegate: engine,
				},
				runningMode: "VIDEO",
				numHands: pairTracker ? 2 : 1,
				minHandDetectionConfidence: 0.6,
				minHandPresenceConfidence: 0.65,
				minTrackingConfidence: 0.55,
			});
		delegate = "GPU";
		try {
			detector = await own(createDetector(delegate), (value) => value.close());
		} catch (err) {
			if (stopped) throw err;
			status("正在使用 CPU 加载手势模型");
			delegate = "CPU";
			detector = await own(createDetector(delegate), (value) => value.close());
		}
		document.addEventListener(
			"visibilitychange",
			() => {
				if (document.hidden) lost("页面在后台，手势输入已暂停");
			},
			events,
		);
		freshAt = performance.now();
		status(pairTracker ? pairHint : "请将一只手放进画面，掌心朝向镜头");
		raf = requestAnimationFrame(tick);
		return stop;
	} catch (err) {
		stop();
		if (err.name === "AbortError") throw err;
		const message = cameraErrors[err.name] || phase;
		lost(message);
		throw new Error(message, { cause: err });
	}
}
