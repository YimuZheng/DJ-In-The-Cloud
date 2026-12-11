import {beatPhase, alignedPosition} from './beat-analysis.js';
// Phase 2.5: source -> trim -> EQ -> filter / FX -> meter -> fader -> crossfade -> master; pre-fader cue branch.
export class Deck {
  constructor(context, master, cueBus) {
    this.context = context;
    this.trim = context.createGain();
    this.low = makeEQ(context, 'lowshelf', 250);
    this.mid = makeEQ(context, 'peaking', 1000);
    this.high = makeEQ(context, 'highshelf', 4000);
    this.meter = context.createAnalyser();
    this.meter.fftSize = 2048;
    this.meterSamples = new Float32Array(this.meter.fftSize);
    this.crossGain = context.createGain();
    this.channelGain = context.createGain();
    this.channelGain.gain.value = 0.7;
    this.trim.connect(this.low);
    this.low.connect(this.mid);
    this.mid.connect(this.high);
    this.filter = context.createBiquadFilter(); this.filter.type='lowpass'; this.filter.frequency.value=context.sampleRate/2; this.filter.Q.value=.707;
    this.filterDry=context.createGain();this.filterWet=context.createGain();this.filterWet.gain.value=0;
    this.high.connect(this.filterDry);this.high.connect(this.filter);this.filter.connect(this.filterWet);
    this.fxInput=context.createGain();this.filterDry.connect(this.fxInput);this.filterWet.connect(this.fxInput);
    this.fxInput.connect(this.meter);
    this.echoSend=context.createGain();this.echoSend.gain.value=0;this.delay=context.createDelay(2);this.delay.delayTime.value=.3;
    this.feedback=context.createGain();this.feedback.gain.value=.32;this.echoReturn=context.createGain();this.echoReturn.gain.value=.65;
    this.fxInput.connect(this.echoSend);this.echoSend.connect(this.delay);this.delay.connect(this.feedback);this.feedback.connect(this.delay);this.delay.connect(this.echoReturn);this.echoReturn.connect(this.meter);
    this.reverbSend=context.createGain();this.reverbSend.gain.value=0;this.reverb=context.createConvolver();this.reverb.buffer=makeImpulse(context);this.reverbSend.connect(this.reverb);this.fxInput.connect(this.reverbSend);this.reverb.connect(this.meter);
    this.cueGain=context.createGain();this.cueGain.gain.value=0;this.meter.connect(this.cueGain);this.cueGain.connect(cueBus);
    this.keyLock=false;this.workletReady=false;this.scratch=null;
    this.meter.connect(this.channelGain);
    this.channelGain.connect(this.crossGain);
    this.crossGain.connect(master);
    this.buffer = null;
    this.source = null;
    this.offset = 0;
    this.startedAt = 0;
    this.playing = false;
    this.loading = false;
    this.loadVersion = 0;
    this.name = '';
    this.resetTransport();
  }
  resetTransport() {
    this.tempo = 1; this.bend = 1; this.rate = 1;
    this.grid = null; this.syncPending = false;
    this.cue = 0; this.cuePreview = false;
    this.hotCues = Array(8).fill(null);
    this.loopIn = null; this.loopOut = null; this.loopActive = false;
  }
  get duration() { return this.buffer?.duration ?? 0; }
  get position() {
    if(this.scratch)return this.scratch.position;
    let pos = this.offset + (this.playing ? (this.context.currentTime - this.startedAt) * this.rate : 0);
    if (this.loopActive && pos >= this.loopOut) pos = this.loopIn + (pos - this.loopIn) % (this.loopOut - this.loopIn);
    return clamp(pos, 0, this.duration);
  }
  async load(file) {
    const version = ++this.loadVersion;
    this.loading = true; this.endScratch(false); this.pause(); this.buffer = null; this.offset = 0; this.name = ''; this.resetTransport();
    try {
      const buffer = await this.context.decodeAudioData(await file.arrayBuffer());
      if (version !== this.loadVersion) return false;
      this.buffer = buffer; this.name = file.name; return true;
    } catch (error) { if (version !== this.loadVersion) return false; throw error; }
    finally { if (version === this.loadVersion) this.loading = false; }
  }
  play() {
    if (!this.buffer || this.playing || this.loading || this.scratch) return;
    if (this.offset >= this.duration) this.offset = 0;
    const source = this.keyLock && this.workletReady ? this.makeWorklet('stretch',this.offset) : this.context.createBufferSource();
    if(!source.isWorklet){source.buffer = this.buffer; source.playbackRate.value = this.rate;
    if (this.loopActive) { source.loopStart = this.loopIn; source.loopEnd = this.loopOut; source.loop = true; }}
    source.connect(this.trim);
    source.onended = () => {
      source.disconnect(); if (this.source !== source) return;
      this.source = null; this.offset = this.duration; this.playing = false;
    };
    this.startedAt = this.context.currentTime;
    if(!source.isWorklet)source.start(this.startedAt, this.offset); this.source = source; this.playing = true;
  }
  pause() {
    if (!this.playing) return;
    this.offset = this.position;
    const source = this.source; this.source = null; this.playing = false;
    source.stop(); source.disconnect();
  }
  seek(seconds) {
    if (!this.buffer) return;
    this.endScratch(false);
    const wasPlaying = this.playing; this.pause();
    this.offset = clamp(seconds, 0, this.duration);
    if (this.loopActive && (this.offset < this.loopIn || this.offset >= this.loopOut)) this.loopActive = false;
    if (wasPlaying && this.offset < this.duration) this.play();
  }
  updateRate(tempo, bend) {
    const now = this.context.currentTime;
    this.offset = this.position; this.startedAt = now;
    this.tempo = tempo; this.bend = bend; this.rate = tempo * bend;
    if (this.source) this.source.playbackRate.setValueAtTime(this.rate, now);
  }
  setTempo(percent) { this.syncPending=false; this.updateRate(1 + clamp(percent,-16,16)/100, this.bend); }
  setBend(factor) { this.updateRate(this.tempo, clamp(factor,0.96,1.04)); }
  cueDown() {
    if (!this.buffer || this.loading || this.cuePreview) return;
    if (this.playing) { this.pause(); this.seek(this.cue); return; }
    if (Math.abs(this.position - this.cue) > 0.005) {
      this.cue = Math.min(this.position, Math.max(0,this.duration-0.001)); this.seek(this.cue);
    } else { this.seek(this.cue); this.cuePreview = true; this.play(); }
  }
  cueUp() { if (this.cuePreview) { this.cuePreview = false; this.pause(); this.seek(this.cue); } }
  triggerHotCue(i) {
    if (!this.buffer || this.loading) return;
    if (this.hotCues[i] === null) this.hotCues[i] = Math.min(this.position,Math.max(0,this.duration-0.001));
    else { this.cuePreview = false; this.seek(this.hotCues[i]); this.play(); }
  }
  clearHotCue(i) { this.hotCues[i] = null; }
  markLoopIn() { this.setLoopActive(false); this.loopIn = this.position; this.loopOut = null; }
  markLoopOut() {
    const end = this.position;
    if (this.loopIn === null || end - this.loopIn < 0.05) return false;
    // Capture old position before changing bounds on an already active loop.
    this.setLoopActive(false); this.loopOut = end; this.setLoopActive(true); return true;
  }
  setLoopActive(active) {
    if (active && (this.loopIn === null || this.loopOut === null || this.loopOut - this.loopIn < 0.05)) return false;
    const wasPlaying = this.playing; this.pause(); this.loopActive = active;
    if (active && (this.offset < this.loopIn || this.offset >= this.loopOut)) this.offset = this.loopIn;
    if (wasPlaying) this.play(); return true;
  }
  makeWorklet(mode,offset){
    const b=this.buffer,node=new AudioWorkletNode(this.context,'deck-transport',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[Math.min(2,b.numberOfChannels)],parameterData:{rate:this.rate},processorOptions:{channels:Array.from({length:Math.min(2,b.numberOfChannels)},(_,i)=>b.getChannelData(i)),sourceRate:b.sampleRate,mode,offset,loop:mode==='stretch'&&this.loopActive,loopStart:this.loopIn??0,loopEnd:this.loopOut??b.duration}});
    node.isWorklet=true;node.playbackRate=node.parameters.get('rate');node.stop=()=>node.port.postMessage({stop:true});node.port.onmessage=({data})=>{if(data.ended)node.onended?.();};return node;
  }
  setKeyLock(active){if(active&&!this.workletReady)throw new Error('AudioWorklet unavailable.');if(this.scratch)throw new Error('Release vinyl first.');const playing=this.playing;this.pause();this.keyLock=!!active;if(playing)this.play();}
  beginScratch(){if(!this.buffer||!this.workletReady||this.scratch||this.loading)return false;const playing=this.playing,pos=this.position;this.pause();this.loopActive=false;this.cuePreview=false;this.syncPending=false;this.setBend(1);const node=this.makeWorklet('scratch',pos);node.connect(this.trim);this.scratch={node,position:pos,playing};return true;}
  moveScratch(delta){if(!this.scratch)return;this.scratch.position=clamp(this.scratch.position+delta,0,Math.max(0,this.duration-.001));this.scratch.node.port.postMessage({target:this.scratch.position*this.buffer.sampleRate});}
  endScratch(resume=true){if(!this.scratch)return;const {node,position,playing}=this.scratch;this.scratch=null;node.stop();node.disconnect();this.offset=position;if(resume&&playing)this.play();}
  setFilter(value){const v=clamp(value,-1,1),now=this.context.currentTime;const active=Math.abs(v)>.005;this.filter.type=v<0?'lowpass':'highpass';this.filter.frequency.setTargetAtTime(v<0?18000*(120/18000)**(-v):35*(6000/35)**v,now,.01);smoothGain(this.filterDry,active?0:1,now);smoothGain(this.filterWet,active?1:0,now);}
  setEcho(value){smoothGain(this.echoSend,value,this.context.currentTime);this.delay.delayTime.setTargetAtTime(this.grid?clamp(30/(this.grid.bpm*this.rate),.08,1):.3,this.context.currentTime,.015);}
  setReverb(value){smoothGain(this.reverbSend,value*.55,this.context.currentTime);}
  setCue(active){smoothGain(this.cueGain,active?1:0,this.context.currentTime);}
  setLevel(value) { smoothGain(this.channelGain, value, this.context.currentTime); }
  setTrim(db) { smoothParam(this.trim.gain, 10 ** (clamp(db, -12, 12) / 20), this.context.currentTime); }
  setEQ(band, db) {
    if (!['low', 'mid', 'high'].includes(band)) throw new Error('Unknown EQ band');
    smoothParam(this[band].gain, clamp(db, -24, 6), this.context.currentTime);
  }
  setCrossGain(value) { smoothGain(this.crossGain, value, this.context.currentTime); }
  readMeter() { return peakDb(this.meter, this.meterSamples); }
}
function makeImpulse(context){const n=Math.floor(context.sampleRate*1.4),b=context.createBuffer(2,n,context.sampleRate);let seed=17;for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;d[i]=(seed/4294967296*2-1)*(1-i/n)**3;}}return b;}
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function makeEQ(context, type, frequency) {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = 0.7;
  filter.gain.value = 0;
  return filter;
}
function peakDb(analyser, samples) {
  analyser.getFloatTimeDomainData(samples);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}
