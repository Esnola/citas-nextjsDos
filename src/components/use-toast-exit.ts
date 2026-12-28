import { useEffect,useState } from "react";

// Un aviso se ve 6 s y sale por la derecha antes de quitarse. `clear` debe ser estable.
export function useToastExit(toast:unknown,clear:()=>void){
 const [out,setOut]=useState<unknown>(null);
 const leaving=!!toast&&out===toast;
 useEffect(()=>{
  if(!toast)return;
  const timer=setTimeout(()=>setOut(toast),6000);
  return ()=>clearTimeout(timer);
 },[toast]);
 useEffect(()=>{
  if(!leaving)return;
  const timer=setTimeout(()=>{setOut(null);clear();},350);
  return ()=>clearTimeout(timer);
 },[leaving,clear]);
 return {leaving,dismiss:()=>setOut(toast)};
}
