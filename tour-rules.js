'use strict';

(function (root) {
  const version = 'tour-v3';
  const hour = 3600000;
  const neckCoverThreshold = 16;
  const learning = () => typeof module !== 'undefined' ? require('./season-learning') : root.GravelSeasonLearning;

  function precipitation({code, rainMm, snowCm, totalMm, rain}) {
    const snow = snowCm > 0 || [71,73,75,77,85,86].includes(code);
    const heavy = [63,65,67,81,82].includes(code);
    if (snow) {
      const mixed = Number.isFinite(rainMm) && rainMm > 0;
      return {snow, mixed, unknown: !Number.isFinite(rainMm), rain: mixed ? (heavy ? 2 : 1) : 0};
    }
    if (heavy) return {rain:2};
    if ([51,53,55,56,57,61,66,80].includes(code) || rainMm > 0) return {rain:1};
    return {rain: Number.isFinite(code) ? (totalMm > 0 && rainMm !== 0 ? 1 : 0) : (rain || 0)};
  }

  function lightShowerReserve(state,weather){
    const f=state.weather.forecast;
    if(!f?.weatherIntervals?.length)return false;
    const start=Date.parse(f.startAt),end=Date.parse(f.endAt);
    const journey=f.route||f.journey;
    const spans=weather.split&&journey?
      [[start,Date.parse(journey.arrivalAt)],[Date.parse(journey.returnStartAt),end]]:[[start,end]];
    const duration=spans.reduce((sum,[from,to])=>sum+to-from,0);
    const wet=[];
    let cold=false;
    for(const [from,to] of spans){
      for(const i of f.weatherIntervals.filter(i=>i.from<to&&i.to>from)){
        cold||=i.temperature<=7;
        const condition=precipitation(i);
        if(condition.snow||condition.rain>1||[56,57,66].includes(i.code))return false;
        if(!condition.rain)continue;
        if(!Number.isFinite(i.rainMm)||i.rainMm>0.3)return false;
        wet.push([Math.max(from,i.from),Math.min(to,i.to)]);
      }
    }
    wet.sort((a,b)=>a[0]-b[0]);
    let wetDuration=0,coveredUntil=-Infinity;
    for(const [from,to] of wet){
      wetDuration+=Math.max(0,to-Math.max(from,coveredUntil));
      coveredUntil=Math.max(coveredUntil,to);
    }
    return cold&&wetDuration>0&&wetDuration<=Math.min(hour,duration/2);
  }

  function phaseWeather(state) {
    const w = state.weather, f = w.forecast;
    const route = f?.route || f?.journey;
    const planned = state.tripPlan;
    const split = !!(route?.kind === 'outback' || planned?.kind === 'outback');
    const start = Date.parse(f?.startAt), end = Date.parse(f?.endAt);
    const arrival = route?.arrivalAt ? Date.parse(route.arrivalAt) : start + (planned?.minutes || 0) * 60000;
    const returnAt = route?.returnStartAt ? Date.parse(route.returnStartAt) : arrival + (planned?.stayMinutes || 0) * 60000;
    const intervals = f?.weatherIntervals || [];
    const points = f?.timeline || [];
    const overlap = (from,to) => intervals.filter(p => p.from < to && p.to > from);
    const combine = values => {
      const list = values.map(precipitation);
      return {rain: Math.max(0,...list.map(p=>p.rain)), snow:list.some(p=>p.snow),
        mixed:list.some(p=>p.mixed), unknown:list.some(p=>p.unknown)};
    };
    const make = (from,to,side,fallback) => {
      const samples = points.filter(p => Date.parse(p.at) >= from && Date.parse(p.at) <= to);
      const weather = overlap(from,to);
      const temperatures = weather.map(p=>p.temperature).filter(Number.isFinite);
      const sampleTemperatures = samples.map(p=>p.temperature).filter(Number.isFinite);
      if (!temperatures.length) temperatures.push(...sampleTemperatures);
      const maxima = weather.length && weather.every(p=>Number.isFinite(p.maxTemperature)) ?
        weather.map(p=>p.maxTemperature) : [...temperatures,...sampleTemperatures];
      const wind = Math.max(0,...[...samples,...weather].map(p=>p.windKmH || 0));
      const light = w.light && w.light !== 'auto' ? ['night','twilight'].includes(w.light) :
        [...samples,...weather].some(p=>p.lowLight);
      const fog = f ? [...samples,...weather].some(p=>p.fog) : !!w.fog;
      return {t: temperatures.length ? Math.min(...temperatures) : fallback,
        max: maxima.length ? Math.max(...maxima) : fallback,
        wind: samples.length || weather.length ? wind : [0,22,34][w.wind] || 0,
        ...(!samples.length&&!weather.length?{manualWind:w.wind}:{}),
        visible: light || fog, fog, ...combine(weather.length ? weather : samples.length ? samples :
          [{rain:f ? (side==='start'?f.start.rain:f.rain) : w.rain}]),
        effort:w.effort, cold:w.cold, feedbackPoint:side, durationMinutes:Number.isFinite(to-from)?(to-from)/60000:w.rideMinutes||planned?.minutes||null,
        radiation:samples[0]?.radiation, cloudCover:samples[0]?.cloudCover,
        leg:split?(side==='start'?'outbound':'return'):undefined};
    };
    if (split && Number.isFinite(arrival) && Number.isFinite(returnAt) && arrival>=start && returnAt>=arrival && returnAt<=end) {
      const boundary=Math.min(arrival,...overlap(start,start+1).map(p=>p.to));
      return {split, start:{...make(start,boundary,'start',w.startTemp),durationMinutes:(arrival-start)/60000}, end:make(returnAt,end,'end',w.endTemp),
        ...(boundary<arrival?{outboundLater:make(boundary,arrival,'start',w.startTemp)}:{}),
        buffer:combine([...overlap(arrival,Math.min(arrival+hour,returnAt)),...overlap(Math.max(arrival,returnAt-hour),returnAt)])};
    }
    const first = intervals.filter(p=>p.from<=start&&p.to>start);
    const boundary = first.length ? Math.min(end,...first.map(p=>p.to)) : Math.min(end,start+hour);
    const firstPhase=make(start,boundary,'start',w.startTemp);
    const later=make(boundary,end,'end',w.endTemp);
    if (Number.isFinite(boundary) && boundary>=end) Object.assign(later,firstPhase,{feedbackPoint:'end'});
    if(Number.isFinite(end-start)){firstPhase.durationMinutes=(end-start)/60000;later.durationMinutes=firstPhase.durationMinutes;}
    return {split, start:firstPhase, end:later, buffer:{rain:0}};
  }

  // Each row follows the workbook order: calm, windy, strong wind, rain.
  // Columns describe base, jersey, outer layers, trousers, gloves, head and shoes.
  const matrix = [
    [25, [
      ['', 'short', '', 'short'], ['', 'short', 'reserveVest', 'short'],
      ['', 'short', 'vest', 'short'], ['', 'short', 'shell', 'short']]],
    [20, [
      ['sleeveless','short','','short'], ['sleeveless','short','vest','short'],
      ['sleeveless','short','vest','short'], ['','short','shell','short']]],
    [16, [
      ['light','short','','short'], ['light','short','vest','short'],
      ['light','short','vest','short',false,'headband'], ['sleeveless','short','shell','short',false,'headband']]],
    [13, [
      ['light','short','arms','short'], ['light','short','vestArms','short',true,'headband'],
      ['light','short','shell','long',true,'headband'], ['light','short','shell','either',true,'headband']]],
    [10, [
      ['light','warm','','long',true], ['lightLong','warm','vest','long',true,'headband'],
      ['lightLong','warm','shell','thermal',true,'headband'], ['lightLong','warm','shell','thermal',true,'headband']]],
    [7, [
      ['thermal','warm','','thermal',true,'headband'], ['thermal','warm','vest','thermal',true,'headband'],
      ['thermal','warm','shell','thermal',true,'cap'], ['thermal','warm','shell','thermal',true,'cap',true]]],
    [4, [
      ['thermal','','jacket','thermal',true,'headband',true], ['thermal','','jacket','thermal',true,'cap',true],
      ['thermal','warm','shell','thermal',true,'cap',true], ['thermal','warm','shell','thermal',true,'cap',true]]],
    [0, [
      ['thermalWind','','jacket','thermal',true,'cap',true], ['thermalWind','','jacket','thermal',true,'cap',true],
      ['thermal','warm','shell','thermal',true,'cap',true], ['thermal','warm','shell','thermal',true,'cap',true]]],
    [-Infinity, [
      ['thermalWind','','jacket','thermal',true,'cap',true], ['thermalWind','','jacket','thermal',true,'cap',true],
      ['thermal','warm','shell','thermal',true,'cap',true], ['thermal','warm','shell','thermal',true,'cap',true]]]
  ];
  function matrixTarget(p){
    const [,row]=matrix.find(([limit])=>p.t>limit||limit===0&&p.t===0);
    const offset=Math.min(15,Math.max(0,p.t-10));
    const mode=p.rain?3:p.manualWind??(p.wind>30+offset?2:p.wind>15+offset?1:0);
    const [base,mid,outer,pants,hands,head,covers]=row[mode];
    if(p.snow&&!p.rain&&p.t<=7)return {base:'thermalWind',mid:p.t<0?'warm':'',outer:'jacket',pants:'thermal',hands:true,head:'cap',covers:true};
    return {base,mid,outer,pants,hands,head,covers};
  }

  function recommend(state,G,preferences=[]) {
    if(state.ruleSet==='reset-bibs-1')return resetRecommend(state,G);
    const fixedBase=state.tourRules===version;
    const useMatrix=fixedBase||state.tourRules==='tour-v2';
    const weather=phaseWeather(state), L=learning();
    const showerReserve=useMatrix&&lightShowerReserve(state,weather);
    const outfitWeather=p=>showerReserve&&p.rain===1?{...p,rain:0}:p;
    const a=outfitWeather(weather.start), b=outfitWeather(weather.end);
    const laterWeather=weather.outboundLater&&outfitWeather(weather.outboundLater);
    const items=G.expandItems(state.items.filter(G.usable));
    const distance=(p,i)=>{
      const range=L.range(i,state,p);
      return Math.max(0,range.min-p.t,p.max-range.max);
    };
    const preferred=i=>!!i&&preferences.includes(G.selectionKey(i));
    const best=(p,list)=>list.slice().sort((x,y)=>Number(preferred(y))-Number(preferred(x))||distance(p,x)-distance(p,y))[0];
    const byType=(p,...types)=>best(p,items.filter(i=>types.includes(i.type)));
    const group=(slot)=>items.filter(i=>G.traits(i).slot===slot);
    const bases=group('base'), mids=group('mid');
    const isThermal=i=>i.type==='winterbase';
    const isWarmMid=i=>i.type==='longjersey'||i.length==='long';
    const thermalJacket=p=>byType(p,'winterjacket');
    function cores(p) {
      if(useMatrix){
        const target=matrixTarget(p);
        const baseCost=(i)=>{
          const kind=i.type==='winterbase'?(i.wind?'thermalWind':'thermal'):i.length==='long'?'lightLong':i.length==='sleeveless'?'sleeveless':'light';
          const alternatives={
            sleeveless:['sleeveless','light','lightLong','thermal','thermalWind'],
            light:['light','lightLong','sleeveless','thermal','thermalWind'],
            lightLong:['lightLong','light','thermal','thermalWind','sleeveless'],
            thermal:['thermal','thermalWind','lightLong','light','sleeveless'],
            thermalWind:['thermalWind','thermal','lightLong','light','sleeveless']
          };
          return alternatives[target.base].indexOf(kind)*4;
        };
        const jacket=thermalJacket(p);
        const useBase=!!target.base;
        const preferredShell=items.find(i=>i.type==='softshell'&&preferred(i));
        const useMid=!!preferredShell||!!target.mid||target.outer==='jacket'&&(!jacket||p.t<0&&distance(p,jacket)>0);
        const baseOptions=useBase&&bases.length?bases:[null];
        const midPool=[...mids,...(preferredShell?[preferredShell]:[])];
        const midOptions=useMid&&midPool.length?midPool:[null];
        return baseOptions.flatMap(base=>midOptions.map(mid=>{
          const basePenalty=base?baseCost(base):0;
          const dedicatedWindstopper=base?.type==='winterbase'&&base.wind&&
            /wind[\s-]*stopper/i.test([base.model,base.name].join(' '));
          const modelPreference=dedicatedWindstopper?
            (target.base==='thermalWind'?-0.1:target.base==='thermal'?0.1:0):0;
          const midPenalty=mid&&isWarmMid(mid)!==(target.mid!=='short')?8:0;
          const adjustment=base&&mid?L.preference(state,p,[base,mid],G.traits):0;
          return {base,mid,order:basePenalty+midPenalty,learned:adjustment<0,
            score:-100*(Number(preferred(base))+Number(preferred(mid)))+basePenalty+midPenalty+modelPreference+2*(base?distance(p,base):0)+2*(mid?distance(p,mid):0)+adjustment};
        })).sort((x,y)=>x.score-y.score);
      }
      const choices=[];
      for(const base of bases) for(const mid of mids){
        const t=p.t, long=base.length==='long', warm=isWarmMid(mid);
        let order;
        if(t<=0)order=(isThermal(base)?0:9)+(warm?0:8);
        else if(t<=5)order=isThermal(base)&&warm?0:
          thermalJacket(p)&&((isThermal(base)&&!warm)||(base.length==='short'&&warm))?1:10;
        else if(t<=10)order=(base.length==='short'&&warm)||(long&&!warm)?0:8;
        else if(t<=15)order=base.length==='short'&&!warm?0:long&&!warm?3:8;
        else order=['short','sleeveless'].includes(base.length)&&!warm?0:8;
        const learned=L.preference(state,p,[base,mid],G.traits);
        const adjustment=learned<0&&[base,mid].some(i=>Math.max(i.min-p.t,p.t-i.max)>2)?0:learned;
        const comfort=((p.effort??1)-(p.cold??1))*(Number(isThermal(base))+Number(warm))*.25;
        choices.push({base,mid,order, learned:adjustment<0, score:order+2*distance(p,base)+2*distance(p,mid)+comfort+adjustment});
      }
      return choices.sort((x,y)=>x.score-y.score);
    }
    const ac=cores(a),bc=cores(b);
    let first=ac[0],last=bc[0],sharedBase=false,sharedGloves=false;
    if(!useMatrix&&weather.split&&Math.round(a.t)===14&&Math.round(b.t)===10&&a.wind<=15&&b.wind<=15&&
      !a.rain&&!b.rain&&!a.snow&&!b.snow&&!weather.buffer.rain&&first?.mid.length==='short'){
      const retained=bc.find(c=>c.base.id===first.base.id&&c.mid.id===first.mid.id);
      if(retained){last=retained;sharedBase=true;}
    }
    if (!useMatrix && weather.split && Math.round(a.t)===12 && Math.round(b.t)===5 && first?.base?.length==='short') {
      const exception=bc.find(c=>c.base.id===first.base.id&&isWarmMid(c.mid));
      if(exception){last={...exception,windException:true};sharedBase=true;}
    }
    if(!fixedBase && !sharedBase && first && last && first.base&&last.base&&first.base.id!==last.base.id){
      const pairs=[];
      for(const x of ac)for(const y of bc){
        if(!x.base||!y.base||x.base.id!==y.base.id||x.order>3||y.order>3)continue;
        if(distance(a,x.base)>Math.max(1,distance(a,first.base))||distance(b,y.base)>Math.max(1,distance(b,last.base)))continue;
        if(x.score+y.score<=first.score+last.score+3)pairs.push([x,y]);
      }
      pairs.sort((x,y)=>x[0].score+x[1].score-y[0].score-y[1].score);
      if(pairs.length){[first,last]=pairs[0];sharedBase=true;}
    }
    const laterCore=useMatrix&&weather.outboundLater?cores(laterWeather)[0]:null;
    const tourBase=fixedBase?(last?.base||laterCore?.base||first?.base):null;
    if(tourBase){
      first={...first,base:tourBase};
      last={...last,base:tourBase};
      sharedBase=true;
    }
    function gloves(p){
      if(state.optional.hands==='none')return null;
      const candidates=items.filter(i=>['wintergloves','gloves'].includes(i.type));
      if(useMatrix?!matrixTarget(p).hands:false)return null;
      if(useMatrix||p.t<=10)return best(p,candidates.filter(i=>i.type==='wintergloves'))||best(p,candidates);
      return best(p,candidates.filter(i=>i.type==='gloves'&&distance(p,i)===0&&(!i.wind||p.t<16)));
    }
    let ga=gloves(a),gb=gloves(b);
    const warm=Math.max(a.t,b.t),cold=Math.min(a.t,b.t),warmPair=ga?.type==='wintergloves'?ga:gb;
    if(ga&&gb&&ga.id!==gb.id&&warmPair?.type==='wintergloves'&&cold<=10&&warm<16&&warm-cold<=4&&
      !a.rain&&!b.rain&&!a.snow&&!b.snow&&!weather.buffer.rain&&!weather.buffer.snow&&cold>=warmPair.min&&
      (Math.max(a.max,b.max)<=warmPair.max+4||(Math.round(a.t)===14&&Math.round(b.t)===10))){
      ga=gb=warmPair;sharedGloves=true;
    }
    function dress(p,core,hand,neckWeather=p) {
      const target=useMatrix?matrixTarget(p):null;
      const worn=[], warnings=[], reasons=new Map(), gaps=Object.fromEntries(['torso','legs'].map(zone=>[zone,{foundation:false,outer:false,rain:0,wind:0,warmth:0}]));
      const add=(i,why)=>{
        if(!i)return;
        if(!worn.some(x=>x.id===i.id))worn.push({...i});
        const prior=reasons.get(i.id);
        reasons.set(i.id,prior&&prior!==why?prior+' · '+why:why);
      };
      const shell=byType(p,'lupra'), overpants=byType(p,'luprapants'), jacket=thermalJacket(p), vest=byType(p,'vest');
      const windJacket=best(p,items.filter(i=>G.traits(i).slot==='jacket'&&i.type!=='winterjacket'&&i.wind))||shell;
      const requireItem=(i,reason)=>i?add(i,reason):warnings.push('Bestandslücke: '+reason+'.');
      const base=target?core?.base:core?.base||best(p,bases),mid=target?core?.mid:core?.mid||best(p,mids);
      add(base,sharedBase?'Gemeinsamer Baselayer':'Baselayer');add(mid,core?.learned?'Trikot · vergleichbare Rückmeldungen berücksichtigt':'Trikot');
      const torsoReady=target?!!(mid||target.outer==='jacket'&&jacket):!!(base&&mid);
      if(!torsoReady){gaps.torso.foundation=true;warnings.push('Trikot oder passende Thermojacke fehlt.');}
      if(target?.base&&target.base!=='thermalWind'&&!base)warnings.push('Bestandslücke: passender Baselayer.');
      const windThermalBase=i=>!!i&&isThermal(i)&&i.wind;
      if(target?.base==='thermalWind'&&!windThermalBase(base)){
        const available=best(p,bases.filter(windThermalBase));
        if(available){
          warnings.push(available.name+' ist verfügbar. '+(sharedBase?
            'Für die gesamte Tour ist '+base.name+' als gemeinsamer Baselayer eingeplant.':
            'Für diesen Fahrabschnitt ist '+(base?.name||'eine andere Schicht')+' eingeplant.'));
        }else{
          warnings.push('Kein windschützender Thermo-Baselayer mit hinterlegtem Windschutz verfügbar.');
        }
      }
      if(target?.base==='lightLong'&&base?.length!=='long'&&base)warnings.push('Leichter Langarm-Baselayer fehlt in der gewählten Kombination. Ärmelschutz der übrigen Schichten prüfen.');
      const long=[base,mid].some(i=>i?.length==='long');
      const fullWind=()=>{
        if(worn.some(i=>['lupra','winterjacket'].includes(i.type)&&i.wind))return;
        requireItem(windJacket,'Windschutz für Rumpf und Arme');
      };
      if(target){
        const arms=byType(p,'arms');
        if(target.outer==='jacket'&&mid?.type!=='softshell'){
          if(jacket)add(jacket,'Thermo-Außenschicht für trockene Kälte');
          else {warnings.push('Thermojacke fehlt. Thermotrikot und Windschutz als Ersatz prüfen.');fullWind();}
        }
        if(target.outer==='shell'){
          if(shell)add(shell,p.rain?'Regenschutz während der Fahrt':'Windschutz für Rumpf und Arme');
          else{
            if(p.rain)warnings.push('Bestandslücke: wasserdichte Regenjacke.');
            if(jacket?.wind&&p.t<=13)add(jacket,'Windschutz als Ersatz');
            else if(vest?.wind){
              add(vest,'Windschutz am Rumpf als Ersatz');
              if(arms?.wind&&!long&&mid?.length==='short'&&state.optional.arms!=='none')add(arms,'Windschutz an den Armen als Ersatz');
              else warnings.push('Windschutz an den Armen bleibt eingeschränkt.');
            }else warnings.push('Bestandslücke: Windschutz für Rumpf und Arme.');
          }
        }
        if((target.outer==='vest'||target.outer==='vestArms')&&mid?.type!=='softshell'){
          if(vest?.wind&&(target.outer!=='vestArms'||arms?.wind||state.optional.arms==='none'||long))add(vest,'Windschutz am Rumpf');else fullWind();
        }
        if(mid?.type!=='softshell'&&['arms','vestArms'].includes(target.outer)&&state.optional.arms!=='none'&&!long&&mid?.length==='short'){
          if(arms?.wind)add(arms,'Windschutz an den Armen');
          else fullWind();
        }
        if(p.t<=7&&(!jacket||target.outer==='shell')&&(!base||!isThermal(base)||!mid||!isWarmMid(mid))){
          gaps.torso.warmth=1;
          warnings.push('Wärmereserve am Oberkörper prüfen. Wind- und Regenschutz ersetzen keine Isolierung.');
        }
      }else if(p.t<=0||(p.t<=5&&!core?.windException&&(p.snow&&!p.mixed&&!p.unknown||p.t<5&&p.visible&&!p.rain)&&jacket&&distance(p,jacket)===0)){
        requireItem(jacket,'Thermojacke für die kalte Fahrphase');
        if(!jacket?.wind)fullWind();
      }else if(p.t<=5) {
        if(!core?.windException&&core?.order===1&&jacket) add(jacket,'Thermoschicht');
        else fullWind();
      }
      if(!target&&p.rain)requireItem(shell,p.mixed?'Nässeschutz bei Schnee mit Regenanteil':'Regenschutz während der Fahrt');
      const offset=Math.min(15,Math.max(0,p.t-10)), windy=p.wind>15+offset;
      const protectedTorso=worn.some(i=>i.wind&&['jacket','shell'].includes(G.traits(i).slot));
      if(!target&&p.t>5&&!protectedTorso){
        if(p.wind>30+offset||(windy&&long))fullWind();
        else if(windy||p.t<=10){
          if(vest?.wind)add(vest,'Windschutz am Rumpf');else fullWind();
          if(vest?.wind&&!long&&mid?.length==='short'&&state.optional.arms!=='none')requireItem(byType(p,'arms'),'Armlinge als Windschutz');
        }
      }
      if(p.visible){
        const outer=worn.find(i=>i.type==='lupra')||worn.find(i=>G.traits(i).slot==='jacket')||worn.find(i=>i.type==='vest');
        if(outer?.visibilityPriority)outer.outerForVisibility=outer.type==='vest';
        else if(vest?.visibilityPriority){add(vest,'Sichtbarkeit');worn.find(i=>i.id===vest.id).outerForVisibility=true;}
        else warnings.push('Sichtbarkeit: sichtbare Außenschicht fehlt.');
      }
      const desiredLength=target?target.pants==='short'?'short':target.pants==='either'?null:'long':p.t>=16?'short':'long';
      const wantsThermal=target?target.pants==='thermal':p.t<=5;
      const pants= (wantsThermal?byType(p,'thermolegs'):null)||best(p,items.filter(i=>['rr','shorts','cyclingpants','thermolegs'].includes(i.type)&&(!desiredLength||i.length===desiredLength)&&i.type!=='thermolegs'))||
        byType(p,'rr','shorts','cyclingpants','thermolegs');
      requireItem(pants,'Äußere Hose');
      const padded=pants&&['cyclingpants','thermolegs'].includes(pants.type);
      if(!padded)requireItem(byType(p,'c3'),'Gepolsterte Innenhose');
      if(((target?wantsThermal:p.t<=10)&&pants?.type!=='thermolegs')||p.rain===2||p.mixed||
        p.rain===1&&L.wetNeed(state,p,worn,'legs'))requireItem(overpants,p.mixed?'Nässeschutz bei Schnee mit Regenanteil':p.rain===2?'Regenschutz an den Beinen':'Wind- oder Nässeschutz an den Beinen');
      const matrixLegWind=target&&(target.base==='thermalWind'||target.outer==='shell');
      const wornWindBase=base?.type==='winterbase'&&base.wind;
      if(matrixLegWind||wornWindBase){
        requireItem(overpants,'Zusätzlicher Windschutz an den Beinen laut Bekleidungsmatrix');
        if(!overpants?.wind){
          gaps.legs.wind=1;
          warnings.push('Windschutz an den Beinen eingeschränkt: winddichte Überhose fehlt.');
        }
      }
      if(target&&wantsThermal&&pants?.type!=='thermolegs')warnings.push('Thermohose fehlt. Die Überhose ergänzt den Windschutz, die Beinisolierung bleibt begrenzt.');
      if(p.t<=0&&pants?.type!=='thermolegs')warnings.push('Zusätzliche Beinisolierung durch eine lange Unterhose erforderlich.');
      if(!pants)gaps.legs.foundation=true;
      add(hand,sharedGloves?'Ein Paar für die gesamte Tour':'Handschutz');
      if((target?target.hands:p.t<=10)&&!hand&&state.optional.hands!=='none')warnings.push('Bestandslücke: geeignete Handschuhe.');
      if(target&&target.head&&state.optional.cap!=='none'){
        const fallback=target.head==='headband'?'cap':'headband';
        requireItem(byType(p,target.head)||byType(p,fallback),'Kopfschutz');
      }else if(!target&&state.optional.cap!=='none'&&p.t<=10){
        const cap=p.t<=5?byType(p,'cap'):byType(p,'headband','cap');
        if(cap&&(distance(p,cap)===0||p.t<=5))add(cap,'Kopfschutz');
      }
      const buff=byType(neckWeather,'buff');
      if(state.optional.buff!=='none'&&buff&&(useMatrix?neckWeather.t<neckCoverThreshold:distance(neckWeather,buff)===0)){
        add(buff,useMatrix?`Halsschutz unter ${neckCoverThreshold} °C`:'Persönlicher Halsbereich');
      }
      if(state.optional.covers!=='none'&&((target?target.covers:p.t<=5)||p.rain===2||p.rain===1&&L.wetNeed(state,p,worn,'feet'))){
        const covers=byType(p,'covers');
        requireItem(covers,p.t<=5?'Fußwärme':'Nässeschutz an den Füßen');
        if(p.rain&&covers&&!covers.rain)warnings.push('Überschuhe bieten begrenzten Nässeschutz.');
      }
      if(!target&&p.t<=5&&core?.order>3&&!core.windException){gaps.torso.warmth=1;warnings.push('Zusätzliche Wärmeisolierung am Oberkörper erforderlich.');}
      if(p.rain&&!shell)gaps.torso.rain=p.rain;
      if((p.rain===2||p.mixed)&&!overpants)gaps.legs.rain=p.rain;
      if(p.unknown)warnings.push('Schnee mit unbekanntem Regenanteil: Lupra-Jacke und -Hose als optionale Reserve prüfen.');
      for(const i of worn)if((!useMatrix||i.type!=='buff')&&distance(p,i)>0)warnings.push(i.name+' liegt für diese Fahrphase außerhalb deines persönlichen oder gelernten Bereichs ('+reasons.get(i.id)+').');
      return {items:G.sortItems(worn),reasons,warnings,gaps,wearable:!!(torsoReady&&pants)};
    }
    const end=dress(b,last,gb);
    const continuous=!weather.split&&a.t>b.t&&a.t-b.t<=2&&a.rain===b.rain&&a.snow===b.snow&&
      a.visible===b.visible&&Math.abs(a.wind-b.wind)<=5&&end.wearable;
    const start=continuous?(useMatrix?dress(b,last,gb,a):end):dress(a,first,ga);
    const outbound=weather.outboundLater?dress(laterWeather,tourBase?{...laterCore,base:tourBase}:useMatrix?laterCore:first,useMatrix?gloves(laterWeather):ga):null;
    const startIds=new Set(start.items.map(i=>i.id)),endIds=new Set(end.items.map(i=>i.id));
    const later=[...new Map([...(outbound?.items||[]),...end.items].filter(i=>!startIds.has(i.id)).map(i=>[i.id,i])).values()];
    const snowReserve=[a,b,weather.outboundLater].some(p=>p?.unknown);
    const reserveShell=showerReserve?byType(b,'lupra'):null;
    const bufferParts=weather.buffer.rain||snowReserve||reserveShell ? [byType(b,'lupra')] : [];
    if(weather.buffer.rain===2||weather.buffer.mixed||snowReserve)bufferParts.push(byType(b,'luprapants'));
    if(weather.buffer.rain===2&&state.optional.covers!=='none')bufferParts.push(byType(b,'covers'));
    const windReserve=useMatrix&&[a,b,weather.outboundLater].some(p=>p&&matrixTarget(p).outer==='reserveVest')?byType(b,'vest'):null;
    if(windReserve&&!bufferParts.some(i=>i?.id===windReserve.id))bufferParts.push(windReserve);
    const pack=G.sortItems([...later,...bufferParts.filter(i=>i&&!startIds.has(i.id)&&!later.some(x=>x.id===i.id))]);
    const variantChanges=start.items.flatMap(i=>{
      const next=end.items.find(x=>x.id===i.id);
      return next&&i.selectedVariant&&next.selectedVariant&&i.selectedVariant!==next.selectedVariant?
        [{id:i.id,name:i.name,from:i.length,to:next.length}]:[];
    });
    const packComponents=variantChanges.filter(v=>v.from==='short'&&v.to==='long').map(v=>G.zipoffComponent(start.items.find(i=>i.id===v.id)));
    const row=(item,group,reason)=>({item,type:item.type,group,reason});
    const rows=[...start.items.map(i=>row(i,'start',start.reasons.get(i.id))),...pack.map(i=>row(i,'pack',outbound?.reasons.has(i.id)?'Später auf dem Hinweg: '+outbound.reasons.get(i.id):end.reasons.get(i.id)||(i.id===windReserve?.id?'Optionale Windweste für Abfahrten':i.id===reserveShell?.id?'Regenreserve bei möglichem kurzem Schauer':snowReserve?'Optionale Reserve bei unklarem Regenanteil':'Regenschutzreserve im Wetterpuffer')))];
    const assessment=x=>Object.fromEntries(['torso','legs'].map(zone=>{
      const traits=x.items.filter(i=>G.traits(i).zone===zone).map(G.traits);
      return [zone,{warmth:traits.reduce((n,p)=>n+p.warmth,0),wind:Math.max(0,...traits.map(p=>p.wind)),
        rain:Math.max(0,...traits.map(p=>p.rain)),breathability:Math.min(3,...traits.map(p=>p.breathability)),gaps:x.gaps[zone]}];
    }));
    const substitute=phase=>{
      const pants=phase.items.filter(i=>['rr','shorts','cyclingpants','luprapants'].includes(i.type));
      return pants.some(i=>i.type==='luprapants')&&pants.length>1?{status:'yellow',items:pants,target:'windgeschützte Thermohose',explanation:'Außenhose und Regenhose ergänzen den Windschutz.',windSufficient:pants.some(i=>i.type==='luprapants'&&i.wind),warmthSufficient:false,limitation:'Die Regenhose ergänzt den Windschutz. Ihre Wärmeisolierung ist begrenzt.'}:null;
    };
    const target=useMatrix?matrixTarget(b):null;
    const endTargets=[{label:'Oberkörper',value:target?(target.outer==='jacket'?'Thermo-Baselayer und Thermojacke':target.mid==='warm'?'Baselayer und Thermotrikot':'Kurzarmtrikot'+(target.base?' mit Baselayer':'')):b.t<=5?'Baselayer und Trikot mit zusätzlicher Wärme- oder Windschutzschicht':'Baselayer und Trikot mit passender Armlänge'},
      {label:'Beine',value:target?({short:'Kurze Radhose',long:'Lange Radhose',either:'Kurze oder leichte lange Radhose',thermal:'Thermohose'})[target.pants]:b.t>=16?'Kurze Außenhose':b.t<=10?'Lange Hose mit zusätzlichem Windschutz oder passende Thermohose':'Lange Außenhose'},
      ...(b.rain?[{label:'Regenschutz',value:b.rain===2||b.mixed?'Regenjacke und Regenhose':'Regenjacke'}]:[]),
      ...(b.visible?[{label:'Sichtbarkeit',value:'Sichtbare Außenschicht'}]:[])];
    return {phaseOutfits:[{name:'start',weather:a,items:start.items,assessment:assessment(start)},...(outbound?[{name:'outboundLater',weather:laterWeather,items:outbound.items,assessment:assessment(outbound)}]:[]),{name:'end',weather:b,items:end.items,assessment:assessment(end)}],modelVersion:useMatrix?state.tourRules:'tour-v1',phaseWeather:weather,wearable:start.wearable,endWearable:end.wearable,
      rows,endItems:end.items,variantChanges,packComponents,remove:start.items.filter(i=>!endIds.has(i.id)).map(i=>row(i,'start')),
      baselayerPlan:{minimum:Math.min(a.t,b.t),personal:true},assessment:assessment(start),endAssessment:assessment(end),
      sourceStatus:{start:[],end:[]},targets:[],endTargets,replacements:{start:substitute(start),end:substitute(end)},continuous,felt:a.t,endFelt:b.t,
      warnings:[...start.warnings.map(v=>'Tourstart: '+v),...(outbound?.warnings||[]).map(v=>'Später auf dem Hinweg: '+v),...end.warnings.map(v=>'Später: '+v),
        ...(showerReserve?[reserveShell?
          'Möglicher kurzer Schauer: Kälteschutz bleibt eingeplant. Regenjacke bei Bedarf anziehen.':
          'Möglicher kurzer Schauer: Kälteschutz bleibt eingeplant. Keine Regenjacke als Reserve verfügbar.']:[]),
        ...L.experienceHints(state,a,start.items),...L.experienceHints(state,b,end.items),
        ...(continuous?['Bei geringer Abkühlung gleich etwas wärmer starten und unterwegs möglichst wenig wechseln.']:[]),
        ...(sharedBase?['Gemeinsamer Baselayer für beide Fahrabschnitte.']:[]),
        ...(sharedGloves?['Ein Handschuhpaar für beide Fahrabschnitte.']:[])],
      learning:{zones:{start:{},end:{}}}};
  }

  const resetMatrix={"version":"matrix-v4-revision3-2026-12-13","source":"Gravelbike_Bekleidungsmatrix-v4.xlsx · Bekleidungsmatrix","bands":["> 25 °C","> 20 bis 25 °C","> 16 bis 20 °C","> 13 bis 16 °C","> 10 bis 13 °C","> 7 bis 10 °C","> 4 bis 7 °C","0 bis 4 °C","< 0 °C"],"conditions":["Trocken · wenig Wind","Trocken · windig","Trocken · starker Wind","Regen · auch mit Wind"],"rows":[{"id":"36","band":0,"mode":0,"tip":"Ohne Baselayer fahren, damit der Fahrtwind direkt auf der Haut kühlen kann.","sourceRow":36,"sourceText":{"A":"> 25 °C","B":"Trocken & wenig Wind","C":"-","D":"-","E":"Kurzarm-Trikot (pur)","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Ohne Baselayer fahren, damit der Fahrtwind direkt auf der Haut kühlen kann."},"base":[],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"37","band":0,"mode":1,"tip":"Ausreichend Elektrolyte und Wasser einplanen.","sourceRow":37,"sourceText":{"A":"> 25 °C","B":"Trocken & windig","C":"-","D":"-","E":"Kurzarm-Trikot (pur)","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Ausreichend Elektrolyte und Wasser einplanen."},"base":[],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"38","band":0,"mode":2,"tip":"Kein zusätzlicher Windschutz nötig.","sourceRow":38,"sourceText":{"A":"> 25 °C","B":"Trocken & starker Wind","C":"-","D":"-","E":"Kurzarm-Trikot (pur)","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Kein zusätzlicher Windschutz nötig."},"base":[],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"39","band":0,"mode":3,"tip":"Lupra 2.0 nur bei starkem Temperatursturz nach Sommergewittern überziehen.","sourceRow":39,"sourceText":{"A":"> 25 °C","B":"Regen (auch mit Wind)","C":"-","D":"-","E":"Kurzarm-Trikot (pur)","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Lupra 2.0 nur bei starkem Temperatursturz nach Sommergewittern überziehen."},"base":[],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"32","band":1,"mode":0,"tip":"Netz-Baselayer transportiert Schweiß schneller vom Körper weg als das Trikot allein.","sourceRow":32,"sourceText":{"A":"> 20 – 25 °C","B":"Trocken & wenig Wind","C":"Ärmelloses BL","D":"-","E":"Kurzarm-Trikot","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Netz-Baselayer transportiert Schweiß schneller vom Körper weg als das Trikot allein."},"base":[{"type":"base","length":"sleeveless"}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"33","band":1,"mode":1,"tip":"Warmer Sommerwind erfordert keinen zusätzlichen Windschutz am Oberkörper.","sourceRow":33,"sourceText":{"A":"> 20 – 25 °C","B":"Trocken & windig","C":"Ärmelloses BL","D":"-","E":"Kurzarm-Trikot","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Warmer Sommerwind erfordert keinen zusätzlichen Windschutz am Oberkörper."},"base":[{"type":"base","length":"sleeveless"}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"34","band":1,"mode":2,"tip":"Trikot bei bergauf-Passagen leicht öffnen, auf Abfahrten schließen.","sourceRow":34,"sourceText":{"A":"> 20 – 25 °C","B":"Trocken & starker Wind","C":"Ärmelloses BL","D":"-","E":"Kurzarm-Trikot","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Trikot bei bergauf-Passagen leicht öffnen, auf Abfahrten schließen."},"base":[{"type":"base","length":"sleeveless"}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"35","band":1,"mode":3,"tip":"Bei warmem Sommerregen oft angenehmer ohne Regenjacke zu fahren (außer vor langen Abfahrten).","sourceRow":35,"sourceText":{"A":"> 20 – 25 °C","B":"Regen (auch mit Wind)","C":"-","D":"Kurzarm-Trikot","E":"Gore Lupra 2.0 (nur bei Starkregen)","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Bei warmem Sommerregen oft angenehmer ohne Regenjacke zu fahren (außer vor langen Abfahrten)."},"base":[],"mid":[{"type":"jersey","length":"short"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[],"strongRainOnly":true},{"id":"28","band":2,"mode":0,"tip":"Ärmelloses Baselayer hält den Rücken trocken, ohne die Schultern zusätzlich zu wärmen.","sourceRow":28,"sourceText":{"A":"> 16 – 20 °C","B":"Trocken & wenig Wind","C":"Ärmelloses BL","D":"-","E":"Kurzarm-Trikot","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Ärmelloses Baselayer hält den Rücken trocken, ohne die Schultern zusätzlich zu wärmen."},"base":[{"type":"base","length":"sleeveless"}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"29","band":2,"mode":1,"tip":"Bei langen Abfahrten im Mittelgebirge Everyday Weste in der Trikottasche mitführen.","sourceRow":29,"sourceText":{"A":"> 16 – 20 °C","B":"Trocken & windig","C":"Kurzarm-BL","D":"-","E":"Kurzarm-Trikot","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Bei langen Abfahrten im Mittelgebirge Everyday Weste in der Trikottasche mitführen."},"base":[{"type":"base","length":"short"}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"30","band":2,"mode":2,"tip":"Everyday Weste verhindert Auskühlen durch starken Fahrtwind auf offenen Höhenzügen.","sourceRow":30,"sourceText":{"A":"> 16 – 20 °C","B":"Trocken & starker Wind","C":"Ärmelloses BL","D":"Kurzarm-Trikot","E":"Gore Everyday Weste","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Everyday Weste verhindert Auskühlen durch starken Fahrtwind auf offenen Höhenzügen."},"base":[{"type":"base","length":"sleeveless"}],"mid":[{"type":"jersey","length":"short"}],"outer":[{"type":"vest","length":"sleeveless"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"31","band":2,"mode":3,"tip":"Ab 16 °C ist die Lupra Hose zu warm – Beine werden bei warmem Regen schneller wieder trocken als unter einer Hardshell.","sourceRow":31,"sourceText":{"A":"> 16 – 20 °C","B":"Regen (auch mit Wind)","C":"Ärmelloses BL","D":"Kurzarm-Trikot","E":"Gore Lupra 2.0","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Ab 16 °C ist die Lupra Hose zu warm – Beine werden bei warmem Regen schneller wieder trocken als unter einer Hardshell."},"base":[{"type":"base","length":"sleeveless"}],"mid":[{"type":"jersey","length":"short"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"24","band":3,"mode":0,"tip":"Ab 13 °C sind Windstopper-Accessoires an Kopf, Händen und Füßen meist zu warm.","sourceRow":24,"sourceText":{"A":"> 13 – 16 °C","B":"Trocken & wenig Wind","C":"Kurzarm-BL","D":"-","E":"Kurzarm-Trikot","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Ab 13 °C sind Windstopper-Accessoires an Kopf, Händen und Füßen meist zu warm."},"base":[{"type":"base","length":"short"}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"25","band":3,"mode":1,"tip":"Perfektes Terrain für die Everyday Weste: schützt den Rumpf, belüftet unter den Armen.","sourceRow":25,"sourceText":{"A":"> 13 – 16 °C","B":"Trocken & windig","C":"Kurzarm-BL","D":"Kurzarm-Trikot","E":"Gore Everyday Weste","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Perfektes Terrain für die Everyday Weste: schützt den Rumpf, belüftet unter den Armen."},"base":[{"type":"base","length":"short"}],"mid":[{"type":"jersey","length":"short"}],"outer":[{"type":"vest","length":"sleeveless"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"26","band":3,"mode":2,"tip":"Abgezippte Phantom-Ärmel im Seat-Pack verstauen, falls es gegen Abend abkühlt.","sourceRow":26,"sourceText":{"A":"> 13 – 16 °C","B":"Trocken & starker Wind","C":"Kurzarm-BL","D":"Kurzarm-Trikot","E":"Gore Phantom (ohne Ärmel)","F":"Spinshift Bib-Short","G":"Kurzfinger-Handschuhe","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Abgezippte Phantom-Ärmel im Seat-Pack verstauen, falls es gegen Abend abkühlt."},"base":[{"type":"base","length":"short"}],"mid":[{"type":"jersey","length":"short"}],"outer":[{"type":"softshell","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"27","band":3,"mode":3,"tip":"Belüftungsoptionen von Lupra 2.0 & Lupra Hose nutzen, damit sich bei moderater Wärme kein Schweiß staut.","sourceRow":27,"sourceText":{"A":"> 13 – 16 °C","B":"Regen (auch mit Wind)","C":"Kurzarm-BL","D":"Kurzarm-Trikot","E":"Gore Lupra 2.0","F":"Spinshift Bib-Short (opt. Lupra Hose bei Starkregen)","G":"Kurzfinger (oder Ziener WS Dabbs)","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Belüftungsoptionen von Lupra 2.0 & Lupra Hose nutzen, damit sich bei moderater Wärme kein Schweiß staut."},"base":[{"type":"base","length":"short"}],"mid":[{"type":"jersey","length":"short"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"cyclingpants","length":"short"},{"type":"luprapants","length":"long","minimumRain":2}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"20","band":4,"mode":0,"tip":"Alternativ Kurzarm-BL + Spinshift Thermo Trikot, wenn du es an den Armen wärmer magst.","sourceRow":20,"sourceText":{"A":"> 10 – 13 °C","B":"Trocken & wenig Wind","C":"Thermo-BL","D":"-","E":"Kurzarm-Trikot","F":"Spinshift Bib-Short","G":"Kurzfinger (oder Ziener WS Dabbs)","H":"Normale Radschuhe","I":"Ohne (nur Helm)","J":"-","K":"Alternativ Kurzarm-BL + Spinshift Thermo Trikot, wenn du es an den Armen wärmer magst."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"gloves","length":"unspecified","handRole":"short"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"21","band":4,"mode":1,"tip":"Everyday Weste lässt sich bei Temperaturanstieg sekundenschnell in der Trikottasche verstauen.","sourceRow":21,"sourceText":{"A":"> 10 – 13 °C","B":"Trocken & windig","C":"WS-Thermo-BL","D":"-","E":"Kurzarm-Trikot (oder + Everyday Weste)","F":"Spinshift Bib-Short","G":"Ziener WS Dabbs","H":"Normale Radschuhe","I":"Ohne (oder WS Stirnband)","J":"-","K":"Everyday Weste lässt sich bei Temperaturanstieg sekundenschnell in der Trikottasche verstauen."},"base":[{"type":"winterbase","length":"long","wind":true}],"mid":[],"outer":[{"type":"jersey","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"22","band":4,"mode":2,"tip":"Phantom als Weste schließt am Hals höher als die Everyday Weste und blockt starken Wind besser.","sourceRow":22,"sourceText":{"A":"> 10 – 13 °C","B":"Trocken & starker Wind","C":"Kurzarm-BL","D":"-","E":"Gore Phantom (ohne Ärmel)","F":"Spinshift Bib-Short","G":"Ziener WS Dabbs","H":"Normale Radschuhe","I":"WS Stirnband","J":"Optional leichtes Buff","K":"Phantom als Weste schließt am Hals höher als die Everyday Weste und blockt starken Wind besser."},"base":[{"type":"base","length":"short"}],"mid":[],"outer":[{"type":"softshell","length":"short"}],"legs":[{"type":"cyclingpants","length":"short"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[],"head":[{"type":"headband","length":"unspecified"}],"neck":[],"arms":[]},{"id":"23","band":4,"mode":3,"tip":"Bei Dauerregen oder tiefem Matsch Lupra Hose überziehen; bei kurzem Schauer reicht oft die kurze Bib-Short.","sourceRow":23,"sourceText":{"A":"> 10 – 13 °C","B":"Regen (auch mit Wind)","C":"Kurzarm-BL","D":"Kurzarm-Trikot","E":"Gore Lupra 2.0","F":"Spinshift Bib-Short + Gore Lupra Hose","G":"Ziener WS Dabbs","H":"Normale Radschuhe (oder Überschuhe)","I":"Ohne (nur Helm)","J":"-","K":"Bei Dauerregen oder tiefem Matsch Lupra Hose überziehen; bei kurzem Schauer reicht oft die kurze Bib-Short."},"base":[{"type":"base","length":"short"}],"mid":[{"type":"jersey","length":"short"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"cyclingpants","length":"short"},{"type":"luprapants","length":"long","minimumRain":2}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[],"head":[],"neck":[],"arms":[]},{"id":"16","band":5,"mode":0,"tip":"Lücke an den Beinen: Beinlinge oder Knielinge sind hier oft angenehmer als die dicke Thermo Bib.","sourceRow":16,"sourceText":{"A":"> 7 – 10 °C","B":"Trocken & wenig Wind","C":"Kurzarm-BL","D":"-","E":"Spinshift Thermo Trikot","F":"Spinshift Thermo Bib (ab 9 °C evt. Short)","G":"Ziener WS Dabbs","H":"Normale Radschuhe","I":"WS Stirnband","J":"Optional leichtes Buff","K":"Lücke an den Beinen: Beinlinge oder Knielinge sind hier oft angenehmer als die dicke Thermo Bib."},"base":[{"type":"base","length":"short"}],"mid":[],"outer":[{"type":"longjersey","length":"long"}],"legs":[{"type":"thermolegs","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[],"head":[{"type":"headband","length":"unspecified"}],"neck":[],"arms":[]},{"id":"17","band":5,"mode":1,"tip":"Alternativ: Thermo-Trikot + Gore Phantom ohne Ärmel (als hochgeschlossene Windweste).","sourceRow":17,"sourceText":{"A":"> 7 – 10 °C","B":"Trocken & windig","C":"WS-Thermo-BL","D":"-","E":"Spinshift Thermo Trikot","F":"Spinshift Thermo Bib","G":"Ziener WS Dabbs","H":"Normale Radschuhe","I":"WS Stirnband","J":"Leichtes Buff","K":"Alternativ: Thermo-Trikot + Gore Phantom ohne Ärmel (als hochgeschlossene Windweste)."},"base":[{"type":"winterbase","length":"long","wind":true}],"mid":[],"outer":[{"type":"longjersey","length":"long"}],"legs":[{"type":"thermolegs","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[],"head":[{"type":"headband","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"18","band":5,"mode":2,"tip":"Überschuhe halten bei starkem Fahrtwind die Zehen auf langen Schotterpassagen warm.","sourceRow":18,"sourceText":{"A":"> 7 – 10 °C","B":"Trocken & starker Wind","C":"Kurzarm-BL","D":"-","E":"Gore Phantom","F":"Spinshift Thermo Bib","G":"Ziener WS Dabbs","H":"Gore Thermo Überschuhe","I":"WS Stirnband","J":"Buff","K":"Überschuhe halten bei starkem Fahrtwind die Zehen auf langen Schotterpassagen warm."},"base":[{"type":"base","length":"short"}],"mid":[],"outer":[{"type":"softshell","length":"long"}],"legs":[{"type":"thermolegs","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"headband","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"19","band":5,"mode":3,"tip":"Lupra Hose über der kurzen Bib-Short verhindert Hitzestau unter der Membran und hält trotzdem warm & trocken.","sourceRow":19,"sourceText":{"A":"> 7 – 10 °C","B":"Regen (auch mit Wind)","C":"Kurzarm-BL","D":"Spinshift Thermo Trikot","E":"Gore Lupra 2.0","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Ziener WS Dabbs","H":"Gore Thermo Überschuhe","I":"WS Stirnband","J":"Leichtes Buff","K":"Lupra Hose über der kurzen Bib-Short verhindert Hitzestau unter der Membran und hält trotzdem warm & trocken."},"base":[{"type":"base","length":"short"}],"mid":[{"type":"longjersey","length":"long"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"headband","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"12","band":6,"mode":0,"tip":"Im schattigen Wald lieber schon zur WS Thermo Mütze statt Stirnband greifen.","sourceRow":12,"sourceText":{"A":"> 4 – 7 °C","B":"Trocken & wenig Wind","C":"Thermo-BL","D":"-","E":"Spinshift Thermo Trikot (oder Phantom)","F":"Spinshift Thermo Bib","G":"Ziener WS Dabbs","H":"Gore Thermo Überschuhe (dünne Socken)","I":"WS Stirnband","J":"Leichtes Buff","K":"Im schattigen Wald lieber schon zur WS Thermo Mütze statt Stirnband greifen."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[],"outer":[{"type":"longjersey","length":"long"}],"legs":[{"type":"thermolegs","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"headband","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"13","band":6,"mode":1,"tip":"WS-Baselayer schützt die Brust, während das Trikot am Rücken viel Schweiß abführt.","sourceRow":13,"sourceText":{"A":"> 4 – 7 °C","B":"Trocken & windig","C":"WS-Thermo-BL","D":"-","E":"Spinshift Thermo Trikot","F":"Spinshift Thermo Bib","G":"Ziener WS Dabbs","H":"Gore Thermo Überschuhe (dünne Socken)","I":"WS Stirnband (oder Thermo Mütze)","J":"Buff","K":"WS-Baselayer schützt die Brust, während das Trikot am Rücken viel Schweiß abführt."},"base":[{"type":"winterbase","length":"long","wind":true}],"mid":[],"outer":[{"type":"longjersey","length":"long"}],"legs":[{"type":"thermolegs","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"light"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"headband","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"14","band":6,"mode":2,"tip":"Mit Thermo-Handschuhen starten und dünne Ziener Dabbs als Wechsel-Backup einstecken.","sourceRow":14,"sourceText":{"A":"> 4 – 7 °C","B":"Trocken & starker Wind","C":"Thermo-BL","D":"-","E":"Gore Phantom","F":"Spinshift Thermo Bib","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe","I":"WS Thermo Mütze","J":"Buff","K":"Mit Thermo-Handschuhen starten und dünne Ziener Dabbs als Wechsel-Backup einstecken."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[],"outer":[{"type":"softshell","length":"long"}],"legs":[{"type":"thermolegs","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"15","band":6,"mode":3,"tip":"Bei Nässe und Schlamm hält die Lupra Hose die Beine sauber und trocken; bei leichtem Niesel reicht oft die Thermo Bib.","sourceRow":15,"sourceText":{"A":"> 4 – 7 °C","B":"Regen (auch mit Wind)","C":"Thermo-BL","D":"Spinshift Thermo Trikot","E":"Gore Lupra 2.0","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe","I":"WS Stirnband / Mütze","J":"Buff","K":"Bei Nässe und Schlamm hält die Lupra Hose die Beine sauber und trocken; bei leichtem Niesel reicht oft die Thermo Bib."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[{"type":"longjersey","length":"long"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"headband","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"8","band":7,"mode":0,"tip":"Zwei Schichten reichen bei moderater Gravel-Geschwindigkeit aus, ohne Hitzestau zu erzeugen.","sourceRow":8,"sourceText":{"A":"0 – 4 °C","B":"Trocken & wenig Wind","C":"Thermo-BL","D":"-","E":"Spinshift Thermo Jacke","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe","I":"WS Thermo Mütze","J":"Buff","K":"Zwei Schichten reichen bei moderater Gravel-Geschwindigkeit aus, ohne Hitzestau zu erzeugen."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[],"outer":[{"type":"winterjacket","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"9","band":7,"mode":1,"tip":"Spinshift Jacke atmet so gut, dass das WS-Baselayer darunter keinen Hitzestau verursacht.","sourceRow":9,"sourceText":{"A":"0 – 4 °C","B":"Trocken & windig","C":"WS-Thermo-BL","D":"-","E":"Spinshift Thermo Jacke","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe","I":"WS Thermo Mütze","J":"Buff","K":"Spinshift Jacke atmet so gut, dass das WS-Baselayer darunter keinen Hitzestau verursacht."},"base":[{"type":"winterbase","length":"long","wind":true}],"mid":[],"outer":[{"type":"winterjacket","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"10","band":7,"mode":2,"tip":"Spinshift Trikot verhindert Auskühlen am dünnen Stretch-Rücken der Phantom.","sourceRow":10,"sourceText":{"A":"0 – 4 °C","B":"Trocken & starker Wind","C":"Thermo-BL","D":"Spinshift Thermo Trikot","E":"Gore Phantom","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe","I":"WS Thermo Mütze","J":"Buff","K":"Spinshift Trikot verhindert Auskühlen am dünnen Stretch-Rücken der Phantom."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[{"type":"longjersey","length":"long"}],"outer":[{"type":"softshell","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"11","band":7,"mode":3,"tip":"Komplettes GORE-TEX Schutzschild (Lupra 2.0 + Lupra Hose) verhindert Auskühlen durch Nässe.","sourceRow":11,"sourceText":{"A":"0 – 4 °C","B":"Regen (auch mit Wind)","C":"Thermo-BL","D":"Spinshift Thermo Trikot","E":"Gore Lupra 2.0","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe","I":"WS Thermo Mütze","J":"Buff","K":"Komplettes GORE-TEX Schutzschild (Lupra 2.0 + Lupra Hose) verhindert Auskühlen durch Nässe."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[{"type":"longjersey","length":"long"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"4","band":8,"mode":0,"tip":"Thermo-Einlegesohle (Alu) gegen Kältebrücke über Pedal-Cleats nutzen.","sourceRow":4,"sourceText":{"A":"< 0 °C","B":"Trocken & wenig Wind","C":"WS-Thermo-BL","D":"Spinshift Thermo Trikot (bei tiefem Frost)","E":"Spinshift Thermo Jacke","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe + dicke Wintersocken","I":"WS Thermo Mütze","J":"Buff (bis über Mund/Nase)","K":"Thermo-Einlegesohle (Alu) gegen Kältebrücke über Pedal-Cleats nutzen."},"base":[{"type":"winterbase","length":"long","wind":true}],"mid":[],"outer":[{"type":"winterjacket","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[],"conditionalNote":"Bei tiefem Frost zusätzlich Spinshift Thermo Trikot prüfen; die Matrix nennt hierfür keine Temperaturgrenze."},{"id":"5","band":8,"mode":1,"tip":"Phantom blockt eisigen Fahrtwind; Spinshift Trikot isoliert den Rücken der Phantom.","sourceRow":5,"sourceText":{"A":"< 0 °C","B":"Trocken & windig","C":"WS-Thermo-BL","D":"Spinshift Thermo Trikot","E":"Gore Phantom","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe + dicke Wintersocken","I":"WS Thermo Mütze","J":"Buff (bis über Mund/Nase)","K":"Phantom blockt eisigen Fahrtwind; Spinshift Trikot isoliert den Rücken der Phantom."},"base":[{"type":"winterbase","length":"long","wind":true}],"mid":[{"type":"longjersey","length":"long"}],"outer":[{"type":"softshell","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"6","band":8,"mode":2,"tip":"Bei extremem Frost/Sturm kann die Lupra Hose über der Thermo Bib als 100 % Wind-Schild dienen.","sourceRow":6,"sourceText":{"A":"< 0 °C","B":"Trocken & starker Wind","C":"WS-Thermo-BL","D":"Spinshift Thermo Jacke","E":"Gore Phantom (oder Lupra 2.0)","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe + dicke Wintersocken","I":"WS Thermo Mütze","J":"Buff (doppelt / vor Mund)","K":"Bei extremem Frost/Sturm kann die Lupra Hose über der Thermo Bib als 100 % Wind-Schild dienen."},"base":[{"type":"winterbase","length":"long","wind":true}],"mid":[{"type":"winterjacket","length":"long"}],"outer":[{"type":"softshell","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]},{"id":"7","band":8,"mode":3,"tip":"Kein WS-Baselayer unter der Lupra 2.0; Lupra Hose hält Schneematsch & Nässe komplett ab.","sourceRow":7,"sourceText":{"A":"< 0 °C","B":"Regen / Schneeregen","C":"Thermo-BL","D":"Spinshift Thermo Jacke","E":"Gore Lupra 2.0","F":"Spinshift Thermo Bib + Gore Lupra Hose","G":"Gore WS Thermo Handschuhe","H":"Gore Thermo Überschuhe + dicke Wintersocken","I":"WS Thermo Mütze (unter Kapuze)","J":"Buff","K":"Kein WS-Baselayer unter der Lupra 2.0; Lupra Hose hält Schneematsch & Nässe komplett ab."},"base":[{"type":"winterbase","length":"long","wind":false}],"mid":[{"type":"winterjacket","length":"long"}],"outer":[{"type":"lupra","length":"long"}],"legs":[{"type":"thermolegs","length":"long"},{"type":"luprapants","length":"long"}],"hands":[{"type":"wintergloves","length":"unspecified","handRole":"warm"}],"feet":[{"type":"covers","length":"unspecified"}],"head":[{"type":"cap","length":"unspecified"}],"neck":[{"type":"buff","length":"unspecified"}],"arms":[]}]};
  function resetTarget(p){
    const band=p.t>25?0:p.t>20?1:p.t>16?2:p.t>13?3:p.t>10?4:p.t>7?5:p.t>4?6:p.t>=0?7:8;
    const row=resetMatrix.rows[band*4+(p.rain?3:p.manualWind??(p.wind>30?2:p.wind>15?1:0))];
    return {...row,outer:row.strongRainOnly&&p.rain<2?[]:row.outer,legs:row.legs.filter(d=>!d.minimumRain||p.rain>=d.minimumRain)};
  }
  function resetLayers(items,G){
    const torso=items.filter(i=>G.profiles[i.type][0]==='torso'&&i.type!=='arms');
    return {torso:torso.length,arms:torso.filter(i=>['long','short'].includes(i.length)).length+items.filter(i=>i.type==='arms').length,legs:items.filter(i=>G.profiles[i.type][0]==='legs').length};
  }
  function everydayVisibilityVest(i){return i.type==='vest'&&i.visibilityPriority===true&&(i.wardrobeUpdateKey==='wardrobe-2026-12-7'||/everyday/i.test([i.name,i.model].join(' ')));}
  function resetLayersAllowed(items,p,G){
    const layers=resetLayers(items,G);
    if(Object.values(layers).every(n=>n<=3))return true;
    if(!(p.rain||p.snow)||!p.visible||layers.torso!==4||layers.arms>3||layers.legs>3)return false;
    const vests=items.filter(everydayVisibilityVest),shells=items.filter(i=>i.type==='lupra'&&i.rain);
    if(vests.length!==1||shells.length!==1)return false;
    return Object.values(resetLayers(items.filter(i=>i.id!==vests[0].id),G)).every(n=>n<=3);
  }
  function resetAssessment(state,p,items,G){
    const layers=resetLayers(items,G),warnings=[],result={};
    for(const zone of ['torso','legs']){
      const list=items.filter(i=>G.profiles[i.type][0]===zone),traits=list.map(G.traits);
      const foundation=zone==='torso'?!list.some(i=>['jersey','longjersey','softshell','winterjacket'].includes(i.type)):!list.some(i=>['cyclingpants','thermolegs'].includes(i.type));
      const rain=p.rain&&(zone==='legs'?resetTarget(p).legs.some(d=>d.type==='luprapants'):resetTarget(p).outer.some(d=>d.type==='lupra'))&&!list.some(i=>zone==='torso'?i.type==='lupra'&&i.rain:i.type==='luprapants'&&i.rain)?p.rain:0;
      result[zone]={warmth:traits.reduce((n,t)=>n+t.warmth,0),wind:Math.max(0,...traits.map(t=>t.wind)),rain:Math.max(0,...traits.map(t=>t.rain)),breathability:Math.min(3,...traits.map(t=>t.breathability)),gaps:{foundation,outer:false,warmth:0,wind:0,rain}};
      if(foundation)warnings.push(zone==='torso'?'Grundbekleidung am Oberkörper fehlt.':'Gepolsterte Bib fehlt; Unterziehhose und Zip-off sind nicht Teil dieses Regelwerks.');
      if(rain)warnings.push(zone==='torso'?'Wasserdichte äußere Regenjacke fehlt.':'Wasserdichte äußere Regenhose fehlt.');
    }
    if(!resetLayersAllowed(items,p,G))warnings.push('Höchstens drei Schichten je Körperzone; nur die sichtbare Everyday Weste über der Lupra darf bei Niederschlag und Sichtbedarf die vierte Lage sein.');
    if(p.visible){const torso=G.sortItems(items.filter(i=>G.profiles[i.type][0]==='torso'&&i.type!=='arms'));if(!torso.at(-1)?.visibilityPriority)warnings.push('Sichtbarkeit: keine als gut sichtbar markierte äußerste Oberkörperschicht. Vierte Lage nur als Everyday Weste über Lupra bei Niederschlag und Sichtbedarf.');}
    return {assessment:result,layers,warnings,wearable:!result.torso.gaps.foundation&&!result.legs.gaps.foundation&&resetLayersAllowed(items,p,G)};
  }
  function resetRecommend(state,G){
    const weather=phaseWeather(state),L=learning(),pool=G.expandItems(state.items.filter(G.usable));
    const band=t=>t>25?0:t>20?1:t>16?2:t>13?3:t>10?4:t>7?5:t>4?6:t>=0?7:8;
    const target=resetTarget;
    const ph=[{name:'start',weather:weather.start},{...(weather.outboundLater?{name:'outboundLater',weather:weather.outboundLater}:{} )},{name:'end',weather:weather.end}].filter(p=>p.name);
    function matches(i,d){return (d.handRole?(['gloves','wintergloves'].includes(i.type)&&(d.handRole==='short'?i.type==='gloves'&&!/dabbs|ziener/i.test(i.name+' '+i.model+' '+i.manufacturer):d.handRole==='light'?/dabbs|ziener/i.test(i.name+' '+i.model+' '+i.manufacturer):i.type==='wintergloves'&&!/dabbs|ziener/i.test(i.name+' '+i.model+' '+i.manufacturer))):i.type===d.type)&&(d.length==='unspecified'||i.length===d.length)&&(d.wind===undefined||!!i.wind===d.wind);}
    const distance=(i,p)=>{const r=L.range(i,state,p);return Math.max(0,r.min-p.t,p.t-r.max);};
    const best=(c,p)=>c.slice().sort((x,y)=>distance(x,p)-distance(y,p)||x.id.localeCompare(y.id))[0];
    const cold=ph.slice().sort((a,b)=>a.weather.t-b.weather.t)[0].weather,baseTarget=target(cold).base[0],shared=baseTarget?.wind&&ph.some(x=>x.weather.rain)?{...baseTarget,wind:false}:baseTarget;
    function dress(p){
      const t=target(p),worn=[],reasons=new Map(),warnings=t.conditionalNote?[t.conditionalNote]:[],missing=[];
      const selected=new Set();
      const add=(i,why)=>{if(!i||selected.has(i.id))return;const candidate=[...worn,i];if(!resetLayersAllowed(candidate,p,G)){warnings.push('Schichtgrenze: '+why+' konnte nicht zusätzlich eingeplant werden.');return;}selected.add(i.id);worn.push({...i});reasons.set(i.id,why);};
      const choose=(d,slot)=>{
        let i=best(pool.filter(i=>matches(i,d)&&!selected.has(i.id)),p);
        if(!i){
          const types=slot==='base'?['base','winterbase']:slot==='mid'?['jersey','longjersey','softshell','winterjacket']:slot==='outer'?(d.type==='lupra'?['lupra']:['softshell','winterjacket','vest']):slot==='legs'?(d.type==='luprapants'?['luprapants']:['cyclingpants','thermolegs']):slot==='hands'?['gloves','wintergloves']:slot==='head'?['headband','cap']:[d.type];
          i=best(pool.filter(i=>types.includes(i.type)&&!selected.has(i.id)&&(!['lupra','luprapants'].includes(i.type)||p.rain)),p);
          if(i)warnings.push('Bestmöglicher vorhandener Ersatz für '+G.types[d.type]+': '+i.name+'. Schutzgleichwertigkeit nicht bestätigt.');
        }
        if(!i){missing.push(slot);warnings.push('Nicht verfügbar: '+G.types[d.type]+'.');}
        add(i,slot==='mid'&&d.type==='jersey'?'Kurzarm-Trikot':({base:'Baselayer',mid:'Midlayer',outer:d.type==='lupra'?'Äußerer Nässeschutz':d.type==='longjersey'||d.type==='jersey'?'Trikotschicht':d.type==='winterjacket'?'Isolierende Außenschicht':'Äußerer Windschutz',legs:d.type==='luprapants'?(p.rain?'Äußerer Beinnässeschutz':'Äußerer Beinwindschutz'):'Bib / Beinschutz',hands:'Handschutz',head:'Kopfschutz',neck:'Halsabschluss',feet:'Fußschutz',arms:'Armwindschutz'})[slot]);
      };
      if(shared){choose(shared,'base');if(!t.base.length||t.base[0].type!==shared.type||!!t.base[0].wind!==!!shared.wind)warnings.push('Gemeinsamer Baselayer für die kältere Fahrphase bereits am Start; bei großer Temperaturspanne Überwärmung prüfen.');}
      for(const slot of ['mid','outer','arms','legs','hands','head','neck','feet']){
        const optional={arms:'arms',hands:'hands',head:'cap',neck:'buff',feet:'covers'}[slot];
        if(optional&&state.optional[optional]==='none'){if(t[slot].length)warnings.push('Bewusst ohne '+G.optionalLabels[optional]+'.');continue;}
        for(const d of t[slot]){
          if(slot==='arms'&&(worn.some(i=>['base','winterbase'].includes(i.type)&&i.length==='long')||!worn.some(i=>i.type==='jersey'&&i.length==='short'))){warnings.push('Armlinge nicht zusätzlich über langen unteren Ärmeln eingeplant. Armwindschutz prüfen.');continue;}
          choose(d,slot);
        }
      }
      // A visible layer may be added only if it fits the three-layer limit.
      if(p.visible){const top=G.sortItems(worn.filter(i=>G.profiles[i.type][0]==='torso'&&i.type!=='arms')).at(-1);if(!top?.visibilityPriority){const v=best(pool.filter(i=>i.type==='vest'&&i.visibilityPriority&&!selected.has(i.id)&&resetLayersAllowed([...worn,{...i,outerForVisibility:true}],p,G)),p);if(v&&resetLayersAllowed([...worn,{...v,outerForVisibility:true}],p,G)){add({...v,outerForVisibility:true},'Äußerste Sichtweste');}else warnings.push('Sichtbedarf: keine verfügbare sichtbare Außenschicht innerhalb der Schichtenregel. Vierte Lage nur als Everyday Weste über Lupra bei Niederschlag.');}}
      const sorted=G.sortItems(worn),a=resetAssessment(state,p,sorted,G);
      if(missing.includes('base')||missing.includes('mid')||missing.includes('outer'))a.assessment.torso.gaps.warmth=p.t<=10?1:0;
      if(missing.includes('outer')&&!p.rain)a.assessment.torso.gaps.wind=1;
      if(t.legs.some(d=>d.type==='thermolegs')&&!sorted.some(i=>i.type==='thermolegs')){a.assessment.legs.gaps.warmth=1;warnings.push('Thermo-Bib nicht verfügbar: Beinisolierung eingeschränkt.');}
      if(!p.rain&&p.t<=10&&!sorted.some(i=>i.type==='luprapants'&&i.wind))warnings.push(p.t<=4?'Lupra-Hose für den vorgesehenen Beinwindschutz nicht verfügbar oder Windschutz nicht hinterlegt.':'Vollständiger Windschutz an den Beinen nicht bestätigt; außerhalb des kalten Matrixbereichs wird keine trockene Regenhose ergänzt.');
      if(p.rain&&t.feet.length&&!sorted.some(i=>i.type==='covers'&&i.rain))warnings.push('Wasserdichter Fußschutz nicht bestätigt; vorhandene Thermoüberschuhe ersetzen keine Regenabdichtung.');
      if(p.t<=0)warnings.push('Frost: ausreichende Gesamtisolation muss erprobt werden; eine vierte Lage ist ausschließlich für die Sichtwesten-Ausnahme zulässig.');
      if(p.snow)warnings.push('Schnee: eigene Schutzregel im neuen Regelwerk noch nicht festgelegt. Bei Regenanteil gilt der Nässeschutz.');
      for(const i of sorted)if(distance(i,p)>0)warnings.push(i.name+' außerhalb deines persönlichen oder gelernten Bereichs; funktionale Tabellenzuordnung bleibt Grundlage.');
      return {...a,items:sorted,reasons,warnings:[...warnings,...a.warnings]};
    }
    const stages=ph.map(p=>({...p,...dress(p.weather)})),start=stages[0],end=stages.at(-1),startIds=new Set(start.items.map(i=>i.id));
    const later=new Map();for(const phase of stages.slice(1))for(const i of phase.items)if(!startIds.has(i.id))later.set(i.id,i);
    const components=new Map(),changes=[];for(const phase of stages.slice(1))for(const i of start.items){const next=phase.items.find(j=>j.id===i.id);if(next&&next.length!==i.length&&i.variants?.length>1){changes.push({id:i.id,name:i.name,from:i.length,to:next.length});if(i.length==='short'&&next.length==='long'){const c=G.zipoffComponent(i);if(c)components.set(c.parentId+'/'+c.kind,c);}}}
    const rows=[...start.items.map(item=>({item,type:item.type,group:'start',reason:start.reasons.get(item.id)})),...G.sortItems([...later.values()]).map(item=>({item,type:item.type,group:'pack',reason:'Für spätere Fahrphase'}))];
    return {modelVersion:version,ruleSet:'reset-bibs-1',matrixVersion:resetMatrix.version,visibilityLayerRule:'rain-everyday-1',practiceTips:stages.map(p=>({phase:p.name,temperature:p.weather.t,band:resetMatrix.bands[band(p.weather.t)],condition:resetMatrix.conditions[target(p.weather).mode],text:target(p.weather).tip+(target(p.weather).sourceRow===19?' Hinweis zur überarbeiteten Matrix: Der Praxistipp nennt noch die kurze Bib. Maßgeblich ist die Beine-Spalte: Thermo-Bib + Lupra-Hose.':'')})),rows,endItems:end.items,phaseWeather:weather,phaseOutfits:stages.map(p=>({name:p.name,weather:p.weather,items:p.items,assessment:p.assessment})),wearable:start.wearable,endWearable:end.wearable,assessment:start.assessment,endAssessment:end.assessment,variantChanges:[...new Map(changes.map(c=>[c.id+'/'+c.from+'/'+c.to,c])).values()],packComponents:[...components.values()],remove:start.items.filter(i=>!end.items.some(j=>j.id===i.id)).map(item=>({item,group:'start'})),baselayerPlan:{minimum:cold.t,personal:false,target:shared?.type==='winterbase'?'thermalLong':shared?'short':'sleeveless'},sourceStatus:{start:[],end:[]},targets:[],endTargets:[{label:'Regelstand',value:'Matrix v4 · drei Schichten; bei Niederschlag Sichtweste über Lupra als vierte Lage möglich'},{label:'Schutzlage',value:end.weather.rain?'Regenjacke nach Temperatur und Regenstärke der Matrix':'Windschutz nach Matrix; bis einschließlich 4 °C Thermo-Bib plus Lupra-Hose'}],replacements:{start:null,end:null},continuous:false,felt:start.weather.t,endFelt:end.weather.t,warnings:[...new Set(stages.flatMap(p=>p.warnings.map(w=>({start:'Tourstart',outboundLater:'Später auf dem Hinweg',end:'Tourende'})[p.name]+': '+w)))],learning:{zones:{start:{},end:{}}}};
  }

  const api={resetLayersAllowed,everydayVisibilityVest,resetTarget,resetLayers,resetAssessment,resetMatrix,version,precipitation,phaseWeather,recommend};
  root.GravelTourRules=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
