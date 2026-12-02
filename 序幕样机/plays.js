// Each cue describes something the audience can see on the screen.
const riverStand = { mark: .30, target: "信台" };
const landing = { mark: .70, target: "对岸" };
const wing = { mark: .70, target: "侧幕" };
const gong = { mark: .32, target: "锣口" };
const walk = (station, title, holdLamp = false) => ({
	action: holdLamp ? "procession" : "walk", ...station, title,
	fingers: holdLamp ? [1, 2] : [1],
	camera: holdLamp ? "中指伸直举灯，同时用食指带影人走到台标，停一拍。" : "食指尖带影人走到台标，在亮圈上停一拍。其余手指自然放松。",
	direct: holdLamp ? "按住 S 举灯，再用方向键走到亮圈。触屏可先点「举灯」，再拖动。" : "拖动灯幕或按方向键，在亮圈上停一拍。",
});
const take = (station, title, label) => ({
	action: "letter", station, title, label, fingers: [0, 1],
	camera: `先张开拇指，再收向掌心${label}。接稳后手可以放松。`,
	direct: `点「${label}」或按 D。`,
});
const give = (station, title, label) => ({
	action: "give", station, title, label, fingers: [0, 1],
	camera: `拇指先收向掌心，再张开半拍${label}。`,
	direct: `点「${label}」或按 D。`,
});
const lamp = (title, lower = false) => ({
	action: lower ? "lower" : "lamp", title, fingers: [2],
	camera: lower ? "先伸直中指，再慢慢弯下，让灯落到胸前。" : "先弯一下中指，再慢慢伸直，把灯举起来。",
	direct: lower ? "点「落灯」或按 S，慢慢放低河灯。" : "点「举灯」或按 S，把灯举到眼前。",
});
export const plays = [
	{ name: "夜渡送信", part: "第一折", place: "渡口", set: "ferry", skill: "走位 · 接递",
	  story: "船家带来一封平安信。过了这道水，把信交到守更人手中。", ending: "守更人拆开信，渡船平安靠岸。他挑起一盏灯，请你领戏班进城。",
	  steps: [walk(riverStand, "去渡口接信"), take(riverStand, "接过平安信", "接信"), walk(landing, "带信过河"), give(landing, "交给守更人", "递信")] },
	{ name: "更楼引灯", part: "第二折", place: "更楼", set: "tower", skill: "举落 · 持灯行步",
	  story: "更楼的窗纸亮了。你要举灯应答，让后面的戏箱跟上。", ending: "楼上望见了你的灯，打开城门。戏班的最后一只箱子也进了城。",
	  steps: [walk({ mark: .32, target: "楼下" }, "走到更楼下"), lamp("举灯回应楼上的人"), walk({ mark: .66, target: "城门" }, "把灯举稳，领戏班进城", true), lamp("落灯，让后队靠拢", true)] },
	{ name: "百灯开台", part: "第三折", place: "戏楼", set: "theatre", skill: "换物 · 连贯收势",
	  story: "观众已经坐满了。接下开场帖，替师傅走完今晚最后一趟台。", ending: "开场帖送到了，台下的灯一盏接一盏亮起。师傅把主签放回你的手里。今夜这场戏，是你领下来的。",
	  steps: [walk(wing, "到侧幕接开场帖"), take(wing, "接过开场帖", "接帖"), walk(gong, "把帖子送到锣口"), give(gong, "递帖，请师傅开锣", "递帖"), lamp("举起开台灯"), walk({ mark: .53, target: "台心" }, "举灯走到台心亮相", true), lamp("落灯收势", true)] },
];
const key = "dengxia-river-plays-v1";
export function loadRecord() {
	let data;
	try { data = JSON.parse(localStorage.getItem(key)); } catch {}
	const best = [];
	for (const play of plays) {
		const value = data?.best?.[best.length];
		if (!Number.isInteger(value) || value < 0 || value > play.steps.filter(s => s.mark != null).length) break;
		best.push(value);
	}
	return { trained: data?.trained === true || best.length > 0, best };
}
export function saveRecord(record) {
	try { localStorage.setItem(key, JSON.stringify(record)); } catch {}
}
