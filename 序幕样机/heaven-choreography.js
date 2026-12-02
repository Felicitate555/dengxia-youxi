// Fractions of the distance to the opponent and of the screen height keep the
// same contact point in landscape, portrait and the reduced-motion rendering.
const shots = [
// time, travel, lift, scale, lean, camera zoom
	[0,     0,     0,      1,    0, 1],
	[550,  -.04,  -.018,  .97,  -5, 1.06],
	[1980, -.11,  -.025,  .95,  -9, 1.19],
	[2470, -.12,  -.023,  .97, -11, 1.25],
	[2790,  .05,   .04,  1.02,  -8, 1.14],
	[3380,  .27,   .15,   .90, -11, 1.04],
	[4030,  .47,   .18,   .88, -15, 1.03],
	[4320,  .53,   .17,   .89, -10, 1.04],
	[4650,  .91,  -.025,  .99,   8, 1.11],
	[4810,  .92,  -.032,  .98,   9, 1.11],
	[5300,  .86,  -.018,  .99,   3, 1.06],
	[5880,  .73,   .003, 1.01,   0, 1.025],
	[6580,  .73,      0,    1,   0, 1],
];
export const unit = n => Math.max(0, Math.min(1,n));
export const ramp = (t,start,end) => unit((t-start)/(end-start));
const ease = n => n*n*(3-2*n);

export function finisherFrame(t, from, enemy, reduce, actorWidth = 0) {
	let i = 1;
	while (i < shots.length-1 && t > shots[i][0]) i++;
	const a=shots[i-1], b=shots[i];
	const u=ease(ramp(t,a[0],b[0]));
	const value=k=>a[k]+(b[k]-a[k])*u;
	const dir=enemy>=from?1:-1;
	// As the light closes, the general gives ground. Land within staff
	// reach of the new mark, leaving room between the two bodies.
	const enemyMark=Math.max(.12,Math.min(.88,enemy+dir*actorWidth*.62));
	const landing=enemyMark-dir*actorWidth*1.13;
	const scatter=ease(ramp(t,4650,5230));
	return {
		dir, x:from+(landing-from)*value(1)/.91, y:value(2)*(reduce ? .32 : 1),
		enemy:enemy+(enemyMark-enemy)*ease(ramp(t,1980,3300)),
		scale:value(3), lean:reduce?0:value(4)*dir, zoom:reduce?1:value(5),
		recoil:scatter*dir, fade:1-.92*scatter,
		wipe:ease(ramp(t,2150,2570))*(1-ease(ramp(t,2640,3080))),
		shade:.57*ease(ramp(t,180,1950))*(1-ease(ramp(t,2890,3450))),
		avatar:ramp(t,2760,3160)*(1-ramp(t,3900,4450)),
		shake:reduce?0:Math.sin((t-4650)*.047)*ramp(t,4640,4655)*(1-ramp(t,4655,4900)),
	};
}

