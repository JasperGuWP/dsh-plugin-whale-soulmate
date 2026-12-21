import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

function load(name){
  const module={exports:{}}
  vm.runInNewContext(readFileSync(new URL('../browser/neuron/'+name+'.mjs',import.meta.url),'utf8'),{module})
  return module.exports
}
const {filterSky,anniversary,frameRate}=load('explore')
const {pickNode}=load('camera')
const graph={nodes:[
  {id:'a',label:'Sea',kind:'fact_neuron',importance:5,createdAt:'2025-12-21T12:00:00'},
  {id:'b',summary:'sea',kind:'milestone_spark',createdAt:'2025-12-21T16:00:00'},
  {id:'c',content:'SEA',kind:'episode_crystal',locked:true},
  {id:'d',label:'sea',kind:'fact_neuron',shielded:true},
  {id:'e',kind:'memento_relic'}
],synapses:[{source:'a',target:'b'},{source:'a',target:'c'}]}
test('sky: search ignores locked and private text, only draws eligible links',()=>{
  const found=filterSky(graph,{query:' sea '})
  assert.equal(found.nodes.length,2)
  assert.equal(found.synapses.length,1)
  assert.equal(filterSky(graph,{kind:'important'}).chronological,true)
  assert.equal(filterSky(graph,{kind:'important'}).nodes.length,2)
})
test('sky: snapshot respects exact local cutoff and retains undated records',()=>{
  const previous=filterSky(graph,{until:Date.parse('2025-12-21T14:00:00')})
  assert.equal(previous.nodes.length,4)
  assert.equal(previous.synapses.length,0)
  assert.ok(previous.nodes.some(n=>n.id==='e'))
  assert.equal(anniversary(previous.nodes,'2026-12-21'),false)
  assert.equal(anniversary(graph.nodes,'2026-12-21'),true)
  assert.equal(anniversary(graph.nodes,'2024-12-21'),false)
  assert.equal(anniversary(graph.nodes,'2026-12-20'),false)
})
test('sky: pointer radius uses CSS pixels at 2x, inaccessible stars cannot win',()=>{
  const canvas={width:800,getBoundingClientRect:()=>({width:400,top:0,left:0})}
  const view={lastProjected:[{node:graph.nodes[2],x:100,y:100},{node:graph.nodes[0],x:126,y:100}]}
  assert.equal(pickNode(view,canvas,50,50).node.id,'a')
  assert.equal(pickNode(view,canvas,48,50),null)
})
test('sky: idle and low power reduce frame budget, type colors are distinct',()=>{
  assert.ok(frameRate({},false,false)>frameRate({},false,true))
  assert.equal(frameRate({lowPower:true},false,false),12)
  const colors=Object.values(load('palette').NODE_TINT).map(rgb=>rgb.join(','))
  assert.equal(colors.length,new Set(colors).size)
})