function smoothGain(node, value, now) { smoothParam(node.gain, clamp(value, 0, 1), now); }
function smoothParam(gain, value, now) {
  if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now);
  else { const current = gain.value; gain.cancelScheduledValues(now); gain.setValueAtTime(current, now); }
  gain.linearRampToValueAtTime(value, now + 0.015);
}
export class AudioEngine {
  constructor(context = new AudioContext()) {
    this.context = context;
    this.masterGain = this.context.createGain();
    this.masterGain.gain.value = 0.5;
    this.masterMeter = context.createAnalyser();
    this.masterMeter.fftSize = 2048;
    this.masterSamples = new Float32Array(this.masterMeter.fftSize);
    this.masterGain.connect(this.masterMeter);
    this.cueBus=context.createGain();this.cueVolume=context.createGain();this.cueVolume.gain.value=.5;this.cueBus.connect(this.cueVolume);
    this.masterDirect=context.createGain();this.cueDirect=context.createGain();this.cueDirect.gain.value=0;this.masterMeter.connect(this.masterDirect);this.cueVolume.connect(this.cueDirect);this.masterDirect.connect(context.destination);this.cueDirect.connect(context.destination);
    this.splitMaster=context.createGain();this.splitCue=context.createGain();for(const n of [this.splitMaster,this.splitCue]){n.channelCount=1;n.channelCountMode='explicit';n.channelInterpretation='speakers';n.gain.value=0;}this.masterMeter.connect(this.splitMaster);this.cueVolume.connect(this.splitCue);this.split=context.createChannelMerger(2);this.splitMaster.connect(this.split,0,0);this.splitCue.connect(this.split,0,1);this.split.connect(context.destination);
    this.cueStream=context.createMediaStreamDestination();this.cueVolume.connect(this.cueStream);
    this.decks = { A: new Deck(this.context, this.masterGain,this.cueBus), B: new Deck(this.context, this.masterGain,this.cueBus) };
    this.setCrossfader(0.5);
    this.samplerGain = context.createGain(); this.samplerGain.gain.value = 0.4; this.samplerGain.connect(this.masterGain);
    this.samples = Array.from({length:4},()=>({buffer:null,name:'',source:null,version:0}));
  }
  async resume() {
    if (this.context.state !== 'running') await this.context.resume();
    if (this.context.state !== 'running') throw new Error('Audio context did not start.');
  }
  async prepareAdvanced(){if(!this.context.audioWorklet)return false;try{await this.context.audioWorklet.addModule('./transport-worklet.js');for(const deck of Object.values(this.decks))deck.workletReady=true;return true;}catch(e){this.workletError=e.message;return false;}}
  setMonitorMode(mode){const now=this.context.currentTime;for(const [node,on] of [[this.masterDirect,mode==='master'||mode==='dual'],[this.cueDirect,mode==='cue'],[this.splitMaster,mode==='split'],[this.splitCue,mode==='split']])smoothGain(node,on?1:0,now);}
  setCueVolume(value){smoothGain(this.cueVolume,value,this.context.currentTime);}
  // One-shot sync: the other deck is the reference. No continuous tempo lock.
  syncDeck(id) {
    const target=this.decks[id], ref=this.decks[id==='A'?'B':'A'];
    if(!target.grid?.bpm||!ref.grid?.bpm||target.loading||ref.loading)throw new Error('Both decks need a valid beatgrid.');
    if(target.scratch||ref.scratch)throw new Error('Release vinyl before syncing.');
    if(target.loopActive||ref.loopActive)throw new Error('Exit active loops before syncing.');
    if(ref.bend!==1||target.bend!==1)throw new Error('Release Jog before syncing.');
    if(target.cuePreview||ref.cuePreview)throw new Error('Release CUE preview before syncing.');
    const rate=ref.grid.bpm*ref.tempo/target.grid.bpm;
    if(rate<.84-1e-8||rate>1.16+1e-8)throw new Error('Required tempo is outside ±16%.');
    if(target.playing&&!ref.playing)throw new Error('Start the reference deck before phase sync.');
    const align=()=>alignedPosition(target.position,target.duration,target.grid,beatPhase(ref.position,ref.grid));
    if(target.playing){
      const pos=align(); if(pos===null)throw new Error('No valid alignment position.');
      target.setTempo((rate-1)*100); target.seek(pos);target.syncPending=false;
      return 'BPM and beat phase aligned.';
    }
    target.setTempo((rate-1)*100);target.syncPending=true;
    return 'BPM matched. Phase alignment on next Play if reference is playing.';
  }
  playDeck(id) {
    const target=this.decks[id],ref=this.decks[id==='A'?'B':'A'];
    if(target.syncPending){
      target.syncPending=false;
      if(ref.playing&&target.grid&&ref.grid&&!target.loopActive&&!ref.loopActive&&ref.bend===1&&target.bend===1&&!ref.cuePreview){
        const rate=ref.grid.bpm*ref.tempo/target.grid.bpm;
        if(rate>=.84-1e-8&&rate<=1.16+1e-8){
          const pos=alignedPosition(target.position,target.duration,target.grid,beatPhase(ref.position,ref.grid));
          if(pos!==null){target.setTempo((rate-1)*100);target.seek(pos);target.play();return 'Playing — sync aligned.';}
        }
      }
      target.play();return 'Playing — phase sync unavailable; press SYNC again.';
    }
    target.play();return 'Playing.';
  }
  setMasterLevel(value) { smoothGain(this.masterGain, value, this.context.currentTime); }
  setCrossfader(value) {
    const x = clamp(value, 0, 1);
    this.decks.A.setCrossGain(x === 1 ? 0 : Math.cos(x * Math.PI / 2));
    this.decks.B.setCrossGain(x === 0 ? 0 : Math.sin(x * Math.PI / 2));
  }
  async loadSample(i,file) {
    const slot=this.samples[i], version=++slot.version; this.stopSample(i); slot.buffer=null; slot.name='';
    const buffer=await this.context.decodeAudioData(await file.arrayBuffer());
    if(version!==slot.version)return false; slot.buffer=buffer; slot.name=file.name; return true;
  }
  triggerSample(i) {
    const slot=this.samples[i]; if(!slot.buffer)return; this.stopSample(i);
    const source=this.context.createBufferSource(); source.buffer=slot.buffer; source.connect(this.samplerGain); slot.source=source;
    source.onended=()=>{source.disconnect();if(slot.source===source)slot.source=null;}; source.start();
  }
  stopSample(i) { const slot=this.samples[i]; if(slot.source){const source=slot.source;slot.source=null;source.stop();source.disconnect();} }
  setSamplerLevel(value) { smoothGain(this.samplerGain,value,this.context.currentTime); }
  readMasterMeter() { return peakDb(this.masterMeter, this.masterSamples); }
}
