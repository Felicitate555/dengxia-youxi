// Local pivots are in stage units. Each image includes a small overlap at its joint.
export const artURL = name => new URL('./art/' + name + '.webp', import.meta.url).href;
export const imagePart = (name, x, y, width, height) =>
	`<image href="${artURL(name)}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="none"/>`;

function leg(side) {
	return `<g id="${side}Thigh">
		${imagePart('thigh', -17, -6, 35, 79)}
		<g id="${side}Shin">${imagePart('shin', -15, -6, 29, 77)}
			<g id="${side}Foot">${imagePart('shoe', -10, -7, 48, 20)}</g>
		</g></g>`;
}

export const puppetMarkup = `<g id="actor"><g id="figure">
	<g opacity=".91">${leg('rear')}</g>${leg('front')}
	<g id="upperBody">
		<g id="rearArm">${imagePart('rear-arm', -76, -8, 88, 108)}</g>
		<g id="ribbon">${imagePart('sash', -86, -7, 92, 42)}</g>
		<g id="head">${imagePart('head', -52, -92, 94, 100)}</g>
		${imagePart('robe', -67, -237, 132, 178)}
		<g id="frontArm">${imagePart('sleeve', -10, -6, 41, 69)}
			<g id="forearm">${imagePart('hand', -6, -10, 72, 29)}
				<g id="heldMirror"><path d="M0 2v-14" stroke="#643b21" stroke-width="3.8"/><ellipse cy="-25" rx="11" ry="14" fill="#7e5433" stroke="#e5b765" stroke-width="1.4"/><ellipse cy="-25" rx="8" ry="10.8" fill="#b1b397"/><path d="m-4-25 6-7m-4 11 5-6" stroke="#f3dbab" fill="none"/></g>
				<g id="heldLetter"><use href="#envelope"/></g>
				<g id="heldLantern"><circle r="48" cy="24" fill="url(#lampHalo)"/><path d="M-8 13Q-7-6 0 0q8-1 9 13" fill="none" stroke="#694424" stroke-width="1.7"/><path d="M-10 11q-11 13 0 26h20q10-13 0-26z" fill="url(#lampSkin)" stroke="#7c4627" stroke-width="1.3"/><path d="M-6 13q-4 9 0 21m12-21q4 10 0 21M0 12v23" fill="none" stroke="#a95b29" stroke-width=".9"/><path d="M-11 11h22m-22 25h22M0 37v8" stroke="#69452a" stroke-width="2"/><path d="m0 42-3 9h6z" fill="#ac4627"/></g>
			</g></g>
	</g></g></g>`;

const rad = Math.PI / 180;
const limit = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const rot = (x, y, angle) => {
	const c = Math.cos(angle*rad), s = Math.sin(angle*rad);
	return [x*c - y*s, x*s + y*c];
};
function joint(el, x, y, degrees) {
	el.setAttribute('transform', `translate(${x} ${y}) rotate(${degrees})`);
}

// In the supporting half of the cycle the ankle moves back exactly as far as the hip advances.
function legPose(parts, phase, weight, hipX, hipY) {
	const p = phase % 1, swing = Math.max(0, p * 2 - 1);
	const stride = 96, lift = Math.sin(Math.PI * swing) ** 2;
	const strideX = p < .5 ? (.25 - p) * stride :
		stride * (-.25 + .5 * (swing - Math.sin(swing * 2 * Math.PI) / (2 * Math.PI)));
	const x = strideX * weight, y = -12 - hipY - 16 * lift * weight;
	const a = 66, b = 65, d = limit(Math.hypot(x, y), 1, a+b-.001);
	const hip = (-Math.atan2(x, y) - Math.acos(limit((a*a+d*d-b*b)/(2*a*d),-1,1))) / rad;
	const knee = 180 - Math.acos(limit((a*a+b*b-d*d)/(2*a*b),-1,1)) / rad;
	joint(parts[0], hipX, hipY, hip);
	joint(parts[1], 0, a, knee);
	joint(parts[2], 0, b, -hip-knee + Math.sin(swing*2*Math.PI)*8*weight);
}

