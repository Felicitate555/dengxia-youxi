// Sprite coordinates are in full-resolution atlas pixels; registration points
// are in the 667 × 1000 tracing of the original Wukong painting.
const atlasUrl = new URL("../art/wukong-joints.webp", import.meta.url).href;
let atlasLoading;
function loadWukongAtlas() {
    if (!atlasLoading) {
        const image = new Image();
        atlasLoading = new Promise(resolve => {
            image.onload = () => resolve(image);
            image.onerror = () => {
                atlasLoading = null;
                resolve(null);
            };
            image.src = atlasUrl;
        });
    }
    return atlasLoading;
}
export function preloadWukongPuppet() {
    void loadWukongAtlas();
}
const pieces = {
    cape: [4,4,657,894,4.56,238.28], skirt: [669,4,697,566,167.32,391.28],
    feathers: [1374,4,515,482,7.16,9.11], core: [4,906,265,405,326.17,201.82],
    nearThigh: [277,906,239,391,246.74,511.72], farThigh: [524,906,169,372,441.41,518.23],
    head: [701,906,240,362,313.15,5.86], nearArm: [949,906,252,342,212.24,192.71],
    farArm: [1209,906,168,323,466.15,214.84], nearShin: [1385,906,221,318,191.41,721.35],
    farShin: [1614,906,172,312,436.2,723.31], nearFore: [1794,906,141,209,168.62,369.14],
    farFore: [4,1319,111,198,525.39,388.67], nearFoot: [123,1319,148,125,212.89,901.69],
    farFoot: [279,1319,212,120,486.98,901.69], nearHand: [499,1319,95,115,153.65,491.54],
    farHand: [602,1319,73,110,557.29,496.09], staff: [683,1319,1149,46,0,0],
};
const rad = Math.PI / 180, tau = 2 * Math.PI, density = 1.536;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const mix = (a,b,t) => a+(b-a)*t;
const ease = n => { const t=clamp(n,0,1); return t*t*(3-2*t); };

