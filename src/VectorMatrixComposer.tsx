import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { alignVectorMatrixRows, parseVectorMatrixRow, type VectorMatrixRow } from './vector-matrix';

export function VectorMatrixComposer({position,onFinish,onCancel}:{position:{x:number;y:number};onFinish:(rows:VectorMatrixRow[])=>void;onCancel:()=>void}) {
 const [rows,setRows]=useState<VectorMatrixRow[]>([]);
 const [draft,setDraft]=useState('');
 const [invalid,setInvalid]=useState(false);
 const inputRef=useRef<HTMLInputElement>(null);
 const columns=rows[0]?.length;
 useEffect(()=>inputRef.current?.focus(),[]);
 useEffect(()=>{
  function finishOnOutsideClick(event:PointerEvent){
   const target=event.target;
   if(target instanceof Element&&target.closest('.vector-matrix-composer'))return;
   if(draft.trim()){
    const row=parseVectorMatrixRow(draft,columns);
    if(row){onFinish([...rows,row]);return}
    setInvalid(true);event.preventDefault();event.stopPropagation();return;
   }
   if(rows.length)onFinish(rows);else onCancel();
  }
  document.addEventListener('pointerdown',finishOnOutsideClick,true);
  return()=>document.removeEventListener('pointerdown',finishOnOutsideClick,true);
 },[columns,draft,onCancel,onFinish,rows]);

 function finish(){if(rows.length)onFinish(rows);else onCancel()}
 function keyDown(event:KeyboardEvent<HTMLInputElement>){
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();
   if(rows.length)finish();else onCancel();
   return;
  }
  if(event.key!=='Enter')return;
  event.preventDefault();event.stopPropagation();
  if(!draft.trim()){
   if(rows.length)finish();else setInvalid(true);
   return;
  }
  const row=parseVectorMatrixRow(draft,columns);
  if(!row){setInvalid(true);return}
  setRows(previous=>[...previous,row]);setDraft('');setInvalid(false);
 }

 const longest=Math.max(1,draft.length,...alignVectorMatrixRows(rows).map(row=>row.length));
 const style={left:position.x,top:position.y} as CSSProperties;
 return <div className="vector-matrix-composer" style={style} role="group" aria-label="Vector or matrix editor" onPointerDown={event=>event.stopPropagation()}>
  <span className="vector-matrix-bracket vector-matrix-bracket-left" aria-hidden="true" />
  <div className="vector-matrix-lines">
   {alignVectorMatrixRows(rows).map((row,index)=><div className="vector-matrix-row" key={index}>{row}</div>)}
   <input ref={inputRef} aria-label={columns===undefined?'Vector values':'Next matrix row'} aria-invalid={invalid} value={draft} style={{width:`${longest}ch`}} onChange={event=>{setDraft(event.target.value);setInvalid(false)}} onKeyDown={keyDown}/>
  </div>
  <span className="vector-matrix-bracket vector-matrix-bracket-right" aria-hidden="true" />
 </div>;
}
