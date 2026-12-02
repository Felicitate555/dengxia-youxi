export const forms = {
	light: { windup: .16, strike: .13, recover: .43, cost: 1 },
	heavy: { windup: .34, strike: .17, recover: .77, cost: 2 },
};
export const acts = [
	{ name: "炉开见天", enemy: "巡宫天兵", opening: "炉门一倒，旗影拦路。走入亮圈，等旗分开再出棒。", marks: [.31, .66, .39], warn: 2.4, open: 1.8, shields: [] },
	{ name: "金鞭当关", enemy: "王灵官", opening: "王灵官执鞭当关。守势有圆盾纹，蓄住重棒再破阵。", marks: [.66, .36, .62, .43], warn: 1.95, open: 1.65, shields: [1,3] },
	{ name: "六臂齐天", enemy: "雷府众将", opening: "雷将分列殿前。循着旗影易位，每应一阵，棒端就多亮一分。", marks: [.28, .58, .74, .39, .52], warn: 1.75, open: 1.52, shields: [1,3] },
];
export const chargeTime = .46;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

export class HeavenFight {
	constructor(act, sound = () => {}) {
		this.act = act;
		this.pattern = acts[act].marks;
		this.sound = event => sound(event, this);
		this.state = "trial";
		this.phase = "idle";
		this.power = "light";
		this.phaseTime = 0;
		this.releaseCharge = 0;
		this.breath = 3;
		this.lamps = 3;
		this.count = 0;
		this.exact = 0;
		this.whiffs = 0;
		this.misses = 0;
		this.beat = "warn";
		this.beatTime = 0;
		this.x = this.dest = .46;
		this.facing = 1;
		this.moving = this.sealed = false;
		this.roundHit = this.damaged = false;
		this.trialMoved = this.trialHit = false;
		this.feedback = "";
		this.feedbackTime = this.flash = 0;
	}
	get index() {
		const showingImpact = this.roundHit && this.beat === "rest";
		return Math.min(this.count - Number(showingImpact), this.pattern.length - 1);
	}
	get target() { return this.pattern[this.index]; }
	get enemyX() { return this.target + (this.target > .55 ? -.19 : .19); }
	get guarded() { return acts[this.act].shields.includes(this.index); }
	get energy() {
		const cleared = acts.slice(0, this.act).reduce((sum, a) => sum + a.marks.length, 0);
		return Math.round(100 * (cleared + this.count) / 12);
	}
	get phaseProgress() {
		if (this.phase === "idle") return 0;
		const duration = this.phase === "charge" ? chargeTime : forms[this.power][this.phase];
		return Math.min(1, this.phaseTime / duration);
	}
	begin() {
		this.state = "play";
		this.phase = "idle";
		this.breath = 3;
		this.feedbackTime = 0;
		this.sound("begin");
		this.sound("warn");
	}
	move(x) {
		if (["trial","play","ready"].includes(this.state)) this.dest = clamp(x, .14, .86);
	}
	press() {
		if (!["trial","play"].includes(this.state) || this.phase !== "idle" || this.sealed) return;
		if (this.breath < 1) return this.notice("等一口气，留给下一棒");
		this.phase = "charge";
		this.phaseTime = 0;
		this.power = "light";
		this.facing = this.enemyX >= this.x ? 1 : -1;
	}
	release() {
		if (this.phase !== "charge") return;
		this.power = this.phaseTime >= chargeTime ? "heavy" : "light";
		const cost = forms[this.power].cost;
		if (this.breath < cost) {
			this.cancel();
			return this.notice("重棒要两格气，先收势");
		}
		this.breath -= cost;
		this.releaseCharge = this.phaseProgress;
		this.phase = "windup";
		this.phaseTime = 0;
		this.facing = this.enemyX >= this.x ? 1 : -1;
		this.sound("swing-" + this.power);
	}
	cancel() {
		if (this.sealed) this.sound("unseal");
		this.sealed = false;
		this.dest = this.x;
		if (this.phase === "charge") { this.phase = "idle"; this.phaseTime = 0; }
	}
	seal() {
		if (this.phase === "charge") { this.phase = "idle"; this.phaseTime = 0; }
		if (this.state === "ready" && !this.sealed) this.sound("seal");
		this.sealed = this.state === "ready";
	}
	unseal() {
		if (this.state !== "ready" || !this.sealed) return;
		this.sealed = false;
		this.sound("unseal");
		if (Math.abs(this.x - .5) > .13) return this.notice("先回到台心的亮圈，再结印");
		this.state = "ultimate";
		this.sound("ultimate");
	}
	notice(text) { this.feedback = text; this.feedbackTime = 1.15; }
	impact() {
		if (this.state === "trial") {
			this.trialHit = true;
			this.sound(this.power === "heavy" ? "heavy" : "hit");
			return;
		}
		const distance = Math.abs(this.x - this.target);
		const inWindow = this.beat === "open" && !this.roundHit && distance <= .105;
		const blocked = inWindow && this.guarded && this.power !== "heavy";
		if (!inWindow || blocked) {
			this.whiffs++;
			this.sound(blocked ? "block" : "miss");
			this.notice(distance > .105 ? "脚下错位，先入亮圈" : blocked ? "盾纹还在，要用重棒" : "棒落空了，等旗分开");
			return;
		}
		if (distance < .052) this.exact++;
		this.sound(this.power === "heavy" ? "heavy" : "hit");
		if (this.guarded) this.sound("break");
		this.flash = .34;
		this.roundHit = true;
		this.count++;
		this.misses = 0;
		this.beat = "rest";
		this.beatTime = 0;
		this.notice(this.power === "heavy" ? "破阵" : "应拍");
	}
	damage() {
		this.damaged = true;
		this.lamps--;
		if (!this.lamps) { this.cancel(); this.state = "failed"; this.sound("failed"); }
		else { this.sound("damage"); this.notice("灯花摇落，再看一遍旗势"); }
	}
	tick(dt) {
		if (!["trial","play","ready"].includes(this.state)) return;
		this.flash = Math.max(0, this.flash - dt);
		this.feedbackTime = Math.max(0, this.feedbackTime - dt);
		const prev = this.x;
		this.x += (this.dest - this.x) * (1 - Math.exp(-13 * dt));
		const gaitThreshold = this.moving ? .05 : .14;
		this.moving = Math.abs(this.x - prev) > dt * gaitThreshold;
		if (this.phase === "idle" && this.moving) this.facing = this.x > prev ? 1 : -1;
		if (this.state === "trial" && Math.abs(this.x - .46) > .075) this.trialMoved = true;
		if (this.phase === "idle") this.breath = Math.min(3, this.breath + dt * 1.5);
		else {
			this.phaseTime += dt;
			if (this.phase === "charge") {
				this.power = this.phaseTime >= chargeTime ? "heavy" : "light";
			}
			else if (this.phaseTime >= forms[this.power][this.phase]) {
				this.phaseTime = 0;
				if (this.phase === "windup") { this.phase = "strike"; this.impact(); }
				else if (this.phase === "strike") this.phase = "recover";
				else this.phase = "idle";
			}
		}
		if (this.state !== "play") return;
		const previousBeatTime = this.beatTime;
		this.beatTime += dt;
		const timing = acts[this.act];
		if (this.beat === "warn") {
			if (this.guarded && previousBeatTime < .15 && this.beatTime >= .15) this.sound("shield-echo");
			if (this.act === 2 && this.count > 0) {
				const pulseCount = Math.min(3, this.count);
				for (let i = 1; i <= pulseCount; i++) {
					const at = timing.warn - .15 - (pulseCount - i + 1) * (.32 - this.count * .025);
					if (previousBeatTime < at && this.beatTime >= at) this.sound("pulse");
				}
			}
		}
		if (this.beat === "warn" && this.beatTime >= timing.warn) {
			if (Math.abs(this.x - this.enemyX) < .075) this.damage();
			if (this.state === "failed") return;
			this.beat = "open"; this.beatTime = 0;
			this.sound("open");
		} else if (this.beat === "open" && this.beatTime >= timing.open) {
			this.misses++;
			if (this.misses % 2 === 0 && !this.damaged) this.damage();
			this.beat = "rest"; this.beatTime = 0;
		} else if (this.beat === "rest" && this.beatTime >= 1 && this.phase === "idle") {
			if (this.count === this.pattern.length) {
				this.state = this.act === 2 ? "ready" : "interval";
				this.sound(this.act === 2 ? "ready" : "act");
			} else {
				this.roundHit = this.damaged = false;
				this.beat = "warn"; this.beatTime = 0;
				this.sound("warn");
			}
		}
	}
}
