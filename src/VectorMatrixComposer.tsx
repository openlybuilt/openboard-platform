import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { parseVectorMatrixRow, type VectorMatrixRow } from './vector-matrix';

export function VectorMatrixComposer({position,onFinish,onCancel}:{position:{x:number;y:number};onFinish:(rows:VectorMatrixRow[])=>void;onCancel:()=>void}) {
 const [rows,setRows]=useState<VectorMatrixRow[]>([]);
 const [draft,setDraft]=useState('');
 const [error,setError]=useState('');
 const inputRef=useRef<HTMLInputElement>(null);
 const columns=rows[0]?.length;
 useEffect(()=>inputRef.current?.focus(),[]);

 function finish(){
  if(draft.trim()){
   setError('Press Enter to add this row before finishing.');inputRef.current?.focus();return;
  }
  if(rows.length)onFinish(rows);else onCancel();
 }
 function keyDown(event:KeyboardEvent<HTMLInputElement>){
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();
   if(rows.length)finish();else onCancel();
   return;
  }
  if(event.key!=='Enter')return;
  event.preventDefault();event.stopPropagation();
  if(!draft.trim()){
   if(rows.length)finish();else setError('Enter values separated by commas.');
   return;
  }
  const row=parseVectorMatrixRow(draft,columns);
  if(!row){
   setError(columns===undefined?'Add a value after each comma.':`This matrix needs ${columns} values in each row.`);
   return;
  }
  setRows(previous=>[...previous,row]);setDraft('');setError('');
 }

 const style={left:position.x,top:position.y} as CSSProperties;
 return <section className="vector-matrix-composer" style={style} aria-label="Create vector or matrix" onPointerDown={event=>event.stopPropagation()}>
  <div className="vector-matrix-caption" aria-live="polite">{columns===undefined?'VECTOR / MATRIX':`${rows.length===1?'VECTOR':'MATRIX'} · ${columns} COLUMNS`}</div>
  <div className="vector-matrix-entry">
   <span className="vector-matrix-bracket" aria-hidden="true">[</span>
   <div className="vector-matrix-lines">
    {rows.map((row,index)=><div className="vector-matrix-row" key={index}>{row.join(', ')}</div>)}
    <input ref={inputRef} aria-label={columns===undefined?'Vector values':'Next matrix row'} value={draft} placeholder={columns===undefined?'4, 7, 2':'Next row…'} onChange={event=>{setDraft(event.target.value);setError('')}} onKeyDown={keyDown}/>
   </div>
   <span className="vector-matrix-bracket" aria-hidden="true">]</span>
  </div>
  {error?<div className="vector-matrix-error" role="alert">{error}</div>:<div className="vector-matrix-hint">Values separated by commas · Enter adds a row · Empty Enter finishes</div>}
  <button className="vector-matrix-done" type="button" disabled={!rows.length} onClick={finish}>Done</button>
 </section>;
}
