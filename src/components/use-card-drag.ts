import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

/** Fuera del rectángulo que ocupan todos los días a la vista; el espacio entre dos días cuenta como dentro. */
const outsideAgenda=(x:number,y:number)=>{
 const days=[...document.querySelectorAll(".agenda-day")].map(day=>day.getBoundingClientRect());
 return days.length>0&&(x<Math.min(...days.map(r=>r.left))||x>Math.max(...days.map(r=>r.right))||y<Math.min(...days.map(r=>r.top))||y>Math.max(...days.map(r=>r.bottom)));
};

/** Arrastre de tarjetas con ratón o dedo (en táctil, tras mantener pulsado). Suelta sobre [data-drop] o fuera de los días de la agenda. */
export function useCardDrag<T>({onStart,onDrop,onDropOutside,onEnd}:{onStart:(item:T)=>void;onDrop:(item:T,target:string)=>void;onDropOutside:(item:T)=>void;onEnd:()=>void}){
 const stop=useRef<()=>void>(()=>{}),dragged=useRef(false);
 useEffect(()=>()=>stop.current(),[]);
 const start=(item:T,label:string)=>(down:ReactPointerEvent<HTMLElement>)=>{
  if(down.button!==0||!down.isPrimary)return;
  stop.current();dragged.current=false;
  const touch=down.pointerType==="touch",origin={x:down.clientX,y:down.clientY};
  let ghost:HTMLElement|null=null,over:HTMLElement|null=null,timer=0;
  const lift=(x:number,y:number)=>{
   dragged.current=true;
   ghost=document.createElement("div");ghost.className="agenda-ghost";ghost.textContent=label;
   // Dentro del panel para heredar sus estilos.
   (document.querySelector(".admin-shell")??document.body).appendChild(ghost);
   onStart(item);place(x,y);
  };
  const place=(x:number,y:number)=>{
   if(!ghost)return;
   ghost.style.left=`${x+12}px`;ghost.style.top=`${y+12}px`;
   const outside=outsideAgenda(x,y);
   ghost.toggleAttribute("data-outside",outside);ghost.textContent=outside?`Cancelar cita: ${label}`:label;
   const next=document.elementFromPoint(x,y)?.closest<HTMLElement>("[data-drop]")??null;
   if(next!==over){over?.removeAttribute("data-over");next?.setAttribute("data-over","");over=next;}
  };
  const move=(e:PointerEvent)=>{
   const far=Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>8;
   if(!ghost){
    if(!far)return;
    // Un deslizamiento antes de la pulsación larga es desplazamiento de página.
    if(touch){finish();return;}
    lift(e.clientX,e.clientY);return;
   }
   place(e.clientX,e.clientY);
   if(e.clientY<70)window.scrollBy(0,-14);else if(e.clientY>window.innerHeight-70)window.scrollBy(0,14);
  };
  const up=(e:PointerEvent)=>{const target=over?.dataset.drop,outside=!!ghost&&outsideAgenda(e.clientX,e.clientY);finish();if(outside)onDropOutside(item);else if(target)onDrop(item,target);};
  const noScroll=(e:TouchEvent)=>{if(ghost)e.preventDefault();};
  const noMenu=(e:Event)=>e.preventDefault();
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape")finish();};
  function finish(){
   clearTimeout(timer);
   window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",up);window.removeEventListener("pointercancel",finish);
   window.removeEventListener("touchmove",noScroll);window.removeEventListener("contextmenu",noMenu);window.removeEventListener("keydown",key);
   over?.removeAttribute("data-over");over=null;
   if(ghost){ghost.remove();ghost=null;onEnd();}
  }
  stop.current=finish;
  window.addEventListener("pointermove",move);window.addEventListener("pointerup",up);window.addEventListener("pointercancel",finish);
  window.addEventListener("touchmove",noScroll,{passive:false});window.addEventListener("keydown",key);
  if(touch){window.addEventListener("contextmenu",noMenu);timer=window.setTimeout(()=>lift(origin.x,origin.y),350);}
 };
 /** true si el clic que llega es el final de un arrastre y no debe abrir la cita. */
 const wasDrag=()=>{const value=dragged.current;dragged.current=false;return value;};
 return {start,wasDrag};
}
