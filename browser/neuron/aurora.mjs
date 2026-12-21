// Two cached translucent curtains. Only their offsets move during orbit.
function makeAurora(w,h,rnd) {
  if (typeof document==='undefined' || !document.createElement) return []
  const width=Math.min(2048,Math.ceil(w*1.16))
  const height=Math.min(1280,Math.ceil(h*1.16))
  return [0,1].map(layer=>{
    const canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=height
    const ctx=canvas.getContext('2d')
    const sin=Math.sin
    const path=x=>layer
      ? .75-.42*x+.10*sin(x*7.7+1)+.025*sin(x*17)
      : .78-.56*x+.088*sin(x*8.1)+.034*sin(x*15+1)
    for(let i=0;i<width;i++){
      const x=i/width,y=path(x)*height
      const phase=.5+.5*sin(x*9+layer*2)
      const tint=layer ? [112+95*phase,108,255] : [68+86*phase,226-80*phase,255]
      const rgb=tint.map(Math.round).join(',')
      const amp=(layer ? .32 : .44)*(.74+.26*sin(x*18+1))*(.85+.06*sin(x*127)+.09*rnd())
      const length=height*(.2+.13*phase)
      const g=ctx.createLinearGradient(0,y-length,0,y+length*.25)
      for(const [stop,amount] of [[0,0],[.45,.19],[.72,.68],[.79,1],[.81,.64],[.87,.13],[1,0]]){
        g.addColorStop(stop,'rgba('+rgb+','+amp*amount+')')
      }
      ctx.fillStyle=g
      ctx.fillRect(i,0,1,height)
    }
    // Concentrate tiny grains near the bright folds. A seeded distribution keeps
    // individual grains stable on resize and when animation is paused.
    for(let i=0;i<Math.min(5400,width*height/235);i++){
      const x=rnd()
      const y=path(x)+(rnd()+rnd()+rnd()-1.5)*(.04+.13*rnd())
      const size=.34+rnd()**4*1.02
      ctx.fillStyle='rgba(209,222,255,'+(.10+rnd()*.48)+')'
      ctx.fillRect(x*width,y*height,size,size)
    }
    return canvas
  })
}
function paintAurora(ctx,layers,w,h,t) {
  ctx.save()
  ctx.globalCompositeOperation='screen'
  layers.forEach((layer,i)=>{
    const phase=t/(i?13500:9800)+i*3
    ctx.drawImage(layer,w*(-.08+.045*Math.sin(phase)),h*(-.08+.036*Math.cos(phase)),w*1.16,h*1.16)
  })
  ctx.restore()
}
module.exports={makeAurora,paintAurora}
