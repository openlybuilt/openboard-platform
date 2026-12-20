import { convertToExcalidrawElements, FONT_FAMILY, ROUNDNESS } from '@excalidraw/excalidraw';
import type { ExcalidrawElementSkeleton } from '@excalidraw/excalidraw/data/transform';
import type { Arrowhead, StrokeStyle } from '@excalidraw/excalidraw/element/types';

type Node = { x:number; y:number; width?:number; height?:number; label?:string; fill?:string };
type EdgeStyle = { strokeStyle?:StrokeStyle; startArrowhead?:Arrowhead|null; endArrowhead?:Arrowhead|null; label?:string };
type Edge = [number,number] | ({ from:number; to:number } & EdgeStyle);
type Layout = { name:string; nodes:Node[]; edges:Edge[] };

const figureColors={blue:'#1b76d2',indigo:'#483e8c',salmon:'#dc8969'};

export const flowcharts:Layout[]=[
 {name:'Horizontal · 3 steps',nodes:[{x:0,y:0},{x:230,y:0},{x:460,y:0}],edges:[[0,1],[1,2]]},
 {name:'Horizontal · branch',nodes:[{x:0,y:100},{x:230,y:100},{x:460,y:0},{x:460,y:200}],edges:[[0,1],[1,2],[1,3]]},
 {name:'Horizontal · 4 steps',nodes:[{x:0,y:0},{x:230,y:0},{x:460,y:0},{x:690,y:0}],edges:[[0,1],[1,2],[2,3]]},
 {name:'Side-by-side comparison',nodes:[{x:0,y:0},{x:230,y:0},{x:0,y:150},{x:230,y:150}],edges:[[0,1],[2,3]]},
 {name:'Figure · simple pipeline',nodes:[
  {x:0,y:0,label:'Input data',fill:figureColors.blue},
  {x:230,y:0,label:'Core method',fill:figureColors.indigo},
  {x:460,y:0,label:'Output',fill:figureColors.salmon},
 ],edges:[[0,1],[1,2]]},
 {name:'Figure · method comparison',nodes:[
  {x:0,y:0,label:'Method A',fill:figureColors.blue},
  {x:230,y:0,label:'Output A',fill:figureColors.salmon},
  {x:0,y:150,label:'Method B',fill:figureColors.indigo},
  {x:230,y:150,label:'Output B',fill:figureColors.salmon},
 ],edges:[[0,1],[2,3]]},
 {name:'Figure · branching and dashed arrows',nodes:[
  {x:0,y:75,width:120,label:'Image',fill:figureColors.blue},
  {x:190,y:0,label:'View 1',fill:figureColors.blue},
  {x:190,y:150,label:'View 2',fill:figureColors.blue},
  {x:390,y:0,label:'Student',fill:figureColors.indigo},
  {x:390,y:150,label:'Teacher',fill:figureColors.indigo},
  {x:590,y:75,width:150,label:'Matched output',fill:figureColors.salmon},
 ],edges:[
  {from:0,to:1,endArrowhead:null},{from:0,to:2,endArrowhead:null},
  [1,3],[2,4],[3,5],{from:4,to:5,strokeStyle:'dotted'},
  {from:3,to:4,strokeStyle:'dashed',label:'EMA'},
 ]},
 {name:'Vertical · 2 steps',nodes:[{x:0,y:0},{x:0,y:170}],edges:[[0,1]]},
];

export function createFlowchart(layout:Layout,centerX:number,centerY:number){
 const width=Math.max(...layout.nodes.map(node=>node.x+(node.width??160)));
 const height=Math.max(...layout.nodes.map(node=>node.y+(node.height??80)));
 const originX=centerX-width/2,originY=centerY-height/2;
 const ids=layout.nodes.map(()=>crypto.randomUUID());
 const shapes:ExcalidrawElementSkeleton[]=layout.nodes.map((node,index)=>({
  id:ids[index],type:'rectangle',x:originX+node.x,y:originY+node.y,width:node.width??160,height:node.height??80,
  strokeColor:'#222222',backgroundColor:node.fill??'#ffffff01',fillStyle:'solid',roughness:0,strokeWidth:1.6,
  roundness:{type:ROUNDNESS.ADAPTIVE_RADIUS,value:7},
  ...(node.label?{label:{text:node.label,fontFamily:FONT_FAMILY.Helvetica,fontSize:20,strokeColor:'#ffffff',textAlign:'center' as const,verticalAlign:'middle' as const}}:{}),
 }));
 for(const connection of layout.edges){
  const directed='from' in connection;
  const from=directed?connection.from:connection[0];
  const to=directed?connection.to:connection[1];
  const edge:EdgeStyle=directed?connection:{};
  const a=layout.nodes[from],b=layout.nodes[to];
  const ax=originX+a.x+(a.width??160)/2,ay=originY+a.y+(a.height??80)/2;
  const bx=originX+b.x+(b.width??160)/2,by=originY+b.y+(b.height??80)/2;
  const dx=bx-ax,dy=by-ay;
  // Start and end at the node edges, leaving a little room for the arrowhead.
  const horizontal=Math.abs(dx)>Math.abs(dy);
  const x1=ax+(horizontal?Math.sign(dx)*((a.width??160)/2+4):0);
  const y1=ay+(!horizontal?Math.sign(dy)*((a.height??80)/2+4):0);
  const x2=bx-(horizontal?Math.sign(dx)*((b.width??160)/2+4):0);
  const y2=by-(!horizontal?Math.sign(dy)*((b.height??80)/2+4):0);
  shapes.push({
   type:'arrow',x:x1,y:y1,points:[[0,0],[x2-x1,y2-y1]],start:{id:ids[from]},end:{id:ids[to]},roughness:0,
   strokeColor:'#000000',strokeWidth:1.6,strokeStyle:edge.strokeStyle??'solid',
   // Arrow shafts stay in the saved scene. OpenBoard's SVG overlay owns the
   // marker geometry so filled heads are actual polygons rather than chevrons.
   startArrowhead:null,endArrowhead:null,
   customData:{figureGuideArrow:true,figureGuideArrowheads:{start:edge.startArrowhead??null,end:edge.endArrowhead===undefined?'triangle':edge.endArrowhead}},
   ...(edge.label?{label:{text:edge.label,fontFamily:FONT_FAMILY.Helvetica,fontSize:20,strokeColor:'#000000'}}:{}),
  });
 }
 return convertToExcalidrawElements(shapes,{regenerateIds:false});
}
