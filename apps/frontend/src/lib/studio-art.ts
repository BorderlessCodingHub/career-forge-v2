/* The four machines of the Estúdio, drawn as SVG on a 640 × 480 sheet.
   `value` (1 to 4) lights the parts; `compact` closes the machine. */

const repeat = (n: number, draw: (i: number) => string) => Array.from({length:n}, (_, i) => draw(i)).join('');
const path = (d: string, fill: string, stroke = 'none', width = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line = (d: string, stroke: string, width?: number) => path(d, 'none', stroke, width);
const group = (transform: string, children: string) => `<g transform="${transform}">${children}</g>`;
const at = (x: number, y: number, children: string) => group(`translate(${x} ${y})`, children);
const disk = (x: number, y: number, r: number, fill: string, stroke = 'none', width = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const fade = (alpha: number, children: string) => `<g opacity="${alpha}">${children}</g>`;
const orbit = (n: number, draw: (i: number) => string) => repeat(n, i => group(`rotate(${360*i/n})`, draw(i)));
const slope = .45;
const plane = (x: number, y: number, children: string) => group(`matrix(1 ${slope} -1 ${slope} ${x} ${y})`, children);
const lavender = '#c4b5fd', pale = '#e9ddff', violet = '#7c3aed', teal = '#44d5ad', metal = '#bfb8d2';
const graphite = '#241f32', black = '#0b0a10', rim = '#776f8d';

type Surface = 'enamel' | 'side' | 'steel' | 'slate' | 'glass';
type Paint = ReturnType<typeof palette>;

// One palette for the four machines. The ids belong to one drawing on the page.
function palette(id: string) {
  const colors: Record<Surface, string[]> = {
    enamel:['#6940d5','#9f7bff','#d9cbff','#ab88ff','#7442da'],
    side:['#44208b','#7c3aed','#bba1ff','#352073','#8444ef'],
    steel:['#534d62','#a59eb6','#504960','#181522','#988fa9'],
    slate:['#211e2c','#3e374b','#15121d'],
    glass:['#145e53','#44d5ad','#21937b','#0b392f']
  };
  const defs = Object.entries(colors).map(([name, ramp]) =>
    `<linearGradient id="${id}-${name}">${ramp.map((color, i) =>
      `<stop offset="${i/(ramp.length-1)}" stop-color="${color}"/>`).join('')}</linearGradient>`
  ).join('');
  const refs = Object.keys(colors).map(key => [key, `url(#${id}-${key})`]);
  const paint = Object.fromEntries(refs) as Record<Surface, string>;
  return {defs, ...paint, trace:'#837b99', signal:lavender};
}

// A plate with four cut corners.
function plate(x: number, y: number, r: number, depth: number, surface: string, active = false, cut = 9) {
  const k = r-cut, h = k*slope, b = cut*slope;
  const edge = active ? pale : '#918aa8';
  return at(x,y,
    path(`M-${r} -${b}v${2*b}L-${cut} ${h}H${cut}L${r} ${b}v-${2*b}L${cut} -${h}H-${cut}Z`,surface,edge,1.15)+
    path(`M-${r} ${b}L-${cut} ${h}v${depth}L-${r} ${b+depth}Z`,active?'#7c3aed':'#383447',edge,.8)+
    path(`M${r} ${b}L${cut} ${h}v${depth}L${r} ${b+depth}Z`,active?'#4d249e':'#161320',edge,.8)+
    path(`M-${cut} ${h}h${2*cut}v${depth}h-${2*cut}Z`,active?lavender:'#5f5571',edge,.8)+
    path(`M-${r} -${b}v${2*b+depth}M${r} -${b}v${2*b+depth}`,edge,edge,1.45));
}

function bolt(x: number, y: number, radius = 5) {
  return at(x,y,disk(0,0,radius+1,black,rim,.8)+disk(0,0,radius-1,'#766b8b',metal,.7)+
    line(`M-${radius-2} 0h${radius*2-4}`,black,1.6));
}

function chassis(c: Paint, x: number, y: number, r: number, value: number) {
  const d = r-18;
  return plate(x,y+20,r-13,10,black,false,15) +
    plate(x,y+6,r,17,black,false,14) +
    plate(x,y,r,6,c.slate,false,14) +
    plane(x,y,orbit(4,()=>line(`M-${d/2-8} -${d/2}h${d-16}`,rim,1.25)+
      line(repeat(16,i=>`M${i*5-38} -${d/2-2}v6`),metal,1.8)+
      bolt(d/2-7,d/2-7,6))) +
    group(`matrix(1 ${slope} 0 1 ${x-r} ${y+6})`,
      path(`M22 2h${d-36}v13H22Z`,black,rim,.7)+
      repeat(4,i=>disk(34+i*15,8.5,3.6,i<value?lavender:rim))+
      line(`M95 8.5H${d-21}`,'#39324b',5)+line(`M95 8.5h${(d-116)*value/4}`,lavender,4)) +
    group(`matrix(1 -${slope} 0 1 ${x} ${y+r*slope+6})`,
      line(repeat(Math.floor((r-50)/5),i=>`M${24+i*5} 2v12`),'#423953',2.8));
}

function register(x: number, y: number, color: string) {
  return at(x,y,line('M-6 0H6M0 -6V6',color,1)+disk(0,0,1.5,color));
}

// Vector search. Each document holds one rank under the lens.
function retrieval(c: Paint, value: number, compact: boolean) {
  const spacing = compact?17:45;
  const baseY = compact?293:333, upper = baseY-29-spacing*3;
  function sheet(rank: number) {
    const y=upper+rank*spacing, lit=rank<value;
    const e=lit?pale:'#968eae', accents=lit?lavender:rim;
    const ink=lit?'#231840':'#aca4bf';
    const doc = path('M-78 -102H44L78 -68V102H-78Z',lit?c.enamel:c.slate,e,1.2)+
      path('M44 -102V-68H78Z',lit?'#efebff':metal,ink,1)+
      line('M-64 -86h70',ink,9)+line('M-64 -74h49',ink,2.8)+
      line('M-64 -54H64',ink,1)+
      line(repeat(5,i=>`M-64 ${-38+i*10}h${[128,103,117,76,103][i]}`),ink,3.5)+
      path('M-65 16H64V36H-65Z',ink)+
      line('M-58 26h93',lit?pale:black,4)+
      line('M-64 49H64M-64 59H18',ink,3)+
      line(repeat(18,i=>`M${-64+i*3.2} 77v13`),ink,1.4)+
      line('M-64 77v13M-52 77v13M-32 77v13M-23 77v13',ink,3)+
      line(repeat(rank+1,i=>`M${62-i*9} 75v14`),ink,5);
    const pcb = plane(320,y,
      line('M-103 -78V78M103 -78V78',accents,1.5)+
      orbit(2,()=>bolt(-96,-93)+bolt(-96,93)+
        line(repeat(11,i=>`M-101 ${i*12-53}h10l6 -6h7`),accents,1.3)) + doc);
    const guide=lit?c.signal:c.trace;
    return plate(320,y,212,8,lit?'#38206f':c.slate,lit,8)+
      group(`matrix(1 -.45 0 1 320 ${y+95.4})`,line(repeat(19,i=>`M${i*5+23} 1v6`),e,2.1))+
      group(`matrix(1 .45 0 1 108 ${y})`,line('M31 4h29M65 4h7',black,3.4))+
      pcb+
      line(`M108 ${y+5}H80l-16 -16H20`,guide,1.3)+disk(103,y+5,3,guide)+
      line(repeat(rank+1,i=>`M${19+i*7} ${y-16}v10`),guide,3.2)+
      line(`M532 ${y+5}h26l16 16h40`,guide,1.1)+disk(536,y+5,2.5,guide)+disk(614,y+21,3,guide);
  }
  const lensY = upper-(compact?88:104);
  const beam = at(320,lensY,
    fade(.13,path('M-75 15H75L90 89L39 130H-91Z',lavender))+
    fade(.32,line('M-71 17L-93 131M71 17L90 89M-63 23L-85 128M63 23L83 91',lavender,1))+
    fade(.23,line(repeat(22,i=>`M${i*6-63} 26L${i*8-92} ${129-i*1.6}`),pale,1)));
  const lens = at(320,lensY,
    path('M-117 0v18a117 51 0 0 0 234 0V0Z',c.steel,metal,1)+
    line(repeat(49,i=>{
      const a=Math.PI*(i+1)/50;
      return `M${(117*Math.cos(a)).toFixed(2)} ${(51*Math.sin(a)+2).toFixed(2)}v13`;
    }),black,1.5)+
    path('M-116 13v6a116 51 0 0 0 232 0v-6a116 51 0 0 1 -232 0Z',c.side,lavender)+
    group('scale(1 .435)',
      disk(0,0,117,black,metal,3)+disk(0,0,109,c.enamel,pale,2)+
      disk(0,0,96,graphite,black,3)+disk(0,0,76,c.steel,metal,1.5)+
      orbit(8,()=>bolt(0,-102,4))+
      orbit(8,()=>line(repeat(6,i=>`M${i*7-18} -89v7`),metal,2.2))+
      disk(0,0,68,'#151220',black,3)+
      orbit(8,()=>path('M-67 0Q-67 -27 -45 -48L-12 -32L-34 -13Z','#3e374d',black,1.4))+
      disk(0,0,37,black,metal,2)+disk(0,0,29,c.glass,teal,3)+disk(0,0,21,black,'#b4f8e5',2)+
      line('M-25 0h50M0 -25v50',teal,2.2)+disk(0,0,6,'#b4f8e5')));
  return chassis(c,320,baseY,252,value)+
    repeat(4,i=>sheet(3-i))+
    line(`M138 ${upper-29}v-24l39 -39h53M512 ${upper-33}v-18l-41 -41h-49`,c.trace,1)+
    register(138,upper-29,c.trace)+register(512,upper-33,c.trace)+
    (compact?'':beam)+lens+
    at(320,lensY,repeat(2,i=>group(`scale(${i?-1:1} 1)`,
      line('M118 7h61l35 -35h44',c.trace,1.2)+disk(118,7,2.7,c.signal)+register(258,-28,c.trace))));
}

// Agents. A bus joins four tools to the processor.
function agents(c: Paint, value: number, compact: boolean) {
  const pitch = compact?164:208, rise=compact?95:134;
  const tools = [
    line('M-24 -22h48v44h-48ZM-24 -8h48M-15 3l7 5 -7 5M-1 13h13',black,4),
    disk(-6,-6,17,'none',black,5)+line('M6 6l19 19',black,6),
    line('M-23 -21h46v42h-46ZM-23 -7h46M-23 6h46M-7 -21v42',black,4),
    line('M-22 -19h45v38h-45ZM-22 -19L0 3l23 -22',black,4)
  ];
  function terminal(n: number, lit: boolean) {
    const color=lit?lavender:rim, face=lit?c.enamel:metal;
    const y=compact?-8:-23;
    return plate(0,13,95,16,c.slate) +
      plane(0,13,orbit(4,()=>bolt(38,38)))+
      plate(0,3,81,12,black,lit)+
      plate(0,y,71,13,face,lit)+
      plane(0,y,line('M-29 -29H29V29H-29Z',lit?violet:'#585069',1.1)+tools[n])+
      group('matrix(1 -.45 0 1 0 56)',line(repeat(7,i=>`M${i*7+19} 3v9`),metal,2.8))+
      group('matrix(1 .45 0 1 -95 13)',line('M18 8H77',black,8)+
        line(repeat(n+1,i=>`M${i*11+23} 8h7`),color,3.5));
  }
  const links = repeat(4,i=>{
    const left=i===0||i===3, back=i<2;
    const dx=left?-1:1, dy=back?-1:1;
    const y=230+dy*rise;
    const color = i<value?c.signal:c.trace;
    const route=`M${pitch} ${y+31}v${dy*-47}l-48 ${dy*-23}h-43l-30 ${dy*-15}`;
    return group(`translate(320 0) scale(${dx} 1)`,
      line(route,black,15)+line(route,color,12)+line(route,black,9)+
      line(route,color,3)+disk(pitch,y+31-dy*47,5,black,color,2)+
      line(`M${pitch} ${y}h55l30 ${dy*-24}v${dy*-55}l-11 ${dy*-11}`,color)+
      register(pitch+74,y-dy*90,color));
  });
  const devices=repeat(4,i=>at(
    320+(i===0||i===3?-pitch:pitch),230+(i<2?-rise:rise),terminal(i,i<value)));
  const top=compact?203:147;
  const gap=compact?23:41;
  const board = (y: number, lit: boolean) => plate(320,y,125,10,lit?'#3f2779':c.slate,lit)+
    plane(320,y,orbit(4,()=>bolt(-51,-50,5)+
      line(repeat(9,i=>`M${i*9-36} -57v10l5 5v13`),lit?lavender:metal,1.5))+
      path('M-27 -27h54v54h-54Z',black,lit?lavender:metal,1.5));
  const hub = chassis(c,320,top+gap*3+8,149,value)+
    board(top+gap*2,false)+board(top+gap,true)+
    plate(320,top,126,24,c.enamel,true)+
    plane(320,top,orbit(4,()=>bolt(-50,-50,5)+
      line(repeat(9,i=>`M${i*9-36} -56v10`),'#452581',2))+
      path('M-39 -39h78v78h-78Z',black,pale,2)+
      line('M0 -23L24 16H-24ZM0 -23V2l24 14M0 2l-24 14',lavender,3.5)+
      disk(0,-23,7,black,lavender,3)+disk(24,16,7,black,lavender,3)+
      disk(-24,16,7,black,lavender,3)+disk(0,2,6,pale))+
    group(`matrix(1 -.45 0 1 320 ${top+56.7})`,
      line(repeat(18,i=>`M${17+i*5.3} 3v17`),'#271649',2.1))+
    group(`matrix(1 .45 0 1 194 ${top})`,
      line('M18 11h90',black,11)+
      repeat(4,i=>line(`M${23+i*21} 11h16`,i<value?pale:rim,4)));
  return repeat(2,i=>group(`translate(320 0) scale(${i?1:-1} 1)`,
      line(`M0 24h68l23 23h${pitch-90}v${201-rise}M0 447h70l28 -28h${pitch-99}v${rise-180}`,c.trace)+
      register(68,24,c.trace)+register(70,447,c.trace)))+
    links+hub+devices;
}

// Evaluation. A gauge with a threshold and four test channels.
function evaluation(c: Paint, value: number, compact: boolean) {
  const rise=.36, reach=.44;
  const face = (x: number, y: number, children: string) => group(`matrix(1 ${rise} 0 1 ${x} ${y})`,children);
  const shell = (x: number, y: number, depth: number, trim: boolean, details = '') =>
    at(x,y,path(`M0 0l${depth} -${depth*reach}l352 126.72l-${depth} ${depth*reach}Z`,
      trim?c.enamel:c.slate,trim?pale:metal,1.3)+
    path(`M352 126.72l${depth} -${depth*reach}v228l-${depth} ${depth*reach}Z`,
      trim?'#6231ce':graphite,trim?lavender:metal,1.4)+
    face(0,0,path('M0 0h352v228H0Z',trim?'#8952ed':black,metal,1)+details));
  const gauge = at(118,129,
    path('M-91 11V-8a91 91 0 1 1 182 0V11Z',c.slate,metal)+
    path('M-83 3a83 83 0 0 1 166 0H-83Z','#110f17',rim)+
    path('M-77 0a77 77 0 0 1 154 0H-77Z',c.enamel,pale)+
    path('M-67 0a67 67 0 0 1 134 0H-67Z',black)+
    repeat(37,i=>group(`rotate(${-90+i*5})`,line(`M0 -64v${i%6===0?12:5}`,metal,i%6===0?2.8:1)))+
    repeat(4,i=>group(`rotate(${-63+i*42})`,disk(0,-42,3.2,i<value?lavender:rim)))+
    group(`rotate(${-63+(value-1)*42})`,path('M-4 7L0 -81L4 7Z',pale,lavender,1.6))+
    disk(0,0,15,c.steel,metal,1)+disk(0,0,10,black,lavender,1.5)+disk(0,0,4,lavender));
  const meters = at(226,28,
    path('M0 0h98v122H0Z',black,metal)+
    repeat(4,i=>at(i*21+11,12,
      line(repeat(12,k=>`M0 ${k*7}h13`),rim,4.5)+
      line(repeat([8,4,11,6][i],k=>`M0 ${77-k*7}h13`),i<value?lavender:metal,4.5)+
      disk(6,95,4,i<value?lavender:rim)))+
    line(`M-5 ${99-value*20}h108`,pale,2));
  const knobs = repeat(2,i=>at(242+i*55,185,
    disk(0,0,23,black,metal)+orbit(20,()=>line('M0 -22v4',metal,1.3))+
    disk(0,0,16,c.steel,metal)+disk(0,0,13,graphite,black)+
    group(`rotate(${value*28-i*120})`,line('M0 -12v11',lavender,2.7))));
  const panel=path('M0 0h352v228H0Z',c.slate,metal,1.1)+
    path('M7 7h338v214H7Z','#221f2e','#817991')+
    repeat(4,i=>bolt(i%2?335:17,i>1?211:17,6))+gauge+meters+knobs+
    path('M31 163h171v41H31Z',black,rim)+
    repeat(4,i=>at(56+i*40,183,
      disk(0,0,13,i<value?c.enamel:c.steel,i<value?pale:metal)+
      disk(0,0,8,'#17141f',black)+disk(0,0,4,black,rim)));
  const top=compact?19:52;
  const bus = repeat(3,i=>at(19*i,0,
    line('M14 122h44l34 -34',i===1?c.signal:c.trace,1.4)+disk(14,122,3,i===1?c.signal:c.trace)))+
    line('M543 188h35l25 -25h21M546 346h48l24 24',c.trace)+
    register(624,163,c.trace)+register(618,370,c.trace);
  const frameX=compact?80:61;
  return bus+at(frameX,95,
    shell(top,-top*reach,108,false)+
    group(`matrix(1 ${rise} 1 ${-reach} ${top} ${-top*reach})`,
      line(repeat(24,i=>`M${33+i*8} 20v66`),black,5.5)+
      line(repeat(24,i=>`M${30+i*8} 20v66`),rim,1.4)+
      path('M250 20h79v66H250Z',black,metal)+
      line('M265 65h9m6 0h34M265 53h48M265 41h33',lavender,4.6))+
    group(`matrix(1 -${reach} 0 1 ${top+352} ${126.72-top*reach})`,
      line('M7 9h94v210H7Z',rim)+repeat(4,i=>bolt(i%2?91:17,i>1?207:20,5))+
      line(repeat(16,i=>`M20 ${38+i*8}h68`),black,5)+
      line(repeat(16,i=>`M20 ${40+i*8}h68`),'#5d536e',1)+
      path('M25 179h58v17H25Z',black,rim)+line('M30 188h18M53 188h4',lavender,3))+
    shell(top-9,-(top-9)*reach,9,true)+
    (compact?'':repeat(2,i=>at(343*i,123.48*i,
      repeat(2,k=>at(0,215*k+6,path('M0 0l46 -20v7L0 7Z',c.steel,metal)))))+
      face(top-9,-(top-9)*reach,line('M9 9H342V219H9Z',rim,6)))+
    shell(0,0,12,false,panel));
}

// Training. Layers of neurons, seen from the input.
function network(c: Paint, value: number, compact: boolean) {
  const step=compact?94:143, x0=(640-3*step-146)/2, y0=compact?120:161;
  const face = (x: number, y: number, children: string) => group(`matrix(1 .41 0 1 ${x} ${y})`,children);
  const nodes = [
    [[40,40],[101,40],[40,100],[101,100],[40,160],[101,160]],
    [[35,57],[70,35],[105,57],[35,143],[70,165],[105,143],[70,100]],
    [[40,40],[101,40],[40,100],[101,100],[40,160],[101,160]],
    [[70,40],[70,100],[70,160]]
  ];
  function planeAt(i: number) {
    const x=x0+step*i, y=y0-step*i*.33;
    const lit=i<value, stroke=lit?pale:metal, trace=lit?lavender:'#8981a0';
    const dark=lit?'#6745bc':graphite;
    const frame='M12 0H130L141 11V189L130 200H12L0 188V12Z';
    const etched = line(repeat(5,j=>`M${29+j*21} 17v166M14 ${28+36*j}h113`),
      lit?'#7954d0':'#534c65',.8)+
      line('M17 27v-10h10M124 27v-10h-10M17 173v10h10M124 173v10h-10',stroke,2)+
      line(nodes[i].map(([a,b])=>`M${a} ${b}h${a<70?-18:18}v${b>100?17:-17}`).join(''),trace,.95);
    const borders=path('M12 0l11 -5h118l11 11v178l-11 5V11L130 0Z',
      lit?c.side:c.steel,stroke,.9)+
      path('M141 11l11 -5M130 0l11 -5',trace,stroke,.7)+
      path(frame,'none',black,8)+path(frame,'none',stroke,5)+
      path(frame,'none',dark,3.1)+
      line('M6 68v65M135 68v65',trace,2.6)+
      line(repeat(8,k=>`M144 ${68+k*8}l6 -3`),black,3.8);
    const glass=fade(.8,path(frame,lit?'#312052':'#221f30'))+
      fade(.07,path('M7 93L91 6H126L7 133ZM36 195L135 92V119L60 195Z',metal));
    const mount=path('M-13 193l19 -14h125l18 11v22L136 225H-13Z',black,metal)+
      path('M-13 193h149v32H-13Z',c.slate,metal)+
      path('M136 193l13 -7v33l-13 6Z',dark,stroke)+
      line('M-5 200h130',trace,2)+
      line(repeat(12,j=>`M${47+j*6} 206v13`),rim,3)+
      line(repeat(i+1,k=>`M${-3+k*9} 213h5`),trace,7);
    const core = nodes[i].map(([a,b])=>at(a,b,
      disk(0,0,13,black,trace,1.3)+disk(0,0,9,lit?c.enamel:c.steel,stroke)+
      disk(-2,-2,3,lit?pale:'#f4f2f8'))).join('');
    const cables = i===3?'':nodes[i].map(([a,b],k)=>{
      const next=nodes[i+1], dest=[next[k%next.length],next[(k+2)%next.length]];
      return line(dest.map(([u,v])=>
        `M${a} ${b+a*.41}l${step+u-a} ${v-b+(u-a)*.41-step*.33}`).join(''),trace,1.25);
    }).join('');
    return at(x,y,face(0,0,glass+etched)+fade(.78,cables)+face(0,0,borders+core+mount));
  }
  const rack = at(x0-13,y0+193,
    group('matrix(1 -.33 0 1 0 0)',repeat(2,i=>at(i*147,i*109,
      path(`M0 0h${3*step+24}v18H0Z`,c.steel,metal)+
      line(`M0 8h${3*step+24}`,black,7)+line(`M0 8h${3*step+24}`,lavender,1.8)))));
  const wires=repeat(3,i=>line(`M19 ${65+i*9}h${81-i*10}l40 40h${x0+step-115}v95`,i===1?c.signal:c.trace,1)+
    disk(19,65+i*9,2.2,i===1?c.signal:c.trace))+
    repeat(3,i=>line(`M${x0+3*step+48+i*15} ${y0-3*step*.33+239}v${65-i*12}l33 33h46`,i===1?c.signal:c.trace,1)+
      register(x0+3*step+127+i*15,y0-3*step*.33+337-i*12,i===1?c.signal:c.trace));
  return wires+rack+repeat(4,i=>planeAt(3-i));
}

const MACHINES = {
  'rag-engineer': retrieval,
  'agent-engineer': agents,
  'llm-evals': evaluation,
  'fine-tuning': network,
};

export type Machine = keyof typeof MACHINES;

export function machineOf(goalId?: string | null): Machine {
  return goalId && goalId in MACHINES ? (goalId as Machine) : 'rag-engineer';
}

/** The inside of an `<svg viewBox="0 0 640 480">`. `id` prefixes its gradients. */
export function drawMachine(machine: Machine, id: string, value: number, compact: boolean): string {
  const paint = palette(id);
  return `<defs>${paint.defs}</defs>${MACHINES[machine](paint, value, compact)}`;
}
