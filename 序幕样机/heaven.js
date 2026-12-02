import { startHandInput } from "../camera.js";
import { createDualGesture } from "./dual-gesture.js";
import { HeavenFight, acts } from "./heaven-fight.js";
import { mountHeavenStage } from "./heaven-stage.js";
import { preloadWukongPuppet } from "./heaven-puppet.js";
import { updatePerformanceTools } from "./performance-tools.js";
import { battleSound, syncOath, HEAVEN_FINISH_MS } from "./sound.js";

const $ = id => document.getElementById(id);
const chapterNames = ["第一幕","第二幕","第三幕"];
const recordKey = "dengxia-heaven-performance-v1";
function readRecord() {
	let raw;
	try { raw = JSON.parse(localStorage.getItem(recordKey)); } catch {}
	const best = [];
	for (const n of Array.isArray(raw?.best) ? raw.best.slice(0,3) : []) {
		if (!Number.isInteger(n) || n < 0 || n > 7) break;
		best.push(n);
	}
	return best;
}
const seals = mask => ["站位","应拍","收势"].filter((_,i) => mask & (1 << i)).join(" · ") || "演毕";
const setText = (id,s) => { if ($(id).textContent !== s) $(id).textContent = s; };

export function bindHeaven(navigate) {
	const record = readRecord();
	const gesture = createDualGesture();
	const pressed = new Set();
	const move = $("fight-move");
	let stage, duel, selected = 0, preferred = "direct", page = "", session, lastPair = 0, tracked = false;
	let lastState = "", curtainMs = 0, lastTime = 0, frame = 0, originMode, lastMask = 0;
	let cameraMessage = "", trialDone = false, keyboardSealTime = null;
	const trainedModes = new Set();
	for (const mode of ["camera","direct"]) {
		try {if (localStorage.getItem("dengxia-dual-trial-"+mode)==="done")trainedModes.add(mode);} catch {}
	}
	let cardSeal = false;
	const direct = () => preferred === "direct";

	function saveAct() {
		lastMask = (duel.exact >= Math.ceil(duel.pattern.length*.7) ? 1 : 0) |
			(duel.lamps === 3 ? 2 : 0) | (duel.whiffs === 0 ? 4 : 0);
		record[duel.act] = (record[duel.act] || 0) | lastMask;
		try { localStorage.setItem(recordKey,JSON.stringify({best:record})); } catch {}
	}
	function clearInput() {
		pressed.clear(); keyboardSealTime = null; cardSeal = false; duel?.cancel();
		gesture.reset(); tracked = false; lastPair = 0;
	}
	function stopCamera() {
		session?.abort(); session = null; clearInput();
	}
	function inputLabels() {
		$("duel-toggle").textContent = direct() ? "启用双手摄像头" : "改用触控";
		$("legend-mode").textContent = direct() ? "改用双手摄像头" : "改用触控 / 键盘";
		$("pair-preview").hidden = $("pair-tip").hidden = direct();
		$("direct-duel").hidden = !direct();
	}
	function drawPoints(data) {
		const c = $("pair-points"), v = $("pair-video");
		const w = v.videoWidth || 320, h = v.videoHeight || 240;
		if (c.width !== w || c.height !== h) {c.width = w; c.height = h;}
		const ctx = c.getContext("2d"); ctx.clearRect(0,0,w,h);
		for (const [points,color] of [[data.leftPoints,"#b2efe6"],[data.rightPoints,"#ffd382"]]) {
			if (!points) continue;
			ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = w*.005;
			for (const start of [1,5,9,13,17]) {
				ctx.beginPath(); ctx.moveTo(points[0].x*w,points[0].y*h);
				for (let i=start;i<start+4;i++) ctx.lineTo(points[i].x*w,points[i].y*h);
				ctx.stroke();
			}
			for (const i of [4,8,12]) {ctx.beginPath();ctx.arc(points[i].x*w,points[i].y*h,w*.009,0,2*Math.PI);ctx.fill();}
		}
	}
	async function startCamera() {
		stopCamera(); cameraMessage = "正在打开双手取景…";
		const token = new AbortController(); session = token;
		const fallback = message => {
			if (session !== token) return;
			stopCamera(); preferred = "direct"; inputLabels();
			cameraMessage = message;
			duel?.notice(message + "，已切换触控");
		};
		try {
			await startHandInput({video:$("pair-video"),signal:token.signal,
				onStatus:message => {if(session===token)cameraMessage=message;},onDisconnect:fallback,
				onPair:pair => {
					if (session !== token || page !== "battle" || document.hidden) return;
					const now = performance.now(), data = gesture.read(pair,now);
					lastPair = now; drawPoints(data);
					if (!data.tracked) {if(tracked || data.event==="cancel")duel.cancel();cardSeal=false;tracked=false;return;}
					tracked=true;duel.move(.14+.72*data.x);
					if (!$("fight-card").hidden) {
						if (data.event==="seal") cardSeal=true;
						if (data.event==="unseal" && cardSeal) {cardSeal=false;$("fight-advance").click();}
					} else if (data.event) duel[data.event]();
				}
			});
		} catch(e) {fallback(e.message);}
	}
	function legend() {
		for (const button of $("legend").querySelectorAll("[data-heaven-act]")) {
			const index = Number(button.dataset.heavenAct);
			button.disabled = index > record.length;
			button.setAttribute("aria-pressed", String(index === selected));
			button.title = button.disabled ? "先演完上一幕" : acts[index].opening;
		}
		setText("legend-note",acts[selected].opening);
		setText("heaven-start",trainedModes.has(preferred) ? "开锣登台 ↗" : "双手试签 ↗");
		inputLabels();
	}
	function newAct(index, trial) {
		selected = index; duel = new HeavenFight(index,battleSound);clearInput();
		lastState = ""; curtainMs = 0; move.value = 46; trialDone=false;
		$("finisher-veil").hidden = true;
		setText("fight-title",acts[index].name); setText("fight-chapter",chapterNames[index]+" · "+acts[index].enemy);
		if (!trial) duel.begin();
	}
	function card(kicker,title,body,button,redo = false) {
		$("fight-card").hidden=false; setText("fight-card-kicker",kicker);setText("fight-card-title",title);
		setText("fight-card-text",body);setText("fight-advance",button);$("fight-redo").hidden=!redo;
	}
	function stateChanged() {
		lastState=duel.state;
		$("fight-card").hidden=true;
		if (duel.state === "interval") {
			saveAct();card(chapterNames[duel.act]+" · 歇场","这一阵，接住了", "本幕台印 · "+seals(lastMask),"接演「"+acts[duel.act+1].name+"」",true);
		} else if (duel.state === "failed") {
			card("护灯已尽","再起一阵","看清脚下的亮圈。兵旗张开后出轻棒，盾纹旗留给重棒。","从本幕起势");
		} else if (duel.state === "ultimate") {
			curtainMs=0;$("finisher-veil").hidden=false;
		}
	}
	function guide() {
		const state=duel.state;
		if (state === "trial") {
			if (!duel.trialMoved) return ["左手 · 试步",direct() ? "拖动走位条，或按 ← →，让大圣挪出一步。" : "双手自然张开，左食指在左半框内轻移一步。"];
			if (!duel.trialHit) return ["右手 · 试棒",direct() ? "按下「出棒」再松开。长按后松开就是重棒。也可用 J 键。" : "右手拇指和食指的指腹轻碰，再分开出棒。中指自然伸展。"];
			return ["双签已应","可以开演了。"];
		}
		if (state === "ready") return ["棍意已满 · 六臂齐天",duel.sealed ? "印已成，张开三指！" : direct() ? "回到台心，按住「结印」或 K，再松开。" : "回到台心，右拇指、食指、中指合拢一拍，再一齐张开。"];
		const title=duel.beat==="warn"?"旗起 · 移步":duel.beat==="open"?"旗开 · 应拍":"收势";
		let line=duel.beat==="rest"?"稳住脚步，等下一面旗。":duel.guarded?"盾纹旗：站进亮圈，蓄重棒。":"站进亮圈，等旗分开时出棒。";
		if(duel.feedbackTime>0)line=duel.feedback;
		if(duel.phase==="charge")line=duel.power==="heavy"?"重棒已足，松开出棒。":"正在蓄势，松开出轻棒。";
		if(duel.phase==="windup")line="起势";
		if(duel.phase==="recover")line="收棒回身";
		return [title+"　"+(duel.index+1)+"/"+duel.pattern.length,line];
	}
	function tick(now) {
		if(page!=="battle")return;
		const elapsed=Math.max(0,now-lastTime);lastTime=now;
		const dt=Math.min(.06,elapsed/1000);
		if (!document.hidden) {
			if (!direct() && tracked && now-lastPair>270) clearInput();
			if(direct() && (pressed.has("ArrowLeft")||pressed.has("ArrowRight"))) {
				duel.move(duel.dest+dt*.52*(Number(pressed.has("ArrowRight"))-Number(pressed.has("ArrowLeft"))));
				move.value=duel.dest*100;
			}
			if(direct() || tracked) duel.tick(dt);
			if(duel.state!==lastState)stateChanged();
			if(duel.state==="trial" && duel.trialMoved && duel.trialHit && !trialDone) {
				trialDone=true;card("双手试签","可以开演了",acts[duel.act].opening,"开锣");
			}
			if(duel.state==="ultimate") {
				curtainMs+=elapsed;
				const timing=HEAVEN_FINISH_MS;
				syncOath(curtainMs);
				setText("finisher-line",curtainMs<timing.voiceStart?"":curtainMs<timing.line2?"打破三界棍无双":"再战此界又何妨");
				if(curtainMs>=timing.voiceEnd+950){saveAct();navigate("heavenEnd");return;}
			}
		}
		const ready=duel.state==="ready";
		const cinematic=duel.state==="ultimate";
		updatePerformanceTools(page,now,duel.x,0,duel.phase!=="idle" || duel.sealed || cinematic,
			!cinematic && (!direct() && !tracked || !$("fight-card").hidden),cinematic);
		stage({
			act:duel.act, x:duel.x, enemyX:duel.enemyX, target:ready ? .5 : duel.target,
			phase:duel.phase, power:duel.power, beat:duel.beat, hit:duel.flash>0,
			enemyTell:duel.state==="play" && duel.beat==="warn" && duel.beatTime>acts[duel.act].warn-.5,
			enemyStrike:duel.state==="play" && duel.beat==="open" && duel.beatTime<.24,
			cutTime:cinematic ? curtainMs : null, phaseProgress:duel.phaseProgress, releaseCharge:duel.releaseCharge,
			hitAge:duel.flash>0 ? .34-duel.flash : null,
			moving:duel.moving, facing:duel.facing, guarded:duel.guarded, sealReady:ready
		});
		const [title,line]=guide();setText("fight-state",title);setText("fight-tip",line);
		setText("fight-life","●".repeat(duel.lamps)+"○".repeat(3-duel.lamps));$("fight-life").ariaLabel="剩余"+duel.lamps+"盏护灯";
		$("fight-breath").value=duel.breath;setText("fight-energy",duel.energy+"%");
		$("fight-seal").disabled=!ready;$("fight-swing").disabled=!["play","trial"].includes(duel.state);
		if(!direct())setText("pair-tip",tracked ? ($("fight-card").hidden ? "左手走位 · 右手出棒" : "右手拇、食、中三指捏合，再张开即可继续") : cameraMessage.includes("加载")?cameraMessage:"已停拍 · 双掌张开，各居取景框一侧");
		frame=requestAnimationFrame(tick);
	}
	function startSeal() {
		if(duel.state==="ready"){keyboardSealTime=performance.now();duel.seal();}
	}
	function endSeal() {
		if(keyboardSealTime!==null && performance.now()-keyboardSealTime>=100) duel.unseal();
		else if(duel.state==="ready"){duel.cancel();duel.notice("按住一拍，再松开结印");}
		keyboardSealTime=null;
	}
	function holdButton(id,down,up) {
		const btn=$(id);
		btn.addEventListener("pointerdown",e=>{
			if(!direct()||e.button!==0||!e.isPrimary && e.pointerType!=="touch")return;
			e.preventDefault();btn.setPointerCapture(e.pointerId);down();
		});
		btn.addEventListener("pointerup",e=>{if(btn.hasPointerCapture(e.pointerId))up();});
		btn.addEventListener("pointercancel",()=>clearInput());
	}
	holdButton("fight-swing",()=>duel.press(),()=>duel.release());
	holdButton("fight-seal",startSeal,endSeal);
	move.addEventListener("input",()=>{if(direct())duel.move(Number(move.value)/100);});
	function key(e,down) {
		if(page!=="battle"||!direct()||document.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
		const nativeKey=e.key===" "||e.key==="Enter";
		const code=nativeKey&&e.target===$("fight-swing")?"KeyJ":nativeKey&&e.target===$("fight-seal")?"KeyK":e.code;
		if(!["ArrowLeft","ArrowRight","KeyJ","KeyK"].includes(code))return;
		e.preventDefault();if(e.repeat)return;
		if(down) {pressed.add(code);if(code==="KeyJ")duel.press();if(code==="KeyK")startSeal();}
		else {if(!pressed.delete(code))return;if(code==="KeyJ")duel.release();if(code==="KeyK")endSeal();}
	}
	window.addEventListener("keydown",e=>key(e,true));window.addEventListener("keyup",e=>key(e,false));
	window.addEventListener("blur",clearInput);
	document.addEventListener("visibilitychange",()=>{clearInput();lastTime=performance.now();});
	window.addEventListener("pagehide",stopCamera);
	window.addEventListener("pageshow",e=>{if(e.persisted&&page==="battle"&&!direct())void startCamera();});
	$("fight-advance").onclick=()=>{
		if(duel.state==="trial"){
			trainedModes.add(preferred);
			try {localStorage.setItem("dengxia-dual-trial-"+preferred,"done");} catch {}
			duel.begin();
		}
		else if(duel.state==="interval")newAct(duel.act+1,false);
		else if(duel.state==="failed")newAct(duel.act,false);
		$("fight-card").hidden=true;$("fight-title").focus();
	};
	$("fight-redo").onclick=()=>newAct(duel.act,false);
	$("duel-toggle").onclick=()=>{
		if(duel.state==="ultimate")return;
		preferred=direct()?"camera":"direct";inputLabels();
		if(direct())stopCamera();else void startCamera();
	};
	$("legend-mode").onclick=()=>{preferred=direct()?"camera":"direct";legend();};
	$("legend").querySelectorAll("[data-heaven-act]").forEach(button=>button.onclick=()=>{selected=Number(button.dataset.heavenAct);legend();});
	$("heaven-start").onclick=()=>navigate("battle");
	$("end-reprise").onclick=()=>{selected=2;navigate("battle");};
	for(const id of ["legend-back","end-shelf","battle-leave"])$(id).onclick=()=>navigate("repertoire");
	return {
		change(next,mode) {
			if(page==="battle") {cancelAnimationFrame(frame); stopCamera();}
			page=next;
			if(next==="repertoire") {
				preloadWukongPuppet();
				setText("heaven-book-state",record.length===3?"重演 ↗":record.length?"续演第"+(record.length+1)+"幕 ↗":"翻开戏本 ↗");
				if(originMode!==mode){preferred=mode;originMode=mode;}
			}
			if(next==="legend"){selected=Math.min(record.length,2);legend();}
			if(next==="battle"){
				stage??=mountHeavenStage($("heaven-stage"));newAct(selected,!trainedModes.has(preferred));inputLabels();
				if(!direct())void startCamera();lastTime=performance.now();frame=requestAnimationFrame(tick);
			}
			if(next==="heavenEnd")setText("heaven-seals","末幕台印 · "+seals(lastMask));
		}
	};
}
