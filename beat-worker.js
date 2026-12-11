import {analyzeBeats} from './beat-analysis.js';
self.onmessage=({data})=>{try{self.postMessage({result:analyzeBeats(data.channels,data.sampleRate)});}catch(error){self.postMessage({error:error.message});}};
