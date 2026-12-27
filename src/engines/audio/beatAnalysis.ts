export interface BeatAnalysis { bpm: number; peaks: number[]; duration: number; }
/** Browser-local onset estimate based on short-window RMS energy; BPM is a heuristic, not a transcription-grade beat tracker. */
export async function analyzeAudioBlob(blob: Blob): Promise<BeatAnalysis> {
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) throw new Error('Web Audio API không được hỗ trợ ở trình duyệt này.');
  const context = new AudioContextClass();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const data = decoded.getChannelData(0); const sampleRate = decoded.sampleRate; const windowSize = 1024; const hop = 512;
    const energy: number[] = [];
    for (let start=0; start+windowSize<data.length; start+=hop) { let sum=0; for(let i=0;i<windowSize;i++){const v=data[start+i];sum+=v*v;} energy.push(Math.sqrt(sum/windowSize)); }
    const novelty = energy.map((v,i)=>Math.max(0,v-(energy[i-1]??0)));
    const threshold = novelty.reduce((a,b)=>a+b,0)/Math.max(1,novelty.length)*1.65;
    const peaks:number[]=[]; let last=-Infinity;
    novelty.forEach((v,i)=>{if(v>threshold && i-last>Math.round(sampleRate/hop*.22)){peaks.push(i*hop/sampleRate);last=i;}});
    const intervals:number[]=[]; for(let i=1;i<peaks.length;i++){const d=peaks[i]-peaks[i-1];if(d>.25&&d<1.2)intervals.push(d);}
    intervals.sort((a,b)=>a-b); const median=intervals.length?intervals[Math.floor(intervals.length/2)]:.5;
    let bpm=Math.round(60/median); while(bpm<70)bpm*=2; while(bpm>180)bpm=Math.round(bpm/2);
    return { bpm, peaks, duration: decoded.duration };
  } finally { await context.close(); }
}
