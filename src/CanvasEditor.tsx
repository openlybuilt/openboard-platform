import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { Excalidraw, convertToExcalidrawElements, getSceneVersion, getCommonBounds, FONT_FAMILY, ROUNDNESS, newElementWith, CaptureUpdateAction } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from '@excalidraw/excalidraw/types';
import { BoardCodeBlock } from './BoardCodeBlock';
import { VectorMatrixComposer } from './VectorMatrixComposer';
import { ColorPicker } from './ColorPicker';
import { WakeSlider } from './vendor/bencho/wake-slider';
import { createFlowchart, flowcharts } from './flowcharts';
import { FigureArrowheads, type FigureArrowMarker, type FigureArrowhead } from './FigureArrowheads';
import './vendor/bencho/wake-slider.css';
import type { ExcalidrawElementSkeleton } from '@excalidraw/excalidraw/data/transform';
import type { ExcalidrawTextElement } from '@excalidraw/excalidraw/element/types';
import { fontName, textStyle, type TextStyle } from './text-format';
import { ArrowLeft, Menu, MousePointer2, Hand, Square, Diamond, Circle, ArrowUpRight, Minus, Pencil, Type, Frame, Code2, Eraser, SlidersHorizontal, Trash2, Workflow, Grid2X2, Check, Plus, ArrowLeftRight, PanelsTopLeft } from 'lucide-react';
import { BoardMenu } from './BoardMenu';
import { readBoardFile } from './board-file';
import type { Board, CanvasBackground } from './storage';
import { ensureFrameFills, fitFrameFills } from './frame-fills';
import { formatVectorMatrix, type VectorMatrixRow } from './vector-matrix';
import { BoardComponentPicker, BoardComponentPreview, type BoardComponentLayer } from './BoardComponentDialogs';
import '@excalidraw/excalidraw/index.css';

const choices = [
 {type:'hand',label:'Pan',Icon:Hand}, {type:'selection',label:'Select',Icon:MousePointer2},
 {type:'rectangle',label:'Rectangle',Icon:Square}, {type:'diamond',label:'Diamond',Icon:Diamond},
 {type:'ellipse',label:'Ellipse',Icon:Circle}, {type:'arrow',label:'Arrow',Icon:ArrowUpRight},
 {type:'line',label:'Line',Icon:Minus}, {type:'freedraw',label:'Draw',Icon:Pencil},
 {type:'text',label:'Text',Icon:Type}, {type:'frame',label:'Frame',Icon:Frame},
 {type:'eraser',label:'Erase',Icon:Eraser},
] as const;

function TextSizeField({value,onCommit}:{value:number;onCommit:(size:number)=>void}){
 const [draft,setDraft]=useState(String(value));
 useEffect(()=>setDraft(String(value)),[value]);
 return <input type="number" aria-label="Text size" min="4" max="300" value={draft} onChange={event=>setDraft(event.target.value)} onBlur={()=>{const size=Number(draft);if(Number.isFinite(size)&&size>=4&&size<=300)onCommit(size);else setDraft(String(value))}} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();if(event.key==='Escape'){setDraft(String(value));event.currentTarget.blur()}}}/>;
}

export function legacyElements(board:Board) {
 const shapes:ExcalidrawElementSkeleton[] = board.nodes.map(n=>{
   const shape=String(n.data.shape??(n.className?.includes('decision')?'diamond':'card'));
   const type=shape==='diamond'?'diamond':shape==='circle'||shape==='ellipse'?'ellipse':'rectangle';
   const label=String(n.data.label??'');
   if(shape==='text' && label) return {id:n.id,type:'text',x:n.position.x,y:n.position.y,text:label,fontFamily:FONT_FAMILY.Helvetica,strokeColor:String(n.data.textColor??'#000000')};
   return {id:n.id,type,x:n.position.x,y:n.position.y,width:Number(n.style?.width??n.measured?.width??160),height:Number(n.style?.height??n.measured?.height??90),backgroundColor:String(n.data.fill??'#ffffff'),fillStyle:'solid',roughness:0,...(label?{label:{text:label,fontFamily:FONT_FAMILY.Helvetica,strokeColor:String(n.data.textColor??'#000000')}}:{})};
 });
 const ids=new Set(board.nodes.map(n=>n.id));
 for(const edge of board.edges) if(ids.has(edge.source)&&ids.has(edge.target)){const source=board.nodes.find(n=>n.id===edge.source)!;const target=board.nodes.find(n=>n.id===edge.target)!;const x=source.position.x+Number(source.style?.width??source.measured?.width??160)/2;const y=source.position.y+Number(source.style?.height??source.measured?.height??90);const tx=target.position.x+Number(target.style?.width??target.measured?.width??160)/2;const ty=target.position.y;shapes.push({type:'arrow',x,y,points:[[0,0],[tx-x,ty-y]],roughness:0,...(edge.label?{label:{text:String(edge.label),fontFamily:FONT_FAMILY.Helvetica}}:{})});}
 return convertToExcalidrawElements(shapes,{regenerateIds:false});
}