// Torso and head tilt, rear grip in torso space, shaft angle, distance
// between palms, hip drop and weight transfer. The opponent is to the right.
const guard     = [  0,  0, 396,478,-25,162, 0,  0];
const gripSpan = guard[5];
const lightCoil = [ -3,  4, 420,455,-43,165, 7, -8];
const heavyCoil = [ -8,  7, 453,398,-61,166,23,-15];
const lightHit  = [  6, -5, 488,418, -8,165,12, 16];
const heavyHit  = [ 10, -9, 521,398,  9,167,27, 24];
const bound     = [ -9,  5, 469,362,-63,160,19,-12];
const flying    = [ -5,  6, 455,367,-47,163,-9, -3];
const planted   = [ 13,-12, 513,415, 17,162,38, 24];
const salute    = [ -3, -3, 441,429,-49,158, 3,  2];
// The long end points past the back shoulder before the hands lift together.
const backCarry = [ -8,  9, 464,237,-192,gripSpan,25,-18];
const shoulderPass = [ -5, 7, 422,486,-123,gripSpan,21,-13];
const overhead  = [ -6,  9, 497, -4,-188,gripSpan, 2,-14];
const downstroke= [  5, -6, 505,307, -94,gripSpan,17, 12];
const blow      = [ 13,-11, 494,419,  28,gripSpan,40, 34];
const gathered  = [ -4,  4, 427,434, -45,gripSpan,13, -8];
const staffLength = 1122; // 1.5 × the original 748 engraving units.
const buttLength = 428;
const strikingLength = staffLength - buttLength;
const between = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));
function chargePose(p) {
    if(p<.38) return between(guard,gathered,ease(p/.38));
    // Pass below the far shoulder before drawing back. Going straight across
    // would fold the far elbow through its pivot and turn the forearm over.
    const t=ease((p-.38)/.62);
    return t<.52 ? between(gathered,shoulderPass,t/.52)
        : between(shoulderPass,backCarry,(t-.52)/.48);
}
function performancePose(s,cine) {
    if(cine) {
        const t=s.cutTime;
        const marks=[[0,guard],[750,heavyCoil],[2230,bound],[2730,bound],
            [3230,flying],[4080,lightCoil],[4450,bound],[4650,planted],[4910,planted],
            [5280,heavyHit],[5820,salute],[6160,salute],[6580,guard]];
        let i=1;
        while(i<marks.length-1 && t>marks[i][0]) i++;
        const [t0,a]=marks[i-1],[t1,b]=marks[i];
        return between(a,b,ease((t-t0)/(t1-t0)));
    }
    const p=clamp(s.phaseProgress||0,0,1), heavy=s.power==="heavy";
    if(s.phase==="charge") return chargePose(p);
    if(heavy && s.phase==="windup") {
        if(p<.42) return between(backCarry,overhead,ease(p/.42));
        if(p<.49) return overhead;
        // One accelerating arc through vertical, decelerating only at contact.
        const t=ease((p-.49)/.51);
        return t<.40 ? between(overhead,downstroke,t/.40)
            : between(downstroke,blow,(t-.40)/.60);
    }
    if(heavy && s.phase==="strike") return blow;
    if(heavy && s.phase==="recover") return between(blow,guard,ease((p-.12)/.88));
    if(s.phase==="windup") {
        if(p<.60) return chargePose(mix(s.releaseCharge??0,.38,ease(p/.60)));
        return between(gathered,lightHit,.82*ease((p-.60)/.40));
    }
    if(s.phase==="strike") return between(gathered,lightHit,.82+.18*ease(Math.min(1,p*1.7)));
    if(s.phase==="recover") {
        const follow=between(lightHit,guard,ease((p-.13)/.87));
        follow[4]+=Math.sin(p*Math.PI*2)*Math.exp(-p*3.2)*4;
        follow[0]+=Math.sin(p*Math.PI*2)*Math.exp(-p*3.2)*1.5;
        return follow;
    }
    return guard.slice();
}
function fabricSpring() {return {x:0,v:0};}
function advanceSpring(s,target,dt,frequency,damping) {
    // Substeps keep the same decay on high refresh screens and slow phones.
    const steps=Math.max(1,Math.ceil(dt/.012)), h=dt/steps;
    for(let i=0;i<steps;i++) {
        s.v+=((target-s.x)*frequency*frequency-2*damping*frequency*s.v)*h;
        s.x+=s.v*h;
    }
    return s.x;
}
const identity = [1,0,0,1,0,0];
function joint(parent,x,y,deg) {
    const c=Math.cos(deg*rad), sn=Math.sin(deg*rad);
    const tx=x-x*c+y*sn, ty=y-x*sn-y*c;
    const [a,b,u,v,e,f]=parent;
    return [a*c+u*sn,b*c+v*sn,u*c-a*sn,v*c-b*sn,a*tx+u*ty+e,b*tx+v*ty+f];
}
const point = (m,x,y) => [m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const arms = {
    near: {shoulder:[330,247], elbow:[232,382], wrist:[191,498], palm:[188,541]},
    far: {shoulder:[487,253], elbow:[544,400], wrist:[581,507], palm:[578,545]},
};
// Both elbows bend toward the bottom of the screen. Keeping this branch
// throughout the swing prevents an elbow turning over when the staff rises.
function reachGrip(torso, arm, x, y, shaftAngle) {
    const [sx,sy]=arm.shoulder,[ex,ey]=arm.elbow,[px,py]=arm.palm;
    const [wx,wy]=arm.wrist;
    const upperLength=Math.hypot(ex-sx,ey-sy);
    let lowerX=px-ex, lowerY=py-ey, lowerLength=Math.hypot(lowerX,lowerY);
    const direction=Math.atan2(y-sy,x-sx), reach=Math.max(.01,Math.hypot(x-sx,y-sy));
    const elbowAngle=(length,d)=>Math.acos(clamp((length**2+d**2-upperLength**2)/(2*length*d),-1,1));
    // Turn the curled fingers toward the shaft within a comfortable wrist bend.
    // The engraved grip crosses the fist at 42 degrees in the source painting.
    const straightTurn=direction-elbowAngle(lowerLength,reach)-Math.atan2(lowerY,lowerX);
    const bend=34*rad*Math.sin(2*(shaftAngle-42*rad-straightTurn));
    const c=Math.cos(bend), sn=Math.sin(bend);
    lowerX=wx-ex+(px-wx)*c-(py-wy)*sn;
    lowerY=wy-ey+(px-wx)*sn+(py-wy)*c;
    lowerLength=Math.hypot(lowerX,lowerY);
    const distance=clamp(reach,Math.abs(upperLength-lowerLength)+.01,upperLength+lowerLength-.01);
    const upper=direction+Math.acos(clamp((upperLength**2+distance**2-lowerLength**2)/(2*upperLength*distance),-1,1));
    const lower=direction-elbowAngle(lowerLength,distance);
    const shoulderTurn=(upper-Math.atan2(ey-sy,ex-sx))/rad;
    const elbowTurn=(lower-Math.atan2(lowerY,lowerX))/rad-shoulderTurn;
    const upperBone=joint(torso,sx,sy,shoulderTurn);
    const foreBone=joint(upperBone,ex,ey,elbowTurn);
    return [upperBone,foreBone,joint(foreBone,wx,wy,bend/rad)];
}
const legs = [
    {name:"far",hip:[466,523], knee:[505,718],ankle:[516,910]},
    {name:"near",hip:[383,521],knee:[293,712],ankle:[250,912]},
];
function legBones(leg,cycle,walk,offsetX,offsetY,tuck) {
    const [hx,hy]=leg.hip,[kx,ky]=leg.knee,[ax,ay]=leg.ankle;
    const a=Math.hypot(kx-hx,ky-hy), b=Math.hypot(ax-kx,ay-ky);
    const swing=clamp((cycle-.5)*2,0,1), lift=Math.sin(Math.PI*swing)**2;
    const stride=224, step=cycle<.5?(.25-cycle)*stride:
        (-.25+.5*(swing-Math.sin(swing*tau)/tau))*stride;
    const x=ax+walk*step-hx-offsetX, y=ay-51*walk*lift-hy-offsetY-tuck;
    const dist=clamp(Math.hypot(x,y),Math.abs(a-b)+.01,a+b-.01);
    const direction=Math.atan2(y,x);
    const upper=direction-Math.acos(clamp((a*a+dist*dist-b*b)/(2*a*dist),-1,1));
    const lower=direction+Math.acos(clamp((b*b+dist*dist-a*a)/(2*b*dist),-1,1));
    const thighAngle=(upper-Math.atan2(ky-hy,kx-hx))/rad;
    const shinAngle=(lower-Math.atan2(ay-ky,ax-kx))/rad;
    const root=[1,0,0,1,offsetX,offsetY];
    const thigh=joint(root,hx,hy,thighAngle),shin=joint(thigh,kx,ky,shinAngle-thighAngle);
    const foot=joint(shin,ax,ay,-shinAngle+walk*lift*11+tuck*.12);
    return [thigh,shin,foot];
}

export function mountWukongPuppet(container) {
    const canvas=document.createElement("canvas");
    canvas.className="wukong-rig";
    canvas.setAttribute("aria-hidden","true");
    canvas.style.cssText="position:absolute;left:-80%;top:-45%;width:290%;height:175%;pointer-events:none";
    container.append(canvas);
    const ctx=canvas.getContext("2d");
    let image=null, lastDraw=null, drawn=false;
    if (ctx) void loadWukongAtlas().then(atlas => {
        if (!atlas) return;
        image=atlas;
        if (lastDraw) render(...lastDraw);
    });
    let w=700,h=1000,stageWidth=1600;
    function resize() {
        // client sizes exclude the stage's animated camera and facing transforms.
        w=container.clientWidth||700;h=container.clientHeight||1000;
        stageWidth=container.closest(".celestial-set")?.clientWidth||w*2.3;
        const dpr=Math.min(window.devicePixelRatio||1,2,2100/(2.9*w));
        canvas.width=Math.max(1,Math.round(w*2.9*dpr));
        canvas.height=Math.max(1,Math.round(h*1.75*dpr));
    }
    resize();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => {
        resize();
        if (lastDraw) render(...lastDraw);
    }).observe(container);
    function draw(name,m) {
        const [u,v,sw,sh,x,y]=pieces[name];
        ctx.save();ctx.transform(...m);
        ctx.drawImage(image,u,v,sw,sh,x,y,sw/density,sh/density);ctx.restore();
    }
    // Sheared strips meet along the same edge. The socket remains fixed and
    // displacement grows toward the loose end of the leather or feather.
    function fabric(name,m,bend,time) {
        if(Math.abs(bend)<.08) {draw(name,m);return;}
        const [u,v,sw,sh,x,y]=pieces[name], width=sw/density,height=sh/density;
        const vertical=name==="feathers", count=vertical?14:12;
        const warp=t=>{
            const f=vertical?1-t:t;
            return bend*(f*f*(1.4-.4*f))*(1+.10*Math.sin(time*3.1-f*3.7));
        };
        ctx.save();ctx.transform(...m);
        for(let i=0;i<count;i++) {
            const t=i/count,q=(i+1)/count,f=warp(t),g=warp(q);
            ctx.save();
            if(vertical) {
                const x0=x+width*t, slope=(g-f)/(width/count);
                ctx.transform(1,slope,0,1,0,f-slope*x0);
                const end=Math.min(sw,sw*q+.45);
                ctx.drawImage(image,u+sw*t,v,end-sw*t,sh,x0,y,(end-sw*t)/density,height);
            } else {
                const y0=y+height*t,slope=(g-f)/(height/count);
                ctx.transform(1,0,slope,1,f-slope*y0,0);
                const end=Math.min(sh,sh*q+.45);
                ctx.drawImage(image,u,v+sh*t,sw,end-sh*t,x,y0,width,(end-sh*t)/density);
            }
            ctx.restore();
        }
        ctx.restore();
    }
    let lastTime=null,lastX=null,lastAct=null,cycle=.25,walk=0,lastLean=0,previousPhase="";
    const plume=fabricSpring(),cape=fabricSpring(),hem=fabricSpring();
    let visual=null;
    function render(s,cine=null,reduced=false,now=performance.now()) {
        lastDraw=[s,cine,reduced,now];
        if(!image)return null;
        const reset=lastTime==null || now-lastTime>350 || s.act!==lastAct || Math.abs((lastX??s.x)-s.x)>.4;
        const dt=reset?1/60:clamp((now-lastTime)/1000,0,.05), dx=reset?0:s.x-lastX;
        if(reset) {walk=0;cycle=.25;visual=null;plume.x=plume.v=cape.x=cape.v=hem.x=hem.v=0;}
        lastTime=now;lastX=s.x;lastAct=s.act;
        const scale=Math.min(w/667,h/985), units=stageWidth/scale;
        const velocity=dt?dx*units/dt*(s.facing||1):0;
        if(!cine)cycle=(cycle+Math.abs(dx)*units/224)%1;
        walk+=(clamp(Math.abs(velocity)/270,0,1)*(cine?0:1)-walk)*(1-Math.exp(-dt*17));
        const time=now/1000, quiet=reduced?.26:1, sway=Math.sin(cycle*tau)*walk;
        const bob=(1-Math.cos(cycle*tau*2))*3.5*walk;
        const target=performancePose(s,cine);
        // Ease out a partially-charged light attack without teleporting the grip.
        if(!visual||reset || (!cine && (s.phase==="charge" || (s.power==="heavy" && s.phase!=="idle")))) visual=target;
        else {
            const speed=cine?42:s.phase==="strike"?86:s.phase==="windup"?34:30;
            visual=between(visual,target,1-Math.exp(-dt*speed));
        }
        const [body,neck,gripX,gripY,rodAngle,spacing,drop,weight]=visual;
        const lean=body+sway*2.2*quiet, idle=s.phase==="idle"&&!cine;
        const rise=drop+bob+(idle?Math.sin(time*1.9)*1.6*quiet:0);
        const root=[1,0,0,1,weight,rise], torso=joint(root,421,507,lean);
        const skull=joint(torso,411,214,neck-sway*1.7*quiet);
        const angle=(rodAngle+sway*2)*rad;
        const localAngle=angle-lean*rad;
        const [a,b,nearHand]=reachGrip(torso,arms.near,gripX,gripY,localAngle);
        const [farA,farB,farHand]=reachGrip(torso,arms.far,gripX+spacing*Math.cos(localAngle),gripY+spacing*Math.sin(localAngle),localAngle);
        if(!reduced && previousPhase!=="strike"&&s.phase==="strike"&&!cine) {
            plume.v+=s.power==="heavy"?200:105;cape.v-=s.power==="heavy"?270:140;hem.v-=115;
        }
        previousPhase=s.phase;
        const leanRate=dt?clamp((lean-lastLean)/dt,-280,280):0; lastLean=lean;
        const inertia=clamp(velocity*.029,-30,35);
        const feathers=advanceSpring(plume,quiet*(leanRate*.14+inertia*.78+5*Math.sin(time*2.4)),dt,7.8,.49);
        const cloak=advanceSpring(cape,quiet*(-inertia*1.25-leanRate*.19-7*sway+2*Math.sin(time*1.8)),dt,7.1,.48);
        const skirt=advanceSpring(hem,quiet*(-inertia*.46-leanRate*.09-5*sway),dt,9.2,.53);
        const padX=.8*w,padY=.45*h;
        const ox=(w-667*scale)/2, oy=h-981*scale;
        ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
        const resolutionX=canvas.width/(2.9*w),resolutionY=canvas.height/(1.75*h);
        ctx.setTransform(resolutionX*scale,0,0,resolutionY*scale,(ox+padX)*resolutionX,(oy+padY)*resolutionY);
        const grip=point(nearHand,...arms.near.palm);
        const rodOpacity=1-clamp((cine?.y||0)/.11,0,1);
        if(rodOpacity>0) {
            ctx.save();ctx.globalAlpha=rodOpacity;ctx.lineCap="round";
            for(const [anchor,handle,width,color] of [
                [point(skull,403,210),221,2.2,"#5039247a"],
                [point(farHand,...arms.far.palm),734,1.6,"#593a255e"],
                [grip,86,1.65,"#563b286b"]
            ]) {
                ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
                ctx.moveTo(...anchor);ctx.lineTo(handle,1350);ctx.stroke();
            }
            ctx.restore();
        }
        fabric("cape",torso,cloak,time);
        for(const [i,leg] of legs.entries()) {
            const tuck=cine&&cine.y>0?clamp(cine.y/.18,0,1)*(i?80:125):0;
            const bones=legBones(leg,(cycle+.5*i)%1,walk,weight,rise,tuck);
            for(const [j,part] of ["Thigh","Shin","Foot"].entries())draw(leg.name+part,bones[j]);
        }
        draw("farArm",farA);
        draw("core",torso); fabric("skirt",joint(root,436,407,body*.57),skirt,time);
        const [su,sv,sw,sh]=pieces.staff;
        ctx.save();ctx.translate(...grip);ctx.rotate(angle);
        // Preserve both engraved ferrules. Lengthen only the red shaft.
        const capPixels=160,capLength=capPixels/density,height=34;
        ctx.drawImage(image,su,sv,capPixels,sh,-buttLength,-height/2,capLength,height);
        ctx.drawImage(image,su+capPixels,sv,sw-2*capPixels,sh,-buttLength+capLength,-height/2,staffLength-2*capLength,height);
        ctx.drawImage(image,su+sw-capPixels,sv,capPixels,sh,strikingLength-capLength,-height/2,capLength,height);
        ctx.restore();
        fabric("feathers",skull,feathers,time);draw("head",skull);
        draw("farFore",farB);draw("farHand",farHand);
        draw("nearArm",a);draw("nearFore",b);draw("nearHand",nearHand);
        const uv=([x,y])=>[(ox+x*scale)/w,(oy+y*scale)/h];
        const tip=[grip[0]+strikingLength*Math.cos(angle),grip[1]+strikingLength*Math.sin(angle)];
        const butt=[grip[0]-buttLength*Math.cos(angle),grip[1]-buttLength*Math.sin(angle)];
        if (!drawn) {
            drawn=true;
            container.classList.add("rig-ready");
        }
        return {grip:uv(grip),tip:uv(tip),butt:uv(butt)};
    }
    return render;
}
