import { finisherFrame, makeStageEffects } from "./heaven-choreography.js";
import { mountWukongPuppet } from "./heaven-puppet.js";
const art = name => new URL("../art/heaven-" + name + ".webp", import.meta.url).href;
export function mountHeavenStage(stage) {
	stage.innerHTML = `<div class="celestial-set" aria-hidden="true">
		<div class="heaven-camera"><div class="palace-paper"></div><div class="heaven-horde"></div>
		<div class="palace-dusk"></div><img class="heaven-avatar" alt="">
		<div class="heaven-mark"><i></i><span>阵位</span></div>
		<div class="enemy-banner"><span>令</span></div><div class="heaven-foe"><img alt=""></div>
		<div class="heaven-hero"><div class="hero-orient"><div class="hero-motion">
			<img class="hero-fallback" alt="">
		</div></div></div><canvas class="heaven-effects"></canvas></div>
		<div class="ink-shutters"><i></i><i></i></div><div class="heaven-flare"></div></div>`;
	const set = stage.firstElementChild;
	const get = s => set.querySelector(s);
	const markLabel = get(".heaven-mark span");
	const bannerLabel = get(".enemy-banner span");
	get(".hero-fallback").src = art("wukong");
	get(".heaven-avatar").src = art("ultimate");
	const reduced = matchMedia("(prefers-reduced-motion:reduce)");
	const effects = makeStageEffects(get(".heaven-effects"));
	const actor = get(".heaven-hero");
	const puppet = mountWukongPuppet(get(".hero-motion"));
	const horde = get(".heaven-horde");
	for (let i = 0; i < 9; i++) {
		const soldier = new Image();
		soldier.src = art("foe-" + (i % 3));
		soldier.alt = ""; soldier.style.setProperty("--rank", i); horde.append(soldier);
	}
	let act = -1;
	let wasCinematic = false;
	const vars = set.style;
	return function render(s) {
		if (act !== s.act) {act = s.act; get(".heaven-foe img").src = art("foe-" + act); set.dataset.act = act;}
		const cine = s.cutTime == null ? null : finisherFrame(s.cutTime,s.x,s.enemyX,reduced.matches,actor.clientWidth/Math.max(1,set.clientWidth));
		set.style.setProperty("--facing",cine?.dir??s.facing);
		set.style.setProperty("--foe-facing",s.enemyX >= s.x ? 1 : -1);
		set.dataset.phase = s.phase; set.dataset.power = s.power; set.dataset.beat = s.beat;
		set.classList.toggle("march",s.moving); set.classList.toggle("contact",s.hit);
		set.classList.toggle("foe-tell",s.enemyTell);
		set.classList.toggle("foe-strike",s.enemyStrike);
		const mark = s.sealReady ? "台心" : s.guarded ? "重棒位" : "阵位";
		const banner = s.guarded ? "盾" : "令";
		if (markLabel.textContent !== mark) markLabel.textContent = mark;
		if (bannerLabel.textContent !== banner) bannerLabel.textContent = banner;
		if(cine) {
			set.dataset.finisher="";
			vars.setProperty("--lift",(cine.y*100).toFixed(2)+"%");
			vars.setProperty("--lean",(cine.lean*cine.dir).toFixed(2)+"deg");
			vars.setProperty("--size",cine.scale.toFixed(3));
			vars.setProperty("--zoom",cine.zoom.toFixed(3));
			vars.setProperty("--shake",(cine.shake*5).toFixed(2)+"px");
			vars.setProperty("--recoil",(cine.recoil*95).toFixed(2)+"%");
			vars.setProperty("--fall",(cine.recoil*58).toFixed(2)+"deg");
			vars.setProperty("--foe-alpha",cine.fade.toFixed(3));
			vars.setProperty("--shade",cine.shade.toFixed(3));
			vars.setProperty("--avatar",(.65*cine.avatar).toFixed(3));
			vars.setProperty("--aperture",((1-cine.wipe)*106).toFixed(2)+"%");
		} else if(wasCinematic) {
			delete set.dataset.finisher;
			for(const v of ["lift","lean","size","zoom","shake","recoil","fall","foe-alpha","shade","avatar","aperture"]) vars.removeProperty("--"+v);
		}
		wasCinematic=Boolean(cine);
		const hand = puppet(s,cine,reduced.matches);
		// At the wings, shift both performers and the floor mark together just
		// enough to keep the staff in frame. Combat distances stay in stage space.
		let pan = 0;
		if (hand && !cine && set.clientWidth) {
			const unit = s.facing * actor.clientWidth / set.clientWidth;
			const tip = s.x + (hand.tip[0] - .5) * unit;
			const butt = s.x + (hand.butt[0] - .5) * unit;
			pan = Math.max(0, .015 - Math.min(tip, butt)) + Math.min(0, .985 - Math.max(tip, butt));
		}
		vars.setProperty("--actor", ((cine?.x ?? s.x + pan) * 100).toFixed(2) + "%");
		vars.setProperty("--enemy", ((cine?.enemy ?? s.enemyX + pan) * 100).toFixed(2) + "%");
		vars.setProperty("--mark", ((s.target + pan) * 100).toFixed(2) + "%");
		effects(s,cine,reduced.matches,hand,pan);
	};
}