export function CanvasEditor({board,boards,update,saveStatus,onBack,onGuestSignIn,theme,onThemeChange}:{board:Board;boards:Board[];update:(board:Board)=>void;saveStatus:'saving'|'saved'|'not-saved'|'sync-unavailable'|null;onBack:()=>void;onGuestSignIn?:()=>void;theme:'light'|'dark';onThemeChange:(theme:'light'|'dark')=>void}) {
 const [api,setApi]=useState<ExcalidrawImperativeAPI|null>(null);
 const [open,setOpen]=useState(false);
 const [flowchartsOpen,setFlowchartsOpen]=useState(false);
 const [backgroundOpen,setBackgroundOpen]=useState(false);
 const [background,setBackground]=useState<CanvasBackground>(board.background??'plain');
 const [pageOrientation,setPageOrientation]=useState<'none'|'portrait'|'landscape'>('none');
 const [colorSelection,setColorSelection]=useState<{id:string;stroke:string;fill:string;canFill:boolean;labelId?:string;labelColor?:string}|null>(null);
 const [selectedText,setSelectedText]=useState<ExcalidrawTextElement|null>(null);
 const lastTextClick=useRef<{id:string;time:number}|null>(null);
 const lastLabelClick=useRef<{id:string;time:number}|null>(null);
 const labelEditing=useRef<{id:string;started:boolean}|null>(null);
 const labelDrag=useRef<{pointerId:number;id:string;containerId:string;clientX:number;clientY:number;x:number;y:number;customData:ExcalidrawTextElement['customData'];moved:boolean}|null>(null);
 const [richText,setRichText]=useState<Array<{element:ExcalidrawTextElement;x:number;y:number;zoom:number;editing:boolean}>>([]);
 const [gridView,setGridView]=useState({size:24,x:0,y:0});
 const [zoom,setZoom]=useState(Math.round((board.scene?.viewport?.zoom??1)*100));
 const [showProperties,setShowProperties]=useState(false);
 const [importError,setImportError]=useState('');
 const [selectionPosition,setSelectionPosition]=useState<{x:number;y:number}|null>(null);
 const [connectableId,setConnectableId]=useState<string|null>(null);
 const [swappableIds,setSwappableIds]=useState<string[]>([]);
 const [swapTarget,setSwapTarget]=useState<{x:number;y:number;width:number;height:number;angle:number}|null>(null);
 const [codeBlocks,setCodeBlocks]=useState<Array<{id:string;x:number;y:number;width:number;height:number;angle:number;zoom:number;data:Record<string,unknown>}>>([]);
 const [figureArrowheads,setFigureArrowheads]=useState<FigureArrowMarker[]>([]);
 const [boardComponentLayers,setBoardComponentLayers]=useState<BoardComponentLayer[]>([]);
 const [boardComponentPickerOpen,setBoardComponentPickerOpen]=useState(false);
 const [previewBoardComponentId,setPreviewBoardComponentId]=useState<string|null>(null);
 const [matrices,setMatrices]=useState<Array<{element:ExcalidrawTextElement;x:number;y:number;zoom:number;editing:boolean}>>([]);
 const [matrixEdit,setMatrixEdit]=useState<{id:string;x:number;y:number;value:string}|null>(null);
 const [activeTool,setActiveTool]=useState('selection');
 const [vectorMatrixTool,setVectorMatrixTool]=useState(false);
 const [vectorMatrixPosition,setVectorMatrixPosition]=useState<{x:number;y:number;worldX:number;worldY:number}|null>(null);
 const styleIntent=useRef(false);
 const modifiedPointer=useRef(false);
 const preferences=useRef(board.scene?.preferences ?? {});
 const [position,setPosition]=useState<{x:number;y:number}|null>(null);
 const canvasRef=useRef<HTMLDivElement>(null);
 const importRef=useRef<HTMLInputElement>(null);
 const viewportTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const dockRef=useRef<HTMLDivElement>(null);
 const drag=useRef<{x:number;y:number;left:number;top:number;moved:boolean}|null>(null);
 const boardRef=useRef(board); boardRef.current=board;
 useEffect(()=>()=>{if(viewportTimer.current)clearTimeout(viewportTimer.current)},[]);
 const clearSelection=()=>{
  if(!api)return;
  api.updateScene({appState:{selectedElementIds:{},selectedGroupIds:{},editingGroupId:null,selectedLinearElement:null}});
  setShowProperties(false);
 };
 useEffect(()=>{
  const closeOutside=(event:PointerEvent)=>{if(event.target instanceof Node&&!dockRef.current?.contains(event.target)&&!(event.target instanceof Element&&event.target.closest('.openboard-color-popup'))){setOpen(false);setFlowchartsOpen(false);setBackgroundOpen(false)}};
  document.addEventListener('pointerdown',closeOutside);
  return ()=>document.removeEventListener('pointerdown',closeOutside);
 },[]);
 // Excalidraw inverts the canvas in dark mode, including its background.
 useEffect(()=>{if(api)api.updateScene({appState:{viewBackgroundColor:background==='plain'?(board.canvasColor??(theme==='dark'?'#f0f0f0':'#ffffff')):'transparent'}})},[api,theme,background,board.canvasColor]);
 // A nearly transparent fill makes the entire card draggable without painting behind its rounded corners.
 const initial=useMemo(()=>ensureFrameFills((board.scene?.elements ?? legacyElements(board)).map(element=>{
  if(element.type==='text'&&element.customData?.kind==='openboard-vector-matrix'&&element.strokeColor!=='transparent')return {...element,strokeColor:'transparent',customData:{...element.customData,matrixColor:element.strokeColor}};
  if(element.customData?.kind==='arc-code-block')return {...element,type:'rectangle' as const,link:null,strokeColor:'transparent',backgroundColor:'#ffffff01',fillStyle:'solid' as const};
  if(['rectangle','ellipse','diamond'].includes(element.type)&&element.backgroundColor==='transparent')return {...element,backgroundColor:'#ffffff01',fillStyle:'solid' as const};
  return element;
 })),[board.id]);
 const version=useRef(getSceneVersion(initial));
 useEffect(()=>{
  if(boardRef.current.scene?.elements.some(element=>element.customData?.kind==='arc-code-block'&&(element.type!=='rectangle'||element.link!==null||element.backgroundColor!=='#ffffff01'||element.fillStyle!=='solid')||element.customData?.kind==='openboard-frame-fill'&&element.strokeColor!=='transparent'||['rectangle','ellipse','diamond'].includes(element.type)&&element.backgroundColor==='transparent') || (boardRef.current.scene?.elements.length??0)!==initial.length){
   update({...boardRef.current,scene:{...boardRef.current.scene,elements:initial}});
  }
 },[initial,update]);
 const onChange:NonNullable<ExcalidrawProps['onChange']>=useCallback((elements,state,files)=>{
   if(labelEditing.current){if(state.editingTextElement?.id===labelEditing.current.id)labelEditing.current.started=true;else if(labelEditing.current.started)labelEditing.current=null}
   if(api){
    const byId=new Map(elements.map(element=>[element.id,element]));
    const misplaced=elements.some(element=>{
     if(element.type!=='text'||!element.containerId||element.isDeleted||state.editingTextElement?.id===element.id||labelEditing.current?.id===element.id)return false;
     const offset=element.customData?.openboardLabelOffset as {x?:unknown;y?:unknown}|undefined;
     const container=byId.get(element.containerId);
     return !!container && !container.isDeleted && typeof offset?.x==='number' && typeof offset.y==='number' && (Math.abs(element.x-container.x-offset.x)>.01||Math.abs(element.y-container.y-offset.y)>.01);
    });
    if(misplaced){queueMicrotask(()=>{
     const current=api.getSceneElementsIncludingDeleted();const currentById=new Map(current.map(element=>[element.id,element]));
     const next=current.map(element=>{
      if(element.type!=='text'||!element.containerId||element.isDeleted||api.getAppState().editingTextElement?.id===element.id||labelEditing.current?.id===element.id)return element;
      const offset=element.customData?.openboardLabelOffset as {x?:unknown;y?:unknown}|undefined;
      const container=currentById.get(element.containerId);
      if(!container||container.isDeleted||typeof offset?.x!=='number'||typeof offset.y!=='number')return element;
      const x=container.x+offset.x,y=container.y+offset.y;
      return Math.abs(element.x-x)>.01||Math.abs(element.y-y)>.01?newElementWith(element,{x,y}):element;
     });
     if(next.some((element,index)=>element!==current[index]))api.updateScene({elements:next,captureUpdate:CaptureUpdateAction.NEVER});
    });return}
   }
   const fitted=fitFrameFills(elements);
   if(fitted&&api){queueMicrotask(()=>api.updateScene({elements:fitted,captureUpdate:CaptureUpdateAction.IMMEDIATELY}));return}
   if(api&&elements.some(element=>element.type==='text'&&textStyle(element)&&element.strokeColor!=='transparent'))queueMicrotask(()=>{
    const current=api.getSceneElementsIncludingDeleted();
    if(!current.some(element=>element.type==='text'&&textStyle(element)&&element.strokeColor!=='transparent'))return;
    api.updateScene({elements:current.map(element=>{
     if(element.type!=='text'||element.strokeColor==='transparent')return element;
     const style=textStyle(element);return style?newElementWith(element,{strokeColor:'transparent',customData:{...element.customData,openboardText:{...style,color:element.strokeColor}}}):element;
    }),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
   });
   setActiveTool(state.activeTool.type);
   const blocks=elements.filter(element=>!element.isDeleted&&element.customData?.kind==='arc-code-block').map(element=>({id:element.id,x:(element.x+state.scrollX)*state.zoom.value,y:(element.y+state.scrollY)*state.zoom.value,width:element.width,height:element.height,angle:element.angle,zoom:state.zoom.value,data:element.customData??{}}));
   setCodeBlocks(previous=>JSON.stringify(previous)===JSON.stringify(blocks)?previous:blocks);
   const arrowheads=elements.flatMap(element=>{
    if(element.isDeleted||element.type!=='arrow'||element.customData?.figureGuideArrow!==true||!element.points.length)return[];
    const start=element.points[0],end=element.points[element.points.length-1];
    const next=element.points[Math.min(1,element.points.length-1)],previous=element.points[Math.max(0,element.points.length-2)];
    const startAngle=Math.atan2(next[1]-start[1],next[0]-start[0]);
    const endAngle=Math.atan2(end[1]-previous[1],end[0]-previous[0]);
    const arrowheads=element.customData?.figureGuideArrowheads as {start:FigureArrowhead|null;end:FigureArrowhead|null}|undefined;
    const markers=[];
    if(arrowheads?.start)markers.push({id:`${element.id}-start`,x:(element.x+start[0]+state.scrollX)*state.zoom.value,y:(element.y+start[1]+state.scrollY)*state.zoom.value,angle:startAngle+Math.PI,color:element.strokeColor,width:element.strokeWidth*state.zoom.value,scale:state.zoom.value,arrowhead:arrowheads.start});
    if(arrowheads?.end)markers.push({id:`${element.id}-end`,x:(element.x+end[0]+state.scrollX)*state.zoom.value,y:(element.y+end[1]+state.scrollY)*state.zoom.value,angle:endAngle,color:element.strokeColor,width:element.strokeWidth*state.zoom.value,scale:state.zoom.value,arrowhead:arrowheads.end});
    return markers;
   });
   setFigureArrowheads(previous=>JSON.stringify(previous)===JSON.stringify(arrowheads)?previous:arrowheads);
   const componentLayers=elements.flatMap(element=>{
    if(element.isDeleted||element.customData?.kind!=='openboard-board-component')return[];
    const boardId=element.customData.boardId;
    return typeof boardId==='string'?[{id:element.id,boardId,text:String(element.customData.previewText??'')}]:[];
   });
   setBoardComponentLayers(previous=>JSON.stringify(previous)===JSON.stringify(componentLayers)?previous:componentLayers);
   const matrixOverlays=elements.flatMap(element=>!element.isDeleted&&element.type==='text'&&element.customData?.kind==='openboard-vector-matrix'?[{element:{...element},x:(element.x+state.scrollX)*state.zoom.value,y:(element.y+state.scrollY)*state.zoom.value,zoom:state.zoom.value,editing:state.editingTextElement?.id===element.id}]:[]);
   setMatrices(previous=>JSON.stringify(previous)===JSON.stringify(matrixOverlays)?previous:matrixOverlays);
   if(canvasRef.current){
    const matrix=state.editingTextElement?.type==='text'&&state.editingTextElement.customData?.kind==='openboard-vector-matrix'?state.editingTextElement:null;
    canvasRef.current.dataset.matrixEditing=matrix?'true':'false';
    if(matrix)canvasRef.current.style.setProperty('--matrix-edit-color',String(matrix.customData?.matrixColor??'#000000'));
   }
   if(background!=='plain'){
     const size=24*state.zoom.value;
     const x=(state.scrollX*state.zoom.value)%size,y=(state.scrollY*state.zoom.value)%size;
     setGridView(previous=>previous.size===size&&previous.x===x&&previous.y===y?previous:{size,x,y});
   }
   const selected=elements.filter(element=>!element.isDeleted && state.selectedElementIds[element.id]);
   const single=selected.length===1?selected[0]:null;
   const bound=single&&single.type!=='text'?elements.find(element=>!element.isDeleted&&element.type==='text'&&element.containerId===single.id):null;
   const selectedLabel=single?.type==='text'?single:bound?.type==='text'?bound:null;
   const labelSnapshot=selectedLabel?{...selectedLabel}:null;
   setSelectedText(previous=>JSON.stringify(previous)===JSON.stringify(labelSnapshot)?previous:labelSnapshot);
   const overlays=elements.flatMap(element=>!element.isDeleted&&element.type==='text'&&textStyle(element)?[{element:{...element},x:(element.x+state.scrollX)*state.zoom.value,y:(element.y+state.scrollY)*state.zoom.value,zoom:state.zoom.value,editing:state.editingTextElement?.id===element.id}]:[]);
   setRichText(previous=>JSON.stringify(previous)===JSON.stringify(overlays)?previous:overlays);
   const editing=state.editingTextElement&&state.editingTextElement.type==='text'?textStyle(state.editingTextElement):null;
   if(canvasRef.current){
    canvasRef.current.dataset.richEditing=editing?'true':'false';
    if(editing&&state.editingTextElement?.type==='text'){
     const item=state.editingTextElement;const ctx=document.createElement('canvas').getContext('2d');
     if(ctx)ctx.font=`${editing.italic?'italic ':'normal '}${editing.bold?'700':'400'} ${item.fontSize}px "${fontName(item.fontFamily)}"`;
     const width=ctx?Math.max(item.width,...item.originalText.split('\n').map(line=>ctx.measureText(line).width+4)):item.width;
     canvasRef.current.style.setProperty('--rich-edit-width',`${width}px`);
     canvasRef.current.style.setProperty('--rich-edit-offset',`${item.textAlign==='center'?(item.width-width)/2:item.textAlign==='right'?item.width-width:0}px`);
     canvasRef.current.style.setProperty('--rich-edit-color',editing.color);canvasRef.current.style.setProperty('--rich-edit-weight',editing.bold?'700':'400');canvasRef.current.style.setProperty('--rich-edit-style',editing.italic?'italic':'normal');canvasRef.current.style.setProperty('--rich-edit-decoration',editing.underline?'underline':'none')
    }
   }
   const colorTarget=single?{id:single.id,stroke:single.type==='text'?(textStyle(single)?.color??single.strokeColor):single.strokeColor,fill:single.backgroundColor,canFill:['rectangle','diamond','ellipse'].includes(single.type),labelId:bound?.id,labelColor:bound?.type==='text'?(textStyle(bound)?.color??bound.strokeColor):undefined}:null;
   setColorSelection(previous=>JSON.stringify(previous)===JSON.stringify(colorTarget)?previous:colorTarget);
   const page=elements.find(element=>!element.isDeleted&&element.type==='frame'&&element.customData?.kind==='openboard-page');
   const orientation=page?(page.width>page.height?'landscape':'portrait'):'none';
   setPageOrientation(previous=>previous===orientation?previous:orientation);
   setConnectableId(single && ['rectangle','diamond','ellipse'].includes(single.type) && single.customData?.kind!=='arc-code-block'?single.id:null);
   const swappable=selected.length===2&&selected.every(element=>element.type==='rectangle'&&!element.locked&&element.customData?.kind!=='arc-code-block')?selected.map(element=>element.id):[];
   setSwappableIds(previous=>previous.join()===swappable.join()?previous:swappable);
   if(selected.length && !state.editingTextElement){
     const [,top,right]=getCommonBounds(selected);
     const x=Math.max(80,Math.min(state.width-4,(right+state.scrollX)*state.zoom.value));
     const y=Math.max(48,Math.min(state.height-4,(top+state.scrollY)*state.zoom.value));
     setSelectionPosition(previous=>previous?.x===x&&previous.y===y?previous:{x,y});
   }else{
     setSelectionPosition(null);
     if(!selected.length)setShowProperties(false);
   }
   if(state.openSidebar?.name==='default' && api) queueMicrotask(()=>api.toggleSidebar({name:'default',force:false}));
   const next=getSceneVersion(elements);
   let changedPreferences=false;
   if(styleIntent.current){
     styleIntent.current=false;
     const nextPreferences={currentItemStrokeColor:state.currentItemStrokeColor,currentItemBackgroundColor:state.currentItemBackgroundColor,currentItemFillStyle:state.currentItemFillStyle,currentItemStrokeWidth:state.currentItemStrokeWidth,currentItemStrokeStyle:state.currentItemStrokeStyle,currentItemRoughness:state.currentItemRoughness,currentItemOpacity:state.currentItemOpacity,currentItemFontFamily:state.currentItemFontFamily,currentItemFontSize:state.currentItemFontSize,currentItemTextAlign:state.currentItemTextAlign,currentItemRoundness:state.currentItemRoundness,currentItemStartArrowhead:state.currentItemStartArrowhead,currentItemEndArrowhead:state.currentItemEndArrowhead};
     changedPreferences=JSON.stringify(preferences.current)!==JSON.stringify(nextPreferences);
     preferences.current=nextPreferences;
   }
   if(next===version.current&&!changedPreferences)return;
   version.current=next;
   update({...boardRef.current,scene:{elements:[...elements],preferences:preferences.current,files,viewport:boardRef.current.scene?.viewport}});
 },[update,api,background]);
 async function openDiagram(file:File){
  if(!api)return;
  try{
   const imported=await readBoardFile(file);
   const scene=imported.scene!;
   const next={...boardRef.current,background:imported.background,canvasColor:imported.canvasColor,scene};
   boardRef.current=next;
   setBackground(imported.background??'plain');
   update(next);
   api.addFiles(Object.values(scene.files??{}));
   const state=api.getAppState();
   const view=scene.viewport!;
   api.updateScene({elements:scene.elements,appState:{zoom:{...state.zoom,value:view.zoom as typeof state.zoom.value},scrollX:view.scrollX,scrollY:view.scrollY,viewBackgroundColor:imported.background==='plain'?(imported.canvasColor??'#ffffff'):'transparent'},captureUpdate:CaptureUpdateAction.IMMEDIATELY});
   setZoom(Math.round(view.zoom*100));
   setImportError('');
  }catch(error){setImportError(error instanceof Error?error.message:'Could not open this file.')}
 }
 function rememberViewport(){
  if(!api)return;
  const state=api.getAppState();
  const view={zoom:state.zoom.value,scrollX:state.scrollX,scrollY:state.scrollY};
  setZoom(Math.round(view.zoom*100));
  if(viewportTimer.current)clearTimeout(viewportTimer.current);
  viewportTimer.current=setTimeout(()=>{
   if(boardRef.current.scene)update({...boardRef.current,scene:{...boardRef.current.scene,viewport:view}});
  },400);
 }
 function chooseBackground(value:CanvasBackground){setBackground(value);update({...boardRef.current,background:value});setBackgroundOpen(false)}
 function setColor(id:string,property:'strokeColor'|'backgroundColor',value:string){
  if(!api)return;
  api.updateScene({elements:api.getSceneElementsIncludingDeleted().map(element=>{
   if(element.id!==id)return element;
   const current=element.type==='text'?textStyle(element):null;
   if(current&&property==='strokeColor')return newElementWith(element,{customData:{...element.customData,openboardText:{...current,color:value}}});
   return newElementWith(element,{[property]:value});
  }),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
  preferences.current={...preferences.current,[property==='strokeColor'?'currentItemStrokeColor':'currentItemBackgroundColor']:value};
 }
 function updateTextStyle(change:Partial<TextStyle>){
  if(!api||!selectedText)return;
  api.updateScene({elements:api.getSceneElementsIncludingDeleted().map(element=>{
   if(element.id!==selectedText.id||element.type!=='text')return element;
   const previous=textStyle(element)??{bold:false,italic:false,underline:false,color:element.strokeColor};
   const style={...previous,...change};
   const customData={...element.customData};
   if(style.bold||style.italic||style.underline)customData.openboardText=style;else delete customData.openboardText;
   const ctx=document.createElement('canvas').getContext('2d');
   if(ctx)ctx.font=`${style.italic?'italic ':'normal '}${style.bold?'700':'400'} ${element.fontSize}px "${fontName(element.fontFamily)}"`;
   const width=ctx?Math.max(1,...element.text.split('\n').map(line=>ctx.measureText(line).width)):element.width;
   const dx=element.textAlign==='center'?(element.width-width)/2:element.textAlign==='right'?element.width-width:0;
   return newElementWith(element,{x:element.x+dx,width,strokeColor:style.bold||style.italic||style.underline?'transparent':style.color,customData});
  }),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
 }
 function resizeText(value:number){
  if(!api||!selectedText||!Number.isFinite(value)||value<4||value>300)return;
  api.updateScene({elements:api.getSceneElementsIncludingDeleted().map(element=>{
   if(element.id!==selectedText.id||element.type!=='text')return element;
   const ratio=value/element.fontSize;
   const width=element.width*ratio,height=element.height*ratio;
   const x=element.x+(element.textAlign==='center'?(element.width-width)/2:element.textAlign==='right'?element.width-width:0);
   const y=element.containerId?element.y+(element.height-height)/2:element.y;
   return newElementWith(element,{fontSize:value,width,height,x,y});
  }),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
 }
 function choosePage(orientation:'none'|'portrait'|'landscape'){
  if(!api)return;
  const elements=api.getSceneElementsIncludingDeleted();
  const page=elements.find(element=>!element.isDeleted&&element.type==='frame'&&element.customData?.kind==='openboard-page');
  if(orientation==='none'){
   if(page)api.updateScene({elements:elements.map(element=>element.id===page.id?newElementWith(element,{isDeleted:true}):element.frameId===page.id?newElementWith(element,{frameId:null}):element),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
  }else{
   const width=orientation==='portrait'?800:1131,height=orientation==='portrait'?1131:800;
   if(page&&page.type==='frame'){
    const resized=newElementWith(page,{width,height,name:orientation==='portrait'?'Portrait':'Landscape'});
    api.updateScene({elements:elements.map(element=>element.id===page.id?resized:element),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
    api.scrollToContent([resized],{fitToContent:true});
   }
   else{
    const state=api.getAppState();
    const x=state.width/(2*state.zoom.value)-state.scrollX-width/2,y=state.height/(2*state.zoom.value)-state.scrollY-height/2;
    const [frame]=convertToExcalidrawElements([{type:'frame',name:orientation==='portrait'?'Portrait':'Landscape',children:[],x,y,width,height,customData:{kind:'openboard-page'}}],{regenerateIds:true});
    api.updateScene({elements:[...elements,frame],captureUpdate:CaptureUpdateAction.IMMEDIATELY});
    api.scrollToContent([frame],{fitToContent:true});
   }
  }
  setBackgroundOpen(false);
 }
 function insertCodeBlock(){
   if(!api)return;
   const state=api.getAppState();
   const x=state.width/(2*state.zoom.value)-state.scrollX-230, y=state.height/(2*state.zoom.value)-state.scrollY-150;
   const [base]=convertToExcalidrawElements([{type:'rectangle',x,y,width:460,height:300,roughness:0}],{regenerateIds:true});
   const block={...base,strokeColor:'transparent',backgroundColor:'#ffffff01',fillStyle:'solid' as const,link:null,customData:{kind:'arc-code-block',code:'',filename:'',language:'python'}};
   api.updateScene({elements:[...api.getSceneElementsIncludingDeleted(),block],captureUpdate:CaptureUpdateAction.IMMEDIATELY});
 }
 function insertBoardComponent(boardId:string,text:string){
  if(!api)return;
  const source=boards.find(item=>item.id===boardId&&!item.deletedAt);
  if(!source)return;
  const state=api.getAppState(),width=300,height=190;
  const existing=api.getSceneElements().filter(item=>item.customData?.kind==='openboard-board-component').length;
  const x=state.width/(2*state.zoom.value)-state.scrollX-width/2;
  const y=state.height/(2*state.zoom.value)-state.scrollY-height/2+existing*(height+28);
  const componentId=crypto.randomUUID(),groupId=crypto.randomUUID();
  const shapes:ExcalidrawElementSkeleton[]=[
   {id:componentId,type:'rectangle',x,y,width,height,strokeColor:'#222222',backgroundColor:'#ffffff',fillStyle:'solid',roughness:0,strokeWidth:1.6,roundness:{type:ROUNDNESS.ADAPTIVE_RADIUS,value:12},groupIds:[groupId],customData:{kind:'openboard-board-component',boardId,previewText:text}},
   {type:'text',x:x+width/2,y:y+75,width:width-40,height:40,text:source.name,fontFamily:FONT_FAMILY.Helvetica,fontSize:20,strokeColor:'#222222',textAlign:'center',verticalAlign:'middle',groupIds:[groupId],customData:{kind:'openboard-board-component-label',boardComponentId:componentId}},
  ];
  if(text){const summary=text.replace(/\s+/g,' ').trim();const canvasSummary=summary.length>68?`${summary.slice(0,65)}…`:summary;shapes.push({type:'text',x:x+width/2,y:y+118,width:width-48,height:38,text:canvasSummary,fontFamily:FONT_FAMILY.Helvetica,fontSize:13,strokeColor:'#555555',textAlign:'center',verticalAlign:'top',groupIds:[groupId],customData:{kind:'openboard-board-component-description',boardComponentId:componentId}})}
  const created=convertToExcalidrawElements(shapes,{regenerateIds:false});
  const component=created[0],title=created[1];
  api.updateScene({elements:[...api.getSceneElementsIncludingDeleted(),...created],appState:{selectedElementIds:{[component.id]:true,[title.id]:true}},captureUpdate:CaptureUpdateAction.IMMEDIATELY});
  api.scrollToContent(created,{fitToContent:true});
  setBoardComponentPickerOpen(false);
 }
 function beginVectorMatrix(){
  clearSelection();setOpen(false);setFlowchartsOpen(false);setBackgroundOpen(false);setVectorMatrixPosition(null);setVectorMatrixTool(true);
 }
 function placeVectorMatrixEditor(event:ReactPointerEvent<HTMLDivElement>){
  if(!vectorMatrixTool||event.button!==0||!(event.target instanceof HTMLCanvasElement)||!api)return false;
  const bounds=canvasRef.current?.getBoundingClientRect();if(!bounds)return false;
  event.preventDefault();event.stopPropagation();
  const state=api.getAppState(),zoom=state.zoom.value;
  const worldX=(event.clientX-state.offsetLeft)/zoom-state.scrollX;
  const worldY=(event.clientY-state.offsetTop)/zoom-state.scrollY;
  setVectorMatrixPosition({x:event.clientX-bounds.left,y:event.clientY-bounds.top,worldX,worldY});
  setVectorMatrixTool(false);api.setActiveTool({type:'selection'});
  return true;
 }
 function insertVectorMatrix(rows:VectorMatrixRow[]){
  if(!api||!vectorMatrixPosition)return;
  const state=api.getAppState();
  const text=formatVectorMatrix(rows),fontSize=state.currentItemFontSize;
  const [base]=convertToExcalidrawElements([{type:'text',x:vectorMatrixPosition.worldX,y:vectorMatrixPosition.worldY,text,fontFamily:FONT_FAMILY.Cascadia,fontSize,strokeColor:state.currentItemStrokeColor,textAlign:'left',roughness:0}],{regenerateIds:true});
  const padding=4,groupId=crypto.randomUUID();
  const visualWidth=Math.max(...rows.map(row=>row.join('  ').length))*9.64+34;
  const [hitbox]=convertToExcalidrawElements([{type:'rectangle',x:vectorMatrixPosition.worldX-padding,y:vectorMatrixPosition.worldY-padding,width:visualWidth+padding*2,height:rows.length*24.8+padding*2,strokeColor:'transparent',backgroundColor:'#ffffff01',fillStyle:'solid',roughness:0}],{regenerateIds:true});
  const groupedHitbox={...hitbox,groupIds:[groupId],customData:{kind:'openboard-vector-matrix-hitbox'}};
  const element={...base,width:visualWidth,height:rows.length*24.8,autoResize:true,strokeColor:'transparent',groupIds:[groupId],customData:{kind:'openboard-vector-matrix',columns:rows[0].length,matrixColor:state.currentItemStrokeColor}};
  api.updateScene({elements:[...api.getSceneElementsIncludingDeleted(),groupedHitbox,element],appState:{selectedElementIds:{[groupedHitbox.id]:true,[element.id]:true}},captureUpdate:CaptureUpdateAction.IMMEDIATELY});
  setVectorMatrixPosition(null);
 }
 function insertFlowchart(index:number){
   if(!api)return;
   const state=api.getAppState();
   const x=state.width/(2*state.zoom.value)-state.scrollX,y=state.height/(2*state.zoom.value)-state.scrollY;
   const created=createFlowchart(flowcharts[index],x,y);
   api.updateScene({elements:[...api.getSceneElementsIncludingDeleted(),...created],captureUpdate:CaptureUpdateAction.IMMEDIATELY});
 }
 function swapSteps(ids:string[],originals?:Parameters<NonNullable<ExcalidrawProps['onPointerUp']>>[1]['originalElements']){
   if(!api||ids.length!==2)return;
   const current=api.getSceneElementsIncludingDeleted();
   const dragged=originals?.get(ids[0]);
   const restoreIds=new Set([ids[0],...(dragged?.boundElements??[]).map(binding=>binding.id)]);
   const elements=originals?current.map(element=>{
    const original=restoreIds.has(element.id)?originals.get(element.id):undefined;
    if(!original)return element;
    const {index:_index,version:_version,versionNonce:_nonce,updated:_updated,...restore}=original;
    return newElementWith(element,restore);
   }):current;
   const [a,b]=ids.map(id=>elements.find(element=>element.id===id&&!element.isDeleted));
   if(!a||!b||a.type!=='rectangle'||b.type!=='rectangle'||a.locked||b.locked)return;
   const aText=elements.find(element=>!element.isDeleted&&element.type==='text'&&element.containerId===a.id);
   const bText=elements.find(element=>!element.isDeleted&&element.type==='text'&&element.containerId===b.id);
   const style=(element:typeof a)=>({strokeColor:element.strokeColor,backgroundColor:element.backgroundColor,fillStyle:element.fillStyle,strokeWidth:element.strokeWidth,strokeStyle:element.strokeStyle,roughness:element.roughness,opacity:element.opacity,roundness:element.roundness});
   const bindings=(element:typeof a,textId:string|undefined)=>[...(element.boundElements??[]).filter(binding=>binding.type!=='text'),...(textId?[{id:textId,type:'text' as const}]:[])];
   const dx=(b.x+b.width/2)-(a.x+a.width/2),dy=(b.y+b.height/2)-(a.y+a.height/2);
   const swapped=elements.map(element=>{
    if(element.id===a.id)return newElementWith(element,{...style(b),boundElements:bindings(a,bText?.id)});
    if(element.id===b.id)return newElementWith(element,{...style(a),boundElements:bindings(b,aText?.id)});
    if(aText&&element.id===aText.id&&element.type==='text')return newElementWith(element,{containerId:b.id,x:element.x+dx,y:element.y+dy});
    if(bText&&element.id===bText.id&&element.type==='text')return newElementWith(element,{containerId:a.id,x:element.x-dx,y:element.y-dy});
    return element;
   });
   api.updateScene({elements:swapped,captureUpdate:CaptureUpdateAction.IMMEDIATELY});
 }
 useEffect(()=>{
   if(!api)return;
   let stopTracking=()=>{};
   const findTarget=(pointer:Parameters<NonNullable<ExcalidrawProps['onPointerUp']>>[1],event:PointerEvent)=>{
    if(!pointer.drag.hasOccurred||pointer.resize.isResizing||pointer.hit.hasBeenDuplicated||pointer.withCmdOrCtrl)return null;
    const selected=Object.entries(api.getAppState().selectedElementIds).filter(([,value])=>value).map(([id])=>id);
    if(selected.length!==1)return null;
    const source=pointer.originalElements.get(selected[0]);
    if(!source||source.type!=='rectangle'||source.locked||source.customData?.kind==='arc-code-block'||!source.boundElements?.some(binding=>binding.type==='arrow'))return null;
    const state=api.getAppState();
    const x=(event.clientX-state.offsetLeft)/state.zoom.value-state.scrollX;
    const y=(event.clientY-state.offsetTop)/state.zoom.value-state.scrollY;
    const target=[...pointer.originalElements.values()].reverse().find(element=>element.id!==source.id&&element.type==='rectangle'&&!element.locked&&element.customData?.kind!=='arc-code-block'&&element.boundElements?.some(binding=>binding.type==='arrow')&&x>=element.x&&x<=element.x+element.width&&y>=element.y&&y<=element.y+element.height);
    return target?{source,target,state}:null;
   };
   const unsubscribeDown=api.onPointerDown((tool,pointer,event)=>{
    stopTracking();
    if(tool.type!=='selection')return;
    const pointerId=event.pointerId;
    const move=(moveEvent:PointerEvent)=>{
     if(moveEvent.pointerId!==pointerId)return;
     const match=findTarget(pointer,moveEvent),bounds=canvasRef.current?.getBoundingClientRect();
     if(!match||!bounds){setSwapTarget(null);return}
     const {target,state}=match,scale=state.zoom.value;
     setSwapTarget({x:state.offsetLeft-bounds.left+(target.x+state.scrollX)*scale,y:state.offsetTop-bounds.top+(target.y+state.scrollY)*scale,width:target.width*scale,height:target.height*scale,angle:target.angle});
    };
    const finish=(endEvent:PointerEvent)=>{if(endEvent.pointerId===pointerId)stopTracking()};
    stopTracking=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish);setSwapTarget(null)};
    window.addEventListener('pointermove',move);
    window.addEventListener('pointerup',finish);
    window.addEventListener('pointercancel',finish);
   });
   const unsubscribeUp=api.onPointerUp((tool,pointer,event)=>{
    if(tool.type!=='selection')return;
    const match=findTarget(pointer,event);
    if(match)setTimeout(()=>swapSteps([match.source.id,match.target.id],pointer.originalElements),0);
   });
   return ()=>{stopTracking();unsubscribeDown();unsubscribeUp()};
 },[api]);
 function addConnectedStep(){
   if(!api||!connectableId)return;
   const elements=api.getSceneElementsIncludingDeleted();
   const source=elements.find(element=>element.id===connectableId&&!element.isDeleted);
   if(!source||!['rectangle','diamond','ellipse'].includes(source.type))return;
   const sourceLabel=elements.find(element=>!element.isDeleted&&element.type==='text'&&element.containerId===source.id);
   const labelColor=sourceLabel?.type==='text'?sourceLabel.strokeColor:'#000000';
   const width=160,height=80,x=source.x+source.width+90;
   let y=source.y+source.height/2-height/2;
   const overlaps=(top:number)=>elements.some(element=>!element.isDeleted&&element.type!=='arrow'&&element.type!=='line'&&x<element.x+element.width+20&&x+width+20>element.x&&top<element.y+element.height+20&&top+height+20>element.y);
   while(overlaps(y))y+=height+60;
   const id=crypto.randomUUID();
   const [placeholder,step,arrow]=convertToExcalidrawElements([
    {id:source.id,type:source.type as 'rectangle'|'diamond'|'ellipse',x:source.x,y:source.y,width:source.width,height:source.height},
    {id,type:'rectangle',x,y,width,height,strokeColor:source.strokeColor,backgroundColor:source.backgroundColor,fillStyle:source.fillStyle,roughness:source.roughness,strokeWidth:source.strokeWidth,strokeStyle:source.strokeStyle,roundness:source.roundness,opacity:source.opacity},
    {type:'arrow',x:source.x+source.width+4,y:source.y+source.height/2,points:[[0,0],[x-source.x-source.width-8,y+height/2-source.y-source.height/2]],start:{id:source.id},end:{id},roughness:source.roughness,strokeColor:source.strokeColor,strokeWidth:source.strokeWidth,strokeStyle:source.strokeStyle,startArrowhead:null,endArrowhead:null,customData:{figureGuideArrow:true,figureGuideArrowheads:{start:null,end:'triangle'}}},
   ],{regenerateIds:false});
   const boundElements=[...(source.boundElements??[]),...(placeholder.boundElements??[])];
   api.updateScene({elements:[...elements.map(element=>element.id===source.id?newElementWith(element,{boundElements}):element),step,arrow],appState:{selectedElementIds:{[id]:true},currentItemFontFamily:FONT_FAMILY.Helvetica,currentItemFontSize:20,currentItemStrokeColor:labelColor,currentItemStrokeWidth:source.strokeWidth,currentItemRoundness:source.roundness?'round':'sharp',currentItemEndArrowhead:'triangle'},captureUpdate:CaptureUpdateAction.IMMEDIATELY});
 }
 function setCanvasZoom(percent:number){
   if(!api)return;
   const state=api.getAppState();
   const next=percent/100;
   const previous=state.zoom.value;
   api.updateScene({appState:{zoom:{...state.zoom,value:next as typeof state.zoom.value},scrollX:state.scrollX+state.width/(2*next)-state.width/(2*previous),scrollY:state.scrollY+state.height/(2*next)-state.height/(2*previous)}});
   setZoom(percent);
 }
 function textAt(x:number,y:number){
  const tolerance=api?10/api.getAppState().zoom.value:0;
  return api&&[...api.getSceneElements()].reverse().find(element=>{
   if(element.type!=='text'||element.locked)return false;
   const dx=x-(element.x+element.width/2),dy=y-(element.y+element.height/2);
   const cos=Math.cos(element.angle),sin=Math.sin(element.angle);
   return Math.abs(dx*cos+dy*sin)<=element.width/2+tolerance&&Math.abs(-dx*sin+dy*cos)<=element.height/2+tolerance;
  });
 }
 function shapeAt(x:number,y:number){
  if(!api)return null;
  const candidates=[...api.getSceneElements()].reverse().filter(element=>{
   if(element.locked||!['rectangle','ellipse','diamond'].includes(element.type))return false;
   const dx=x-(element.x+element.width/2),dy=y-(element.y+element.height/2);
   const cos=Math.cos(element.angle),sin=Math.sin(element.angle);
   const nx=(dx*cos+dy*sin)/(element.width/2),ny=(-dx*sin+dy*cos)/(element.height/2);
   if(!Number.isFinite(nx)||!Number.isFinite(ny))return false;
   return element.type==='ellipse'?nx*nx+ny*ny<=1:element.type==='diamond'?Math.abs(nx)+Math.abs(ny)<=1:Math.abs(nx)<=1&&Math.abs(ny)<=1;
  });
  return candidates.reduce<typeof candidates[number]|null>((best,element)=>!best||element.width*element.height<best.width*best.height?element:best,null);
 }
 function lineAt(x:number,y:number){
  if(!api)return null;
  const tolerance=7/api.getAppState().zoom.value;
  return [...api.getSceneElements()].reverse().find(element=>{
   if(element.locked||!['arrow','line','freedraw'].includes(element.type)||!('points' in element))return false;
   const cx=element.x+element.width/2,cy=element.y+element.height/2;
   const dx=x-cx,dy=y-cy,cos=Math.cos(element.angle),sin=Math.sin(element.angle);
   const px=dx*cos+dy*sin+cx-element.x,py=-dx*sin+dy*cos+cy-element.y;
   return element.points.some((point,index)=>{
    if(index===0)return false;
    const previous=element.points[index-1],vx=point[0]-previous[0],vy=point[1]-previous[1];
    const length=vx*vx+vy*vy;
    const t=length?Math.max(0,Math.min(1,((px-previous[0])*vx+(py-previous[1])*vy)/length)):0;
    return Math.hypot(px-previous[0]-t*vx,py-previous[1]-t*vy)<=tolerance+element.strokeWidth/2;
   });
  })??null;
 }
 const bindContainedText:NonNullable<ExcalidrawProps['onPointerDown']>=(tool,pointer)=>{
  if(!api||tool.type!=='selection')return;
  if(textAt(pointer.origin.x,pointer.origin.y))return;
  if(lineAt(pointer.origin.x,pointer.origin.y))return;
  const hit=shapeAt(pointer.origin.x,pointer.origin.y)??pointer.hit.element;
  if(!hit||!['rectangle','ellipse','diamond'].includes(hit.type)||hit.customData?.kind==='arc-code-block'||hit.locked||hit.angle!==0||hit.boundElements?.some(item=>item.type==='text'))return;
  const candidates=api.getSceneElements().filter(element=>element.type==='text'&&!element.containerId&&!element.locked&&element.angle===0&&element.x>=hit.x&&element.y>=hit.y&&element.x+element.width<=hit.x+hit.width&&element.y+element.height<=hit.y+hit.height);
  if(candidates.length!==1||candidates[0].type!=='text')return;
  const label=candidates[0];
  api.updateScene({elements:api.getSceneElementsIncludingDeleted().map(element=>{
   if(element.id===hit.id)return newElementWith(element,{boundElements:[...(element.boundElements??[]),{id:label.id,type:'text'}]});
   if(element.id===label.id&&element.type==='text')return newElementWith(element,{containerId:hit.id});
   return element;
  }),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
 };
 function startLabelDrag(event:ReactPointerEvent<HTMLDivElement>){
  if(!api||event.button!==0||event.shiftKey||event.altKey||event.ctrlKey||event.metaKey||!(event.target instanceof HTMLCanvasElement))return;
  const state=api.getAppState();if(state.activeTool.type!=='selection'||state.editingTextElement)return;
  const text=textAt((event.clientX-state.offsetLeft)/state.zoom.value-state.scrollX,(event.clientY-state.offsetTop)/state.zoom.value-state.scrollY);
  if(!text||text.type!=='text'||!text.containerId)return;
  const container=api.getSceneElements().find(element=>element.id===text.containerId);
  if(!container||container.locked||!['rectangle','ellipse','diamond'].includes(container.type))return;
  event.preventDefault();event.stopPropagation();
  if(lastLabelClick.current?.id===text.id&&event.timeStamp-lastLabelClick.current.time<450){lastLabelClick.current=null;startEditingText(text);return}
  labelDrag.current={pointerId:event.pointerId,id:text.id,containerId:container.id,clientX:event.clientX,clientY:event.clientY,x:text.x,y:text.y,customData:text.customData,moved:false};
  event.currentTarget.setPointerCapture(event.pointerId);
 }
 function moveLabelDrag(event:ReactPointerEvent<HTMLDivElement>){
  const drag=labelDrag.current;if(!api||!drag||drag.pointerId!==event.pointerId)return;
  const dx=event.clientX-drag.clientX,dy=event.clientY-drag.clientY;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  const firstMove=!drag.moved;drag.moved=true;event.preventDefault();event.stopPropagation();
  const elements=api.getSceneElementsIncludingDeleted();const container=elements.find(element=>element.id===drag.containerId&&!element.isDeleted);
  if(!container)return;
  const zoom=api.getAppState().zoom.value,x=drag.x+dx/zoom,y=drag.y+dy/zoom;
  api.updateScene({elements:elements.map(element=>element.id===drag.id&&element.type==='text'?newElementWith(element,{x,y,customData:{...element.customData,openboardLabelOffset:{x:x-container.x,y:y-container.y}}}):element),captureUpdate:firstMove?CaptureUpdateAction.IMMEDIATELY:CaptureUpdateAction.EVENTUALLY});
 }
 function endLabelDrag(event:ReactPointerEvent<HTMLDivElement>,cancelled=false){
  const drag=labelDrag.current;if(!api||!drag||drag.pointerId!==event.pointerId)return;
  event.preventDefault();event.stopPropagation();labelDrag.current=null;
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  if(!drag.moved){lastLabelClick.current={id:drag.id,time:event.timeStamp};api.updateScene({appState:{selectedElementIds:{[drag.id]:true}}});return}
  lastLabelClick.current=null;
  const elements=api.getSceneElementsIncludingDeleted();
  api.updateScene({elements:elements.map(element=>element.id===drag.id&&element.type==='text'?newElementWith(element,cancelled?{x:drag.x,y:drag.y,customData:drag.customData}:{x:element.x,y:element.y},true):element),captureUpdate:cancelled?CaptureUpdateAction.NEVER:CaptureUpdateAction.IMMEDIATELY});
 }
 function selectTextInTextTool(event:ReactPointerEvent<HTMLDivElement>){
  if(!api||event.button!==0||event.detail>1||event.shiftKey||event.altKey||event.ctrlKey||event.metaKey||!(event.target instanceof HTMLCanvasElement))return;
  const state=api.getAppState();
  if(state.activeTool.type!=='text'||state.editingTextElement)return;
  const x=(event.clientX-state.offsetLeft)/state.zoom.value-state.scrollX;
  const y=(event.clientY-state.offsetTop)/state.zoom.value-state.scrollY;
  const text=textAt(x,y);
  if(!text||text.type!=='text')return;
  if(lastTextClick.current?.id===text.id&&event.timeStamp-lastTextClick.current.time<450){lastTextClick.current=null;return}
  lastTextClick.current={id:text.id,time:event.timeStamp};
  event.preventDefault();event.stopPropagation();
  api.updateScene({appState:{selectedElementIds:{[text.id]:true}}});
 }
 function startEditingText(text:ExcalidrawTextElement,initialCharacter?:string){
  if(!api)return;
  if(text.containerId&&text.customData?.openboardLabelOffset)labelEditing.current={id:text.id,started:false};
  api.updateScene({appState:{selectedElementIds:{[text.id]:true}}});
  setTimeout(()=>{
   const canvas=canvasRef.current;
   canvas?.querySelector('.excalidraw')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true}));
   if(initialCharacter)setTimeout(()=>{
    const input=canvas?.querySelector<HTMLTextAreaElement>('textarea.excalidraw-wysiwyg');
    if(!input)return;
    input.focus();input.setSelectionRange(input.value.length,input.value.length);
    input.setRangeText(initialCharacter,input.selectionStart,input.selectionEnd,'end');
    input.dispatchEvent(new Event('input',{bubbles:true}));
   },0);
  },0);
 }
 function typeIntoSelectedText(event:React.KeyboardEvent<HTMLDivElement>){
  if(!api||!selectedText||event.nativeEvent.isComposing||event.key.length!==1||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.target instanceof Element&&event.target.closest('input,textarea,[contenteditable="true"]'))return;
  if(!api.getAppState().selectedElementIds[selectedText.id]||api.getAppState().editingTextElement)return;
  event.preventDefault();event.stopPropagation();startEditingText(selectedText,event.key);
 }
 function editTextOnDoubleClick(event:React.MouseEvent<HTMLDivElement>){
  if(!api||!(event.target instanceof HTMLCanvasElement)||event.button!==0)return;
  const state=api.getAppState();
  if(state.activeTool.type!=='selection')return;
  const text=textAt((event.clientX-state.offsetLeft)/state.zoom.value-state.scrollX,(event.clientY-state.offsetTop)/state.zoom.value-state.scrollY);
  if(!text||text.type!=='text')return;
  event.preventDefault();event.stopPropagation();
  if(text.customData?.kind==='openboard-vector-matrix'){
   const bounds=canvasRef.current?.getBoundingClientRect();if(!bounds)return;
   setMatrixEdit({id:text.id,x:(text.x+state.scrollX)*state.zoom.value,y:(text.y+state.scrollY)*state.zoom.value,value:text.text.split('\n').map(row=>row.replace(/^[\s\[⎡⎢⎣]+|[\s\]⎤⎥⎦]+$/g,'')).join('\n')});
   return;
  }
  startEditingText(text);
 }
 function finishMatrixEdit(){
  if(!api||!matrixEdit)return;
  const rows=matrixEdit.value.split('\n').filter(line=>line.trim()).map(line=>line.trim().split(/\s*,\s*|\s{2,}/));
  if(!rows.length||rows.some(row=>row.length!==rows[0].length||row.some(cell=>!cell.trim())))return;
  const text=formatVectorMatrix(rows);
  const current=api.getSceneElementsIncludingDeleted();
  const matrix=current.find(element=>element.id===matrixEdit.id);
  const width=Math.max(...text.split('\n').map(line=>line.replace(/^[\s\[⎡⎢⎣]+|[\s\]⎤⎥⎦]+$/g,'').length))*9.64+34;
  const height=rows.length*24.8;
  api.updateScene({elements:current.map(element=>{
   if(element.id===matrixEdit.id&&element.type==='text')return newElementWith(element,{text,originalText:text,width,height});
   if(matrix&&element.type==='rectangle'&&element.customData?.kind==='openboard-vector-matrix-hitbox'&&element.groupIds.some(id=>matrix.groupIds.includes(id)))return newElementWith(element,{width:width+8,height:height+8});
   return element;
  }),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
  setMatrixEdit(null);
 }
 const selectShapeInterior:NonNullable<ExcalidrawProps['onPointerUp']>=(tool,pointer)=>{
   if(api&&tool.type==='selection'&&pointer.boxSelection.hasOccurred&&!api.getAppState().editingLinearElement){
    const left=Math.min(pointer.origin.x,pointer.lastCoords.x),right=Math.max(pointer.origin.x,pointer.lastCoords.x);
    const top=Math.min(pointer.origin.y,pointer.lastCoords.y),bottom=Math.max(pointer.origin.y,pointer.lastCoords.y);
    const overlapping=api.getSceneElements().filter(element=>{
     if(element.isDeleted||element.locked||(element.type==='text'&&element.containerId))return false;
     const [x1,y1,x2,y2]=getCommonBounds([element]);
     return x1<=right&&x2>=left&&y1<=bottom&&y2>=top;
    }).map(element=>element.id);
    setTimeout(()=>{
     const state=api.getAppState();
     const selectedElementIds={...state.selectedElementIds};
     for(const id of overlapping)selectedElementIds[id]=true;
     api.updateScene({appState:{selectedElementIds,selectedLinearElement:Object.values(selectedElementIds).filter(Boolean).length>1?null:state.selectedLinearElement}});
    },0);
    return;
   }
   if(!api||tool.type!=='selection'||pointer.drag.hasOccurred||pointer.boxSelection.hasOccurred||pointer.withCmdOrCtrl||modifiedPointer.current)return;
   const {x,y}=pointer.origin;
   const text=textAt(x,y);
   if(text){
    const componentId=String(text.customData?.kind??'').startsWith('openboard-board-component-')?text.customData?.boardComponentId:text.type==='text'?text.containerId:undefined;
    if(typeof componentId==='string'&&api.getSceneElements().some(element=>element.id===componentId&&element.customData?.kind==='openboard-board-component')){setPreviewBoardComponentId(componentId);return}
    if(text.customData?.kind==='openboard-vector-matrix')return;
    setTimeout(()=>{if(!api.getAppState().editingTextElement)api.updateScene({appState:{selectedElementIds:{[text.id]:true}}})},0);return;
   }
   const hit=lineAt(x,y)??shapeAt(x,y);
   if(hit?.customData?.kind==='openboard-board-component'){setPreviewBoardComponentId(hit.id);return}
   if(hit&&hit.id!==pointer.hit.element?.id&&!hit.groupIds.length)setTimeout(()=>{if(!api.getAppState().editingTextElement)api.updateScene({appState:{selectedElementIds:{[hit.id]:true}}})},0);
 };
 function start(e:ReactPointerEvent<HTMLButtonElement>){const panel=e.currentTarget.parentElement;const bounds=canvasRef.current?.getBoundingClientRect();if(!panel||!bounds)return;const r=panel.getBoundingClientRect();drag.current={x:e.clientX,y:e.clientY,left:r.left-bounds.left,top:r.top-bounds.top,moved:false};e.currentTarget.setPointerCapture(e.pointerId)}
 function move(e:ReactPointerEvent<HTMLButtonElement>){const d=drag.current;const box=canvasRef.current;if(!d||!box)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.hypot(dx,dy)>4)d.moved=true;if(d.moved)setPosition({x:Math.max(0,Math.min(box.clientWidth-46,d.left+dx)),y:Math.max(0,Math.min(box.clientHeight-154,d.top+dy))})}
 function end(){if(drag.current&&!drag.current.moved){if(!open){clearSelection();setFlowchartsOpen(false);setBackgroundOpen(false)}setOpen(value=>!value)}drag.current=null}
 return <main className="editor"><div className="editor-head"><button className="back" aria-label="All boards" title="All boards" onClick={onBack}><ArrowLeft size={17}/></button><div className="name-wrap"><input aria-label="Board name" value={board.name} maxLength={100} onFocus={e=>{const input=e.currentTarget;requestAnimationFrame(()=>{if(document.activeElement===input)input.setSelectionRange(0,0)})}} onChange={e=>update({...board,name:e.target.value})} onBlur={()=>{if(!board.name.trim())update({...board,name:'Untitled board'})}}/></div><span className="save-status" data-status={saveStatus??undefined} role="status" aria-live="polite">{saveStatus==='saving'?'Saving...':saveStatus==='saved'?'Saved':saveStatus==='sync-unavailable'?'Not saved, account sync unavailable':saveStatus==='not-saved'?<>Not saved, {onGuestSignIn?<button type="button" className="save-sign-in" onClick={onGuestSignIn}>please <span>sign in</span></button>:'please sign in'}</>:''}</span></div><div className="canvas-wrap excalidraw-wrap" ref={canvasRef} data-background={background} style={{"--grid-size":`${gridView.size}px`,"--grid-x":`${gridView.x}px`,"--grid-y":`${gridView.y}px`,...(board.canvasColor?{"--canvas-color":board.canvasColor}:{})} as CSSProperties} data-show-properties={showProperties} onPointerDownCapture={e=>{if(placeVectorMatrixEditor(e))return;modifiedPointer.current=e.shiftKey||e.altKey||e.ctrlKey||e.metaKey;startLabelDrag(e);if(!labelDrag.current)selectTextInTextTool(e)}} onPointerMoveCapture={moveLabelDrag} onPointerUpCapture={e=>endLabelDrag(e)} onPointerCancelCapture={e=>endLabelDrag(e,true)} onDoubleClickCapture={editTextOnDoubleClick} onKeyDownCapture={e=>{if(vectorMatrixTool&&e.key==='Escape'){e.preventDefault();e.stopPropagation();setVectorMatrixTool(false);return}typeIntoSelectedText(e)}} onClickCapture={e=>{if((e.target as Element).closest('.selected-shape-actions'))styleIntent.current=true}} onInputCapture={e=>{if((e.target as Element).closest('.selected-shape-actions'))styleIntent.current=true}}>
  <input ref={importRef} type="file" accept=".openboard,.excalidraw,application/json" hidden onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void openDiagram(file)}}/>
  <Excalidraw theme={theme} initialData={{elements:initial,files:board.scene?.files,appState:{viewBackgroundColor:background==='plain'?(board.canvasColor??(theme==='dark'?'#f0f0f0':'#ffffff')):'transparent',currentItemRoughness:0,currentItemFontFamily:FONT_FAMILY.Helvetica,currentItemFontSize:20,currentItemStrokeColor:'#000000',currentItemStrokeWidth:1.6,currentItemRoundness:'round',currentItemEndArrowhead:'triangle',currentItemBackgroundColor:'#ffffff01',currentItemFillStyle:'solid',...preferences.current,...(board.scene?.viewport?{zoom:{value:board.scene.viewport.zoom as ReturnType<ExcalidrawImperativeAPI['getAppState']>['zoom']['value']},scrollX:board.scene.viewport.scrollX,scrollY:board.scene.viewport.scrollY}:{})},scrollToContent:!board.scene?.viewport}} excalidrawAPI={setApi} onChange={onChange} onPointerDown={bindContainedText} onPointerUp={selectShapeInterior} onScrollChange={rememberViewport} UIOptions={{tools:{image:false},canvasActions:{changeViewBackgroundColor:false,toggleTheme:true}}}/>
  <FigureArrowheads markers={figureArrowheads}/>
  {matrices.map(({element,x,y,zoom,editing})=>editing||matrixEdit?.id===element.id||element.strokeColor!=='transparent'?null:<div key={element.id} className="matrix-canvas-overlay" style={{left:x,top:y,color:String(element.customData?.matrixColor??'#000000'),transform:`rotate(${element.angle}rad) scale(${zoom})`}}><span className="vector-matrix-bracket vector-matrix-bracket-left"/><div className="vector-matrix-lines">{element.text.split('\n').map((row,index)=><div className="vector-matrix-row" key={index}>{row.replace(/^[\s\[⎡⎢⎣]+|[\s\]⎤⎥⎦]+$/g,'')}</div>)}</div><span className="vector-matrix-bracket vector-matrix-bracket-right"/></div>)}
  {matrixEdit&&<div className="vector-matrix-composer matrix-edit" style={{left:matrixEdit.x,top:matrixEdit.y}}><span className="vector-matrix-bracket vector-matrix-bracket-left"/><textarea autoFocus aria-label="Edit matrix values" value={matrixEdit.value} rows={Math.max(1,matrixEdit.value.split('\n').length)} style={{width:`${Math.max(1,...matrixEdit.value.split('\n').map(line=>line.length))}ch`}} onChange={event=>setMatrixEdit({...matrixEdit,value:event.target.value})} onBlur={finishMatrixEdit} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'||(event.key==='Enter'&&(event.metaKey||event.ctrlKey))){event.preventDefault();finishMatrixEdit()}}}/><span className="vector-matrix-bracket vector-matrix-bracket-right"/></div>}
  {richText.map(({element,x,y,zoom,editing})=>{const style=textStyle(element);if(!style||editing)return null;return <div key={element.id} className="rich-text-overlay" aria-hidden="true" style={{left:x,top:y,width:element.width*zoom,height:element.height*zoom,fontFamily:fontName(element.fontFamily),fontSize:element.fontSize*zoom,lineHeight:element.lineHeight,color:style.color,fontWeight:style.bold?700:400,fontStyle:style.italic?'italic':'normal',textDecoration:style.underline?'underline':'none',textAlign:element.textAlign as CSSProperties['textAlign'],opacity:element.opacity/100,transform:`rotate(${element.angle}rad)`}}>{element.text}</div>})}
  {vectorMatrixPosition&&<VectorMatrixComposer position={vectorMatrixPosition} onFinish={insertVectorMatrix} onCancel={()=>setVectorMatrixPosition(null)}/>}
  <BoardMenu api={api} name={board.name} theme={theme} canvasColor={board.canvasColor} background={background} onThemeChange={onThemeChange} onOpen={()=>importRef.current?.click()} onShow={clearSelection}/>
  {boardComponentPickerOpen&&<BoardComponentPicker boards={boards.filter(item=>item.id!==board.id&&!item.deletedAt)} onAdd={insertBoardComponent} onClose={()=>setBoardComponentPickerOpen(false)}/>}
  {previewBoardComponentId&&<BoardComponentPreview boards={boards} layers={boardComponentLayers} activeId={previewBoardComponentId} onSelect={setPreviewBoardComponentId} onClose={()=>setPreviewBoardComponentId(null)}/>}
  {importError&&<div className="board-menu-error" role="alert">{importError}<button type="button" onClick={()=>setImportError('')} aria-label="Dismiss error">×</button></div>}
  {showProperties&&colorSelection&&<div className="custom-colors" role="group" aria-label="Custom colors">
   <ColorPicker label={colorSelection.canFill?'Stroke':'Text'} value={colorSelection.stroke} onChange={color=>setColor(colorSelection.id,'strokeColor',color)}/>
   {colorSelection.canFill&&<ColorPicker label="Fill" allowTransparent value={colorSelection.fill} onChange={color=>setColor(colorSelection.id,'backgroundColor',color)}/>}
   {colorSelection.labelId&&<ColorPicker label="Text" value={colorSelection.labelColor??'#000000'} onChange={color=>setColor(colorSelection.labelId!,'strokeColor',color)}/>}
   {selectedText&&<><div className="text-style-controls" role="group" aria-label="Text style">
    <button type="button" aria-label="Bold" aria-pressed={textStyle(selectedText)?.bold??false} onClick={()=>updateTextStyle({bold:!textStyle(selectedText)?.bold})}><b>B</b></button>
    <button type="button" aria-label="Italic" aria-pressed={textStyle(selectedText)?.italic??false} onClick={()=>updateTextStyle({italic:!textStyle(selectedText)?.italic})}><i>I</i></button>
    <button type="button" aria-label="Underline" aria-pressed={textStyle(selectedText)?.underline??false} onClick={()=>updateTextStyle({underline:!textStyle(selectedText)?.underline})}><u>U</u></button>
   </div><label>Size<TextSizeField value={selectedText.fontSize} onCommit={resizeText}/></label></>}
  </div>}
  {swapTarget&&<div className="swap-target-outline" aria-hidden="true" style={{left:swapTarget.x,top:swapTarget.y,width:swapTarget.width,height:swapTarget.height,transform:`rotate(${swapTarget.angle}rad)`}}/>}
  {codeBlocks.map(block=><div key={block.id} className="native-code-position" style={{left:block.x,top:block.y,width:block.width*block.zoom,height:block.height*block.zoom,transform:`rotate(${block.angle}rad)`}}><div className="native-code-scale" style={{width:block.width,height:block.height,transform:`scale(${block.zoom})`}}><BoardCodeBlock code={String(block.data.code??'')} filename={String(block.data.filename??'')} language={String(block.data.language??'python')} onSave={(code,filename,language)=>{
   if(!api)return;
   api.updateScene({elements:api.getSceneElementsIncludingDeleted().map(item=>item.id===block.id?newElementWith(item,{customData:{...item.customData,code,filename,language}}):item),captureUpdate:CaptureUpdateAction.IMMEDIATELY});
  }}/></div></div>)}
  {selectionPosition&&<div className="selection-actions" style={{left:selectionPosition.x,top:selectionPosition.y}}>
   {connectableId&&<button type="button" aria-label="Add connected step" title="Add connected step" onClick={addConnectedStep}><Plus size={16}/></button>}
   {swappableIds.length===2&&<button type="button" aria-label="Swap steps" title="Swap steps" onClick={()=>swapSteps(swappableIds)}><ArrowLeftRight size={16}/></button>}
   <button type="button" aria-label={showProperties?'Close shape settings':'Open shape settings'} title="Shape settings" aria-pressed={showProperties} onClick={()=>setShowProperties(value=>!value)}><SlidersHorizontal size={16}/></button>
   <button type="button" aria-label="Delete selection" title="Delete selection" onClick={()=>canvasRef.current?.querySelector('.excalidraw')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',code:'Delete',bubbles:true}))}><Trash2 size={16}/></button>
  </div>}
  <div className="zoom-slider"><WakeSlider value={zoom} onChange={setCanvasZoom}/></div>
  <div className="tool-dock" ref={dockRef} style={position?{left:position.x,top:position.y,transform:'none'}:undefined}>
   <button className="tool-toggle" type="button" aria-expanded={open} aria-controls="drawing-tools" aria-label={open?'Close tools':'Open tools'} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{drag.current=null}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!open){clearSelection();setFlowchartsOpen(false);setBackgroundOpen(false)}setOpen(v=>!v)}}}><Menu size={20}/></button>
   <button className="flowchart-toggle" type="button" aria-label="Flowcharts" title="Flowcharts" aria-expanded={flowchartsOpen} aria-controls="flowchart-options" onClick={()=>{if(!flowchartsOpen){clearSelection();setOpen(false);setBackgroundOpen(false)}setFlowchartsOpen(value=>!value)}}><Workflow size={19}/></button>
   <button className="background-toggle board-component-toggle" type="button" aria-label="Attach a board" title="Attach a board" onClick={()=>{setOpen(false);setFlowchartsOpen(false);setBackgroundOpen(false);clearSelection();setBoardComponentPickerOpen(true)}}><PanelsTopLeft size={19}/></button>
   <button className="background-toggle" type="button" aria-label="Canvas background" title="Canvas background" aria-expanded={backgroundOpen} aria-controls="background-options" onClick={()=>{if(!backgroundOpen){clearSelection();setOpen(false);setFlowchartsOpen(false)}setBackgroundOpen(value=>!value)}}><Grid2X2 size={19}/></button>
   <div className={`tool-panel ${open?'is-open':'is-closed'}`} inert={!open}>
    <div id="drawing-tools" className="tools" aria-label="Drawing tools">{choices.map(({type,label,Icon})=><button key={type} onClick={()=>{setShowProperties(false);if(api)api.updateScene({appState:{...api.getAppState(),...preferences.current}});api?.setActiveTool({type,locked:type!=='selection'&&type!=='hand'})}} aria-pressed={activeTool===type} aria-label={label} title={label}><Icon size={18}/><span className="tool-label">{label}</span></button>)}<button onClick={insertCodeBlock} aria-label="Add code block" title="Add code block"><Code2 size={18}/><span className="tool-label">Code block</span></button><button onClick={beginVectorMatrix} aria-pressed={vectorMatrixTool} aria-label="Vector / Matrix" title="Vector / Matrix"><Grid2X2 size={18}/><span className="tool-label">Vector / Matrix</span></button></div>
   </div>
   <div id="flowchart-options" className={`flowchart-options ${flowchartsOpen?'is-open':'is-closed'}`} inert={!flowchartsOpen} aria-hidden={!flowchartsOpen}>{flowcharts.map((flowchart,index)=><button key={flowchart.name} onClick={()=>insertFlowchart(index)} aria-label={`Add ${flowchart.name.toLowerCase()} flowchart`}>{flowchart.name}</button>)}</div>
   <div id="background-options" className={`flowchart-options background-options ${backgroundOpen?'is-open':'is-closed'}`} inert={!backgroundOpen} aria-hidden={!backgroundOpen} role="group" aria-label="Canvas background">{([['plain','Plain'],['dots','Dots'],['grid','Square grid']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={background===value} onClick={()=>chooseBackground(value)}>{label}{background===value&&<Check size={15}/>}</button>)}<ColorPicker label="Canvas" value={board.canvasColor??'#ffffff'} onChange={color=>update({...boardRef.current,canvasColor:color})}/>{board.canvasColor&&<button type="button" onClick={()=>update({...boardRef.current,canvasColor:undefined})}>Default canvas color</button>}<div className="background-option-heading">Page</div>{([['none','Infinite canvas'],['portrait','Portrait'],['landscape','Landscape']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={pageOrientation===value} onClick={()=>choosePage(value)}>{label}{pageOrientation===value&&<Check size={15}/>}</button>)}</div>
  </div>
 </div></main>;
}