export function bindPuppet(svg) {
	const get = id => svg.querySelector('#'+id);
	const ids = ['actor','figure','upperBody','head','ribbon','rearArm','frontArm','forearm',
		'heldMirror','heldLetter','heldLantern','rodBack','rod1','rod2'];
	const e = Object.fromEntries(ids.map(id => [id,get(id)]));
	const legs = ['front','rear'].map(side => ['Thigh','Shin','Foot'].map(part=>get(side+part)));
	let lastX = 0, lastTime = 0, lastScene, edge = 0, face = 1, turn = 0;
	let phase = .25, gait = 0, reach = 0, bend = 0, swish = 0, lampAngle = 0, lampSpeed = 0, lastVX = 0;
	return ({x, arm, mirror, letter, lantern, bow, pose, cueProgress, sceneKey, reduced, now}) => {
		const px = x*960, reset = sceneKey !== lastScene || Math.abs(px-lastX)>120 || now-lastTime>300;
		const dt = limit((now-lastTime)/1000, .001, .05);
		if (reset) {
			phase=.25; gait=reach=bend=swish=lampAngle=lampSpeed=lastVX=0;
			face=1; turn=0; edge=lastX=px;
		}
		const dx=px-lastX, velocity=dx/dt;
		lastScene=sceneKey; lastTime=now; lastX=px;
		edge = face>0 ? Math.max(px,edge) : Math.min(px,edge);
		if (face*(px-edge) < -12) { face=-face; edge=px; }
		if (['give','take','letter','open'].includes(pose)) { face=1; edge=px; }
		const ease = speed => 1-Math.exp(-speed*dt);
		const desiredTurn = face>0 ? 0 : Math.PI;
		turn += limit(desiredTurn-turn,-dt*11,dt*11);
		const flip = reduced ? face : Math.cos(turn);
		phase=(phase+Math.abs(dx)/96)%1;
		gait += (limit(Math.abs(velocity)/24,0,1)-gait)*ease(16);
		const stride = Math.sin(phase*2*Math.PI)*gait;
		const passing = ['give','letter','take'].includes(pose);
		const extension = passing ? .37+.63*cueProgress : (letter ? .22 : 0);
		reach += (extension-reach)*ease(10);
		bend += (Number(bow)-bend)*ease(7);
		swish += (limit(-face*velocity*.055,-21,15)-swish)*ease(6);
		const hipY = -137 + (reduced ? 0 : 2.6*gait*Math.cos(phase*4*Math.PI));
		e.actor.setAttribute('transform',`translate(${px} 433)`);
		e.figure.setAttribute('transform',`scale(${flip} 1)`);
		legPose(legs[0],phase,gait,5,hipY);
		legPose(legs[1],(phase+.5)%1,gait,-9,hipY);
		const lean = 19*bend + 4*reach + (reduced ? 0 : 1.5*stride);
		const hipShift = hipY+137;
		e.upperBody.setAttribute('transform',`translate(0 ${hipShift}) rotate(${lean} 0 -137)`);
		joint(e.head,0,-222,7*bend-4*arm+3*reach);
		joint(e.ribbon,-9,-177,reduced ? 0 : swish);
		const rearSwing = reduced ? 0 : -6*stride;
		joint(e.rearArm,-8,-218,rearSwing);
		const shoulder = -12-66*arm-25*reach + (reduced ? 0 : 4*stride);
		const foreAngle = 6-70*arm-13*reach;
		const elbow = foreAngle-shoulder;
		joint(e.frontArm,5,-217,shoulder);
		joint(e.forearm,16,51,elbow);
		const absoluteArm=foreAngle+lean;
		const acceleration=limit((velocity-lastVX)/dt,-2800,2800);
		lastVX=velocity;
		lampSpeed += (-65*lampAngle-9*lampSpeed + face*acceleration*.24)*dt;
		lampAngle=limit(lampAngle+lampSpeed*dt,-19,19);
		joint(e.heldMirror,56,-1,-absoluteArm*.85);
		joint(e.heldLetter,57,-2,-absoluteArm*.9);
		joint(e.heldLantern,56,-3,-absoluteArm+(reduced ? 0 : lampAngle));
		for(const [part,visible] of [[e.heldMirror,mirror],[e.heldLetter,letter],[e.heldLantern,lantern]]) {
			part.setAttribute('display',visible ? 'inline' : 'none');
		}
		// Apply the same shoulder, elbow and torso transforms to the three rod tips.
		function rod(path,lx,ly,tail) {
			const [tx,ty]=rot(lx,ly+137,lean);
			path.setAttribute('d',`M${px+flip*tx} ${433+hipShift-137+ty} L${px+flip*tail} 488`);
		}
		const [fx,fy]=rot(53,0,elbow), [sx,sy]=rot(16+fx,51+fy,shoulder);
		const [bx,by]=rot(-63,85,rearSwing);
		rod(e.rod1,0,-223,-84);
		rod(e.rod2,5+sx,-217+sy,132);
		rod(e.rodBack,-8+bx,-218+by,-143);
		const [palmX,palmY]=rot(5+sx,-217+sy+137,lean);
		return [px+flip*palmX, 433+hipShift-137+palmY];
	};
}

