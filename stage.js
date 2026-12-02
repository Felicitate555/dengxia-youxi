import { artURL, imagePart, puppetMarkup, bindPuppet } from './puppet.js';

const props = `
	<clipPath id="actingArea"><rect x="8" y="13" width="944" height="464"/></clipPath>
	<g id="envelope" stroke="#643d23" stroke-width="1">
		<path d="m-15-8 28-2 2 18-28 2z" fill="#ffe2a0"/>
		<path d="M-14-7 0 1 13-9M-11 7l8-7m15 6L4 0" fill="none" stroke="#9b663c"/>
		<path d="m-2-2 5-.3.4 5-5 .4z" fill="#9e3326" stroke="none"/>
	</g>
	<radialGradient id="lampHalo"><stop stop-color="#ffd06d" stop-opacity=".77"/><stop offset=".42" stop-color="#ffc361" stop-opacity=".28"/><stop offset="1" stop-color="#ffb650" stop-opacity="0"/></radialGradient>
	<radialGradient id="lampSkin"><stop stop-color="#fff5bb"/><stop offset=".65" stop-color="#ffcb6b"/><stop offset="1" stop-color="#d1853e"/></radialGradient>
	<linearGradient id="lacquer" x2="0" y2="1"><stop stop-color="#432016"/><stop offset=".25" stop-color="#643324"/><stop offset=".56" stop-color="#2c1a15"/><stop offset="1" stop-color="#4e2a1a"/></linearGradient>
	<linearGradient id="ground" x2="0" y2="1"><stop stop-color="#643c27" stop-opacity="0"/><stop offset="1" stop-color="#6d3e25" stop-opacity=".55"/></linearGradient>
	<filter id="hideShadow" x="-35%" y="-15%" width="180%" height="140%"><feDropShadow dx="1.8" dy="1.3" stdDeviation="1.25" flood-color="#32160a" flood-opacity=".44"/></filter>
	<g id="corner" stroke="#c59959" fill="none" stroke-width=".85"><path d="M0 28V0h49m-45 2v16m2-13h26M8 16V7h12v5h-7v-2m12-3h12"/><path d="m2 23 1.5 1.6L5 23l-1.5-1.6z" fill="#e0b576"/></g>
`;
const frame = `<g aria-hidden="true">
	<path d="M0 0h960v15H0zM0 476h960v34H0zM0 15h9v461H0zm951 0h9v461h-9z" fill="url(#lacquer)"/>
	<path d="M8 14h944M8 475h944M0 481h960M0 500h960" fill="none" stroke="#c39353" stroke-width=".85"/>
	<path d="M0 505h960" fill="none" stroke="#241713" stroke-width="4"/>
	<use href="#corner" transform="translate(9 16)"/><use href="#corner" transform="translate(951 16) scale(-1 1)"/>
	<use href="#corner" transform="translate(9 474) scale(1 -1)"/><use href="#corner" transform="translate(951 474) scale(-1 -1)"/>
	</g>`;
export function stageMarkup() {
	return `<svg viewBox="0 0 960 510" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="染色皮影学徒在透光的灯幕上走台"><defs>${props}</defs>
	<rect width="960" height="510" fill="#eaca8d"/>
	<g clip-path="url(#actingArea)"><image id="scenery" href="${artURL('ferry')}" x="8" y="13" width="944" height="464" preserveAspectRatio="none"/>
	<g id="nightSet" display="none">
		<g id="ferryBoat" opacity=".84">${imagePart('boat',92,287,216,74)}</g>
		<g id="signalWindows" fill="#ffd982" opacity="0"><ellipse cx="720" cy="202" rx="45" ry="39" fill="url(#lampHalo)"/></g>
		<g id="festivalLight" opacity="0" fill="url(#lampHalo)"><ellipse cx="392" cy="62" rx="100" ry="69"/><ellipse cx="513" cy="95" rx="85" ry="76"/><ellipse cx="754" cy="63" rx="65" ry="55"/></g>
	</g>
	<rect x="8" y="394" width="944" height="81" fill="url(#ground)"/>
	<g id="landing" fill="#694028" stroke="#52341f" stroke-width="1.3">
		<path d="M23 433q240-1 426 0t322-1v6H23z" fill="#96623a"/>
		<path d="m119 437 1 37h5l2-37m205 0 2 37h5l2-37m205 0 2 37h5l2-37m177 0 1 37h5l2-37"/>
		<path d="m113 437 9 11 14-11m190 0 9 11 14-11m192 0 9 11 14-11" fill="none"/>
		<path d="M753 432v-10h17v-10h18v-14h161v6H797v13h-18v10h-18v11h-8z" fill="#98673e"/>
		<path d="m800 404 1 63h6l2-63m107 0 1 58h6l2-58"/>
		<path d="m25 434 724-1m43-35h155" fill="none" stroke="#ddb179" stroke-width=".8"/>
	</g>
	<g id="keeper" transform="translate(737 397)">${imagePart('keeper',0,-247,213,247)}<g id="receivedLetter"><use href="#envelope" transform="translate(21 -156) rotate(-9)"/></g></g>
	<g id="gong" transform="translate(407 433)" stroke="#55351e" fill="none"><path d="M-28 0v-117m55 117v-117m-62 4h70" stroke-width="4"/><path d="m-13-113 9 23m18-23-9 23"/><circle cy="-70" r="24" fill="#b98645" stroke-width="2"/><circle cy="-70" r="17" stroke="#e9c47c"/><circle cy="-70" r="7" fill="#ae783b"/><use id="gongLetter" href="#envelope" transform="translate(-15 -117) rotate(-9)"/></g>
	<g id="mark"><ellipse rx="28" ry="5.2" fill="#975d32" fill-opacity=".65" stroke="#ffe6aa" stroke-width="1.5"/>
		<path d="M-47 0q48 15 94 0M-4-1l4-2 4 2-4 2z" fill="none" stroke="#b67436" stroke-width="1.3"/>
		<g transform="translate(0 24)"><rect x="-25" y="-9" width="50" height="18" rx="3" fill="#442d22" stroke="#ecc987" stroke-width=".9"/>
		<text id="targetText" text-anchor="middle" y="4" fill="#fff1c9" font-size="12" font-family="serif"></text></g></g>
	<g id="letterStand" fill="#895b36" stroke="#57371e" stroke-width="1.6">
		<path d="M-25-3h50v6h-50zM-21 3h5l-2 138h-5zm36 0h5l3 138h-5zM-17 12h35v4h-35z"/>
		<use id="standLetter" href="#envelope" y="-11"/></g>
	<g id="rods" fill="none" stroke="#503d2e" opacity=".68" stroke-width="1.45"><path id="rodBack"/><path id="rod1"/><path id="rod2"/></g>
	<g filter="url(#hideShadow)">${puppetMarkup}</g>
	<use id="passingLetter" href="#envelope" display="none"/></g>
	${frame}</svg>`;
}

