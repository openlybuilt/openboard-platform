import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Layers3, X } from 'lucide-react';
import { BoardThumbnail } from './BoardThumbnail';
import type { Board } from './storage';

export type BoardComponentLayer = { id:string; boardId:string; text:string };

export function BoardComponentPicker({boards,onAdd,onClose}:{boards:Board[];onAdd:(boardId:string,text:string)=>void;onClose:()=>void}) {
 const dialog=useRef<HTMLDialogElement>(null);
 const [boardId,setBoardId]=useState(boards[0]?.id??'');
 const [text,setText]=useState('');
 useEffect(()=>{dialog.current?.showModal();return ()=>dialog.current?.close()},[]);
 const selected=boards.find(board=>board.id===boardId);
 return <dialog ref={dialog} className="board-menu-dialog board-component-picker" aria-labelledby="board-component-title" onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close()}}>
  <div className="board-menu-dialog-head"><h2 id="board-component-title">Attach a board</h2><button type="button" aria-label="Close" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
  {boards.length?<form onSubmit={event=>{event.preventDefault();if(selected)onAdd(boardId,text.trim())}}>
   <label htmlFor="board-component-source">Board</label>
   <select id="board-component-source" value={boardId} onChange={event=>setBoardId(event.target.value)}>{boards.map(board=><option key={board.id} value={board.id}>{board.name}</option>)}</select>
   {selected&&<BoardThumbnail board={selected} theme="light"/>}
   <label htmlFor="board-component-text">Preview text</label>
   <textarea id="board-component-text" rows={3} maxLength={500} value={text} onChange={event=>setText(event.target.value)} placeholder="Describe what this board contains or why it matters."/>
   <div className="board-menu-dialog-actions"><button type="button" onClick={()=>dialog.current?.close()}>Cancel</button><button type="submit" className="board-menu-primary"><Layers3 size={15}/>Add board element</button></div>
  </form>:<p>Create another board before attaching it here.</p>}
 </dialog>;
}

export function BoardComponentPreview({boards,layers,activeId,onSelect,onClose}:{boards:Board[];layers:BoardComponentLayer[];activeId:string;onSelect:(id:string)=>void;onClose:()=>void}) {
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{dialog.current?.showModal();return ()=>dialog.current?.close()},[]);
 const activeIndex=layers.findIndex(layer=>layer.id===activeId);
 const active=layers[activeIndex]??layers.at(-1);
 const activeBoard=boards.find(board=>board.id===active?.boardId&&!board.deletedAt);
 if(!active)return null;
 const previous=layers.slice(0,Math.max(0,activeIndex));
 return <dialog ref={dialog} className="board-component-preview" aria-labelledby="board-component-preview-title" onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close()}}>
  <div className="board-component-preview-header"><div><span className="board-component-eyebrow">Board preview</span><h2 id="board-component-preview-title">{activeBoard?.name??'Board unavailable'}</h2></div><button type="button" aria-label="Close preview" onClick={()=>dialog.current?.close()}><X size={19}/></button></div>
  <div className="board-component-preview-stage" aria-label={`${previous.length+1} board layers`}>
   {previous.map((layer,index)=>{const board=boards.find(item=>item.id===layer.boardId&&!item.deletedAt);return <div key={layer.id} className="board-component-preview-layer board-component-preview-previous" style={{'--layer-index':index} as CSSProperties}>{board?<BoardThumbnail board={board} theme="light"/>:<div className="board-component-missing">Board unavailable</div>}</div>})}
   <div key={active.id} className="board-component-preview-layer board-component-preview-active">{activeBoard?<BoardThumbnail board={activeBoard} theme="light"/>:<div className="board-component-missing">This board was deleted or is unavailable.</div>}</div>
  </div>
  <p className="board-component-preview-text">{active.text||'No accompanying text was added for this board.'}</p>
  {layers.length>1&&<div className="board-component-layer-list" role="group" aria-label="Board layers">{layers.map((layer,index)=>{const board=boards.find(item=>item.id===layer.boardId);return <button key={layer.id} type="button" aria-pressed={layer.id===active.id} onClick={()=>onSelect(layer.id)}><span>Layer {index+1}</span><span>{board?.name??'Unavailable board'}</span></button>})}</div>}
 </dialog>;
}
