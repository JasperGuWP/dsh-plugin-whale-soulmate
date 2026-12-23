import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFile} from 'node:fs/promises'

test('idle and sit follow use one original image, reset on action, drag, reduced motion and disposal',async()=>{
  const source=await readFile(new URL('../browser/pet-life.mjs',import.meta.url),'utf8')
  const element=()=>({style:{},appendChild(){},remove(){},addEventListener(){},removeEventListener(){}})
  const stage=element(),hit=element(),pet={m:{state:'idle'},cfg:{}}
  hit.getBoundingClientRect=()=>({left:0,top:0,width:120,height:200})
  const module={exports:{}}
  const speech={frame:()=>false,label:()=>'',sync(){},destroy(){}}
  const document={body:element(),createElement(tag){assert.notEqual(tag,'canvas');return element()}}
  vm.runInNewContext(source,{document,module,clearTimeout,require:()=>({petSpeech:()=>speech})})
  let reduced=false,t=0
  const life=module.exports.createPetLife({hit,stage,getPet:()=>pet,reduced:()=>reduced})
  const step=()=>life.frame(t+=80,{x:490,y:380})
  for(const state of ['idle','sit']){
    pet.m.state=state;step()
    assert.match(stage.style.rotate,/deg$/)
    assert.match(stage.style.translate,/%$/)
  }
  for(const key of ['walk','happy','dragging','reduced','off']){
    pet.m.state='idle';pet.m.dragging=false;reduced=false
    life.sync({life:{options:{follow:true}}});step()
    if(key==='dragging')pet.m.dragging=true
    else if(key==='reduced')reduced=true
    else if(key==='off')life.sync({life:{options:{follow:false}}})
    else pet.m.state=key
    step()
    assert.equal(stage.style.rotate,'')
    assert.equal(stage.style.translate,'')
  }
  life.destroy()
})