// Ink, warm hide-coloured ribbons and short flecks are drawn at the true
// positions of the actor and the target. No hit sparks are produced on a miss.
export function makeStageEffects(canvas) {
	const ctx=canvas.getContext("2d");
	const actor=canvas.parentElement.querySelector(".heaven-hero");
	const tipTrail=[];
	let trailFacing=1;
	let contactY=null, previousHitAge=null;
	let width=0,height=0,dirty=false;
	const observer=new ResizeObserver(([entry])=>{
		const size=entry.contentRect;
		const ratio=Math.min(devicePixelRatio||1,1.5,1600/Math.max(1,size.width));
		width=size.width;height=size.height;
		canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
	});
	observer.observe(canvas);
	function line(x1,y1,x2,y2,color,weight) {
		ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.stroke();
	}
	function sweep(x,y,dir,length,high,progress,heavy,opacity=1) {
		if(progress<=0||opacity<=0)return;
		ctx.save();ctx.translate(x,y);ctx.scale(dir,1);ctx.globalAlpha*=opacity;
		const point=t=>[length*(-.35+1.54*t),high*(-.72*Math.sin(Math.PI*t)+.66*t-.16)];
		const head=unit(progress), tail=Math.max(0,head-(heavy?.85:.51));
		for(const [offset,color,size] of [[.018,"#844420",.022],[0,"#ffe3a4",.016],[-.014,"#ffcf70",.006]]) {
			for(let i=0;i<16;i++) {
				const p=tail+(head-tail)*i/16, q=tail+(head-tail)*(i+1)/16;
				const a=point(p),b=point(q);
				line(a[0],a[1]+offset*high,b[0],b[1]+offset*high,color,Math.max(.7,high*size*(heavy?1.5:1)*Math.sin(Math.PI*(i+.5)/17)));
			}
		}
		ctx.restore();
	}
	function sparks(x,y,r,t,count) {
		if(t<0||t>=1)return;
		ctx.save();ctx.globalAlpha*=1-t;
		for(let i=0;i<count;i++){
			const angle=i*2.39996-.7, distance=r*(.28+((i*13)%23)/29)*Math.sqrt(t);
			const dx=Math.cos(angle),dy=Math.sin(angle);
			const a=x+dx*distance,b=y+dy*distance+r*.37*t*t;
			line(a,b,a+dx*r*.09*(1-t),b+dy*r*.09*(1-t),i%3?"#ffdc88":"#985728",Math.max(1,r*.022*(1-t)));
		}
		ctx.restore();
	}
	return (s,cine,reduce,hand,pan=0) => {
		if(!width||!height)return;
		const show=cine || s.phase==="windup" || s.phase==="strike" || s.phase==="recover" || s.phase==="charge" || s.hitAge!=null;
		if(!hand || (!cine && s.phase==="idle") || trailFacing!==s.facing)tipTrail.length=0;
		trailFacing=s.facing;
		if(!show&&!dirty)return;
		ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
		ctx.clearRect(0,0,width,height);dirty=Boolean(show);
		if(!show)return;
		ctx.translate(pan*width,0);
		const floor=height*(matchMedia("(orientation:portrait)").matches?.78:.86);
		const span=Math.min(height*.46,width*.29), x=(cine?.x??s.x)*width,enemy=(cine?.enemy??s.enemyX)*width;
		const y=floor-span*.82-(cine?.y||0)*height;
		const dir=cine?.dir??s.facing, heavy=s.power==="heavy";
		const p=s.phaseProgress;
		let tip;
		if(hand){
			const pivotY=.97, tilt=(cine?.lean||0)*dir*Math.PI/180, size=cine?.scale??1;
			const dx=(hand.tip[0]-.5)*actor.clientWidth,dy=(hand.tip[1]-pivotY)*actor.clientHeight;
			tip=[x+dir*size*(dx*Math.cos(tilt)-dy*Math.sin(tilt)),
				floor-(cine?.y||0)*height+(pivotY-1)*actor.clientHeight+size*(dx*Math.sin(tilt)+dy*Math.cos(tilt))];
			const now=performance.now();
			tipTrail.push({x:tip[0],y:tip[1],time:now});
			while(tipTrail.length>1 && tipTrail[0].time<now-(heavy?128:90))tipTrail.shift();
		}
		if(!cine){
			if(s.phase==="windup" || s.phase==="charge" && heavy) {
				const rad=span*(heavy?.14:.075);
				const cx=tip?.[0]??(x-dir*span*.19),cy=tip?.[1]??(y-span*.24);
				const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
				glow.addColorStop(0,"#ffedb4ca");glow.addColorStop(1,"#ffc36300");ctx.fillStyle=glow;ctx.fillRect(cx-rad,cy-rad,rad*2,rad*2);
			}
			const falling = hand && heavy && s.phase==="windup" && p>.49;
			if(falling || s.phase==="strike" || s.phase==="recover" && p<.34) {
				if(hand){
					ctx.save();ctx.lineCap="round";
					for(let i=1;i<tipTrail.length;i++){
						const a=tipTrail[i-1],b=tipTrail[i],weight=i/tipTrail.length;
						ctx.globalAlpha=weight*.69;
						line(a.x,a.y,b.x,b.y,"#a75821",Math.max(1,span*.03*weight));
						line(a.x,a.y,b.x,b.y,"#ffe8a1",Math.max(1,span*.016*weight));
					}
					ctx.restore();
				} else sweep(x,y,dir,Math.min(width*.26,Math.max(span*.8,Math.abs(enemy-x))),span,s.phase==="strike"?.20+.80*p:1,heavy,s.phase==="strike"?1:1-p/.34);
			}
			if(s.hitAge!=null) {
				if(previousHitAge==null || s.hitAge<previousHitAge) {
					contactY=floor-span*.64;
					if(hand && tip){
						const gripX=x+dir*(hand.grip[0]-.5)*actor.clientWidth;
						const gripY=floor+(hand.grip[1]-1)*actor.clientHeight;
						const lengthX=tip[0]-gripX;
						if(Math.abs(lengthX)>1)contactY=gripY+unit((enemy-gripX)/lengthX)*(tip[1]-gripY);
					}
				}
				sparks(enemy,contactY,span*(heavy?.57:.34),s.hitAge/.34,reduce?5:heavy?18:10);
			}
			previousHitAge=s.hitAge;
			return;
		}
		const t=s.cutTime;
		// Loose flecks flow back toward the ferrule during the first line.
		const gather=ramp(t,350,1100)*(1-ramp(t,2150,2650));
		if(gather>0) {
			ctx.save();ctx.globalAlpha=gather;
			for(let i=0;i<(reduce?7:26);i++){
				const f=1-((t/1400+i*.137)%1);
				const a=i*2.4+f*.48;
				const gx=tip?.[0]??(x-dir*span*.19),gy=tip?.[1]??(y-span*.12);
				const dx=Math.cos(a)*span,dy=Math.sin(a)*span*.57;
				line(gx+dx*f,gy+dy*f,gx+dx*(f+.038),gy+dy*(f+.038),"#ffe2a1",1.3);
			}
			ctx.restore();
		}
		for(const [start,end,offset] of [[3000,3400,-.33],[3350,3770,.02],[3770,4220,.25]]) {
			const phase=ramp(t,start,end);
			if(t>start&&t<end+180) sweep(x,y+span*offset,dir,span*(start>4300?1.65:1.18),span,phase,true,1-ramp(t,end,end+180));
		}
		if(t>=4450 && t<=4820 && hand) {
			ctx.save();
			ctx.globalAlpha=1-ramp(t,4670,4820);
			for(let i=1;i<tipTrail.length;i++){
				const a=tipTrail[i-1],b=tipTrail[i];
				line(a.x,a.y,b.x,b.y,"#ffdf8a",Math.max(1,span*.027*i/tipTrail.length));
			}
			ctx.restore();
		}
		const shock=ramp(t,4650,5460);
		if(t>=4650 && shock<1){
			sparks(enemy,floor-span*.14,span*.87,shock,reduce?8:33);
			ctx.save();ctx.globalAlpha=(1-shock)*.82;ctx.strokeStyle="#ffe3a4";ctx.lineWidth=1+4*(1-shock);
			ctx.beginPath();ctx.ellipse(enemy,floor,Math.max(1,span*2*shock),Math.max(1,span*.16*shock),0,0,Math.PI*2);ctx.stroke();ctx.restore();
		}
	};
}
