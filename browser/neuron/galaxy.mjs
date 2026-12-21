const {armPoint}=require('./constellation.mjs')

// Decorative dust is deliberately outside the projected node list and hit testing.
const dust=[]
let seed=4121
function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
for(let i=0;i<1850;i++){
  const r=1+19.6*rnd()
  const p=armPoint(r,i%2)
  const spread=1.1+.07*r
  p.x+=(rnd()+rnd()-1)*spread
  p.y=(rnd()-.5)*.9
  p.z+=(rnd()+rnd()-1)*spread
  dust.push(p)
}
function drawArms(ctx,project,dpr,lowPower){
  ctx.save()
  for(let side=0;side<2;side++){
    ctx.beginPath()
    for(let i=0;i<=120;i++){
      const p=project(armPoint(1+i*.16,side))
      if(i)ctx.lineTo(p.x,p.y)
      else ctx.moveTo(p.x,p.y)
    }
    for(const [width,alpha] of [[28,.027],[14,.043],[5,.055],[.7,.22]]){
      ctx.lineWidth=width*dpr
      ctx.strokeStyle='rgba('+(side?'146,206,255,':'195,163,255,')+alpha+')'
      ctx.stroke()
    }
  }
  ctx.fillStyle='rgba(208,222,255,.45)'
  for(let i=0;i<dust.length;i+=lowPower?3:1){
    const p=project(dust[i])
    const size=dpr*(i%5===0?1.3:.8)
    ctx.fillRect(p.x,p.y,size,size)
  }
  ctx.restore()
}

module.exports={drawArms}