let active;
function bindStage(svg) {
	const ids = ['scenery','nightSet','standLetter','passingLetter','ferryBoat','landing','keeper','receivedLetter','gong','gongLetter','mark','targetText','letterStand','signalWindows','festivalLight'];
	const e = Object.fromEntries(ids.map(id => [id,svg.querySelector('#'+id)]));
	const posePuppet = bindPuppet(svg);
	const media = matchMedia('(prefers-reduced-motion: reduce)');
	let currentSet;
	return { svg, draw(options) {
		const { x=.34, arm=0, letter=false, mirror=false, lantern=false, bow=false,
			pose='', cueProgress=0, target=null, targetText='台心', stand=null, standHasLetter=true,
			delivered=false, beat=false, scene=0 } = options;
		const world=svg.parentElement, night=[3,'night','final','performance'].includes(scene);
		const set=world.dataset.set || (night ? 'ferry' : 'studio');
		const now=performance.now();
		if (set !== currentSet) { e.scenery.setAttribute('href',artURL(set)); currentSet=set; }
		const show=(part,flag)=>part.setAttribute('display',flag?'inline':'none');
		show(e.nightSet,night);
		show(e.ferryBoat,night && set==='ferry');
		show(e.landing,night && set==='ferry');
		show(e.keeper,night && set==='ferry' && (world.id!=='world' || world.closest('[data-scene="practice"]')));
		show(e.receivedLetter,delivered);
		show(e.gong,set==='theatre');
		show(e.gongLetter,delivered);
		e.signalWindows.style.opacity=set==='tower' && world.dataset.lit==='true' ? '1':'0';
		e.festivalLight.style.opacity=set==='theatre' && world.dataset.lit==='true' ? '1':'0';
		show(e.mark,Number.isFinite(target));
		if (Number.isFinite(target)) {
			e.mark.setAttribute('transform',`translate(${target*960} 435)`);
			e.mark.firstElementChild.setAttribute('fill',beat?'#e6ac51':'#975d32');
			if(e.targetText.textContent!==targetText) {
				e.targetText.textContent=targetText;
				const width=Math.max(48,String(targetText).length*13+13);
				e.targetText.previousElementSibling.setAttribute('x',-width/2);
				e.targetText.previousElementSibling.setAttribute('width',width);
			}
		}
		show(e.letterStand,Number.isFinite(stand));
		if (Number.isFinite(stand)) e.letterStand.setAttribute('transform',`translate(${stand*960+85} 278)`);
		const giving=pose==='give' && (set==='ferry' || set==='theatre') && letter && cueProgress>0;
		const taking=['letter','take'].includes(pose) && standHasLetter && Number.isFinite(stand) && cueProgress>0;
		const palm=posePuppet({x,arm,letter:letter && !giving,mirror,lantern,bow,pose,cueProgress,
			sceneKey:(world.parentElement.dataset.scene||'legacy')+set,reduced:media.matches,now});
		show(e.standLetter,standHasLetter && !taking);
		show(e.passingLetter,taking || giving);
		if (taking || giving) {
			const t=cueProgress*cueProgress*(3-2*cueProgress);
			const from=taking ? [stand*960+85,267] : palm;
			const to=taking ? palm : set==='theatre' ? [392,316] : [758,241];
			const tx=from[0]+(to[0]-from[0])*t, ty=from[1]+(to[1]-from[1])*t;
			e.passingLetter.setAttribute('transform','translate('+tx+' '+ty+') rotate('+(-9*t)+')');
		}
	} };
}
export function drawStage(options={}) {
	if (!active?.svg.isConnected) {
		const svg=document.getElementById('actor')?.ownerSVGElement;
		if (!svg) return;
		active=bindStage(svg);
	}
	active.draw(options);
}

