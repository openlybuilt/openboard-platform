import type { Arrowhead, ExcalidrawElement } from '@excalidraw/excalidraw/element/types';

export type FigureArrowhead = 'arrow'|'bar'|'circle'|'circle_outline'|'crowfoot_one'|'crowfoot_many'|'crowfoot_one_or_many'|'diamond'|'diamond_outline'|'triangle'|'triangle_outline';

export type FigureArrowMarker = { id:string; x:number; y:number; angle:number; color:string; width:number; scale:number; arrowhead:FigureArrowhead|null };

export function withFigureArrowheads(elements:ExcalidrawElement[]) {
 return elements.map(element=>{
  if(element.type!=='arrow'||element.customData?.figureGuideArrow!==true)return element;
  const heads=element.customData.figureGuideArrowheads as {start:FigureArrowhead|null;end:FigureArrowhead|null}|undefined;
  if(!heads)return element;
  return {...element,startArrowhead:heads.start as Arrowhead|null,endArrowhead:heads.end as Arrowhead|null};
 });
}

function Head({marker}:{marker:FigureArrowMarker}) {
 const {x,y,angle,color,width,scale,arrowhead}=marker;
 if(!arrowhead)return null;
 const rotation=angle*180/Math.PI;
 const outline={fill:'none',stroke:color,strokeWidth:width,strokeLinejoin:'miter' as const,strokeLinecap:'square' as const};
 const filled={fill:color,stroke:color,strokeWidth:Math.min(width,.8),strokeLinejoin:'miter' as const};
 let shape;
 switch(arrowhead){
  case 'triangle': shape=<polygon points="0,0 -12,-5 -12,5" {...filled}/>; break;
  case 'triangle_outline': shape=<polygon points="0,0 -12,-5 -12,5" {...outline}/>; break;
  case 'circle': shape=<circle cx="-5" cy="0" r="4" {...filled}/>; break;
  case 'circle_outline': shape=<circle cx="-5" cy="0" r="4" {...outline}/>; break;
  case 'diamond': shape=<polygon points="0,0 -5,-4 -10,0 -5,4" {...filled}/>; break;
  case 'diamond_outline': shape=<polygon points="0,0 -5,-4 -10,0 -5,4" {...outline}/>; break;
  case 'bar': shape=<line x1="-8" y1="-5" x2="-8" y2="5" {...outline}/>; break;
  case 'crowfoot_one': shape=<><line x1="0" y1="0" x2="-11" y2="0" {...outline}/><line x1="-11" y1="0" x2="-17" y2="-5" {...outline}/></>; break;
  case 'crowfoot_many': shape=<><line x1="0" y1="0" x2="-11" y2="0" {...outline}/><line x1="-11" y1="0" x2="-17" y2="-5" {...outline}/><line x1="-11" y1="0" x2="-17" y2="5" {...outline}/></>; break;
  case 'crowfoot_one_or_many': shape=<><line x1="0" y1="0" x2="-11" y2="0" {...outline}/><line x1="-11" y1="0" x2="-17" y2="-5" {...outline}/><line x1="-11" y1="0" x2="-17" y2="5" {...outline}/><line x1="-11" y1="0" x2="-17" y2="0" {...outline}/></>; break;
  case 'arrow': default: shape=<polyline points="-11,-5 0,0 -11,5" {...outline}/>;
 }
 return <g transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}>{shape}</g>;
}

export function FigureArrowheads({markers}:{markers:FigureArrowMarker[]}) {
 if(!markers.length)return null;
 return <svg className="figure-arrowheads" aria-hidden="true">{markers.map(marker=><Head key={marker.id} marker={marker}/>)}</svg>;
}
