"use client";
import { useEffect,useRef } from "react";

// Recuerda la posición de cada página de administración y la recupera al recargar.
export function useRememberScroll(pathname:string){
  const first=useRef(pathname),pending=useRef(true);
  useEffect(()=>{
    const key="citas.admin.scroll:"+pathname;
    if(pathname!==first.current)pending.current=false;
    let target=0;
    try{if(pending.current)target=Number(sessionStorage.getItem(key))||0;}catch{/* Sin almacenamiento no se recuerda. */}
    window.history.scrollRestoration="manual";
    let restoring=target>0,timer=0;
    const stop=()=>{restoring=false;pending.current=false;window.clearInterval(timer);};
    if(restoring){
      // El contenido llega después de cargar: se reintenta hasta que la página tenga altura suficiente.
      const until=Date.now()+5000;
      timer=window.setInterval(()=>{window.scrollTo(0,target);if(Math.abs(window.scrollY-target)<2||Date.now()>until)stop();},100);
    }
    const save=()=>{if(restoring)return;try{sessionStorage.setItem(key,String(Math.round(window.scrollY)));}catch{/* idem */}};
    const user=["wheel","touchstart","pointerdown","keydown"] as const;
    user.forEach(type=>window.addEventListener(type,stop,{passive:true}));
    window.addEventListener("scroll",save,{passive:true});
    return()=>{window.clearInterval(timer);user.forEach(type=>window.removeEventListener(type,stop));window.removeEventListener("scroll",save);};
  },[pathname]);
}
