/* 습관 트래커와 운동 기록이 같이 쓰는 소리 엔진.
   음을 미리 만들어 두고 틀기만 해서 가볍고, 소리 장치가 준비 안 됐을 때의 음은 쌓아 두지 않고 버린다. */
window.Snd=(()=>{
  const Ctx=window.AudioContext||window.webkitAudioContext,bank=new Map();
  let ac=null,out=null,stuck=false,since=0,last=0;
  const api={on:()=>true,warm:[]};
  function make(){
    ac=new Ctx({latencyHint:'interactive'});out=ac.createGain();out.gain.value=5.4;
    const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3600;lp.Q.value=.3;
    const cp=ac.createDynamicsCompressor();cp.threshold.value=-10;cp.knee.value=8;cp.ratio.value=8;cp.attack.value=.003;cp.release.value=.12;
    const mg=ac.createGain();mg.gain.value=1.12;
    out.connect(lp);lp.connect(cp);cp.connect(mg);mg.connect(ac.destination);
    /* 자주 쓰는 음은 한가할 때 미리 만들어 둔다 */
    const a=ac;api.warm.forEach(([f,d],i)=>setTimeout(()=>{if(a===ac)try{tone(f,d)}catch{}},60+i*12));
  }
  function drop(){const a=ac;ac=out=null;stuck=false;since=0;if(a)try{a.close().catch(()=>{})}catch{}}
  /* 손이 닿을 때마다 확인: 자고 있으면 깨우고, 깨워도 안 일어나면 새로 만든다 */
  function wake(){
    if(!Ctx||!api.on())return;
    try{
      if(ac&&(ac.state==='closed'||stuck&&ac.state!=='running'))drop();
      if(!ac)make();
      if(ac.state==='running'){since=0;stuck=false;return}
      const a=ac;a.resume().catch(()=>{});
      const s=a.createBufferSource();s.buffer=a.createBuffer(1,1,a.sampleRate);s.connect(a.destination);s.start(0);
      if(!since)since=performance.now();else if(performance.now()-since>1200)stuck=true;
    }catch{}
  }
  for(const e of['pointerdown','touchend','pointerup','click','keydown'])addEventListener(e,wake,{capture:true,passive:true});
  /* 다른 화면으로 넘어갈 때 소리 장치를 놓아줘야 다음 화면에서 소리가 난다 */
  addEventListener('pagehide',drop);
  /* 마림바 같은 둥근 음 하나를 통째로 만들어 둔다 */
  function tone(f,dur){
    const sr=ac.sampleRate,k=f+'|'+dur+'|'+sr;let b=bank.get(k);if(b)return b;
    const n=Math.ceil((dur+.03)*sr),up=.004*sr;b=ac.createBuffer(1,n,sr);const d=b.getChannelData(0);
    for(const[m,a,q]of[[1,1,1],[2,.2,.45],[3.01,.06,.3]]){
      const w=2*Math.PI*f*m/sr,c=2*Math.cos(w),dec=Math.exp(-6.2/(dur*q*sr));let y1=0,y2=-Math.sin(w),e=a;
      for(let i=0;i<n;i++){const y=c*y1-y2;d[i]+=y1*e*(i<up?i/up:1);y2=y1;y1=y;e*=dec}
    }
    const fade=Math.min(n,.02*sr|0);for(let i=0;i<fade;i++)d[n-1-i]*=i/fade;
    bank.set(k,b);return b;
  }
  /* 음 하나 틀기. t는 소리 장치 시각 */
  api.note=(f,t,dur,vol)=>{
    const s=ac.createBufferSource(),g=ac.createGain();s.buffer=tone(f,dur);g.gain.value=vol;s.connect(g);g.connect(out);s.start(Math.max(t,ac.currentTime));return s;
  };
  /* 준비됐으면 바로, 막 깨어나는 중이면 아주 잠깐만 기다린다 */
  api.use=fn=>{
    if(!api.on()||!ac)return;
    const run=()=>{try{fn(ac,out,ac.currentTime+.002)}catch{}};
    if(ac.state==='running')return run();
    const a=ac,t=performance.now();a.resume().then(()=>{if(a===ac&&performance.now()-t<180)run()}).catch(()=>{});
  };
  /* 너무 촘촘한 소리는 건너뛴다 */
  api.gap=ms=>{const t=performance.now();if(t-last<ms)return false;last=t;return true};
  api.ready=()=>!!ac&&ac.state==='running';
  api.wake=wake;
  return api;
})();
