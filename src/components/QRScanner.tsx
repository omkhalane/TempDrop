"use client";
import {useEffect,useRef,useState} from "react";
type Detector={detect(source:ImageBitmapSource):Promise<{rawValue:string}[]>};
type DetectorConstructor=new (options:{formats:string[]})=>Detector;
export function QRScanner({onScan,disabled=false}:{onScan:(value:string)=>void;disabled?:boolean}){
 const [active,setActive]=useState(false),[error,setError]=useState("");const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),generation=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null),callback=useRef(onScan);callback.current=onScan;
 function release(){generation.current++;if(timer.current)clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;}
 useEffect(()=>()=>release(),[]);
 function stop(){release();setActive(false);}
 async function start(){setError("");const Constructor=(window as unknown as {BarcodeDetector?:DetectorConstructor}).BarcodeDetector;if(!Constructor||!navigator.mediaDevices?.getUserMedia){setError("Camera QR scanning is unavailable in this browser. Use your phone camera or paste the invitation instead.");return;}release();const g=generation.current;setActive(true);try{const detector=new Constructor({formats:["qr_code"]});const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});if(g!==generation.current){media.getTracks().forEach(t=>t.stop());return;}stream.current=media;if(!video.current)throw Error("Camera unavailable");video.current.srcObject=media;await video.current.play();async function scan(){if(g!==generation.current||!video.current)return;try{const results=await detector.detect(video.current);if(g!==generation.current)return;if(results[0]?.rawValue){stop();callback.current(results[0].rawValue);return;}}catch{}if(g===generation.current)timer.current=setTimeout(scan,250);}void scan();}catch(e){if(g===generation.current){stop();setError(e instanceof Error?e.message:"Camera permission unavailable.");}}}
 return <div className="td-qrscanner"><button type="button" className="td-secondary" disabled={disabled&&!active} onClick={active?stop:start}>{active?"Stop QR scanner":"Scan QR code"}</button>{active&&<video ref={video} muted playsInline aria-label="QR scanner camera preview"/>}{error&&<p role="alert" className="td-error">{error}</p>}</div>;
}
